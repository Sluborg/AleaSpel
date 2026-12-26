"""Cuts clothes out of their source pictures again, where the first cut left hair, holes or scraps.

The sources are pink on her, on green. Pink is what has more blue than green and much more red than
green: skin, hair and the grey suit have not. The outline is that of the pink, its shades are the
light and dark of the source. Nothing is painted. Run: python3 scripts/art/recut.py [id ...]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
WARDROBE = "assets/source/wardrobe"
MIDDLE = 218  # as light as the other clothes
# id: folder, columns: the topmost pink there belongs to a piece to keep
ITEMS = {
    "headband_basic": ("acc_head", [512]),
    "headband_bunny": ("acc_head", [512]),
    "headband_cat": ("acc_head", [512]),
    "hat_beanie": ("acc_head", [512]),
    "jacket_frost": ("outerwear", [512]),
}


def smooth(m: np.ndarray, radius: float) -> np.ndarray:
    return np.array(Image.fromarray((m * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(radius))) / 255


def shrunk(m: np.ndarray, size: int) -> np.ndarray:
    return np.array(Image.fromarray((m * 255).astype("uint8")).filter(ImageFilter.MinFilter(size))) > 0


def filled(m: np.ndarray, most: int) -> np.ndarray:
    """Without holes of up to `most` pixels."""
    left = ~m
    out = m.copy()
    for start in zip(*np.nonzero(left)):
        if not left[start]:
            continue
        left[start] = False
        todo, part = [start], [start]
        while todo:
            y, x = todo.pop()
            for at in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= at[0] < m.shape[0] and 0 <= at[1] < m.shape[1] and left[at]:
                    left[at] = False
                    todo.append(at)
                    part.append(at)
        if len(part) <= most:
            ys, xs = zip(*part)
            out[ys, xs] = True
    return out


def spread(shade: np.ndarray, known: np.ndarray, steps: int) -> np.ndarray:
    shade, known = shade * known, known.copy()
    for _ in range(steps):
        total, count = np.zeros(shade.shape), np.zeros(shade.shape)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                near = np.roll(known, (dy, dx), (0, 1))
                total += np.roll(shade, (dy, dx), (0, 1)) * near
                count += near
        ring = ~known & (count > 0)
        shade[ring] = total[ring] / count[ring]
        known |= ring
    return shade


def cut(name: str) -> None:
    folder, columns = ITEMS[name]
    raw = np.array(Image.open(ROOT / WARDROBE / folder / f"{name}-raw.png").convert("RGB")).astype(float)
    r, g, b = raw[..., 0], raw[..., 1], raw[..., 2]
    not_green = ((150 - (g - np.maximum(r, b))) / 150).clip(0, 1)
    pink = (b - g > 18) & (r - g > 40)
    piece = Image.fromarray((pink * 255).astype("uint8")).copy()
    for x in columns:
        ImageDraw.floodfill(piece, (x, int(np.argmax(shrunk(pink, 3)[:, x]))), 100)
    mask = filled(np.array(piece) == 100, 60)
    if name.startswith("headband"):  # strands of hair cross its ends
        mask = smooth(mask, 1.8) > 0.5
    inner = shrunk(mask, 3)
    light = raw.mean(2)
    level = (light / np.percentile(light[inner], 98)).clip(0, 1)
    power = min(1.0, np.log(MIDDLE / 255) / np.log(np.median(level[inner])))
    shade = spread(level**power * 255, inner, 6)
    alpha = ((smooth(mask, 0.7) * not_green - 0.12) / 0.8).clip(0, 1)
    out = np.zeros((*mask.shape, 4), "uint8")
    out[..., :3] = shade.clip(0, 255).round()[..., None]
    out[..., 3] = (alpha * 255).round()
    out[out[..., 3] == 0] = 0
    Image.fromarray(out).save(ROOT / f"public/assets/wardrobe/{folder}/{name}_tint.png", optimize=True)
    print(name, int(mask.sum()), "pixels, power", round(float(power), 2))


for name in sys.argv[1:] or ITEMS:
    cut(name)
