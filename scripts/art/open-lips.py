"""Lip colour for the mouths that are open: it goes round the opening, not over teeth and tongue.

The shape comes from the mouth itself: the opening is what is not skin, the lips are the edge round
it. The wide grin has painted lips, those are used. Nothing is painted.
Run: python3 scripts/art/open-lips.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

WARDROBE = Path(__file__).resolve().parents[2] / "public/assets/wardrobe"
X, Y, W, H = 472, 304, 80, 56  # round the mouth
Z = 8
STRONG = 0.88  # as the lip gloss
# mouth: how wide the lips are above, at the sides (a share) and below, and the last row with lips
MOUTHS = {
    "open": (1.9, 0.45, 3, 999),
    "o": (2.6, 0.7, 3.2, 999),
    "tongue": (1.3, 0, 0, 323.5),
    "grin": (0, 0, 0, 999),
}


def big(m: np.ndarray) -> np.ndarray:
    im = Image.fromarray((m.clip(0, 1) * 255).astype("uint8")).resize((W * Z, H * Z), Image.BICUBIC)
    return np.array(im.filter(ImageFilter.GaussianBlur(Z * 0.35))) > 127


def moved(m: np.ndarray, dy: int, dx: int) -> np.ndarray:
    return np.roll(m, (dy, dx), (0, 1))


for name, (above, side, below, last) in MOUTHS.items():
    skin = Image.open(WARDROBE.parent / "base/bald.png").convert("RGBA")
    mouth = Image.open(WARDROBE / f"mouth/mouth_{name}.png").convert("RGBA")
    skin.alpha_composite(mouth)
    a = np.array(skin)[Y : Y + H, X : X + W, :3].astype(float)
    painted = np.array(mouth)[Y : Y + H, X : X + W, 3] > 128
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    rows, cols = np.mgrid[0:H, 0:W]
    near = painted & (rows + Y > 320) & (rows + Y < 347 - abs(cols + X - 512) * 0.35)
    if name == "grin":
        # Salmon lips: neither skin, nor the dark corners, nor the grey and white of the teeth.
        lips = big(((190 - g) / 25).clip(0, 1) * ((r - 190) / 30).clip(0, 1) * ((r - b - 70) / 30).clip(0, 1) * near)
    else:
        hole = big(((188 - g) / 30).clip(0, 1) * near)
        lips = np.zeros_like(hole)
        for angle in np.linspace(0, 2 * np.pi, 72, endpoint=False):
            up = np.sin(angle)
            wide = Z * (above if up < 0 else below or above)
            for step in (0.35, 0.7, 1):
                lips |= moved(hole, round(up * wide * step), round(np.cos(angle) * wide * side * step))
        inner = hole.copy()  # a little into the red, with no skin between
        for dy, dx in ((-6, 0), (6, 0), (0, -6), (0, 6), (4, 4), (4, -4), (-4, 4), (-4, -4)):
            inner &= moved(hole, dy, dx)
        lips &= ~inner
        if name == "tongue":  # it hangs over the lower lip; the corners of the smile stay thin lines
            lips |= hole
            lips &= abs(np.arange(W * Z) / Z + X - 512)[None, :] < 20
        lips &= (np.arange(H * Z) / Z + Y < last)[:, None]
    soft = Image.fromarray((lips * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(Z * 0.3))
    alpha = np.array(soft.resize((W, H), Image.BOX)).astype(float) * STRONG
    middle = (rows * alpha).sum() / alpha.sum()
    shade = np.where(rows < middle, 226, 246)
    out = np.zeros((1536, 1024, 4), "uint8")
    out[Y : Y + H, X : X + W, :3] = shade[..., None]
    out[Y : Y + H, X : X + W, 3] = alpha.round()
    out[out[..., 3] == 0] = 0
    Image.fromarray(out).save(WARDROBE / f"lips/lips_on_{name}_tint.png", optimize=True)
