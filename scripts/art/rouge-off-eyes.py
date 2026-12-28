"""Rouge lay over her eyes and out on her ears: it goes down a little and stops at the edge of the
eyes and of the face.

Reads the first ones from git, so it can run again: python3 scripts/art/rouge-off-eyes.py
"""
import io
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
MASTER = np.array(Image.open(ROOT / "assets/source/base/master.png").convert("RGB")).astype(float)
# Every pair of eyes fits in these: middle and half size.
EYES = [(467, 279, 23, 20), (556, 279, 23, 20)]
# How far down each goes, so that it keeps its shape.
DOWN = {"round": 9, "heart": 9, "sun": 6}


def smooth(v):
    v = v.clip(0, 1)
    return v * v * (3 - 2 * v)


yy, xx = np.mgrid[0 : MASTER.shape[0], 0 : MASTER.shape[1]]
keep = np.ones(xx.shape)
for cx, cy, rx, ry in EYES:
    keep = np.minimum(keep, smooth((np.hypot((xx - cx) / rx, (yy - cy) / ry) - 0.93) / 0.2))

# Her cheek ends at the dark line: row by row, out from the middle of the cheek.
light = MASTER.mean(axis=2)
face = np.zeros(xx.shape)
ends = {}
for y in range(296, 356):
    for side, x in ((-1, 470), (1, 554)):
        while light[y, x] > light[y, 470 if side < 0 else 554] - 32 and abs(x - 512) < 90:
            x += side
        ends[y, side] = x
for y in range(240, 356):
    left, right = (ends[max(y, 296), side] for side in (-1, 1))
    face[y, left + 1 : right] = 255
soft = np.array(Image.fromarray(face.astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))) / 255
keep *= smooth((soft - 0.4) / 0.6)

for name, down in DOWN.items():
    file = f"public/assets/wardrobe/blush/blush_{name}_tint.png"
    first = subprocess.check_output(["git", "show", f"8e45f7b:{file}"], cwd=ROOT)
    a = np.array(Image.open(io.BytesIO(first)).convert("RGBA"))
    a = np.roll(a, down, axis=0)
    a[..., 3] = (a[..., 3] * keep).round()
    a[a[..., 3] == 0] = 0
    Image.fromarray(a).save(ROOT / file, optimize=True)
