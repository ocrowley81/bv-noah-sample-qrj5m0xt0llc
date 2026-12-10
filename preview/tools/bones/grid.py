import sys; sys.path.insert(0, "/workspace/bible-voyage/art/bones")
from key import pieces
from PIL import Image, ImageDraw
R = "/workspace/bible-voyage/art/rig-raw/"
def save_pieces(name):
    out = {}
    for v, f in (("side", name), ("front", name + "_front"), ("back", name + "_back")):
        ps = pieces(R + f + ".jpg"); body = ps[0]; rest = ps[1:3]
        rest = sorted(rest, key=lambda q: q["box"][1])     # arm above leg in the layout
        out[v] = {"body": body["img"], "arm": rest[0]["img"], "leg": rest[1]["img"]}
    return out
def gridded(img, step=50):
    c = Image.new("RGBA", img.size, (150, 210, 150, 255)); c.alpha_composite(img); d = ImageDraw.Draw(c)
    for x in range(0, img.width, step): d.line([(x, 0), (x, img.height)], fill=(255, 0, 0, 120))
    for y in range(0, img.height, step): d.line([(0, y), (img.width, y)], fill=(255, 0, 0, 120)); d.text((2, y), str(y), fill=(0, 0, 0, 255))
    return c
if __name__ == "__main__":
    P = save_pieces(sys.argv[1]); ims = []
    for v in ("side", "front", "back"):
        for k in ("body", "arm", "leg"): ims.append(gridded(P[v][k]))
    W = sum(i.width + 8 for i in ims); H = max(i.height for i in ims)
    c = Image.new("RGBA", (W, H), (255, 255, 255, 255)); x = 0
    for i in ims: c.alpha_composite(i, (x, 0)); x += i.width + 8
    c.convert("RGB").save(sys.argv[2], quality=88)
    for v in P: print(v, {k: P[v][k].size for k in P[v]})
