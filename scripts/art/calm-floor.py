#!/usr/bin/env python3
"""Evens out the light on the floor of a room painting.

RoomScene draws the floor deeper than it is painted and mirrors it sideways, so patches of light
from the windows turn into long stripes. This keeps the boards and takes the patches away.

Usage: python3 scripts/art/calm-floor.py <in> <out.webp> <first floor row>
"""
import sys
import numpy as np
from PIL import Image


def blur(a, sigma, axis):
    r = int(sigma * 3)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r, r)
    a = np.pad(a, pad, mode="reflect")
    return np.apply_along_axis(lambda v: np.convolve(v, k / k.sum(), "valid"), axis, a)


src, out, row = sys.argv[1], sys.argv[2], int(sys.argv[3])
img = np.asarray(Image.open(src).convert("RGB")).astype(float)
floor = img[row:]
light = blur(blur(floor, 22, 1), 9, 0)
# The colour of the boards out of the light, row by row.
even = blur(np.percentile(light, 25, axis=1, keepdims=True), 30, 0)
calm = floor * (even / np.maximum(light, 1))
ease = np.clip(np.arange(len(floor)) / 6, 0, 1)[:, None, None]  # no seam at the skirting board
img[row:] = floor * (1 - ease) + calm * ease
Image.fromarray(np.clip(img, 0, 255).astype("uint8")).save(out, quality=88, method=6)
