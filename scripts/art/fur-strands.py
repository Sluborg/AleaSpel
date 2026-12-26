"""Gives the light parts of a pet's fur their hairs back.

split-pet.mjs made the fur lighter and everything above white became one flat patch: a forehead or a
cheek without a single hair, next to painted fur. The strands are still in the source picture. Where
the fur is light they are taken from there, a little clearer, and the brightest parts come down so
they fit below white. The rest of the layer, and its outline, stay as they are.

python3 scripts/art/fur-strands.py [cat dog ...]   (reads the first layers from git, can run again)
"""
import io
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FIRST = "cfec847"
PETS = ["cat", "dog", "rabbit", "guinea", "hamster", "pony"]
KNEE = 196  # darker fur than this stays as it was
BRIGHT, TOP = 230, 248  # only what is brighter than BRIGHT comes down, to TOP at most
CLEARER = 1.6


def blur(a, r):
    n = np.arange(-3 * r, 3 * r + 1)
    k = np.exp(-(n**2) / (2 * r * r))
    k /= k.sum()
    for axis in (0, 1):
        a = np.apply_along_axis(lambda line: np.convolve(line, k, "same"), axis, a)
    return a


def box(mask):
    ys, xs = np.nonzero(mask)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


for pet in sys.argv[1:] or PETS:
    rel = f"public/assets/pets/pet_{pet}_fur.webp"
    first = subprocess.check_output(["git", "show", f"{FIRST}:{rel}"], cwd=ROOT)
    fur = np.array(Image.open(io.BytesIO(first)).convert("RGBA"))
    raw = np.array(Image.open(ROOT / f"assets/source/pets/pet_{pet}-raw.png").convert("RGB")).astype(float)
    corner = raw[4:12, 4:12].reshape(-1, 3).mean(0)
    far = np.abs(raw - corner).sum(2) > 120
    sx0, sy0, sx1, sy1 = box(far)
    x0, y0, x1, y1 = box(fur[..., 3] > 128)
    light = Image.fromarray((raw @ [0.299, 0.587, 0.114]).astype("float32"), "F")
    old = fur[..., 0].astype(float)
    solid = fur[..., 3] == 255
    known = solid & (old > 100) & (old < 240)

    def laid(at):
        """The source picture laid over the layer: its corner and its width and height there."""
        x, y, w, h = at
        kx, ky = (sx1 - sx0) / w, (sy1 - sy0) / h
        data = (kx, 0, sx0 - x * kx, 0, ky, sy0 - y * ky)
        size = (fur.shape[1], fur.shape[0])
        return np.asarray(light.transform(size, Image.AFFINE, data, Image.BICUBIC)).astype(float)

    def fits(at):
        return np.corrcoef(old[known], laid(at)[known])[0, 1]

    # The outline gives a first guess; then it is moved until the two pictures agree.
    at = (x0, y0, x1 - x0, y1 - y0)
    best = fits(at)
    for step in (8, 4, 2, 1, 0.5):
        moved = True
        while moved:
            moved = False
            for i in range(4):
                for d in (-step, step):
                    to = tuple(v + d * (j == i) for j, v in enumerate(at))
                    if (f := fits(to)) > best + 1e-5:
                        at, best, moved = to, f, True
    src = laid(at)
    mid = solid & (old > 120) & (old < 235) & (src > 0)
    gain = np.median(old[mid] / src[mid])
    want = src * gain
    # Blurred inside the pet only, so the background does not leak in at the edge.
    inside = (fur[..., 3] > 200).astype(float)
    soft = blur(want * inside, 9) / np.maximum(blur(inside, 9), 1e-3)
    strands = (want - soft) * CLEARER
    top = np.percentile(want[solid], 99.5)
    room = TOP - BRIGHT
    calm = np.where(soft > BRIGHT, BRIGHT + room * (1 - np.exp(-(soft - BRIGHT) / room)), soft)
    new = np.clip(calm + strands, 0, 255)
    share = np.clip((old - KNEE) / 30, 0, 1) * np.clip((blur(inside, 3) - 0.6) / 0.35, 0, 1)
    out = old * (1 - share) + new * share
    print(pet, f"gain {gain:.2f} fit {best:.3f} at {[float(v) for v in at]} top {top:.0f} flat {np.mean(old[solid] > 252):.2f} -> {np.mean(out[solid] > 252):.2f}")
    for c in range(3):
        fur[..., c] = out.round()
    Image.fromarray(fur).save(ROOT / rel, quality=92, method=6, alpha_quality=100, exact=True)
