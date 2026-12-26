"""Cuts the sun hat out of its source again. The first cut lost the crown and tore the brim and bow.

hat_sun is the whole hat, drawn behind her hair; where her head hides it in the source the underside
of the brim goes on. hat_sun_front is the part that lies over her hair: crown, band, bow and the rim.
Shades are those of the source; nothing is painted. Run: python3 scripts/art/recut-sunhat.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "assets/source/wardrobe/acc_head/hat_sun-raw.png"
OUT = ROOT / "public/assets/wardrobe/acc_head"
BOX = (300, 68, 732, 336)
MIDDLE = 218  # as light as the other clothes
# The lower edge of what lies over her hair: the rim, and between its ends the line where the hair
# comes out from under the hat in the source.
EDGE = [(300, 224), (309, 205), (318, 189), (328, 178), (342, 169), (360, 163), (380, 160), (397, 159)]
EDGE += [(401, 180), (406, 203), (409, 196), (414, 189), (421, 184), (432, 181), (434, 212), (592, 212), (597, 199), (610, 202), (622, 206), (640, 212)]
EDGE += [(660, 219), (680, 228), (697, 239), (710, 252), (720, 270)]

raw = np.array(Image.open(RAW).convert("RGB").crop(BOX)).astype(float)
r, g, b = raw[..., 0], raw[..., 1], raw[..., 2]
h, w = r.shape


def smooth(m: np.ndarray, radius: float) -> np.ndarray:
    return np.array(Image.fromarray((m * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(radius))) / 255


def inside(points: list[tuple[int, int]]) -> np.ndarray:
    big = Image.new("L", (w * 4, h * 4))
    ImageDraw.Draw(big).polygon([((x - BOX[0]) * 4, (y - BOX[1]) * 4) for x, y in points], fill=255)
    return np.array(big.resize((w, h), Image.Resampling.BOX)) / 255


not_green = ((150 - (g - np.maximum(r, b))) / 150).clip(0, 1)
pink = (b - g > 22) & (r - g > 40)
# The largest pink piece, without her lips and the pink in her ears.
piece = Image.fromarray((pink * 255).astype("uint8")).copy()
ImageDraw.floodfill(piece, (520 - BOX[0], 100 - BOX[1]), 100)
ImageDraw.floodfill(piece, (350 - BOX[0], 220 - BOX[1]), 100)
ImageDraw.floodfill(piece, (680 - BOX[0], 260 - BOX[1]), 100)
hat = np.array(piece) == 100

# The gap between bow and brim is bow.
gap = Image.fromarray(((hat | (not_green < 0.5)) * 255).astype("uint8")).copy()
ImageDraw.floodfill(gap, (500 - BOX[0], 230 - BOX[1]), 255)
hat |= np.array(gap) == 0

# Shades from the middle of the cloth outwards: at an edge the source has green or hair in it.
# (The dark spot behind her ear is the inside of the hat: a stray blob on any other hair.)
spot = inside([(604, 206), (614, 204), (622, 216), (622, 234), (612, 244), (604, 244)]) > 0
known = np.array(Image.fromarray((hat * 255).astype("uint8")).filter(ImageFilter.MinFilter(5))) > 0
known &= ~spot
light = raw.mean(2)
top = np.percentile(light[known], 98)
shade = (light / top).clip(0, 1)
shade = shade ** (np.log(MIDDLE / 255) / np.log(np.median(shade[known]))) * 255
shade[~known] = 0


def spread(shade: np.ndarray, known: np.ndarray, steps: int) -> np.ndarray:
    shade, known = shade.copy(), known.copy()
    for _ in range(steps):
        total, count = np.zeros(shade.shape), np.zeros(shade.shape)
        for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]:
            near = np.roll(known, (dy, dx), (0, 1))
            total += np.roll(shade, (dy, dx), (0, 1)) * near
            count += near
        ring = ~known & (count > 0)
        shade[ring] = total[ring] / count[ring]
        known |= ring
    return shade


shade = spread(shade, known, 140)
# Seen only on a tile: the brim goes on where her head was, evenly from edge to edge, round the
# opening up into the crown, which is darker.
hidden = inside([(405, 172), (440, 168), (520, 170), (612, 190), (632, 240), (624, 322), (600, 327), (560, 328), (515, 324), (470, 316), (414, 303), (396, 262), (400, 230)])
inner = (hidden > 0) & ~known
sides = [(-1, 0), (1, 0), (0, -1), (0, 1)]
cloth = inner | (known & ~spot)
count = sum(np.roll(cloth, at, (0, 1)).astype(float) for at in sides).clip(1)
for _ in range(4000):
    near = sum(np.roll(shade * cloth, at, (0, 1)) for at in sides) / count
    shade = np.where(inner, near, shade)
ys, xs = np.mgrid[0:h, 0:w]
lean = np.radians(9)
u = (xs + BOX[0] - 516) * np.cos(lean) + (ys + BOX[1] - 204) * np.sin(lean)
v = (ys + BOX[1] - 204) * np.cos(lean) - (xs + BOX[0] - 516) * np.sin(lean)
opening = smooth((u / 92) ** 2 + (v / 27) ** 2 < 1, 1.5) * (hidden > 0)
shade = shade * (1 - opening * (0.3 - 0.12 * (v / 27).clip(-1, 1)))
soft_hat = smooth(hat, 0.7) * not_green
back = np.maximum(soft_hat, hidden * not_green).clip(0, 1)
front = soft_hat * inside([(300, 68), *EDGE, (732, 270), (732, 68)])
for name, alpha in [("hat_sun", back), ("hat_sun_front", front)]:
    out = np.zeros((h, w, 4), "uint8")
    out[..., :3] = shade.clip(0, 255).round()[..., None]
    out[..., 3] = (((alpha - 0.12) / 0.8).clip(0, 1) * 255).round()
    out[out[..., 3] == 0] = 0
    whole = Image.new("RGBA", (1024, 1536))
    whole.paste(Image.fromarray(out), BOX[:2])
    whole.save(OUT / f"{name}_tint.png", optimize=True)
