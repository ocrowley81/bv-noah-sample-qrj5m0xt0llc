# v10 rollout baker for the four-legged animals (pets + ark animals) and the birds. Skinned meshes (mesh.py), free tools only.
#  quads: spine (rear + front body bones, so the back bends with the legs), neck/head bone, tail bone, four 2-bone IK legs
#         (knee forward on the front legs, hock back on the hind), hooves/paws planted flat while in stance and pinned to the
#         ground at exactly the baked stride, four-beat lateral walk (LH, LF, RH, RF a quarter cycle apart), breathing idle.
#  birds: hop-and-flap on the ground (both feet planted while down, a hop forward with a wing beat), a flying flap loop,
#         breathing idle.
# One sheet per view (side / front / back). Output: noah-sample/assets/walk/v10/<id>-<view>.webp + meta in meta11.json.
import sys, math, json, os, numpy as np
sys.path.insert(0, "/workspace/bible-voyage/art/bones")
from PIL import Image, ImageEnhance, ImageOps
from mesh import Mesh, skin, draw, to_image, M, smooth
from key import pieces as kpieces
from rig10 import Limb, ik, circ_smooth, shade
RAW = "/workspace/bible-voyage/art/rig-raw/"; OUT = "/workspace/bible-voyage/noah-sample/assets/walk/v10/"
TAU = 2 * math.pi
# attach points (body piece px, from rig4's tuned v9 rigs + 4 px for the v10 keyer's margin); vis = on-screen idle height at depth 1
QUAD = {"clover": dict(front=(430, 585), back=(150, 585), vis=118), "olive": dict(front=(450, 515), back=(120, 515), vis=136),
        "jasper": dict(front=(470, 530), back=(150, 530), vis=160), "ari": dict(front=(525, 560), back=(235, 560), vis=112),
        "bo": dict(front=(395, 470), back=(118, 470), vis=104, legscale=0.72, legscale_fb=0.9, src="bo4"),
        "ox": dict(front=(500, 478), back=(140, 470), vis=230), "sheep": dict(front=(470, 628), back=(150, 620), vis=140),
        "goat": dict(front=(465, 602), back=(125, 598), vis=140),
        "hart": dict(front=(395, 688), back=(100, 680), vis=200, legscale=1.2, legscale_fb=1.15, legthin=0.62),
        "camel": dict(front=(364, 548), back=(140, 548), vis=260, legscale=1.1), "lion": dict(front=(565, 540), back=(215, 540), vis=170)}
BIRD = {"pip": dict(att=(320, 290), wpiv=(40, 380), vis=74), "penny": dict(att=(300, 320), wpiv=(50, 280), vis=68),
        "dove": dict(att=(320, 290), wpiv=(40, 380), vis=80), "raven": dict(att=(320, 290), wpiv=(40, 380), vis=85)}
def scl(img, f): return img if f == 1 else img.resize((max(1, int(img.width * f)), max(1, int(img.height * f))), Image.LANCZOS)
def thin(img, f): return img if not f else img.resize((max(4, int(img.width * f)), img.height), Image.LANCZOS)
def quad_pieces(path, cfg, fb=False):
    ps = kpieces(path); body = ps[0]["img"]; legs = sorted(ps[1:3], key=lambda q: q["box"][1])
    f = cfg.get("legscale_fb", cfg.get("legscale", 1)) if fb else cfg.get("legscale", 1)
    F, K = (thin(scl(l["img"], f), cfg.get("legthin")) for l in legs)
    return body, F, K
def leg_limb(img, dark=False):
    h = img.height; im = shade(img, 0.72) if dark else img
    return Limb(im, int(0.05 * h), int(0.48 * h), int(0.84 * h), blend=(int(0.06 * h), int(0.05 * h)), cap=0.5, cell=6)

class Quad:
    def __init__(self, name, D=0.42, beta=0.68, lift=0.12, Dv=0.30):
        c = QUAD[name]; self.name = name; self.c = c; src = c.get("src", name)
        B, F, K = quad_pieces(RAW + src + ".jpg", c); self.B = B; bw, bh = B.size
        self.fa = (c["front"][0] + 4, c["front"][1] + 4); self.ba = (c["back"][0] + 4, c["back"][1] + 4)
        self.legs = {"F": leg_limb(F), "K": leg_limb(K), "Fd": leg_limb(F, True), "Kd": leg_limb(K, True)}
        self.L = {k: self.legs[k].l1 + self.legs[k].l2 for k in "FK"}; self.ah = {k: self.legs[k].img.height - self.legs[k].j[2] for k in "FK"}
        Lm = min(self.L.values()); self.D = D * Lm; self.beta = beta; self.lift = lift * Lm; self.Dv = Dv
        self.Bm = Mesh(B, 9); X, Y = self.Bm.V[:, 0], self.Bm.V[:, 1]
        wf = smooth(self.ba[0], self.fa[0], X)
        a = np.asarray(B.getchannel("A")) > 60; ys = np.nonzero(a.any(1))[0]; self.top = ys.min()
        neck = (self.fa[0] + 0.04 * bw, self.top + 0.45 * (self.fa[1] - self.top)); self.neck = neck
        wh = smooth(self.fa[0] - 0.04 * bw, self.fa[0] + 0.12 * bw, X) * (1 - smooth(neck[1], self.fa[1] - 0.05 * bh, Y))
        col = a[:, :int(self.ba[0])].any(0); x_rear = np.nonzero(a[int(self.top + 0.3 * (self.ba[1] - self.top))])[0].min()
        self.troot = (x_rear + 0.06 * bw, self.top + 0.32 * (self.ba[1] - self.top))
        wt = smooth(self.troot[0] + 0.03 * bw, self.troot[0] - 0.06 * bw, X) * (1 - wh)
        base = np.clip(1 - wh - wt, 0, 1)
        self.Bm.Wt = {"rear": base * (1 - wf), "front": base * wf, "head": wh, "tail": wt}
        self.Wc = int(bw * 1.55 + 2 * self.D); self.Hc = int(bh + max(F.height, K.height) + 120)
        self.ox = (self.Wc - bw) / 2; self.G = self.Hc - 30
        self.rest = {k: self.G - self.ah[k] - 0.975 * self.L[k] for k in "FK"}
        # place the body so each attach point sits at its leg's rest height (front/hind legs of different length)
        self.oyF = self.rest["F"] - self.fa[1]; self.oyK = self.rest["K"] - self.ba[1]
    def foot(self, u, k):
        u %= 1; D = self.D; b = self.beta
        if u < b: t = u / b; return D / 2 - D * t, 0.0, 0.0, True
        v = (u - b) / (1 - b); e = v * v * (3 - 2 * v)
        fold = (42 if k == "F" else 26) * math.sin(math.pi * v)
        return -D / 2 + D * e, self.lift * math.sin(math.pi * v) ** 0.9, fold, False
    OFF = {"K": 0.0, "F": 0.25, "Kd": 0.5, "Fd": 0.75}      # lateral-sequence four-beat walk: LH, LF, RH, RF
    def heights(self, N):
        """per frame: rear and front body heights so every leg reaches its hoof (never overstretched), smoothed"""
        hr = np.zeros(N); hf = np.zeros(N)
        for i in range(N):
            u = i / N; need = {"K": 0.0, "F": 0.0}
            for lg, off in self.OFF.items():
                k = lg[0]; x, lift, _, _ = self.foot(u + off, k); L = 0.99 * self.L[k]
                hy = (self.G - self.ah[k] - lift) - math.sqrt(max(L * L - x * x, 1))
                need[k] = max(need[k], hy - self.rest[k])
            hr[i], hf[i] = need["K"], need["F"]
        return circ_smooth(hr, 0.04), circ_smooth(hf, 0.04)
    def side_frame(self, u, hr=0.0, hf=0.0, idle=False, breath=0.0):
        cv = np.zeros((self.Hc, self.Wc, 4), np.float32); ox = self.ox; bw, bh = self.B.size
        ba, fa = self.ba, self.fa
        Pr = (ox + ba[0], self.oyK + ba[1] + hr); Pf = (ox + fa[0], self.oyF + fa[1] + hf)
        pitch = math.degrees(math.atan2(Pf[1] - Pr[1] - (self.oyF - self.oyK + fa[1] - ba[1]), fa[0] - ba[0]))
        br = 1 + 0.012 * breath
        rear = M(Pr[0], Pr[1], pitch, ox=ba[0], oy=ba[1]); front = M(Pf[0], Pf[1], pitch, 1.0, br, ox=fa[0], oy=fa[1])
        nod = 0 if idle else 2.2 * math.sin(TAU * 2 * u - 1.0)
        nP = (front @ np.array([*self.neck, 1]))[:2]
        head = M(nP[0], nP[1] + (0 if idle else 0.012 * bh * math.sin(TAU * 2 * u - 1.4)) - 1.0 * breath, pitch + nod - 0.8 * breath, ox=self.neck[0], oy=self.neck[1])
        tP = (rear @ np.array([*self.troot, 1]))[:2]
        tail = M(tP[0], tP[1], pitch + (5 * math.sin(TAU * u + 0.6) if not idle else 3 * breath), ox=self.troot[0], oy=self.troot[1])
        Pb = skin(self.Bm, {"rear": rear, "front": front, "head": head, "tail": tail})
        def leg(lg, far):
            k = lg[0]; limb = self.legs[lg]
            att = ba if k == "K" else fa; mat = rear if k == "K" else front
            H = (mat @ np.array([att[0] - (0.03 * bw if far else 0), att[1] - (0.01 * bh if far else 0), 1]))[:2]
            if idle: x, lift, fold = (0.02 if k == "F" else -0.02) * self.L[k] * (1 if far else -1), 0.0, 0.0
            else: x, lift, fold, _ = self.foot(u + self.OFF[lg], k)
            A = (ox + att[0] + x - (0.03 * bw if far else 0), self.G - self.ah[k] - lift)
            th, Kp, sh = ik(H, A, limb.l1, limb.l2, forward=1.0 if k == "F" else -1.0)
            P, _ = limb.pose(tuple(H), th, sh, 90 + (fold if k == "F" else -fold), pitch, P1=Kp, P2=A)
            draw(cv, limb.m, P)
            return A
        feet = [leg("Kd", True), leg("Fd", True)]
        draw(cv, self.Bm, Pb)
        feet += [leg("K", False), leg("F", False)]
        return to_image(cv)
    # ---- front / back: near pair under the chest (front) or rump (back), far pair behind, both step a quarter apart
    def fb(self, view):
        if hasattr(self, "_fb_" + view): return getattr(self, "_fb_" + view)
        B, F, K = quad_pieces(RAW + self.name + f"_{view}.jpg", self.c, fb=True)
        near, far = (F, K) if view == "front" else (K, F)
        d = dict(B=B, near=(leg_limb(near), leg_limb(ImageOps.mirror(near))), far=(leg_limb(scl(far, 0.86), True), leg_limb(ImageOps.mirror(scl(far, 0.86)), True)))
        bm = Mesh(B, 9); bm.Wt = {"body": np.ones(len(bm.V))}; d["Bm"] = bm
        a = np.asarray(B.getchannel("A")) > 60; d["bot"] = np.nonzero(a.any(1))[0].max()
        setattr(self, "_fb_" + view, d); return d
    def fb_frame(self, view, u, idle=False, breath=0.0):
        d = self.fb(view); B = d["B"]; bw, bh = B.size
        Wc = int(bw * 1.5); Hc = int(bh + d["near"][0].img.height + 140); cv = np.zeros((Hc, Wc, 4), np.float32)
        G = Hc - 30; ox = (Wc - bw) / 2; toward = 1 if view == "front" else -1
        nl = d["near"][0]; L = nl.l1 + nl.l2; ah = nl.img.height - nl.j[2]; Dv = self.Dv * L; b = self.beta; lift = 0.8 * self.lift
        oy = G - ah - 0.975 * L - (d["bot"] - 0.10 * bh)
        def foot(uu):
            uu %= 1
            if uu < b: k = uu / b; return toward * (Dv / 2 - Dv * k), 0.0, True
            v = (uu - b) / (1 - b); e = 0.5 - 0.5 * math.cos(math.pi * v); return toward * (-Dv / 2 + Dv * e), lift * math.sin(math.pi * v), False
        bob = 0 if idle else -0.012 * bh * (0.5 - 0.5 * math.cos(TAU * 2 * u)); roll = 0 if idle else 1.2 * math.sin(TAU * u)
        root = M(ox + bw / 2, oy + bh * 0.9 + bob - 0.8 * breath, roll, 1 + 0.004 * breath, 1 + 0.01 * breath, bw / 2, bh * 0.9)
        def leg(limb, side, xo, yo, off, scale):
            H = (root @ np.array([bw / 2 + side * xo, yo, 1]))[:2]
            dy, lf, st = (0.0, 0.0, True) if idle else foot(u + off)
            dy *= scale; lf *= scale
            Ay = G - ah * scale + dy - lf - (0 if scale == 1 else 0.10 * bh)
            Ls = Ay - H[1]; bend = lf / max(lift, 1e-3)
            s1 = 1 + 0.05 * bend * toward; s2 = (Ls - limb.l1 * s1) / limb.l2
            near_s = 1 + 0.05 * toward * (dy / max(Dv, 1)) * 2
            P, _ = limb.pose(tuple(H), 90, 90, 90, roll, sx=(near_s, near_s, near_s), sy=(s1, s2, near_s * (1 - 0.15 * bend)))
            draw(cv, limb.m, P)
        nx, fx = 0.17 * bw, 0.22 * bw; ny, fy = d["bot"] - 0.10 * bh, d["bot"] - 0.20 * bh
        # four-beat: near L 0, far L .25, near R .5, far R .75
        if view == "back": draw(cv, d["Bm"], skin(d["Bm"], {"body": root}))
        leg(d["far"][0], -1, fx, fy, 0.25, 0.86); leg(d["far"][1], 1, fx, fy, 0.75, 0.86)
        if view == "front": draw(cv, d["Bm"], skin(d["Bm"], {"body": root}))
        leg(d["near"][0], -1, nx, ny, 0.0, 1.0); leg(d["near"][1], 1, nx, ny, 0.5, 1.0)
        if view == "back": pass
        return to_image(cv), G, L
class Bird:
    def __init__(self, name, D=0.30, hop=0.16):
        c = BIRD[name]; self.c = c; self.name = name
        ps = kpieces(RAW + name + ".jpg"); self.B = ps[0]["img"]; self.Wg = ps[1]["img"]; bw, bh = self.B.size
        self.att = (c["att"][0] + 4, c["att"][1] + 4); self.wp = (c["wpiv"][0] + 4, c["wpiv"][1] + 4)
        self.D = D * bh; self.hop = hop * bh
        self.Bm = Mesh(self.B, 9); X, Y = self.Bm.V[:, 0], self.Bm.V[:, 1]
        a = np.asarray(self.B.getchannel("A")) > 60; xs = np.nonzero(a.any(0))[0]; ys = np.nonzero(a.any(1))[0]
        self.bot = ys.max(); hx = xs.min() + 0.72 * (xs.max() - xs.min()); hy = ys.min() + 0.38 * (ys.max() - ys.min())
        self.neck = (hx, hy); wh = smooth(hx - 0.1 * bw, hx + 0.02 * bw, X) * (1 - smooth(hy, hy + 0.15 * bh, Y))
        tail = smooth(xs.min() + 0.25 * bw, xs.min() + 0.08 * bw, X); self.troot = (xs.min() + 0.25 * bw, ys.min() + 0.6 * (ys.max() - ys.min()))
        self.Bm.Wt = {"body": np.clip(1 - wh - tail, 0, 1), "head": wh, "tail": tail * (1 - wh)}
        self.Wm = Mesh(self.Wg, 9); self.Wm.Wt = {"w": np.ones(len(self.Wm.V))}
        self.Wmd = Mesh(shade(self.Wg, 0.75), 9); self.Wmd.Wt = {"w": np.ones(len(self.Wmd.V))}
        self.Wc = int(bw + self.Wg.width * 1.6 + 2 * self.D); self.Hc = int(bh + self.Wg.height * 1.2 + self.hop + 60)
        self.ox = (self.Wc - bw) / 2; self.G = self.Hc - 20; self.oy = self.G - self.bot
    def pose(self, u, mode):
        """mode hop: (dx, dy, wing angle or None); fly: flap loop; idle: still"""
        if mode == "hop":
            u %= 1
            if u < 0.5: k = u / 0.5; return self.D / 2 - self.D * k, 0.0, None, 0.0
            v = (u - 0.5) / 0.5; e = v * v * (3 - 2 * v)
            return -self.D / 2 + self.D * e, -self.hop * math.sin(math.pi * v), -30 + 70 * math.cos(TAU * v), v
        if mode == "fly": return 0.0, -0.05 * self.B.height * math.sin(TAU * u), -22 + 48 * math.cos(TAU * u), 1.0
        return 0.0, 0.0, None, 0.0
    def side_frame(self, u, mode="hop", breath=0.0):
        cv = np.zeros((self.Hc, self.Wc, 4), np.float32); dx, dy, ang, v = self.pose(u, mode)
        tx, ty = self.ox + dx, self.oy + dy
        tilt = (-6 * math.sin(math.pi * v) if mode == "hop" and v else 0)
        body = M(tx + self.B.width / 2, ty + self.bot, tilt, 1, 1 + 0.01 * breath, self.B.width / 2, self.bot)
        hP = (body @ np.array([*self.neck, 1]))[:2]
        head = M(hP[0], hP[1] - 1.2 * breath, tilt + (4 * math.sin(TAU * u) if mode == "idle" else 0), ox=self.neck[0], oy=self.neck[1])
        tP = (body @ np.array([*self.troot, 1]))[:2]
        tail = M(tP[0], tP[1], tilt + (8 * math.sin(math.pi * v) if v else 0), ox=self.troot[0], oy=self.troot[1])
        A = (body @ np.array([*self.att, 1]))[:2]
        if ang is not None: draw(cv, self.Wmd, skin(self.Wmd, {"w": M(A[0] - 18, A[1] - 6, ang + 12, ox=self.wp[0], oy=self.wp[1])}))
        draw(cv, self.Bm, skin(self.Bm, {"body": body, "head": head, "tail": tail}))
        if ang is not None: draw(cv, self.Wm, skin(self.Wm, {"w": M(A[0], A[1], ang, ox=self.wp[0], oy=self.wp[1])}))
        return to_image(cv)
    def fb(self, view):
        if hasattr(self, "_fb_" + view): return getattr(self, "_fb_" + view)
        ps = kpieces(RAW + self.name + f"_{view}.jpg"); B = ps[0]["img"]; Wg = ps[1]["img"] if len(ps) > 1 else self.Wg
        d = dict(B=B, Bm=Mesh(B, 9), W=Mesh(Wg, 9), Wmir=Mesh(ImageOps.mirror(Wg), 9), wg=Wg)
        d["Bm"].Wt = {"b": np.ones(len(d["Bm"].V))}; d["W"].Wt = {"w": np.ones(len(d["W"].V))}; d["Wmir"].Wt = {"w": np.ones(len(d["Wmir"].V))}
        a = np.asarray(B.getchannel("A")) > 60; d["bot"] = np.nonzero(a.any(1))[0].max(); setattr(self, "_fb_" + view, d); return d
    def fb_frame(self, view, u, mode="hop", breath=0.0):
        d = self.fb(view); B = d["B"]; bw, bh = B.size; wg = d["wg"]
        Wc = int(bw + wg.width * 1.8); Hc = int(bh + wg.height * 1.0 + self.hop + 2 * self.D * 0.6 + 60); cv = np.zeros((Hc, Wc, 4), np.float32)
        G = Hc - 20 - self.D * 0.6; ox = (Wc - bw) / 2; toward = 1 if view == "front" else -1
        dx, dy, ang, v = self.pose(u, mode); Dv = 0.6
        vy = toward * dx * Dv                                         # the hop goes toward / away from the camera
        body = M(ox + bw / 2, G + vy + dy, 0, 1, 1 + 0.01 * breath, bw / 2, d["bot"])
        if view == "back": draw(cv, d["Bm"], skin(d["Bm"], {"b": body}))
        if ang is not None:
            a2 = 5 + 0.7 * (ang + 22); wy = d["bot"] * 0.45
            P = (body @ np.array([bw * 0.2, wy, 1]))[:2]; draw(cv, d["Wmir"], skin(d["Wmir"], {"w": M(P[0], P[1], -a2, ox=wg.width - 10, oy=wg.height * 0.72)}))
            P = (body @ np.array([bw * 0.8, wy, 1]))[:2]; draw(cv, d["W"], skin(d["W"], {"w": M(P[0], P[1], a2, ox=10, oy=wg.height * 0.72)}))
        if view == "front": draw(cv, d["Bm"], skin(d["Bm"], {"b": body}))
        return to_image(cv), G
def pack(name, rows, ground, vis_px, refrow, meta, q=80):
    """rows: view -> (frames, ground y in frame px, centre x). One scale for all views: the side idle frame is vis_px tall."""
    bbox = lambda im: im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    ib = bbox(rows["side"][0][refrow]); hvis = ib[3] - ib[1]; s = vis_px / hvis
    up = max(g - min(bbox(im)[1] for im in fr) for fr, g, cx in rows.values()) + 6
    down = max(max(max(bbox(im)[3] for im in fr) - g, 0) for fr, g, cx in rows.values()) + 6
    ch = int(round((up + down) * s)); meta.update(h=ch, ax=0.5, ay=round(up / (up + down), 4), vis=round(hvis / (up + down), 4), views={})
    dec = 0
    for v, (fr, g, cx) in rows.items():
        x0 = min(min(bbox(im)[0] for im in fr), 2 * cx - max(bbox(im)[2] for im in fr)) - 6; x1 = 2 * cx - x0
        cw = int(round((x1 - x0) * s)); n = len(fr); sheet = Image.new("RGBA", (cw * n, ch), (0, 0, 0, 0))
        for ci, im in enumerate(fr): sheet.alpha_composite(im.crop((int(x0), int(g - up), int(x1), int(g + down))).resize((cw, ch), Image.LANCZOS), (ci * cw, 0))
        f = f"{name}-{v}.webp"; sheet.save(OUT + f, "WEBP", quality=q, method=6, alpha_quality=88)
        meta["views"][v] = dict(file="v10/" + f, cols=n, w=cw); dec += cw * n * ch * 4
    meta.update(decodedMB=round(dec / 2**20, 2), fileKB=round(sum(os.path.getsize(OUT + meta["views"][v]["file"][4:]) for v in rows) / 1024))
    return s, up + down
def bake_quad(name, walk=16, idle=6, vis_px=190):
    r = Quad(name); hr, hf = r.heights(walk); rows = {}
    side = [r.side_frame(i / walk, hr[i], hf[i]) for i in range(walk)] + [r.side_frame(0, idle=True, breath=math.sin(TAU * j / idle)) for j in range(idle)]
    rows["side"] = (side, r.G, r.Wc / 2)
    fbL = None
    for v in ("front", "back"):
        fr = []
        for i in range(walk): im, G, L = r.fb_frame(v, i / walk); fr.append(im)
        for j in range(idle): im, G, L = r.fb_frame(v, 0, idle=True, breath=math.sin(TAU * j / idle)); fr.append(im)
        rows[v] = (fr, G, fr[0].width / 2); fbL = fbL or L; Gfb = G
    meta = dict(kind="quad", walkN=walk, idleN=idle, visH=QUAD[name]["vis"], beta=r.beta)
    s, Hs = pack(name, rows, r.G, vis_px, walk, meta)
    meta.update(stride=round((r.D / r.beta) / Hs, 4), strideV=round(r.Dv * fbL / r.beta / Hs, 4))
    return meta
def bake_bird(name, walk=12, idle=6, fly=8, vis_px=120):
    r = Bird(name); rows = {}
    side = [r.side_frame(i / walk, "hop") for i in range(walk)] + [r.side_frame(j / idle, "idle", math.sin(TAU * j / idle)) for j in range(idle)] + [r.side_frame(i / fly, "fly") for i in range(fly)]
    rows["side"] = (side, r.G, r.Wc / 2)
    for v in ("front", "back"):
        fr = []
        for i in range(walk): im, G = r.fb_frame(v, i / walk, "hop"); fr.append(im)
        for j in range(idle): im, G = r.fb_frame(v, j / idle, "idle", math.sin(TAU * j / idle)); fr.append(im)
        for i in range(fly): im, G = r.fb_frame(v, i / fly, "fly"); fr.append(im)
        rows[v] = (fr, G, fr[0].width / 2)
    meta = dict(kind="bird", walkN=walk, idleN=idle, flyN=fly, visH=BIRD[name]["vis"], hop=True)
    s, Hs = pack(name, rows, r.G, vis_px, walk, meta)
    meta.update(stride=round(2 * r.D / Hs, 4), strideV=round(2 * r.D * 0.6 / Hs, 4), hopH=round(r.hop / Hs, 4))
    return meta
if __name__ == "__main__":
    from rig11 import save_meta
    for n in sys.argv[1:]:
        meta = bake_quad(n) if n in QUAD else bake_bird(n)
        print(n, {k: meta[k] for k in meta if k != "views"}, {v: (meta["views"][v]["w"], meta["views"][v]["cols"]) for v in meta["views"]}, flush=True)
        save_meta({n: meta})
