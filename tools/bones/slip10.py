# v10 foot slip table for every character, from the served sheets + the runtime stride rule (gaitCycle = stride x hw x depth
# per walk cycle, i.e. the sprite moves stride*h/walkN sheet px per sheet frame). World px at depth 1.
#   side: slipq.side_drift (planted contact drift over its stance, on its stillest edge)
#   front/back: slip3.fb_slip (stillest 40%-of-cycle stretch of each foot's ground y)
import sys, json, numpy as np
from PIL import Image
sys.path.insert(0, __file__.rsplit("/", 1)[0]); import slipq, slip3 as S3
D = slipq.D; VIS = {"noah": 265}
ANIMAL_H = {"ox": 230, "camel": 260, "hart": 200, "lion": 170, "sheep": 140, "goat": 140, "raven": 85, "dove": 80}
def hw_of(n, m): return (VIS.get(n) or ANIMAL_H.get(n) or m.get("visH") or 221) / m["vis"]
def run(n, m):
    k = hw_of(n, m) / m["h"]; N = m["walkN"]; out = {}
    r, _ = slipq.side_drift(m, k); out["side"] = round(max(r), 1)
    for v in ("front", "back"):
        vm = m["views"][v]; im = np.asarray(Image.open(D + vm["file"]).getchannel("A")) > 128
        cell = lambda r_, c, im=im, w=vm["w"]: im[:, c * w:(c + 1) * w]
        d = S3.fb_slip(cell, dict(m, w=vm["w"]), 0, m["strideV"] * m["h"] / N, m["h"], -1 if v == "back" else 1)
        out[v] = round(max(d) * k, 1)
    out["worst"] = max(out.values()); return out
if __name__ == "__main__":
    meta = json.load(open("/workspace/bible-voyage/art/bones/meta11.json")); res = {}
    for n in (sys.argv[1:] or sorted(meta)):
        res[n] = dict(kind=meta[n]["kind"], **run(n, meta[n])); print(n, res[n], flush=True)
    json.dump(res, open("/workspace/bible-voyage/v10-work/slip10.json", "w"), indent=1)
