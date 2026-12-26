"""Takes the shades of the knitted hats, scarf and mittens from their source pictures again.

The first cut made almost half of each one plain white, so the stitches were gone. The outline stays
as it is; nothing is painted. Can be run again: python3 scripts/art/knit-shades.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ITEMS = ["acc_head/hat_frost", "acc_head/hat_beanie", "acc_neck/scarf_frost", "acc_wrist/mittens_frost"]
MIDDLE = 212  # as light as the other clothes, with room for the light stitches above it

for item in ITEMS:
    path = ROOT / f"public/assets/wardrobe/{item}_tint.png"
    tint = np.array(Image.open(path).convert("RGBA"))
    raw = np.array(Image.open(ROOT / f"assets/source/wardrobe/{item}-raw.png").convert("RGB")).mean(2)
    solid = tint[..., 3] >= 250
    light = (raw / np.percentile(raw[solid], 97)).clip(0, 1)
    middle = np.median(light[solid])
    power = min(1.0, np.log(MIDDLE / 255) / np.log(middle))
    tint[..., :3] = (light**power * 255).round()[..., None]
    # A soft edge has the background in it: the shade of the nearest cloth instead.
    known = solid.copy()
    shade = tint[..., 0].astype(float)
    for _ in range(8):
        total, count = np.zeros(shade.shape), np.zeros(shade.shape)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                near = np.roll(known, (dy, dx), (0, 1))
                total += np.roll(shade, (dy, dx), (0, 1)) * near
                count += near
        ring = ~known & (count > 0) & (tint[..., 3] > 0)
        shade[ring] = total[ring] / count[ring]
        known |= ring
    tint[..., :3] = shade.round()[..., None]
    tint[tint[..., 3] == 0] = 0
    Image.fromarray(tint).save(path, optimize=True)
    print(item, round(power, 2))
