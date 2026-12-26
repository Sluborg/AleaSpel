"""Gives a pet's eyes back their own white.

split-pet.mjs counts everything light and grey as fur, so the white of the eye and the glints in it
took the fur colour. Inside the eyes below, the face layer gets the whole picture, untinted.
Run once on a freshly split pet (PNG or WebP): python3 scripts/art/pet-eyes.py cat [dog ...]
A second run changes nothing more. A new pet needs its two eyes here (and a glint on the nose, if it has one): points along the middle of the
lid line, in the 1024 picture. Hair that lies over the eye stays outside.

--shade gives the grey shadows on the body (from SHADE and down) back to the fur layer, so they take
the fur colour instead of staying grey. Only for pets where they look like a stain.
--collar also lets the ends of a painted collar sink into the fur, for pets wider than the collar.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PETS = Path(__file__).resolve().parents[2] / "public/assets/pets"
SIZE = 1024
EYES = {
    "cat": [
        [(371, 372), (376, 352), (388, 336), (404, 321), (424, 316), (448, 320), (466, 336), (474, 356), (479, 380), (479, 406), (460, 414), (436, 419), (412, 417), (394, 408), (380, 394)],
        [(585, 398), (585, 372), (590, 348), (600, 328), (618, 311), (640, 308), (664, 315), (682, 332), (691, 350), (692, 368), (686, 384), (672, 400), (652, 410), (628, 412), (604, 406)],
        [(532, 424), (536, 417), (546, 415), (556, 418), (557, 426), (546, 430), (536, 429)],  # the nose glint
    ],
    "dog": [
        [(382, 294), (386, 274), (400, 256), (420, 244), (440, 243), (457, 250), (469, 268), (474, 290), (474, 307), (462, 318), (442, 326), (420, 328), (400, 322), (387, 310)],
        [(594, 266), (595, 244), (602, 228), (616, 219), (636, 219), (654, 228), (668, 242), (677, 258), (678, 272), (672, 286), (658, 295), (636, 299), (612, 294), (597, 284)],
    ],
    "rabbit": [
        [(382, 450), (386, 430), (398, 412), (416, 403), (432, 405), (446, 418), (453, 436), (455, 458), (454, 478), (434, 481), (412, 478), (394, 470), (385, 462)],
        [(570, 458), (571, 436), (578, 418), (592, 405), (608, 403), (626, 411), (638, 428), (643, 446), (641, 462), (628, 475), (608, 480), (588, 480), (572, 478)],
    ],
    "guinea": [
        [(344, 355), (346, 332), (358, 314), (376, 299), (396, 296), (413, 304), (420, 320), (422, 338), (408, 356), (390, 376), (384, 390), (368, 389), (351, 379)],
        [(606, 334), (607, 314), (618, 300), (634, 296), (650, 302), (664, 316), (673, 336), (676, 356), (672, 376), (658, 389), (642, 390), (634, 384), (624, 368), (614, 354)],
    ],
    "hamster": [
        [(360, 349), (367, 324), (378, 304), (396, 290), (416, 287), (434, 294), (445, 310), (449, 334), (448, 364), (438, 374), (414, 380), (388, 375), (369, 366)],
        [(600, 360), (599, 334), (605, 310), (616, 294), (632, 287), (652, 289), (670, 302), (682, 322), (688, 344), (684, 362), (666, 374), (640, 379), (616, 374)],
    ],
    "pony": [
        [(323, 282), (327, 262), (338, 246), (356, 238), (372, 242), (384, 256), (391, 276), (394, 296), (390, 310), (368, 315), (344, 310), (328, 298)],
        [(498, 310), (500, 288), (506, 268), (518, 252), (534, 246), (550, 252), (562, 268), (567, 286), (564, 302), (552, 315), (532, 323), (508, 319), (499, 315)],
    ],
}

SHADE = {"cat": 560}


def smooth(points, steps=8):
    """A closed curve through the points (Catmull-Rom)."""
    n = len(points)
    out = []
    for i in range(n):
        a, b, c, d = (np.array(points[(i + k) % n], float) for k in (-1, 0, 1, 2))
        for t in np.linspace(0, 1, steps, endpoint=False):
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3)))
    return out


def eye_mask(eyes):
    big = Image.new("L", (SIZE * 4, SIZE * 4))
    draw = ImageDraw.Draw(big)
    for eye in eyes:
        draw.polygon([(x * 4 + 2, y * 4 + 2) for x, y in smooth(eye)], fill=255)
    small = big.resize((SIZE, SIZE), Image.BOX).filter(ImageFilter.GaussianBlur(0.8))
    return np.array(small).astype(float) / 255


def find(name):
    return next(p for p in (PETS / f"{name}.png", PETS / f"{name}.webp") if p.exists())


def load(path):
    return np.array(Image.open(path).convert("RGBA")).astype(float)


def save(path, data):
    img = Image.fromarray(data.clip(0, 255).round().astype("uint8"))
    img.save(path, **({"quality": 90, "alpha_quality": 100, "method": 6} if path.suffix == ".webp" else {}))


def eyes(species):
    path = find(f"pet_{species}_face")
    fur, face = load(find(f"pet_{species}_fur")), load(path)
    a = face[..., 3:] / 255
    m = eye_mask(EYES[species])[..., None]
    whole = np.maximum(a, m + (1 - m) * a)
    # What shows through the old face layer is the untinted picture itself: nothing else changes.
    rgb = (face[..., :3] * a + fur[..., :3] * (whole - a)) / np.maximum(whole, 1e-6)
    save(path, np.dstack([rgb, whole * 255]))


def shade(species):
    path = find(f"pet_{species}_face")
    face = load(path)
    rgb = face[..., :3]
    grey = ((45 - (rgb.max(-1) - rgb.min(-1))) / 20).clip(0, 1)
    face[..., 3] *= 1 - grey * ((np.arange(SIZE)[:, None] - SHADE[species]) / 30).clip(0, 1)
    save(path, face)


def collar(species, soft=52):
    path = find(f"pet_{species}_collar")
    img = load(path)
    xs = np.nonzero((img[..., 3] > 60).any(axis=0))[0]
    x = np.arange(SIZE)[None, :]
    edge = np.minimum(x - xs.min(), xs.max() - x)
    t = (edge / soft).clip(0, 1)
    img[..., 3] *= t * t * (3 - 2 * t)
    save(path, img)


if __name__ == "__main__":
    names = [a for a in sys.argv[1:] if not a.startswith("--")]
    for name in names:
        (collar if "--collar" in sys.argv else shade if "--shade" in sys.argv else eyes)(name)
        print("done", name)
