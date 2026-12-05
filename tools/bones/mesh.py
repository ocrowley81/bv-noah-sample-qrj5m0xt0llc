# v10 proto: skinned 2D meshes. Each art piece becomes a grid mesh; every vertex carries bone weights and is moved by
# linear-blend skinning (v' = sum_b w_b * M_b * v), then the piece is re-drawn triangle by triangle from its own pixels.
# Joints bend (the inside squeezes, the outside stretches) instead of two rigid pieces rotating apart, so nothing tears.
import numpy as np
from PIL import Image

def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

class Mesh:
    def __init__(self, img, cell=8):
        self.img = img
        a = np.asarray(img).astype(np.float32) / 255.0
        a[..., :3] *= a[..., 3:4]                           # premultiplied
        self.tex = np.pad(a, ((1, 1), (1, 1), (0, 0)))      # 1 px clear border for bilinear
        H, W = a.shape[:2]; self.W, self.H = W, H
        nx = int(np.ceil(W / cell)) + 1; ny = int(np.ceil(H / cell)) + 1
        xs = np.linspace(0, W, nx); ys = np.linspace(0, H, ny)
        gx, gy = np.meshgrid(xs, ys)
        self.V = np.stack([gx.ravel(), gy.ravel()], 1)      # rest positions (piece px)
        al = a[..., 3]
        tris = []
        for j in range(ny - 1):
            for i in range(nx - 1):
                x0, x1 = int(max(0, xs[i] - 2)), int(min(W, xs[i + 1] + 2)); y0, y1 = int(max(0, ys[j] - 2)), int(min(H, ys[j + 1] + 2))
                if al[y0:y1, x0:x1].max(initial=0) <= 0.01: continue
                v00 = j * nx + i; v10 = v00 + 1; v01 = v00 + nx; v11 = v01 + 1
                tris += [(v00, v10, v11), (v00, v11, v01)]
        self.T = np.array(tris, np.int64)
        self.Wt = {}                                        # bone name -> weight per vertex

def skin(mesh, mats, extra=None):
    """mats: bone -> 3x3 affine (rest piece px -> canvas px). Weights are normalised per vertex."""
    V = mesh.V; n = len(V); out = np.zeros((n, 2)); tot = np.zeros(n)
    Vh = np.c_[V, np.ones(n)]
    for b, w in mesh.Wt.items():
        if b not in mats or not np.any(w): continue
        P = Vh @ mats[b].T
        out += w[:, None] * P[:, :2]; tot += w
    out /= np.maximum(tot, 1e-6)[:, None]
    if extra is not None: out += extra
    return out

def _sample(tex, x, y):
    H, W = tex.shape[:2]
    x = np.clip(x + 1, 0, W - 1.001); y = np.clip(y + 1, 0, H - 1.001)
    x0 = np.floor(x).astype(np.int64); y0 = np.floor(y).astype(np.int64); fx = (x - x0)[:, None]; fy = (y - y0)[:, None]
    return (tex[y0, x0] * (1 - fx) * (1 - fy) + tex[y0, x0 + 1] * fx * (1 - fy) + tex[y0 + 1, x0] * (1 - fx) * fy + tex[y0 + 1, x0 + 1] * fx * fy)

def draw(canvas, mesh, P, K=40):
    """rasterise the deformed mesh (vertex positions P, canvas px) over the premultiplied float canvas."""
    Hc, Wc = canvas.shape[:2]
    T = mesh.T; A = P[T[:, 0]]; B = P[T[:, 1]]; C = P[T[:, 2]]
    sA = mesh.V[T[:, 0]]; sB = mesh.V[T[:, 1]]; sC = mesh.V[T[:, 2]]
    mn = np.floor(np.minimum(np.minimum(A, B), C)).astype(np.int64); mx = np.ceil(np.maximum(np.maximum(A, B), C)).astype(np.int64)
    size = (mx - mn).max(1)
    layer = np.zeros((Hc, Wc, 4), np.float32); owner = np.full((Hc, Wc), -1, np.int64)
    def run(idx, k):
        if not len(idx): return
        oy, ox = np.mgrid[0:k, 0:k]; ox = ox.ravel(); oy = oy.ravel()
        px = mn[idx, 0][:, None] + ox[None] + 0.5; py = mn[idx, 1][:, None] + oy[None] + 0.5
        a, b, c = A[idx], B[idx], C[idx]
        d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
        ok_t = np.abs(d) > 1e-9; d = np.where(ok_t, d, 1)
        l1 = ((b[:, 1] - c[:, 1])[:, None] * (px - c[:, 0][:, None]) + (c[:, 0] - b[:, 0])[:, None] * (py - c[:, 1][:, None])) / d[:, None]
        l2 = ((c[:, 1] - a[:, 1])[:, None] * (px - c[:, 0][:, None]) + (a[:, 0] - c[:, 0])[:, None] * (py - c[:, 1][:, None])) / d[:, None]
        l3 = 1 - l1 - l2; e = -1e-4
        inside = (l1 >= e) & (l2 >= e) & (l3 >= e) & ok_t[:, None] & (px >= 0) & (py >= 0) & (px < Wc) & (py < Hc)
        ti, pi = np.nonzero(inside)
        if not len(ti): return
        L1, L2, L3 = l1[ti, pi], l2[ti, pi], l3[ti, pi]; g = idx[ti]
        sx = L1 * sA[g, 0] + L2 * sB[g, 0] + L3 * sC[g, 0]; sy = L1 * sA[g, 1] + L2 * sB[g, 1] + L3 * sC[g, 1]
        col = _sample(mesh.tex, sx - 0.5, sy - 0.5)
        X = (px[ti, pi]).astype(np.int64); Y = (py[ti, pi]).astype(np.int64)
        order = np.argsort(g, kind="stable")            # later triangles win where the mesh folds over itself
        X, Y, col, g = X[order], Y[order], col[order], g[order]
        layer[Y, X] = col; owner[Y, X] = g
    small = np.nonzero(size <= K)[0]; big = np.nonzero(size > K)[0]
    run(small, K + 1)
    for i in big: run(np.array([i]), int(size[i]) + 1)
    a = layer[..., 3:4]
    canvas[:] = layer + canvas * (1 - a)

def to_image(canvas):
    c = canvas.copy(); a = c[..., 3:4]
    c[..., :3] = np.where(a > 1e-4, c[..., :3] / np.maximum(a, 1e-4), 0)
    return Image.fromarray((np.clip(c, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")

def M(tx=0.0, ty=0.0, rot=0.0, sx=1.0, sy=1.0, ox=0.0, oy=0.0, rest_angle=None):
    """affine: move rest point (ox, oy) to (tx, ty), rotating by rot degrees and scaling (sx across, sy along) in the
    bone's rest frame. rest_angle: the bone's rest direction (deg); scaling is applied along/across it."""
    r = np.radians(rot); c, s = np.cos(r), np.sin(r)
    R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])
    if rest_angle is None: S = np.diag([sx, sy, 1.0])
    else:
        q = np.radians(rest_angle - 90); cq, sq = np.cos(q), np.sin(q)
        Q = np.array([[cq, -sq, 0], [sq, cq, 0], [0, 0, 1.0]]); S = Q @ np.diag([sx, sy, 1.0]) @ Q.T
    T0 = np.array([[1, 0, -ox], [0, 1, -oy], [0, 0, 1.0]]); T1 = np.array([[1, 0, tx], [0, 1, ty], [0, 0, 1.0]])
    return T1 @ R @ S @ T0
