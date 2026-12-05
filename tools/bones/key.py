# v10 proto keyer: magenta-ness (min(R,B) - G) instead of plain colour distance, so warm skin and sandals survive
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
def key(path, lo=18, hi=52, min_area=400):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    m = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    bgc = np.median(np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3)]), 0)
    d = np.sqrt(((a - bgc) ** 2).sum(2))
    al = 1 - np.clip((m - lo) / (hi - lo), 0, 1)
    al = np.maximum(al, np.clip((d - 120) / 40, 0, 1))      # anything far from the backdrop colour is solid
    fg = al > 0.5
    fg = ndi.binary_fill_holes(ndi.binary_closing(fg, iterations=2)) & (al > 0.08) | (al > 0.5)
    lab, n = ndi.label(fg); sz = ndi.sum(fg, lab, range(1, n + 1)); keep = np.zeros(n + 1, bool); keep[1:] = sz > min_area
    fg = keep[lab]
    al = np.where(fg, al, 0)
    al = ndi.gaussian_filter(al, 0.6)
    # despill the fringe: pull magenta out of semi-transparent edge pixels
    spill = np.clip(np.minimum(a[..., 0], a[..., 2]) - a[..., 1], 0, None)
    edge = (al < 0.98) & (al > 0)
    for c in (0, 2): a[..., c] = np.where(edge, a[..., c] - spill * 0.9, a[..., c])
    rgba = np.dstack([np.clip(a, 0, 255), al * 255]).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA"), fg
def pieces(path, **kw):
    """connected parts, biggest first: [{'img', 'box', 'area'}]"""
    o, fg = key(path, **kw)
    lab, n = ndi.label(ndi.binary_dilation(fg, iterations=6))
    out = []
    for i, s in enumerate(ndi.find_objects(lab)):
        m = (lab[s] == i + 1) & fg[s]
        if m.sum() < 1500: continue
        crop = np.asarray(o)[s].copy(); crop[..., 3] = np.where(ndi.binary_dilation(m, iterations=2), crop[..., 3], 0)
        out.append({"img": Image.fromarray(crop, "RGBA"), "box": (s[1].start, s[0].start, s[1].stop, s[0].stop), "area": int(m.sum())})
    return sorted(out, key=lambda q: -q["area"])
