# find the arm hole (the dark or skin-coloured oval where the arm attaches) in a side-view body piece
import sys, numpy as np; sys.path.insert(0, "/workspace/bible-voyage/art/bones")
from scipy import ndimage as ndi
from PIL import Image, ImageDraw
def find_hole(img):
    a = np.asarray(img.convert("RGBA")).astype(float); A = a[..., 3] > 200; rgb = a[..., :3]; H, W = A.shape
    lum = rgb @ [0.3, 0.59, 0.11]
    band = np.zeros_like(A); band[int(0.28 * H):int(0.62 * H)] = True
    inside = ndi.binary_erosion(A, iterations=6) & band
    deep = ndi.binary_erosion(A, iterations=14)
    med = np.median(lum[inside])
    # skin: sample the face (upper 25%, the frontmost 30% of the head)
    best = None
    for kind, mask in (("dark", lum < 0.5 * med), ("light", lum > 1.22 * med), ("skin", None)):
        if mask is None:
            head = A.copy(); head[int(0.25 * H):] = False
            xs = np.nonzero(head.any(0))[0]
            if not len(xs): continue
            fx = xs.max(); face = head.copy(); face[:, :int(fx - 0.25 * (fx - xs.min()))] = False; face[:int(0.08 * H)] = False
            sk = np.median(rgb[face], 0); d = np.linalg.norm(rgb - sk, axis=2); mask = d < 38
        m = ndi.binary_opening(mask & inside, iterations=2); lab, n = ndi.label(m)
        for i in range(1, n + 1):
            ys, xs = np.nonzero(lab == i); ar = len(xs)
            if ar < 0.002 * H * W or ar > 0.05 * H * W: continue
            bw, bh = np.ptp(xs) + 1, np.ptp(ys) + 1; fill = ar / (bw * bh)
            if fill < 0.55 or not (0.4 < bw / bh < 1.6): continue
            if deep[ys, xs].mean() < 0.85: continue   # hair at the outline is not a hole
            if not (0.25 * H < ys.mean() < 0.5 * H) and H > 700 or not (0.3 * H < ys.mean() < 0.65 * H) and H <= 700: continue
            sc = ar * fill
            if best is None or sc > best[0]: best = (sc, kind, (float(xs.mean()), float(ys.mean())), (int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())))
    return best
if __name__ == "__main__":
    from grid import save_pieces
    out = []
    for n in sys.argv[2].split(","):
        b = save_pieces(n)["side"]["body"]; h = find_hole(b); print(n, b.size, h and (h[1], [round(v) for v in h[2]], h[3]))
        c = Image.new("RGBA", b.size, (150, 210, 150, 255)); c.alpha_composite(b); d = ImageDraw.Draw(c)
        if h: d.rectangle(h[3], outline=(0, 0, 255, 255), width=4); d.ellipse((h[2][0] - 6, h[2][1] - 6, h[2][0] + 6, h[2][1] + 6), fill=(255, 0, 0, 255))
        out.append(c.crop((0, 150, b.width, 650)))
    W = sum(i.width + 6 for i in out); o = Image.new("RGB", (W, 500), "white"); x = 0
    for i in out: o.paste(i.convert("RGB"), (x, 0)); x += i.width + 6
    o.save(sys.argv[1], quality=85)
