# v10 proto bone rig: skinned meshes + two-bone IK legs with planted feet, bending elbows, torso bob, head bounce,
# breathing idle, 3/4 turn rows, and Noah's wave. Free/open-source only (numpy, scipy, Pillow).
# Sheet: rows = side, front, back, 3/4 front, 3/4 back; cols = WALK walk frames + IDLE breathing frames (+ WAVE for Noah).
import sys, math, json, numpy as np
sys.path.insert(0, "/workspace/bible-voyage/art/bones"); sys.path.insert(0, "/workspace/bible-voyage/art/tools")
from PIL import Image, ImageEnhance, ImageOps
from mesh import Mesh, skin, draw, to_image, M, smooth
from grid import save_pieces
WALK, IDLE, WAVE = 24, 8, 10
TAU = 2 * math.pi

def shade(img, f):
    rgb = ImageEnhance.Brightness(img.convert("RGB")).enhance(f).convert("RGBA"); rgb.putalpha(img.getchannel("A")); return rgb
def col_center(img, y0, y1):
    a = np.asarray(img.getchannel("A"))[int(y0):int(y1)].astype(float); xs = np.arange(a.shape[1])
    return float((a * xs).sum() / max(a.sum(), 1))
def ik(H, A, l1, l2, forward=1.0):
    """two-bone IK in screen coords (y down). Knee bends toward +x*forward. Returns (thigh dir deg, knee point, shin dir deg)."""
    dx, dy = A[0] - H[0], A[1] - H[1]; d = math.hypot(dx, dy)
    d = min(max(d, abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3)
    base = math.degrees(math.atan2(dy, dx))
    c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d); off = math.degrees(math.acos(max(-1, min(1, c))))
    th = base - off * forward
    K = (H[0] + l1 * math.cos(math.radians(th)), H[1] + l1 * math.sin(math.radians(th)))
    sh = math.degrees(math.atan2(A[1] - K[1], A[0] - K[0]))
    return th, K, sh
def circ_smooth(v, sigma):
    n = len(v); k = np.arange(-n // 2, n // 2); g = np.exp(-0.5 * (k / (sigma * n)) ** 2); g /= g.sum()
    return np.real(np.fft.ifft(np.fft.fft(v) * np.fft.fft(np.fft.ifftshift(g))))

class Limb:
    """a vertical limb piece (top = proximal). joints: y of the proximal pivot, middle joint, end joint, all in piece px."""
    def __init__(self, img, j0, j1, j2, blend=(14, 12), cap=0.0, cell=7):
        self.img = img; self.m = Mesh(img, cell); y = self.m.V[:, 1]
        self.cx = col_center(img, j0, j0 + 30)
        self.j = (j0, j1, j2); r1, r2 = blend
        s1 = smooth(j1 - r1, j1 + r1, y); s2 = smooth(j2 - r2, j2 + r2, y)
        w_par = cap * (1 - smooth(j0 - 6, j0 + 26, y))          # the top cap stays with the body: shoulders/hips overlap, never open
        self.m.Wt = {"a": (1 - s1) * (1 - w_par), "b": s1 * (1 - s2), "c": s1 * s2, "par": w_par}
        self.l1 = j1 - j0; self.l2 = j2 - j1
    def pose(self, P0, a1, a2, a3, par, sx=(1, 1, 1), sy=(1, 1, 1), P1=None, P2=None):
        """P0: proximal pivot in canvas; a1..a3: bone directions (deg, 90 = straight down); par: parent rotation (deg):
        the cap above the pivot keeps the body's angle, so the joint stretches like cloth instead of opening."""
        j0, j1, j2 = self.j; cx = self.cx
        if P1 is None: P1 = (P0[0] + self.l1 * sy[0] * math.cos(math.radians(a1)), P0[1] + self.l1 * sy[0] * math.sin(math.radians(a1)))
        if P2 is None: P2 = (P1[0] + self.l2 * sy[1] * math.cos(math.radians(a2)), P1[1] + self.l2 * sy[1] * math.sin(math.radians(a2)))
        mats = {"a": M(P0[0], P0[1], a1 - 90, sx[0], sy[0], cx, j0, 90), "b": M(P1[0], P1[1], a2 - 90, sx[1], sy[1], cx, j1, 90),
                "c": M(P2[0], P2[1], a3 - 90, sx[2], sy[2], cx, j2, 90), "par": M(P0[0], P0[1], par, ox=cx, oy=j0)}
        return skin(self.m, mats), (P0, P1, P2)

class Torso:
    def __init__(self, img, neck, waist, hair=None, robe=None, cell=8):
        self.img = img; self.m = Mesh(img, cell); y = self.m.V[:, 1]; self.neck = neck; self.waist = waist
        wh = smooth(neck + 18, neck - 18, y); wp = smooth(waist - 30, waist + 30, y)
        self.m.Wt = {"head": wh, "pelvis": wp * (1 - wh), "chest": (1 - wh) * (1 - wp)}
        self.hairW = hair(self.m) if hair else np.zeros(len(y))
        a = np.asarray(img.getchannel("A")) > 60
        rows = [np.nonzero(r)[0] for r in a]
        self.rowx = np.array([(r.min(), r.max()) if len(r) else (0, 0) for r in rows], float)
        self.robe = robe          # (top y, hem y) of a long robe that flares with the legs
    def u_of(self, V):
        yi = np.clip(V[:, 1].astype(int), 0, len(self.rowx) - 1); lo, hi = self.rowx[yi, 0], self.rowx[yi, 1]
        return np.clip((V[:, 0] - lo) / np.maximum(hi - lo, 1), 0, 1)

def hair_side(m):
    V = m.V; W = V[:, 0].max(); H = V[:, 1].max()
    return smooth(0.55 * W, 0.2 * W, V[:, 0]) * smooth(0.42 * H, 0.28 * H, V[:, 1])
def hair_fb(m):
    V = m.V; W = V[:, 0].max(); H = V[:, 1].max(); cx = W / 2
    return smooth(0.18 * W, 0.34 * W, np.abs(V[:, 0] - cx)) * smooth(0.36 * H, 0.22 * H, V[:, 1])

# ---------------- characters ----------------
CHARS = {
 "caleb": dict(
   side=dict(neck=218, waist=470, sh=(52, 300), hip=(98, 505), arm=(40, 186, 302), leg=(14, 172, 318), heel=-22, toe=78, sole=384),
   front=dict(neck=232, waist=500, sh=((32, 290), (208, 290)), hipy=532, legx=46, arm=(36, 186, 300), leg=(12, 170, 318), sole=382, footsq=0.55),
   back=dict(neck=232, waist=500, sh=((34, 290), (207, 290)), hipy=535, legx=44, arm=(36, 186, 300), leg=(12, 170, 320), sole=388, footsq=0.6),
   D=0.78, beta=0.57, lift=0.13, arm=30, elbow=(14, 26), lean=3.0, vis=221, Dv=0.42),
 "noah": dict(
   side=dict(neck=250, waist=430, sh=(118, 268), hip=(132, 560), arm=(36, 232, 330), leg=(10, 175, 318), heel=-28, toe=95, sole=377,
             robe=(420, 805), hem=805),
   front=dict(neck=262, waist=440, sh=((52, 262), (279, 262)), hipy=500, legx=44, arm=(36, 236, 330), leg=(10, 190, 342), sole=406, footsq=1.0,
              robe=(430, 810), hem=805),
   back=dict(neck=262, waist=440, sh=((44, 262), (250, 262)), hipy=490, legx=40, arm=(36, 236, 330), leg=(10, 190, 342), sole=407, footsq=1.0,
             robe=(430, 800), hem=795),
   D=0.5, beta=0.62, lift=0.07, arm=14, elbow=(10, 16), lean=2.0, vis=265, Dv=0.32, wave=True),
}

class Rig:
    def __init__(self, name):
        self.name = name; self.cfg = CHARS[name]; P = save_pieces(name); self.P = P; c = self.cfg
        s = c["side"]
        self.side = dict(T=Torso(P["side"]["body"], s["neck"], s["waist"], hair_side),
                         arm=Limb(P["side"]["arm"], *s["arm"], blend=(16, 10), cap=0.55),
                         armD=Limb(shade(P["side"]["arm"], 0.72), *s["arm"], blend=(16, 10), cap=0.55),
                         leg=Limb(P["side"]["leg"], *s["leg"], blend=(16, 12), cap=0.5),
                         legD=Limb(shade(P["side"]["leg"], 0.74), *s["leg"], blend=(16, 12), cap=0.5))
        self.fb = {}
        for v in ("front", "back"):
            f = c[v]; L = P[v]["leg"]; A = P[v]["arm"]
            self.fb[v] = dict(T=Torso(P[v]["body"], f["neck"], f["waist"], hair_fb),
                              armL=Limb(A, *f["arm"], blend=(16, 10), cap=0.4), armR=Limb(ImageOps.mirror(A), *f["arm"], blend=(16, 10), cap=0.4),
                              legL=Limb(ImageOps.mirror(L) if f["footsq"] < 1 else L, *f["leg"], blend=(16, 12), cap=0.4),
                              legR=Limb(L, *f["leg"], blend=(16, 12), cap=0.4))
        T = self.side["T"].img; legL = s["leg"][2] - s["leg"][0]
        self.Lleg = self.side["leg"].l1 + self.side["leg"].l2
        # canvas: wide enough for a full stride and a raised arm; ground line fixed for every view
        self.Wc = int(max(T.width, P["front"]["body"].width) * 2.3); self.Hc = int(max(P["front"]["body"].height, T.height) + legL + 200)
        self.ground = self.Hc - 40; self.cx = self.Wc / 2

    # ---------- side ----------
    def gait_side(self):
        """per frame: ankle targets and foot angles for both feet, hip height (bob). Feet are pinned while in stance."""
        c = self.cfg; s = c["side"]; leg = self.side["leg"]; L = self.Lleg
        D = c["D"] * L; beta = c["beta"]; lift = c["lift"] * L
        ah = s["sole"] - s["leg"][2]          # ankle height above the sole
        heel, toe = s["heel"], s["toe"]
        N = WALK; out = []
        def foot(u):
            """foot state at cycle position u (0 = heel strike). returns ankle (x rel hip, y rel ground), angle."""
            if u < beta:
                k = u / beta; x0 = D / 2 - D * k            # the ground under the foot moves back at body speed
                if k < 0.1:                                    # heel strike: roll down onto the heel
                    t = k / 0.1; ang = -12 * (1 - t) ** 2
                    piv = (x0 + heel, 0.0); rel = (-heel, -ah)
                elif k > 0.7:                                  # heel off: roll over the toe
                    t = (k - 0.7) / 0.3; ang = 34 * t ** 1.6
                    piv = (x0 + toe, 0.0); rel = (-toe, -ah)
                else: ang = 0; piv = (x0, 0.0); rel = (0, -ah)
                r = math.radians(ang); cx_, sx_ = math.cos(r), math.sin(r)
                return (piv[0] + rel[0] * cx_ - rel[1] * sx_, piv[1] + rel[0] * sx_ + rel[1] * cx_), ang, True
            return None, None, False
        a_end, g_end, _ = foot(beta - 1e-6); a_st, g_st, _ = foot(0.0)
        def state(u):
            u %= 1
            if u < beta: return foot(u)
            v = (u - beta) / (1 - beta); e = 0.5 - 0.5 * math.cos(math.pi * v)
            x = a_end[0] + (a_st[0] - a_end[0]) * e
            y = a_end[1] + (a_st[1] - a_end[1]) * e - lift * math.sin(math.pi * v) ** 0.9 * (1 + 0.25 * math.sin(math.pi * v * 2 - 1))
            ang = g_end * (1 - smooth(0, 0.45, v)) + 14 * math.sin(math.pi * min(1, v * 1.15)) * 0.0 + g_st * smooth(0.6, 1, v)
            return (x, y), ang, False
        rest_hip = -(ah + 0.965 * L)
        hy = np.zeros(N); feet = []
        for i in range(N):
            u = i / N; f0 = state(u); f1 = state(u + 0.5); feet.append((f0, f1))
            need = rest_hip
            for (A, ang, st) in (f0, f1):
                dx = A[0]; Lm = 0.992 * L; need = max(need, A[1] - math.sqrt(max(Lm * Lm - dx * dx, 1)))
            hy[i] = need
        hy = circ_smooth(hy, 0.035)
        for i in range(N):       # never stretch past reach after smoothing
            for (A, ang, st) in feet[i]: hy[i] = max(hy[i], A[1] - math.sqrt(max((0.995 * L) ** 2 - A[0] ** 2, 1)))
        return feet, hy, rest_hip, C_cycle(D, beta)

    def side_frame(self, ph=0.0, idle=False, breath=0.0, f_state=None, hip_y=None, wave=None):
        c = self.cfg; s = c["side"]; S = self.side; T = S["T"]
        cv = np.zeros((self.Hc, self.Wc, 4), np.float32)
        gx = self.cx; G = self.ground
        L = self.Lleg; ah = s["sole"] - s["leg"][2]
        if idle: hip = (gx, G - ah - 0.965 * L); feet = (((0.06 * L, -ah), 0, True), ((-0.05 * L, -ah), 0, True))
        else: hip = (gx, G + hip_y); feet = f_state
        bob = hip[1] - (G - ah - 0.965 * L)
        # torso: pelvis rides the hip, chest leans and counter-swings, head bounces a beat late, chest breathes
        lean = 0 if idle else c["lean"]
        sw = 0 if idle else math.sin(TAU * ph)
        hipT = s["hip"]
        root = M(hip[0], hip[1], 0, ox=hipT[0], oy=hipT[1])
        br = 1 + 0.014 * breath
        chest = M(hip[0], hip[1] - (hipT[1] - T.waist), lean + 0.8 * sw, 1 + 0.004 * breath, br, hipT[0], T.waist)
        hb = 0 if idle else 0.3 * (bob_at(self._bob, ph - 0.07) - bob_at(self._bob, ph))
        nod = 0 if idle else -1.2 * math.sin(TAU * 2 * ph - 0.9)
        neckP = (chest @ np.array([hipT[0] + 4, T.neck, 1]))[:2]
        head = M(neckP[0], neckP[1] + hb - 1.2 * breath, lean * 0.4 + nod, ox=hipT[0] + 4, oy=T.neck)
        hairdx = (-0.035 * T.img.width * (0.6 + 0.4 * math.sin(TAU * 2 * ph - 1.0))) if not idle else -0.01 * T.img.width * breath
        extra = np.zeros_like(T.m.V); extra[:, 0] = T.hairW * hairdx
        Pt = skin(T.m, {"pelvis": root, "chest": chest, "head": head})
        Pt = Pt + extra
        legs = []
        for k, (A, ang, st) in enumerate(feet):
            Ac = (hip[0] + A[0], G + A[1])
            H = (hip[0], hip[1])
            th, K, sh = ik(H, Ac, S["leg"].l1, S["leg"].l2, forward=1.0)
            legs.append((th, K, sh, Ac, ang))
        if s.get("robe"):        # a long robe flares with the legs: the front of the hem follows the leading knee, the back the trailing
            r0, r1 = s["robe"]; V = T.m.V; wy = smooth(r0, r1, V[:, 1]) ** 1.3; u = T.u_of(V)
            fx = [lg[3][0] - hip[0] for lg in legs]
            front = max(fx); back = min(fx)
            dx = wy * (smooth(0.35, 1.0, u) * max(0, front) * 0.42 + (1 - smooth(0.0, 0.65, u)) * min(0, back) * 0.32)
            dx += wy * (-0.018 * T.img.width * math.sin(TAU * ph - 1.3)) * (0 if idle else 1)
            lifty = [-(G - ah - lg[3][1]) for lg in legs]
            Pt[:, 0] += dx; Pt[:, 1] += wy * smooth(0.5, 1.0, u) * min(0, min(lifty)) * 0.25
        # arms swing opposite the legs, elbows bend more on the forward swing, forearm follows a beat late
        A_amp = 0 if idle else c["arm"]; e0, e1 = c["elbow"]
        shoulder = (chest @ np.array([s["sh"][0], s["sh"][1], 1]))[:2]
        def arm(limb, phase):
            f = math.cos(TAU * (phase - 0.03))
            a1 = 90 + A_amp * f + (lean if not idle else 0) + (1.5 * breath if idle else 0)
            el = e0 + e1 * max(0.0, -math.cos(TAU * (phase - 0.08))) if not idle else e0 * 0.6
            a2 = a1 - el; a3 = a2 - 4
            return limb.pose(tuple(shoulder), a1, a2, a3, lean * 0.5)[0]
        # draw: far arm, far leg, near leg, torso, near arm
        Pfa = arm(S["armD"], ph + 0.5 + 0.5)
        draw(cv, S["armD"].m, Pfa)
        for k, limb in ((1, S["legD"]), (0, S["leg"])):
            th, K, sh, Ac, ang = legs[k]
            P, _ = limb.pose((hip[0], hip[1]), th, sh, ang + 90, 0.0, P1=K, P2=Ac)
            draw(cv, limb.m, P)
        draw(cv, T.m, Pt)
        Pna = arm(S["arm"], ph + 0.5)
        draw(cv, S["arm"].m, Pna)
        return to_image(cv), [((legs[k][3][0]), legs[k][3][1], feet[k][2]) for k in range(2)]

    # ---------- front / back (and the 3/4 turn rows) ----------
    def fb_frame(self, view, ph=0.0, idle=False, breath=0.0, turn=0.0, wave=None):
        c = self.cfg; f = c[view]; R = self.fb[view]; T = R["T"]
        cv = np.zeros((self.Hc, self.Wc, 4), np.float32)
        G = self.ground; L = R["legR"].l1 + R["legR"].l2; ah = f["sole"] - f["leg"][2]
        toward = 1 if view == "front" else -1
        Dv = c["Dv"] * L; beta = c["beta"]; lift = c["lift"] * L * 0.8
        tw = T.img.width; cxT = tw / 2
        rest_leg = G - ah - (R["legR"].l1 + R["legR"].l2) - f["hipy"]   # torso offset so the rest sole sits on the ground
        def foot(u):
            u %= 1
            if u < beta: k = u / beta; return toward * (Dv / 2 - Dv * k), 0.0, True      # planted: pinned in the world, so in the frame it slides back against the walk (v10.1 fix: sign was flipped)
            v = (u - beta) / (1 - beta); e = 0.5 - 0.5 * math.cos(math.pi * v)
            y = toward * (-Dv / 2 + Dv * e)
            return y, lift * math.sin(math.pi * v), False
        feet = [foot(ph), foot(ph + 0.5)] if not idle else [(0, 0, True), (0, 0, True)]
        # body: lowest at double support, shifts over the stance foot, rolls a little
        bob = 0 if idle else 0.03 * L * (0.5 - 0.5 * math.cos(TAU * 2 * ph))
        bob = bob - (0.03 * L * 0.5 if not idle else 0)
        shift = 0 if idle else 0.02 * tw * math.sin(TAU * ph + 0.6)
        roll = 0 if idle else 1.4 * math.sin(TAU * ph + 0.6)
        ox = self.cx - cxT; oy = rest_leg + bob
        hipC = (cxT, f["hipy"])
        root = M(ox + cxT + shift, oy + f["hipy"], roll, ox=cxT, oy=f["hipy"])
        br = 1 + 0.014 * breath
        chest = root @ M(cxT, f["waist"], -0.4 * roll, 1 + 0.004 * breath, br, cxT, f["waist"])
        hb = 0 if idle else 0.25 * 0.03 * L * math.sin(TAU * 2 * ph - 1.2)
        neckP = (chest @ np.array([cxT, T.neck, 1]))[:2]
        tilt = (wave or {}).get("tilt", 0)
        head = M(neckP[0], neckP[1] + hb - 1.2 * breath, -0.5 * roll + tilt, ox=cxT, oy=T.neck)
        Pt = skin(T.m, {"pelvis": root, "chest": chest, "head": head})
        hx = (0.03 * tw * math.sin(TAU * ph - 0.9)) if not idle else 0.006 * tw * breath
        Pt[:, 0] += T.hairW * hx
        legs = []
        for side, k in ((-1, 0), (1, 1)):
            limb = R["legL"] if side < 0 else R["legR"]
            dy, lf, st = feet[k]
            H = (root @ np.array([cxT + side * f["legx"], f["hipy"], 1]))[:2]
            Ay = G - ah + dy - lf
            Ls = Ay - H[1]; L0 = limb.l1 + limb.l2
            bend = lf / max(lift, 1e-3) if lift > 0 else 0
            s1 = (1 + 0.05 * bend * toward) * (1 if st else 1) ; s2 = (Ls - limb.l1 * s1) / limb.l2
            near = 1 + 0.05 * toward * (dy / max(Dv, 1)) * 2 if not idle else 1
            fsx = f["footsq"] * near; ax_ = H[0] + side * 0.0
            sx = (near, near, fsx)
            P, _ = limb.pose(tuple(H), 90, 90, 90, roll, sx=sx, sy=(s1, s2, near * (1 - 0.18 * bend)))
            legs.append((P, limb, H, Ay, st, side))
        if f.get("robe"):        # robe hem lifts a little over the stepping knee and sways late
            r0, r1 = f["robe"]; V = T.m.V; wy = smooth(r0, r1, V[:, 1]) ** 1.4
            dyh = np.zeros(len(V))
            for (P, limb, H, Ay, st, side), (dy, lf, _) in zip(legs, feet):
                lx = cxT + side * f["legx"]; g = np.exp(-((V[:, 0] - lx) / (0.22 * tw)) ** 2)
                dyh += -g * lf * 0.35
            Pt[:, 1] += wy * dyh
            Pt[:, 0] += wy * (0 if idle else -0.012 * tw * math.sin(TAU * ph - 0.4))
        # arms: swing toward / away from the camera (foreshortened), elbows bend toward the camera on the forward swing
        A_amp = 0 if idle else 1.0; e0, e1 = c["elbow"]
        def arm(limb, side, phase):
            sw = math.sin(TAU * phase) * A_amp; fwd = max(0.0, sw * toward)
            S = (chest @ np.array([*f["sh"][0 if side < 0 else 1], 1]))[:2]
            a1 = 90 - side * (3 + 2.5 * abs(sw)) + (0 if not idle else -side * 0.8 * breath)
            P, _ = limb.pose(tuple(S), a1, a1 - side * 2 * fwd, a1 - side * 2 * fwd, 0.6 * roll, sy=(1 - 0.06 * abs(sw), 1 - 0.2 * fwd, 1 - 0.1 * fwd))
            return P
        def wave_arm(limb, w):
            S = (chest @ np.array([*f["sh"][1], 1]))[:2]
            S = (S[0] - 14, S[1] + 6)             # pivot tucked inside the shoulder: the robe covers the joint
            a1 = 90 + (w["up"] - 90) * 1.0; a2 = w["fore"]; a3 = a2 - 6
            P, _ = limb.pose(tuple(S), a1, a2, a3, 0.6 * roll)
            return P
        order = []
        for (P, limb, H, Ay, st, side) in sorted(legs, key=lambda q: (q[3] if view == "front" else -q[3])):
            order.append((limb.m, P))
        warp = None
        if turn:
            ph_ = math.radians(turn); Rr = 0.62 * tw * 1.15; cxw = self.cx
            def warp(P):
                x = np.clip((P[:, 0] - cxw) / Rr, -1, 1); th = np.arcsin(x) + ph_
                Q = P.copy(); Q[:, 0] = cxw + Rr * np.sin(np.clip(th, -math.pi / 2, math.pi / 2)) - Rr * math.sin(ph_) * 0.35; return Q
        W_ = (lambda P: warp(P)) if warp else (lambda P: P)
        if wave is not None: draw(cv, R["armR"].m, W_(wave_arm(R["armR"], wave)))
        for m_, P in order: draw(cv, m_, W_(P))
        draw(cv, T.m, W_(Pt))
        draw(cv, R["armL"].m, W_(arm(R["armL"], -1, ph + 0.5)))
        if wave is None: draw(cv, R["armR"].m, W_(arm(R["armR"], 1, ph)))
        return to_image(cv), [(0.0, feet[k][0], feet[k][2]) for k in range(2)]

def C_cycle(D, beta): return D / beta
def bob_at(b, ph):
    n = len(b); x = (ph % 1) * n; i = int(x) % n; t = x - int(x); return b[i] * (1 - t) + b[(i + 1) % n] * t

def bake(name, scale=None, out_dir="/workspace/bible-voyage/noah-sample/assets/walk/proto/", vis_px=300):
    r = Rig(name); c = r.cfg
    feet, hy, rest_hip, C = r.gait_side(); r._bob = hy - rest_hip
    rows = {"side": [], "front": [], "back": [], "qfront": [], "qback": []}; contacts = {k: [] for k in rows}
    for i in range(WALK):
        ph = i / WALK
        im, ct = r.side_frame(ph, f_state=feet[i], hip_y=hy[i]); rows["side"].append(im); contacts["side"].append(ct)
        for v, vv, tn in (("front", "front", 0), ("back", "back", 0), ("qfront", "front", 38), ("qback", "back", -38)):
            im, ct = r.fb_frame(vv, ph, turn=tn); rows[v].append(im); contacts[v].append(ct)
    for j in range(IDLE):
        b = math.sin(TAU * j / IDLE)
        rows["side"].append(r.side_frame(0, idle=True, breath=b)[0])
        for v, vv, tn in (("front", "front", 0), ("back", "back", 0), ("qfront", "front", 38), ("qback", "back", -38)):
            rows[v].append(r.fb_frame(vv, 0, idle=True, breath=b, turn=tn)[0])
    ncol = WALK + IDLE
    if c.get("wave"):
        seq = []
        for k in range(3): t = (k + 1) / 3; seq.append(dict(up=90 - 112 * t, fore=90 - 200 * t, tilt=2 * t))
        for k in range(6): w = math.sin(TAU * k / 6); seq.append(dict(up=-22 + 3 * w, fore=-110 + 26 * w, tilt=2 + 1.5 * w))
        seq.append(dict(up=90 - 112 * 0.5, fore=90 - 100, tilt=1))
        for k, w in enumerate(seq):
            b = math.sin(TAU * k / len(seq))
            rows["front"].append(r.fb_frame("front", 0, idle=True, breath=b, wave=w)[0])
            for v in ("side", "back", "qfront", "qback"): rows[v].append(rows[v][WALK])
        ncol += WAVE
    # one scale for all rows: the side idle pose is vis_px tall
    def bbox(im): return im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    ib = bbox(rows["side"][WALK]); hvis = ib[3] - ib[1]; s = vis_px / hvis
    bb = None
    for v in rows:
        for im in rows[v]:
            b = bbox(im)
            if b: bb = b if bb is None else (min(bb[0], b[0]), min(bb[1], b[1]), max(bb[2], b[2]), max(bb[3], b[3]))
    x0 = min(bb[0], 2 * r.cx - bb[2]) - 6; x1 = 2 * r.cx - x0; y0 = bb[1] - 6; y1 = max(bb[3], r.ground) + 6
    cw = int(round((x1 - x0) * s)); ch = int(round((y1 - y0) * s))
    order = ["side", "front", "back", "qfront", "qback"]
    sheet = Image.new("RGBA", (cw * ncol, ch * len(order)), (0, 0, 0, 0))
    for ri, v in enumerate(order):
        for ci, im in enumerate(rows[v]):
            sheet.alpha_composite(im.crop((int(x0), int(y0), int(x1), int(y1))).resize((cw, ch), Image.LANCZOS), (ci * cw, ri * ch))
    import os; os.makedirs(out_dir, exist_ok=True)
    sheet.save(out_dir + name + ".webp", "WEBP", quality=82, method=6, alpha_quality=90)
    ay = (r.ground - y0) / (y1 - y0)
    Hs = (y1 - y0)            # cell height in canvas px
    fbL = r.fb["front"]["legR"].l1 + r.fb["front"]["legR"].l2
    meta = dict(file="proto/" + name + ".webp", cols=ncol, rows=len(order), walkN=WALK, idleN=IDLE, waveN=WAVE if c.get("wave") else 0,
                w=cw, h=ch, ax=0.5, ay=round(ay, 4), kind="biped", views=order, vis=round(hvis / Hs, 4),
                stride=round(C / Hs, 4), strideV=round(c["Dv"] * fbL / c["beta"] / Hs, 4), beta=c["beta"],
                contacts={v: [[round((p[0]) / Hs, 4), round(p[1] / Hs, 4), int(p[2])] for p in [q[0] for q in contacts[v]]] for v in ("side", "front", "back")})
    return meta, rows, r

if __name__ == "__main__":
    out = {}
    for n in sys.argv[1:]:
        meta, rows, r = bake(n); out[n] = meta
        print(n, {k: meta[k] for k in meta if k != "contacts"})
    p = "/workspace/bible-voyage/art/bones/protometa.json"
    try: old = json.load(open(p))
    except Exception: old = {}
    old.update(out); json.dump(old, open(p, "w"))
