import sys; sys.path.insert(0, '/workspace/bible-voyage/art/bones')
import rig10
from PIL import Image
def peek(name, spec, out, s=0.5):
    r = rig10.Rig(name); feet, hy, rest, C = r.gait_side(); r._bob = hy - rest; ims = []
    for v, ph, kw in spec:
        if v == "side":
            if kw.get("idle"): ims.append(r.side_frame(0, **kw)[0])
            else: i = int(round(ph * 24)) % 24; ims.append(r.side_frame(i / 24, f_state=feet[i], hip_y=hy[i])[0])
        else: ims.append(r.fb_frame(v, ph, **kw)[0])
    ims = [i.crop(i.getbbox() and (max(0, i.getbbox()[0] - 10), 0, i.getbbox()[2] + 10, i.height)) for i in ims]
    W = sum(int(i.width * s) + 4 for i in ims); H = int(ims[0].height * s)
    c = Image.new("RGBA", (W, H), (150, 210, 150, 255)); x = 0
    for i in ims: c.alpha_composite(i.resize((int(i.width * s), int(i.height * s))), (x, 0)); x += int(i.width * s) + 4
    c.save(out)
if __name__ == "__main__":
    import json; peek(sys.argv[1], json.loads(sys.argv[2]), sys.argv[3], float(sys.argv[4]) if len(sys.argv) > 4 else 0.5)
