# contact strip: chosen frames of chosen views for a v10 character, on a ground line
import sys, json
from PIL import Image, ImageDraw
D = "/workspace/bible-voyage/noah-sample/assets/walk/"
name, out = sys.argv[1], sys.argv[2]; spec = sys.argv[3] if len(sys.argv) > 3 else "side:0,2,4,6,8,10,16;front:0,4,8,12,16;back:0,4,8;qfront:0,16;qback:0"
meta = json.load(open("/workspace/bible-voyage/art/bones/meta11.json"))[name]; tiles = []
for part in spec.split(";"):
    v, cs = part.split(":"); vm = meta["views"][v]; im = Image.open(D + vm["file"]); w = vm["w"]
    for c in map(int, cs.split(",")):
        t = Image.new("RGBA", (w, meta["h"]), (130, 175, 100, 255)); t.alpha_composite(im.crop((c * w, 0, (c + 1) * w, meta["h"])))
        ImageDraw.Draw(t).line([(0, meta["ay"] * meta["h"]), (w, meta["ay"] * meta["h"])], fill=(255, 0, 0, 120)); tiles.append(t)
W = sum(t.width for t in tiles); o = Image.new("RGB", (W, meta["h"]), "white"); x = 0
for t in tiles: o.paste(t.convert("RGB"), (x, 0)); x += t.width
s = min(1.0, 2400 / W); o = o.resize((int(W * s), int(meta["h"] * s))); o.save(out, quality=88)
