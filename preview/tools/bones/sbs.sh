#!/bin/bash
# sbs.sh <v93dir> <protodir> <out.mp4>: per segment, encode each side with real frame timings, pad to the same length, label, stack, concat
set -e
A="$1"; P="$2"; OUT="$3"; T=$(mktemp -d)
for seg in 1-right 2-left 3-down 4-up 5-noah-wave 6-noah-ramp; do
  for side in A P; do D=$([ $side = A ] && echo $A || echo $P)/$seg
    python3 - "$D" <<'PY'
import json, sys, os
d = sys.argv[1]; t = json.load(open(os.path.join(d, "times.json")))
with open(os.path.join(d, "list.txt"), "w") as f:
    for i in range(len(t)):
        f.write(f"file 'f{i:04d}.jpg'\n"); f.write(f"duration {max(min((t[i+1]-t[i]) if i+1 < len(t) else 0.1, 0.25), 0.001):.4f}\n")
    f.write(f"file 'f{len(t)-1:04d}.jpg'\n")
PY
    ffmpeg -y -loglevel error -f concat -safe 0 -i $D/list.txt -vf "fps=30,scale=540:-2:flags=lanczos,format=yuv420p" -c:v libx264 -crf 20 $T/$seg-$side.mp4
  done
  da=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $T/$seg-A.mp4); dp=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $T/$seg-P.mp4)
  dm=$(python3 -c "print(max($da,$dp))")
  L="drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:fontsize=30:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=10:x=(w-tw)/2:y=h-70"
  ffmpeg -y -loglevel error -i $T/$seg-A.mp4 -i $T/$seg-P.mp4 -filter_complex \
   "[0:v]tpad=stop_mode=clone:stop_duration=$dm,trim=duration=$dm,$L:text='Now (v9.3 art)'[a];[1:v]tpad=stop_mode=clone:stop_duration=$dm,trim=duration=$dm,$L:text='New bones (prototype)'[b];[a][b]hstack=inputs=2,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=8:x=(w-tw)/2:y=150:text='$seg'[v]" \
   -map "[v]" -c:v libx264 -crf 21 -r 30 $T/sbs-$seg.mp4
  echo "file '$T/sbs-$seg.mp4'" >> $T/all.txt
done
ffmpeg -y -loglevel error -f concat -safe 0 -i $T/all.txt -c:v libx264 -crf 21 -movflags +faststart "$OUT"
ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT"
