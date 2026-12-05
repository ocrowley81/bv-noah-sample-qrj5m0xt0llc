# foot slip v2, by pixel. Same method for the v9.3 sheets and the bone bake.
# For each drawn frame: find each foot's ground pixels in the sheet, place them in the world with the sprite's live box
# (probe left/top/w/h + flip), and see how far a foot that should be planted moves while it is down.
#  side views: the flat-planted foot (contact at least 80% of its full width), drift of its centre along x
#  front/back: each foot = one half of the frame; its lowest pixel's world y; drift = the stillest 40% of each cycle
import sys, json, re, numpy as np
from PIL import Image
from scipy import ndimage as ndi
def cells(sheet, m):
    im = np.asarray(Image.open(sheet).getchannel("A")); sx = im.shape[1] / (m["cols"] * m["w"]); sy = im.shape[0] / (m["rows"] * m["h"])
    return lambda r, c: im[int(r * m["h"] * sy):int((r + 1) * m["h"] * sy), int(c * m["w"] * sx):int((c + 1) * m["w"] * sx)] > 128
def side_contacts(a):
    ys = np.nonzero(a.any(1))[0]; yb = ys.max(); band = a[max(0, yb - int(0.03 * a.shape[0])):yb + 1].any(0)
    lab, n = ndi.label(band); out = []
    for i in range(1, n + 1):
        xs = np.nonzero(lab == i)[0]
        if len(xs) >= 3: out.append(((xs.min() + xs.max()) / 2 / a.shape[1], (xs.max() - xs.min()) / a.shape[1]))
    return out
def foot_y(a):
    H, W = a.shape; res = []
    for half in (a[:, :W // 2], a[:, W // 2:]):
        ys = np.nonzero(half[int(H * 0.7):].any(1))[0]; res.append((ys.max() + int(H * 0.7) + 1) / H if len(ys) else None)
    return res
FLAT = 0.6
k_of = lambda tr: float(re.search(r"scale\(([-\d.]+)", tr).group(1)) if tr and "scale(" in tr else 1.0
def drawn(probes, who, row, walkN):
    out = []; last = None
    for s in probes:
        p = s.get(who)
        if not p or not p.get("moving") or p.get("row") != row or p.get("col") is None or p["col"] >= walkN: last = None; continue
        if last is not None and p["col"] == last: continue
        last = p["col"]; out.append((s, p))
    return out
def side(probes, cell, m, who, row):
    fr = drawn(probes, who, row, m["walkN"]); full = max(w for c in range(m["walkN"]) for _, w in side_contacts(cell(row, c)))
    chains = []; live = []
    for s, p in fr:
        k = k_of(p.get("tr")); pts = [p["left"] + p["w"] * m["ax"] + k * (cx - m["ax"]) * p["w"] for cx, w in side_contacts(cell(row, p["col"])) if w >= FLAT * full]
        nl = []
        for x in pts:
            b = min(live, key=lambda ch: abs(ch[-1] - x), default=None)
            if b is not None and abs(b[-1] - x) < 0.04 * p["w"]: b.append(x); nl.append(b)
            else: ch = [x]; chains.append(ch); nl.append(ch)
        live = nl
    if "-v" in sys.argv: [print("  chain", [round(x, 1) for x in c]) for c in chains if len(c) >= 3]
    return [max(c) - min(c) for c in chains if len(c) >= 3], fr
def frontback(probes, cell, m, who, row):
    # the stillest stretch covering 40% of a cycle (in sheet frames, so dropped screen frames don't matter), per foot per cycle
    fr = drawn(probes, who, row, m["walkN"]); N = m["walkN"]; span = 0.4 * N
    u = []; acc = 0; prev = None
    for s, p in fr:
        if prev is not None: acc += (p["col"] - prev) % N
        u.append(acc); prev = p["col"]
    u = np.array(u); res = []
    for f in (0, 1):
        y = np.array([p["top"] + p["h"] * (foot_y(cell(row, p["col"]))[f] or 1) for _, p in fr])
        for c0 in np.arange(0, (u[-1] if len(u) else 0) - N + 1e-9, N):
            best = None
            for i in np.nonzero((u >= c0) & (u < c0 + N))[0]:
                j = np.nonzero((u >= u[i]) & (u <= u[i] + span))[0]
                if len(j) >= 2 and u[j[-1]] - u[i] >= span - 2: v = np.ptp(y[j]); best = v if best is None else min(best, v)
            if best is not None: res.append(best)
    return res, fr, f"{span:.0f} sheet frames"
if __name__ == "__main__":
    sheet, metaf, key, probesf = sys.argv[1:5]; m = json.load(open(metaf))[key]; cell = cells(sheet, m); P = json.load(open(probesf))
    who = "noah" if key == "noah" else "hero"; out = {}
    segs = [("6-noah-ramp", None)] if who == "noah" else [("1-right", 0), ("2-left", 0), ("3-down", 1), ("4-up", 2)]
    for seg, row in segs:
        pr = P.get(seg, [])
        if row is None:  # ramp: whatever row he is in while moving
            rows = [s[who]["row"] for s in pr if s.get(who) and s[who].get("moving")]; row = max(set(rows), key=rows.count) if rows else 2
        cs = pr[0]["cs"] if pr else 1; h = next((s[who]["h"] for s in pr if s.get(who)), 0)
        if row == 0: d, fr = side(pr, cell, m, who, row); how = "flat-planted foot centre, x"
        else: d, fr, win = frontback(pr, cell, m, who, row); how = f"stillest {win} drawn frames per foot per cycle, y"
        d = np.array(d) if len(d) else np.array([np.nan])
        out[seg] = dict(row=row, n=int(np.isfinite(d).sum()), med=float(np.nanmedian(d)), worst=float(np.nanmax(d)), cs=cs, h=h, how=how)
        print(f"{seg} (row {row}): {out[seg]['n']} stances, drift median {out[seg]['med']:.1f} / worst {out[seg]['worst']:.1f} world px = {out[seg]['med']*cs:.1f} / {out[seg]['worst']*cs:.1f} CSS px on phone; figure {h:.0f} world px tall; {how}")
    if len(sys.argv) > 5: json.dump(out, open(sys.argv[5], "w"), indent=1)
