"""Wristbands that sit round an arm: the first ones showed their open end, dark, in front of the arm.

The far edge and the opening are cut away along the near edge, so the arm or the sleeve goes down into
the band. `wristbands_wide` is the same pair drawn wider, for over a jacket. Nothing is painted.
Reads the first pair from git, so it can run again: python3 scripts/art/bands-on-arm.py
"""
import io
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
FILE = "public/assets/wardrobe/acc_wrist/wristbands_tint.png"
FIRST = "c0a26c0"
Z = 4
# a point in the opening, the middle of the band, how it leans (degrees), and where it sits when wide
BANDS = [((304, 726), (301, 750), 20, (2.5, 0)), ((719, 726), (722, 750), -20, (-2.5, 0))]
WIDER = 1.22

first = Image.open(io.BytesIO(subprocess.check_output(["git", "show", f"{FIRST}:{FILE}"], cwd=ROOT))).convert("RGBA")
fit, wide = (Image.new("RGBA", first.size) for _ in range(2))
R = 48
for hole, (mx, my), lean, (ox, oy) in BANDS:
    part = first.crop((mx - R, my - R, mx + R, my + R)).convert("RGBa")
    size = (2 * R * Z, 2 * R * Z)
    up = part.resize(size, Image.BICUBIC).rotate(lean, Image.BICUBIC)  # upright
    a = np.array(up).astype(int)
    dark = Image.fromarray((((a[..., 0] < 150) & (a[..., 3] > 200)) * 255).astype("uint8")).copy()
    c, s = np.cos(np.radians(lean)), np.sin(np.radians(lean))
    dx, dy = hole[0] - mx, hole[1] - my
    seed = (round((R + dx * c + dy * s) * Z), round((R - dx * s + dy * c) * Z))
    ImageDraw.floodfill(dark, seed, 100)
    d = np.array(dark) == 100
    xs = np.nonzero(d.any(0))[0]
    low = {x: int(np.nonzero(d[:, x])[0].max()) for x in xs}
    x0, x1 = xs.min(), xs.max()
    line = np.array([low.get(x, low[x0] if x < x0 else low[x1]) for x in range(size[0])], float)
    line = np.convolve(np.pad(line, 12, "edge"), np.ones(25) / 25, "valid") + 3
    row = np.nonzero(a[int(line.max()) + 2 * Z, :, 3] > 128)[0]  # rounded corners
    ends = np.minimum(np.arange(size[0]) - row.min(), row.max() - np.arange(size[0])) / Z
    line += Z * 3.5 * (1 - (ends.clip(0, 5) / 5)) ** 2
    keep = (np.arange(size[1])[:, None] - line[None, :]).clip(0, Z) / Z
    cut = Image.fromarray((np.array(up) * keep[..., None]).round().astype("uint8"), "RGBa")
    for out, share, (tx, ty) in ((fit, 1, (0, 0)), (wide, WIDER, (ox, oy))):
        w = round(size[0] * share)
        one = cut.resize((w, size[1]), Image.BICUBIC).crop(((w - size[0]) // 2, 0, (w + size[0]) // 2, size[1]))
        one = one.rotate(-lean, Image.BICUBIC, translate=(round(tx * Z), round(ty * Z)))
        out.alpha_composite(one.resize((2 * R, 2 * R), Image.BOX).convert("RGBA"), (mx - R, my - R))
for out, name in ((fit, "wristbands"), (wide, "wristbands_wide")):
    a = np.array(out)
    a[a[..., 3] < 4] = 0
    Image.fromarray(a).save(ROOT / f"public/assets/wardrobe/acc_wrist/{name}_tint.png", optimize=True)
