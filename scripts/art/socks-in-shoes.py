"""Socks that stay inside her shoes, and a calm lining in the ballet flats.

The foot of a sock was two or three pixels wider than the low shoes, so a strip of its colour ran down
the outside of the shoe. Every row of the foot is squeezed until the narrowest shoe covers it; it never
gets narrower than her bare foot. The lining of the ballet flats was left in dark blocks where the foot
was cut out of the source picture: the same place, in one even shade.

python3 scripts/art/socks-in-shoes.py   (reads the first pictures from git, can run again)
"""
import io
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FIRST = "5b2ac93"
ART = "public/assets/wardrobe/"
# Low shoes, and the row from which each goes all the way round the foot.
LOW = {"shoes_ballet": 1338, "shoes_gym": 1350, "shoes_strap": 1368, "shoes_sandals": 1382, "slippers_gym": 1346}
SOCKS = ["socks_ankle", "socks_frill", "socks_knee"]
FEET = [(380, 512), (512, 650)]  # columns
TOP, FULL, END = 1338, 1352, 1441  # rows: from here, fully from here, the sole
LINING = 128


def first(path):
    raw = subprocess.check_output(["git", "show", f"{FIRST}:{path}"], cwd=ROOT)
    return np.array(Image.open(io.BytesIO(raw)).convert("RGBA")).astype(float)


def save(a, path):
    a[a[..., 3] < 1] = 0
    Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8)).save(ROOT / path, optimize=True)


def smooth(v, r):
    n = np.arange(-3 * r, 3 * r + 1)
    k = np.exp(-(n**2) / (2 * r * r))
    return np.convolve(np.pad(v, 3 * r, mode="edge"), k / k.sum(), mode="valid")


def edges(row, x0, x1):
    """The outline of a row, with parts of a pixel."""
    a = row[x0:x1] / 255
    i = np.where(a > 0.1)[0]
    if not len(i):
        return None
    return x0 + i[0] + 1 - a[i[0]], x0 + i[-1] + a[i[-1]]


def socks():
    shoes = [(first(f"{ART}shoes/{s}_tint.png")[..., 3], row) for s, row in LOW.items()]
    body = first("public/assets/base/master.png")[..., 3]
    for name in SOCKS:
        path = f"{ART}socks/{name}_tint.png"
        sock = first(path)
        out = sock.copy()
        most = 0
        for x0, x1 in FEET:
            rows = [y for y in range(TOP, END) if edges(sock[y, :, 3], x0, x1)]
            goal = []
            for y in rows:
                lo, hi = edges(sock[y, :, 3], x0, x1)
                want = [lo, hi]
                for shoe, row in shoes:
                    e = edges(shoe[y], x0, x1)
                    if e and y >= row:
                        want = [max(want[0], e[0] + 1), min(want[1], e[1] - 1)]
                bare = edges(body[y], x0, x1)
                if bare:
                    want = [min(want[0], max(lo, bare[0] - 0.5)), max(want[1], min(hi, bare[1] + 0.5))]
                k = min(1, (y - TOP) / (FULL - TOP))
                goal.append(((want[0] - lo) * k, (hi - want[1]) * k))
            left, right = (smooth(np.array([max(v[max(0, i - 4) : i + 5]) for i in range(len(v))]), 3) for v in zip(*goal))
            for y, dl, dr in zip(rows, left, right):
                lo, hi = edges(sock[y, :, 3], x0, x1)
                most = max(most, dl, dr)
                xs = np.arange(x0, x1) + 0.5
                src = lo + (xs - lo - dl) * (hi - lo) / (hi - lo - dl - dr)
                at = np.arange(x0, x1) + 0.5
                a = sock[y, x0:x1, 3]
                alpha = np.interp(src, at, a, 0, 0)
                for c in range(3):
                    mix = np.interp(src, at, sock[y, x0:x1, c] * a, 0, 0)
                    out[y, x0:x1, c] = np.where(alpha > 0.5, mix / np.maximum(alpha, 0.5), 0)
                out[y, x0:x1, 3] = alpha
        save(out, path)
        print(name, "narrower by at most", round(most, 1), "px a side")


def lining():
    """A light rim, then one shade as far in as the dark blocks went, with a smooth edge."""
    path = f"{ART}shoes/shoes_ballet_tint.png"
    shoe = first(path)
    grey, alpha = shoe[..., 0].copy(), shoe[..., 3].copy()
    rows = np.arange(1329, 1386)
    for x0, x1 in FEET:
        for side in (1, -1):
            outline = np.array([edges(alpha[y], x0, x1)[0 if side > 0 else 1] for y in rows])
            wide = []
            for y, edge in zip(rows, outline):
                start = int(edge) if side > 0 else int(np.ceil(edge)) - 1
                wide.append(next((n for n in range(2, 22) if alpha[y, start + side * n] < 60), 22))
            wide = smooth(np.array([np.median(wide[max(0, i - 6) : i + 7]) for i in range(len(wide))]), 5)
            for y, edge, w in zip(rows, outline, wide):
                down = (y - rows[0]) / len(rows)
                rim = 1.8 + 1.8 * down + max(0, y - 1368) ** 2 * 0.045  # rounds off by the bow
                w = min(w, 1.5 + (y - rows[0]) * 0.9)
                start = int(edge) if side > 0 else int(np.ceil(edge)) - 1
                for i in range(0, 22):
                    x = start + side * i
                    n = side * (x + 0.5 - edge)  # from the outline, with parts of a pixel
                    if n < 0.9:
                        continue
                    if n > w and grey[y, x] > 200 and alpha[y, x] > 250 and down > 0.8:
                        break  # the bow
                    dark = np.clip(n + 0.5 - rim, 0, 1)
                    shoe[y, x, :3] = 240 * (1 - dark) + LINING * dark
                    shoe[y, x, 3] = 255 * np.clip(w - n + 0.5, 0, 1)
    save(shoe, path)


socks()
lining()
