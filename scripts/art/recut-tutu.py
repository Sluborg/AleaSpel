"""Cuts the tutu out of its source picture again.

The first cut read the sheer cloth at the sides as background: loose scraps, holes, and a pale rim
under the hem. The outline here is where the source is pink, with the sheer spots inside it filled.
The shades are those of the first cut; where it had none they come from the cloth beside.
Nothing is painted. Also writes the low one: python3 scripts/art/recut-tutu.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "assets/source/wardrobe/bottoms/skirt_tutu-raw.png"
OUT = ROOT / "public/assets/wardrobe/bottoms/skirt_tutu_tint.png"
LOW = ROOT / "public/assets/wardrobe/bottoms/skirt_tutu_low_tint.png"
BOX = (296, 616, 726, 830)  # the skirt, and a little round it
LOWER = 86  # as in pieces.py

raw = np.array(Image.open(RAW).convert("RGB").crop(BOX)).astype(int)
old = np.array(Image.open(OUT).convert("RGBA").crop(BOX)).astype(float)
r, g, b = raw[..., 0], raw[..., 1], raw[..., 2]

def blur(a: np.ndarray, radius: float) -> np.ndarray:
    n = int(radius * 3) + 1
    line = np.exp(-(np.arange(-n, n + 1) ** 2) / (2 * radius * radius))
    line /= line.sum()
    for axis in (0, 1):
        a = np.apply_along_axis(np.convolve, axis, a, line, "same")
    return a


def grown(m: np.ndarray, radius: float) -> np.ndarray:  # by a round brush
    n = int(radius)
    out = m.copy()
    for dy in range(-n, n + 1):
        for dx in range(-n, n + 1):
            if dx * dx + dy * dy <= radius * radius:
                out |= np.roll(m, (dy, dx), (0, 1))
    return out


pink = (r - g > 40) & (b - g > 12)
# Between her hands and her legs there is only skirt and green, so there the sheer hem counts too.
x = np.arange(BOX[0], BOX[2])[None, :]
y = np.arange(BOX[1], BOX[3])[:, None]
beside = (y > 735) & (((x > 316) & (x < 386)) | ((x > 640) & (x < 706)))
pink |= beside & (g - np.maximum(r, b) < 120)
closed = ~grown(~grown(pink, 2.3), 2.3)
# Everything the outside does not reach belongs to the skirt.
h, w = closed.shape
outside = Image.new("L", (w + 2, h + 2), 0)
outside.paste(Image.fromarray((closed * 255).astype("uint8")), (1, 1))
ImageDraw.floodfill(outside, (0, 0), 128)
solid = np.array(outside)[1:-1, 1:-1] != 128
# Only the skirt itself: no crumbs, no hands.
piece = Image.fromarray((~grown(~solid, 1.5) * 255).astype("uint8")).copy()
ImageDraw.floodfill(piece, (w // 2, h // 2), 200)
solid &= grown(np.array(piece) == 200, 1.5)
# An even outline.
alpha = ((blur(solid.astype(float), 1.6) - 0.5) * 2.2 + 0.5).clip(0, 1) * 255
solid = alpha > 0

# Shades: known where the first cut was solid, spread from there into the rest.
known = (old[..., 3] >= 250) & solid & (r - g > 60)
# How the first cut turned pink into grey, for the cloth it left out.
pixels = np.concatenate([raw, np.ones((h, w, 1))], -1)
to_grey, *_ = np.linalg.lstsq(pixels[known], old[..., :3][known], rcond=None)
cloth = solid & (r - g > 85) & (b - g > 40)
shade = np.where(known[..., None], old[..., :3], pixels @ to_grey).clip(0, 255)
known |= cloth
shade *= known[..., None]
have = known.astype(float)

for radius in [1.2, 2.5, 5, 10, 20]:
    weight = blur(have, radius)
    near = np.stack([blur(shade[..., c], radius) for c in range(3)], -1)
    fill = (have == 0) & (weight > 0.02)
    shade[fill] = near[fill] / weight[fill][:, None]
    have[fill] = 1

out = np.zeros((*alpha.shape, 4), "uint8")
out[..., :3] = shade.clip(0, 255).round()
out[..., 3] = alpha.round()
out[out[..., 3] == 0] = 0
for path, down in [(OUT, 0), (LOW, LOWER)]:
    whole = Image.new("RGBA", (1024, 1536))
    whole.paste(Image.fromarray(out), (BOX[0], BOX[1] + down))
    whole.save(path, optimize=True)
