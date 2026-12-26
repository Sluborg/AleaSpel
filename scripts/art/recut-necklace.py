"""Cuts the heart necklace out of its source again: the first cut left the string in dashes, because
it is thin and pale on her skin. Pink here is what has more blue than green; skin and cloth have not.
The heart keeps its shades, the string gets the even light grey it had. Nothing is painted.
Can be run again: python3 scripts/art/recut-necklace.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/assets/wardrobe/acc_neck/necklace_heart_tint.png"
RAW = ROOT / "assets/source/wardrobe/acc_neck/necklace_heart-raw.png"
BOX = (466, 384, 558, 466)
HEART = 437  # rows from here down are the heart
STRING = 238

raw = np.array(Image.open(RAW).convert("RGB").crop(BOX)).astype(float)
old = np.array(Image.open(OUT).convert("RGBA").crop(BOX))
pink = raw[..., 2] - raw[..., 1]
# Skin is further from pink than cloth is, so there the string counts from a lower value.
bare = np.array(Image.open(ROOT / "public/assets/base/bald.png").convert("RGB").crop(BOX)).astype(float)
low = np.where(bare[..., 0] - bare[..., 2] > 25, -4, 14)
alpha = ((pink - low) / 34).clip(0, 1)
# Only what hangs together with the heart.
found = Image.fromarray(((alpha > 0.15) * 255).astype("uint8")).filter(ImageFilter.MaxFilter(3)).copy()
ImageDraw.floodfill(found, (512 - BOX[0], 448 - BOX[1]), 100)
alpha[np.array(found) != 100] = 0
alone = Image.fromarray(((alpha * 255).round() > 0).astype("uint8"))  # nor a pixel by itself
beside = sum(np.roll(np.array(alone).astype(int), (dy, dx), (0, 1)) for dy in (-1, 0, 1) for dx in (-1, 0, 1))
alpha[beside < 2] = 0

shade = np.full(alpha.shape, float(STRING))
rows = np.arange(BOX[1], BOX[3])[:, None] * np.ones(alpha.shape)
solid = (old[..., 3] >= 250) & (rows >= HEART)
shade[solid] = old[..., 0][solid]
hole = (rows >= HEART) & (alpha > 0) & ~solid
for y, x in zip(*np.nonzero(hole)):  # the heart's rim and glint: as the heart beside them
    near = solid[max(0, y - 2) : y + 3, max(0, x - 2) : x + 3]
    if near.any():
        shade[y, x] = old[max(0, y - 2) : y + 3, max(0, x - 2) : x + 3, 0][near].mean()
out = np.zeros((*alpha.shape, 4), "uint8")
out[..., :3] = shade.round()[..., None]
out[..., 3] = (alpha * 255).round()
out[out[..., 3] == 0] = 0
whole = Image.new("RGBA", (1024, 1536))
whole.paste(Image.fromarray(out), BOX[:2])
whole.save(OUT, optimize=True)
