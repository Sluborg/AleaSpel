"""Cuts leftovers out of the brows. Nothing is painted.

They came with a patch of skin that still had strands of hair and dark corners at the temples, seen
with every updo. What lies outside the ends of the brows is cut away softly.
A second run changes nothing more: python3 scripts/art/clean-brows.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

WARDROBE = Path(__file__).resolve().parents[2] / "public/assets/wardrobe"
MIDDLE = 510.5
# How far out from the middle a brow layer reaches, at these heights (its tail leans outwards).
REACH = [(226, 57), (232, 60), (240, 65), (247, 69), (254, 70)]
FADE = 4

for name in ["brows_bold", "brows_thin", "brows_soft"]:
    path = WARDROBE / f"brows/{name}.png"
    a = np.array(Image.open(path).convert("RGBA"))
    ys, xs = np.mgrid[0 : a.shape[0], 0 : a.shape[1]]
    reach = np.interp(ys, *zip(*REACH))
    most = 255 * np.clip((reach + FADE - abs(xs + 0.5 - MIDDLE)) / FADE, 0, 1)
    a[:, :, 3] = np.minimum(a[:, :, 3], most.round().astype(np.uint8))
    a[a[:, :, 3] == 0] = 0
    Image.fromarray(a).save(path, optimize=True)
