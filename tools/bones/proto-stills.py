# stills of the same moments, v9.3 art (left) vs bone prototype (right): full phone frame + a 2.5x close-up of the figure.
# frames are matched by time into each segment; the close-up box is where the two frames differ (the background is identical).
import json, sys, numpy as np, os
from PIL import Image, ImageDraw, ImageFont, ImageChops
A, P, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True)
F = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)
moments = {"1-right": [0.35, 0.55], "2-left": [0.45], "3-down": [0.4, 0.6], "4-up": [0.45], "5-noah-wave": [0.25, 0.45, 0.7], "6-noah-ramp": [0.2, 0.4]}
def frame(d, seg, frac):
    t = json.load(open(f"{d}/{seg}/times.json")); tt = t[0] + frac * (t[-1] - t[0]); i = int(np.argmin([abs(x - tt) for x in t]))
    return Image.open(f"{d}/{seg}/f{i:04d}.jpg").convert("RGB")
out = []
for seg, fr in moments.items():
    for f in fr:
        a, p = frame(A, seg, f), frame(P, seg, f)
        dm = np.asarray(ImageChops.difference(a, p).convert("L")) > 40; dm[:75] = False; dm[-100:] = False
        who = "noah" if seg.startswith(("5", "6")) else "hero"
        def rect(d):
            t = json.load(open(f"{d}/{seg}/times.json")); tt = t[0] + f * (t[-1] - t[0]); pr = json.load(open(f"{d}/probes.json"))[seg]
            q = min(pr, key=lambda s_: abs(s_["wall"] / 1000 - tt)); return q[who]["r"]
        ra, rp = rect(A), rect(P); x0 = min(ra[0], rp[0]); y0 = min(ra[1], rp[1]); x1 = max(ra[0] + ra[2], rp[0] + rp[2]); y1 = max(ra[1] + ra[3], rp[1] + rp[3])
        cx, cy = (x0 + x1) / 2, y0 + 0.56 * (y1 - y0); hh = 0.82 * (y1 - y0)
        box = (int(cx - hh * 0.5), int(cy - hh * 0.5), int(cx + hh * 0.5), int(cy + hh * 0.5))
        S = Image.new("RGB", (780 + 780, 844), "white")
        for k, (im, lab) in enumerate(((a, "Now (v9.3 art)"), (p, "Bones prototype"))):
            S.paste(im.resize((390, 844)), (k * 780, 0))
            z = im.crop(box).resize((390, int(390 * (box[3] - box[1]) / (box[2] - box[0]))), Image.LANCZOS)
            S.paste(z.crop((0, 0, 390, 844)), (k * 780 + 390, (844 - min(844, z.height)) // 2))
            ImageDraw.Draw(S).rectangle(box if k == 0 else (box[0] + 780, box[1], box[2] + 780, box[3]), outline=(255, 210, 0), width=2)
            d = ImageDraw.Draw(S); d.rectangle((k * 780, 790, k * 780 + 780, 844), fill=(0, 0, 0)); d.text((k * 780 + 14, 800), f"{lab} · {seg} @{int(f*100)}%", font=F, fill="white")
        n = f"{OUT}/{seg}-{int(f*100):02d}.jpg"; S.save(n, quality=88); out.append(n)
print("\n".join(out))
