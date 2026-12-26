#!/usr/bin/env python3
"""The knee patches of pants_jogger were shaded so dark and shiny that they looked like metal knee
pads. This lifts the shade inside them, so they read as a patch of the same cloth. The drawing, the
seam and the outline stay as painted. Run once on the painted picture:

    python3 scripts/art/soft-knees.py
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

FILE = 'public/assets/wardrobe/bottoms/pants_jogger_tint.png'
PATCHES = [(456, 1040), (568, 1040)]  # their middles
RX, RY = 36, 53
INSIDE = 0.3  # how much of the shade that stays

im = Image.open(FILE).convert('RGBA')
mask = Image.new('L', im.size, 0)
draw = ImageDraw.Draw(mask)
for x, y in PATCHES:
    draw.ellipse((x - RX, y - RY, x + RX, y + RY), fill=255)
soft = np.asarray(mask.filter(ImageFilter.GaussianBlur(3)), dtype=float)[..., None] / 255

px = np.asarray(im, dtype=float).copy()
keep = 1 - soft * (1 - INSIDE)
px[..., :3] = 255 - (255 - px[..., :3]) * keep
Image.fromarray(px.round().astype('uint8'), 'RGBA').save(FILE, optimize=True)
