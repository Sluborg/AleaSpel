"""Mends small faults of the first cut in a few clothes: pinholes inside the cloth that let what is
under shine through, and loose crumbs beside it. A hole gets the shade of the cloth round it, a crumb
is cut away. Nothing is painted, and big openings (for a foot, a neck) stay.
A second run changes nothing more: python3 scripts/art/mend-holes.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

WARDROBE = Path(__file__).resolve().parents[2] / "public/assets/wardrobe"
ITEMS = [
    "onepiece/dress_rose",
    "tops/top_sailor",
    "tops/top_bow",
    "shoes/shoes_strap",
    "acc_bag/bag_small",
    "acc_head/hat_frost",
    "acc_neck/scarf_frost",
    "acc_wrist/mittens_frost",
]
HOLE = 500  # pixels, at most
CRUMB = 120
# Splinters that hang on to the strap, beside her ankles: x from, to, and y from, to.
SPLINTERS = {
    "shoes/shoes_strap": [(414, 422, 1332, 1356), (468, 476, 1332, 1356), (547, 555, 1332, 1356), (601, 610, 1332, 1356)]
}

# Cloth that is half see-through right out to its edge, in the same kind of box: made solid.
SHEER = {"acc_bag/bag_small": [(440, 520, 440, 520)]}

# The strap behind her back: over a jacket it was a loose spike. Below the line (x, y) to (x, y) is the bag.
BEHIND = {"acc_bag/bag_small": (566, 667, 632, 661)}


def pieces(m: np.ndarray) -> list[np.ndarray]:
    """The connected parts of a mask, as lists of (y, x)."""
    left = m.copy()
    found = []
    for start in zip(*np.nonzero(m)):
        if not left[start]:
            continue
        left[start] = False
        todo, part = [start], []
        while todo:
            y, x = todo.pop()
            part.append((y, x))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    at = (y + dy, x + dx)
                    if 0 <= at[0] < m.shape[0] and 0 <= at[1] < m.shape[1] and left[at]:
                        left[at] = False
                        todo.append(at)
        found.append(np.array(part))
    return found


for item in ITEMS:
    path = WARDROBE / f"{item}_tint.png"
    a = np.array(Image.open(path).convert("RGBA"))
    for x0, x1, y0, y1 in SPLINTERS.get(item, []):
        a[y0:y1, x0:x1] = 0
    if item in BEHIND:
        x0, y0, x1, y1 = BEHIND[item]
        ys, xs = np.mgrid[0 : a.shape[0], 0 : a.shape[1]]
        above = ys < y0 + (xs - x0) * (y1 - y0) / (x1 - x0)
        a[above & (ys > 620) & (xs > 547 + (ys - 620) * 0.52 + 3)] = 0
    for x0, x1, y0, y1 in SHEER.get(item, []):
        part = a[y0:y1, x0:x1, 3]
        part[part >= 48] = 255
    crumbs = [p for p in pieces(a[..., 3] > 0) if len(p) <= CRUMB]
    for p in crumbs:
        a[p[:, 0], p[:, 1]] = 0
    holes = [p for p in pieces(a[..., 3] < 250) if len(p) <= HOLE]
    for p in holes:
        a[p[:, 0], p[:, 1], 3] = 0
    todo = {(y, x) for p in holes for y, x in p}
    while todo:  # from the edge inwards, each the mean of its finished neighbours
        ring = {}
        for y, x in todo:
            box = a[y - 1 : y + 2, x - 1 : x + 2].reshape(-1, 4)
            near = box[box[:, 3] >= 250]
            if len(near) >= 3:
                ring[(y, x)] = near[:, :3].mean(0).round()
        for at, colour in ring.items():
            a[at][:3] = colour
            a[at][3] = 255
        todo -= ring.keys()
        if not ring:
            break
    Image.fromarray(a).save(path, optimize=True)
    print(item, len(crumbs), "crumbs,", len(holes), "holes")
