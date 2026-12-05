# foot slip, exact, by pixel: the sheet's own foot pixels vs. how far the game moves the sprite per sheet frame.
# world position of a foot at sheet frame c = (foot pixel in the frame, in sprite px) + c * (sprite advance per frame).
# A planted foot should hold still. Advance per frame is measured from the recorded run (total distance / frames stepped),
# so headless screen-frame timing doesn't add noise. Same method for the v9.3 sheets and the bone bake.
import sys, json, numpy as np
sys.path.insert(0, __file__.rsplit("/", 1)[0]); import slip2 as S
def advance(pr, who, N, axis, row):
    mv = [s[who] for s in pr if s.get(who) and s[who].get("moving") and s[who].get("row") == row and s[who]["col"] < N]
    acc = 0; d = 0
    for a, b in zip(mv, mv[1:]):
        dc = (b["col"] - a["col"]) % N
        if dc <= N // 4: acc += dc; d += (b[axis] - a[axis])
    return abs(d) / acc, float(np.median([q["h"] for q in mv])), float(np.median([q["w"] for q in mv]))
def side_slip(cell, m, row, adv, h, w, flat=None, tol=0.04):
    N = m["walkN"]; flat = S.FLAT if flat is None else flat; full = max(ww for c in range(N) for _, ww in S.side_contacts(cell(row, c)))
    # sprite faces right in the sheet: a planted foot should move LEFT by adv each frame
    base = [[cx * w for cx, ww in S.side_contacts(cell(row, c)) if ww >= flat * full] for c in range(N)]
    fr = [[x + c * adv for x in base[c % N]] for c in range(2 * N)]
    chains = []; live = []
    for c in range(2 * N):
        nl = []
        for x in fr[c]:
            b = min(live, key=lambda ch: abs(ch[-1] - x), default=None)
            if b is not None and abs(b[-1] - x) < tol * w: b.append(x); nl.append(b)
            else: ch = [x]; chains.append(ch); nl.append(ch)
        live = nl
    r = [float(np.ptp(c)) for c in chains if len(c) >= 4]
    if not r and flat > 0: return side_slip(cell, m, row, adv, h, w, 0.0, 0.2)   # feet that never sit flat (v9.3): follow any ground contact, looser match
    return r
def fb_slip(cell, m, row, adv, h, sign):
    N = m["walkN"]; span = int(round(0.4 * N)); res = []
    for f in (0, 1):
        y = np.array([(S.foot_y(cell(row, c % N))[f] or 1) * h + sign * c * adv for c in range(2 * N)])
        res.append(float(min(np.ptp(y[i:i + span + 1]) for i in range(N))))
    return res
if __name__ == "__main__":
    sheet, metaf, key, probesf = sys.argv[1:5]; m = json.load(open(metaf))[key]; cell = S.cells(sheet, m); P = json.load(open(probesf))
    who = "noah" if key == "noah" else "hero"; out = {}
    segs = [("6-noah-ramp", 2, "y", -1)] if who == "noah" else [("1-right", 0, "x", 0), ("3-down", 1, "y", 1), ("4-up", 2, "y", -1)]
    for seg, row, axis, sign in segs:
        pr = P[seg]; adv, h, w = advance(pr, who, m["walkN"], axis, row); cs = pr[0]["cs"]
        d = side_slip(cell, m, row, adv, h, w) if row == 0 else fb_slip(cell, m, row, adv, h, sign)
        out[seg] = dict(stances=len(d), worst=max(d), med=float(np.median(d)), adv=adv, h=h, cs=cs, pct=100 * max(d) / h)
        print(f"{seg}: planted-foot drift per stance worst {max(d):.1f} world px = {max(d)*cs:.1f} CSS px on the phone ({100*max(d)/h:.1f}% of figure height {h:.0f}); advance {adv:.2f}/frame")
    if len(sys.argv) > 5: json.dump(out, open(sys.argv[5], "w"), indent=1)
