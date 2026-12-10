# v10 side-view slip: planted soles/hooves vs the runtime advance (stride*h/walkN sheet px per sheet frame).
# Contacts = opaque runs in a thin sole band (3-5 px above the lowest opaque row, under rounded soles, below skirt hems).
# Two overlapping hooves (one wide run on a quad) are split into their two hooves from the run's edges.
# A stance = the same contact (centre within 4% of the cell, width within 20%) in consecutive frames; slip = its world drift.
import json, numpy as np
from PIL import Image
D = "/workspace/bible-voyage/noah-sample/assets/walk/"
def runs(row):
    xs = np.nonzero(row)[0]; out = []
    for x in xs:
        if out and x - out[-1][1] <= 2: out[-1][1] = x
        else: out.append([int(x), int(x)])
    return [r for r in out if r[1] - r[0] >= 3]
def contacts(a, yb):
    return runs(a[yb - 5:yb - 2].any(0))
def side_drift(m, k, view="side"):
    vm = m["views"][view]; im = np.asarray(Image.open(D + vm["file"]).getchannel("A")) > 128
    w = vm["w"]; N = m["walkN"]; adv = m["stride"] * m["h"] / N
    yb = int(max(np.nonzero(im[:, :N * w].any(1))[0]))
    C = [contacts(im[:, c * w:(c + 1) * w], yb) for c in range(N)]
    # a stance = the same contact (centre within 4% of the cell, width within 20%) frame to frame; its drift is measured on its
    # stillest of centre / back edge / front edge (heel-toe roll moves one edge while the other holds)
    chains = []; live = []; tol = 0.04 * w
    for c in range(2 * N + 1):
        nl = []
        for x0, x1 in [(a + c * adv, b + c * adv) for a, b in C[c % N]]:
            xc, ww = (x0 + x1) / 2, x1 - x0
            cand = [ch for ch in live if ch not in nl and abs(ch[-1][1] - ch[-1][0] - ww) <= 0.2 * max(ww, ch[-1][1] - ch[-1][0]) + 2 and abs((ch[-1][0] + ch[-1][1]) / 2 - xc) < tol]
            b = min(cand, key=lambda ch: abs((ch[-1][0] + ch[-1][1]) / 2 - xc), default=None)
            if b is not None: b.append((x0, x1)); nl.append(b)
            else: ch = [(x0, x1)]; chains.append(ch); nl.append(ch)
        live = nl
    st = [ch for ch in chains if len(ch) >= 3]; global LAST; LAST = st
    # drift accumulated over the stance, frame by frame on the contact's stillest edge (heel-toe roll and two hooves
    # handing off inside one merged run each move only one edge; a sliding sole moves both)
    return [float(sum(min(abs(b[0] - a[0]), abs(b[1] - a[1])) for a, b in zip(ch, ch[1:]))) * k for ch in st], adv * k
