"""Bald base and the master's own hair, both derived from the fixed master (never modified).

The master has its hair painted in. This script
  1. finds the hair pixels (soft edge against the skin),
  2. writes the bald base: the master with skin painted where the hair was and the bun removed,
  3. returns the hair as a greyscale, tintable layer (style hair_bun, and the crown that the
     slicked-back styles reuse).
Coordinates are master pixels (1024x1536).
"""

import cv2
import numpy as np
from PIL import Image

W, H = 1024, 1536
MASTER = "assets/source/base/master.png"
AXIS = 1023  # x mirrored = AXIS - x (measured: the face is symmetric around 511.5)

# Where hair can be. The inner edge runs a few pixels into the forehead (loose strands).
CROWN = [
    (396, 110), (628, 110), (628, 262), (607, 259), (603, 259), (598, 263), (594, 269), (591, 275),
    (588.5, 268), (588, 250), (583, 236), (574, 220), (566, 209), (556, 199), (545, 191),
    (530, 186), (520, 186), (514, 190), (508, 186), (497, 187), (484, 192), (470, 201),
    (456, 213), (446, 226), (438, 238), (435.5, 252), (434.5, 268), (433, 275), (430, 269),
    (425, 262), (420, 259), (414, 259), (396, 262),
]  # fmt: skip
BUN = [
    (576.5, 316), (579, 314.2), (587, 314), (591, 311.5), (594, 308), (612, 300), (612, 350), (552, 350),
    (557, 341.5), (563, 336.5), (568, 330.5), (572, 324.5),
]  # fmt: skip


# The forehead strip repainted on the bald base: the crown plus the loose strands below the hairline.
HAIRLINE = [
    (396, 110), (628, 110), (628, 262), (607, 259), (598, 263), (590, 276), (587, 262), (585, 247),
    (579, 236), (570, 229), (558, 217), (546, 206), (530, 199), (512, 197), (496, 199), (478, 206),
    (464, 215), (452, 226), (442, 236), (438, 245), (436, 262), (433, 276), (425, 262), (414, 259),
    (396, 262),
]  # fmt: skip


def poly(points, scale=8, blur=0.0):
    """Anti-aliased polygon mask (0..1) at master size."""
    s = scale // 2
    m = np.zeros((420 * s, W * s), np.uint8)
    cv2.fillPoly(m, [np.round(np.array(points) * s).astype(np.int32)], 255)
    a = cv2.resize(m, (W, 420), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    out = np.zeros((H, W), np.float32)
    out[:420] = a
    return cv2.GaussianBlur(out, (0, 0), blur) if blur else out


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def luma(rgb):
    return rgb @ np.array([0.299, 0.587, 0.114], np.float32)


def diffuse(rgb, known, steps=1500):
    """Fills unknown pixels smoothly from the known ones (push-pull, then relaxation)."""
    pyr = [(rgb * known[..., None], known)]
    while min(pyr[-1][1].shape) > 4:
        c, k = pyr[-1]
        size = (max(1, k.shape[1] // 2), max(1, k.shape[0] // 2))
        pyr.append((cv2.resize(c, size, interpolation=cv2.INTER_AREA), cv2.resize(k, size, interpolation=cv2.INTER_AREA)))
    fill = pyr[-1][0] / np.maximum(pyr[-1][1][..., None], 1e-6)
    for c, k in reversed(pyr[:-1]):
        up = cv2.resize(fill, (k.shape[1], k.shape[0]), interpolation=cv2.INTER_LINEAR)
        w = np.clip(k * 4, 0, 1)[..., None]
        fill = (c / np.maximum(k[..., None], 1e-6)) * w + up * (1 - w)
    for _ in range(steps):
        fill = np.where(known[..., None] > 0.5, rgb, cv2.blur(fill, (5, 5)))
    return fill


def split_master():
    """(bald RGBA, hair alpha 0..1, hair luma 0..1) from the master."""
    im = np.array(Image.open(MASTER).convert("RGBA")).astype(np.float32)
    rgb, alpha = im[..., :3], im[..., 3] / 255
    lum = luma(rgb)

    crown, bun = poly(CROWN), poly(BUN)
    # Against skin: hair is the dark side. Skin is about 215, hair 60-150.
    dark = 1 - smooth(lum, 150, 205)
    # Well inside the crown every pixel is hair, also the pale highlights and the parting.
    inner = cv2.erode(crown, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    a_crown = crown * np.maximum(dark, inner)
    hair = np.clip(np.maximum(a_crown, bun), 0, 1) * alpha

    # --- bald base ---
    out, out_a = rgb.copy(), alpha.copy()
    # The bun and the jaw behind it: take the clean left side, mirrored.
    mir, mir_a = rgb[:, ::-1], alpha[:, ::-1]
    mir, mir_a = np.roll(mir, 0, 1), np.roll(mir_a, 0, 1)
    k = np.clip(cv2.GaussianBlur(cv2.dilate(bun, np.ones((3, 3))), (0, 0), 0.7) * 1.4, 0, 1)
    k[:, :552] = 0
    out = out * (1 - k[..., None]) + mir * k[..., None]
    out_a = out_a * (1 - k) + mir_a * k

    # Skull: the head outline pulled in under the hair (10 px on top, 4 px at the ears).
    s = 4
    big = cv2.resize(alpha[:420], None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
    head = cv2.GaussianBlur((big > 0.5).astype(np.float32), (0, 0), 5 * s)
    dist = cv2.distanceTransform((head > 0.5).astype(np.uint8), cv2.DIST_L2, 5) / s
    dist = cv2.GaussianBlur(dist, (0, 0), 1.5 * s)
    yy = np.arange(420 * s, dtype=np.float32)[:, None] / s
    inset = 10 - 5.5 * smooth(yy, 200, 262)
    depth = dist - inset
    skull = np.zeros((H, W), np.float32)
    skull[:420] = cv2.resize(np.clip(depth * 1.0 + 0.5, 0, 1), (W, 420), interpolation=cv2.INTER_AREA)
    d = np.zeros((H, W), np.float32)
    d[:420] = cv2.resize(depth, (W, 420), interpolation=cv2.INTER_AREA)

    strip = poly(HAIRLINE)
    near = cv2.dilate(strip, np.ones((3, 3)))
    known = ((near < 0.02) & (out_a > 0.98) & (lum > 200)).astype(np.float32)
    known[:, :430] = known[:, 594:] = 0  # not the ears
    y0, y1, x0, x1 = 105, 330, 400, 624
    skin = out.copy()
    skin[y0:y1, x0:x1] = diffuse(out[y0:y1, x0:x1], known[y0:y1, x0:x1])
    skin = cv2.GaussianBlur(skin, (0, 0), 2.0)
    # The forehead colour carries on over the skull instead of the redder temples.
    yy = np.arange(H, dtype=np.float32)[:, None]
    forehead = np.median(rgb[205:222, 495:528].reshape(-1, 3), 0)
    up = smooth(-yy, -232, -196)[..., None]
    skin = skin * (1 - up) + forehead * up
    # Round shading and a thin contour like the rest of the skin.
    edge = np.exp(-np.maximum(d, 0) / 16)[..., None]
    skin = skin * (1 - 0.34 * edge * np.array([0.12, 0.72, 0.9]))
    line = np.clip(1.5 - np.abs(d - 0.6), 0, 1)[..., None] * 0.75
    skin = skin * (1 - line) + np.array([120, 52, 40], np.float32) * line

    c = cv2.GaussianBlur(strip, (0, 0), 1.6)
    c = np.where(strip > 0, np.maximum(c, smooth(cv2.GaussianBlur(strip, (0, 0), 3.0), 0.35, 0.75)), c)
    spots = cv2.dilate(((lum < 170) & (strip > 0.3)).astype(np.float32), np.ones((3, 3)))
    c = np.maximum(c, np.clip(cv2.GaussianBlur(spots, (0, 0), 0.8) * 1.6, 0, 1) * smooth(strip, 0, 0.4))
    out = out * (1 - c[..., None]) + skin * c[..., None]
    out_a = np.where(strip > 0.5, np.minimum(alpha, skull), out_a)
    # Hair outside the skull is gone, also its soft outline.
    zone = poly([(396, 105), (628, 105), (628, 256), (606, 256.5), (418, 256.5), (396, 256)])
    out_a = np.where(zone > 0.5, np.minimum(out_a, np.maximum(skull, 0)), out_a)

    bald = np.dstack([np.clip(out, 0, 255), np.clip(out_a, 0, 1) * 255])
    bald[bald[..., 3] < 2] = 0
    return np.round(bald).astype(np.uint8), hair, lum / 255


if __name__ == "__main__":
    import sys

    b, h, l = split_master()
    Image.fromarray(b).save(sys.argv[1])
