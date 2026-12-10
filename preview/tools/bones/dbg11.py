import sys; sys.path.insert(0, "/workspace/bible-voyage/art/bones")
import rig11
from PIL import Image, ImageDraw
names = sys.argv[2].split(","); cols = []
for n in names:
    c = rig11.auto(n); P = rig11.pieces(n)
    for v in ("side", "front", "back"):
        b = P[v]["body"]; f = c[v]; im = Image.new("RGBA", b.size, (150, 210, 150, 255)); im.alpha_composite(b); d = ImageDraw.Draw(im)
        for y in range(0, b.height, 50): d.line([(0, y), (12, y)], fill=(0, 0, 0, 255)); d.text((14, y - 5), str(y), fill=(0, 0, 0, 255))
        d.line([(0, f["neck"]), (b.width, f["neck"])], fill=(0, 0, 255, 255), width=3)
        d.line([(0, f["waist"]), (b.width, f["waist"])], fill=(255, 255, 0, 255), width=3)
        shs = [f["sh"]] if v == "side" else list(f["sh"])
        for x, y in shs: d.ellipse((x - 8, y - 8, x + 8, y + 8), fill=(255, 0, 0, 255))
        if v == "side": hx, hy = f["hip"]
        else: hx, hy = b.width / 2, f["hipy"]
        d.ellipse((hx - 8, hy - 8, hx + 8, hy + 8), fill=(255, 0, 255, 255))
        if v != "side": [d.ellipse((b.width / 2 + s_ * f["legx"] - 6, hy - 6, b.width / 2 + s_ * f["legx"] + 6, hy + 6), fill=(0, 255, 255, 255)) for s_ in (-1, 1)]
        d.text((20, 5), f"{n} {v}", fill=(0, 0, 0, 255)); cols.append(im)
W = sum(i.width + 6 for i in cols); H = max(i.height for i in cols); o = Image.new("RGB", (W, H), "white"); x = 0
for i in cols: o.paste(i.convert("RGB"), (x, 0)); x += i.width + 6
o.thumbnail((2600, 900)); o.save(sys.argv[1], quality=85)
