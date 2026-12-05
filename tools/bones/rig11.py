# v10 rollout baker (bipeds): rig10's skinned-mesh rig for every explorer + Noah, with
#  - one sheet per view (side / front / back / qfront / qback), each view cropped to its own width, smaller frame counts,
#    so a character stays well under ~20 MB decoded and views can load on demand
#  - the side-view arm hole inpainted and the shoulder pivot put at its centre (fixes the back-shoulder seam)
#  - configs measured from each character's own pieces (arm hole, outline), with small per-character overrides
import sys, math, json, os, numpy as np
sys.path.insert(0, "/workspace/bible-voyage/art/bones"); sys.path.insert(0, "/workspace/bible-voyage/art/tools")
import cv2
from PIL import Image
import rig10 as R
from holes import find_hole
from grid import save_pieces as _save_pieces
OUT = "/workspace/bible-voyage/noah-sample/assets/walk/v10/"
GIRLS = {"juni", "eden", "clara", "mia", "abigail"}
KIDS = ["juni", "ezra", "eden", "caleb", "clara", "micah", "mia", "asher", "abigail"]
OVR = {   # hand fixes where the art has no arm hole or the outline misleads
    "juni": dict(side=dict(sh=(118, 300)), back=dict(sh=((64, 300), (242, 300)), waist=450, robe=(440, 813))),
    "ezra": dict(side=dict(hipy=515)), "asher": dict(side=dict(hipy=520)),
    "abigail": dict(side=dict(sh=(112, 300))),
}
_PC = {}
def inpaint_hole(img, box, grow=7):
    a = np.asarray(img).copy(); x0, y0, x1, y1 = box
    m = np.zeros(a.shape[:2], np.uint8); cv2.ellipse(m, ((x0 + x1) // 2, (y0 + y1) // 2), ((x1 - x0) // 2 + grow, (y1 - y0) // 2 + grow), 0, 0, 360, 255, -1)
    m &= (a[..., 3] > 200).astype(np.uint8) * 255
    rgb = cv2.inpaint(np.ascontiguousarray(a[..., :3]), m, 9, cv2.INPAINT_TELEA)
    a[..., :3] = np.where(m[..., None] > 0, rgb, a[..., :3]); return Image.fromarray(a, "RGBA")
def pieces(name):
    if name in _PC: return _PC[name]
    P = _save_pieces(name); h = find_hole(P["side"]["body"])
    if h: P["side"]["body"] = inpaint_hole(P["side"]["body"], h[3])
    P["_hole"] = h; _PC[name] = P; return P
R.save_pieces = pieces
def rows_alpha(img):
    a = np.asarray(img.getchannel("A")) > 100; out = []
    for r in a:
        xs = np.nonzero(r)[0]; out.append((xs.min(), xs.max()) if len(xs) else (0, -1))
    return np.array(out, float)
def fb_measure(body, girl=False):
    W, H = body.size; ro = rows_alpha(body); wd = ro[:, 1] - ro[:, 0] + 1
    lo, hi = (int(0.2 * H), int(0.36 * H)) if girl else (int(0.3 * H), int(0.46 * H))
    neck = lo + int(np.argmin(wd[lo:hi]))
    tor = wd[neck:neck + int(0.25 * H)].max()
    shy = neck + int(np.argmax(wd[neck:] >= 0.88 * tor)) + 8
    l, r = ro[shy]; inset = 0.12 * (r - l)
    return neck, shy, ((l + inset, shy), (r - inset, shy))
def auto(name):
    P = pieces(name); g = name in GIRLS; c = {}
    arm = P["side"]["arm"].height; leg = P["side"]["leg"].height; sb = P["side"]["body"]; W, H = sb.size
    hole = P["_hole"]
    sh = tuple(OVR.get(name, {}).get("side", {}).get("sh", (hole[2] if hole else (0.4 * W, 0.37 * H))))
    neck = sh[1] - 84
    J = lambda h, f: tuple(int(round(h * x)) for x in f)
    side = dict(neck=int(neck), sh=(int(sh[0]), int(sh[1])), arm=J(arm, (0.093, 0.48, 0.78)), leg=J(leg, (0.036, 0.445, 0.83)),
                heel=-int(0.057 * leg), toe=int(0.2 * leg), sole=leg)
    ro = rows_alpha(sb)
    if g:
        hem = H - 2; hy = int(hem - 0.8 * leg); hx = int((ro[hy, 0] + ro[hy, 1]) / 2)
        side.update(waist=int(sh[1] + 150), hip=(hx, hy), robe=(int(sh[1] + 140), hem), hem=hem)
    else:
        hy = OVR.get(name, {}).get("side", {}).get("hipy", H - 32)
        side.update(waist=hy - 35, hip=(int(sh[0] + 15), hy))
    c["side"] = side
    for v in ("front", "back"):
        b = P[v]["body"]; W, H = b.size; arm = P[v]["arm"].height; leg = P[v]["leg"].height
        neck, shy, shp = fb_measure(b, g)
        f = dict(neck=int(neck), sh=tuple((int(x), int(y)) for x, y in shp), arm=J(arm, (0.093, 0.48, 0.78)), leg=J(leg, (0.032, 0.445, 0.833)), sole=leg,
                 footsq=0.55 if v == "front" else 0.6)
        if g:
            hem = H - 2; f.update(hipy=int(hem - 0.8 * leg), waist=int(shy + 150), legx=int(0.13 * W), robe=(int(shy + 140), hem), hem=hem)
        else:
            hy = OVR.get(name, {}).get(v, {}).get("hipy", H - 41)
            f.update(hipy=hy, waist=hy - 32, legx=int(0.19 * W))
        f.update(OVR.get(name, {}).get(v, {})); c[v] = f
    c["side"].update({k: v for k, v in OVR.get(name, {}).get("side", {}).items() if k != "hipy"})
    if g: c.update(D=0.55, beta=0.6, lift=0.09, arm=24, elbow=(12, 22), lean=2.5, vis=221, Dv=0.34)
    else: c.update(D=0.78, beta=0.57, lift=0.13, arm=30, elbow=(14, 26), lean=3.0, vis=221, Dv=0.42)
    for k, v in OVR.get(name, {}).items():
        if k not in ("side", "front", "back"): c[k] = v
    return c
def config(name):
    if name == "noah":
        c = json.loads(json.dumps(R.CHARS["noah"])); h = pieces("noah")["_hole"]; return c
    if name == "caleb":
        c = auto("caleb"); return c
    return auto(name)
VIEWS = ["side", "front", "back", "qfront", "qback"]
def bake(name, walk=16, idle=6, vis_px=270, q=80):
    R.WALK, R.IDLE = walk, idle
    R.CHARS[name] = config(name)
    r = R.Rig(name); c = r.cfg
    feet, hy, rest_hip, C = r.gait_side(); r._bob = hy - rest_hip
    rows = {v: [] for v in VIEWS}
    for i in range(walk):
        ph = i / walk
        rows["side"].append(r.side_frame(ph, f_state=feet[i], hip_y=hy[i])[0])
        for v, vv, tn in (("front", "front", 0), ("back", "back", 0), ("qfront", "front", 38), ("qback", "back", -38)):
            rows[v].append(r.fb_frame(vv, ph, turn=tn)[0])
    for j in range(idle):
        b = math.sin(2 * math.pi * j / idle)
        rows["side"].append(r.side_frame(0, idle=True, breath=b)[0])
        for v, vv, tn in (("front", "front", 0), ("back", "back", 0), ("qfront", "front", 38), ("qback", "back", -38)):
            rows[v].append(r.fb_frame(vv, 0, idle=True, breath=b, turn=tn)[0])
    waveN = 0
    if c.get("wave"):
        seq = []
        for k in range(3): t = (k + 1) / 3; seq.append(dict(up=90 - 112 * t, fore=90 - 200 * t, tilt=2 * t))
        for k in range(6): w = math.sin(2 * math.pi * k / 6); seq.append(dict(up=-22 + 3 * w, fore=-110 + 26 * w, tilt=2 + 1.5 * w))
        seq.append(dict(up=90 - 112 * 0.5, fore=90 - 100, tilt=1))
        for k, w in enumerate(seq): rows["front"].append(r.fb_frame("front", 0, idle=True, breath=math.sin(2 * math.pi * k / len(seq)), wave=w)[0])
        waveN = len(seq)
    bbox = lambda im: im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    ib = bbox(rows["side"][walk]); hvis = ib[3] - ib[1]; s = vis_px / hvis
    y0 = min(bbox(im)[1] for v in rows for im in rows[v]) - 6; y1 = max(max(bbox(im)[3] for v in rows for im in rows[v]), r.ground) + 6
    ch = int(round((y1 - y0) * s)); meta = dict(kind="biped", walkN=walk, idleN=idle, waveN=waveN, h=ch, ax=0.5, ay=round((r.ground - y0) / (y1 - y0), 4),
                                                 vis=round(hvis / (y1 - y0), 4), views={}, beta=c["beta"])
    os.makedirs(OUT, exist_ok=True); dec = 0
    for v in VIEWS:
        bb = None
        for im in rows[v]:
            b = bbox(im); bb = b if bb is None else (min(bb[0], b[0]), 0, max(bb[2], b[2]), 0)
        x0 = min(bb[0], 2 * r.cx - bb[2]) - 6; x1 = 2 * r.cx - x0
        cw = int(round((x1 - x0) * s)); n = len(rows[v])
        sheet = Image.new("RGBA", (cw * n, ch), (0, 0, 0, 0))
        for ci, im in enumerate(rows[v]): sheet.alpha_composite(im.crop((int(x0), int(y0), int(x1), int(y1))).resize((cw, ch), Image.LANCZOS), (ci * cw, 0))
        f = f"{name}-{v}.webp"; sheet.save(OUT + f, "WEBP", quality=q, method=6, alpha_quality=88)
        meta["views"][v] = dict(file="v10/" + f, cols=n, w=cw); dec += cw * n * ch * 4
    Hs = y1 - y0; fbL = r.fb["front"]["legR"].l1 + r.fb["front"]["legR"].l2
    meta.update(stride=round(C / Hs, 4), strideV=round(c["Dv"] * fbL / c["beta"] / Hs, 4), decodedMB=round(dec / 2**20, 2),
                fileKB=round(sum(os.path.getsize(OUT + meta["views"][v]["file"][4:]) for v in VIEWS) / 1024))
    return meta, rows, r
def save_meta(out, p="/workspace/bible-voyage/art/bones/meta11.json"):
    import fcntl
    with open(p + ".lock", "w") as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)
        try: old = json.load(open(p))
        except Exception: old = {}
        old.update(out); json.dump(old, open(p, "w"), indent=1)
if __name__ == "__main__":
    out = {}
    for n in sys.argv[1:]:
        meta, rows, r = bake(n); out[n] = meta; print(n, {k: meta[k] for k in meta if k != "views"}, {v: (meta["views"][v]["w"], meta["views"][v]["cols"]) for v in meta["views"]}, flush=True)
        save_meta({n: meta})
