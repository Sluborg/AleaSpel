"""Builds the hair art: the bald base and every hairstyle, straight into public/assets.

    python -m venv .venv && .venv/bin/pip install numpy opencv-python-headless pillow
    .venv/bin/python scripts/art/hair/build.py [hair_long ...]

Run from the repo root, then `npm run validate:art`. Same input gives the same files (every style
has a fixed seed). Adding a style = one function in styles.py plus a row in STYLES, and a build.
"""

import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from base import poly
from styles import STYLES, Head, paint

ROOT = Path("public/assets")
LICENSE = "Project-owned, painted in code for AleaSpel"
SOURCE = "scripts/art/hair (strand painter; crown and skin derived from assets/source/base/master.png)"


def clean(px):
    """No specks: loose bits under 40 px go."""
    n, lab, stats, _ = cv2.connectedComponentsWithStats((px[..., 3] > 0).astype(np.uint8), connectivity=4)
    small = np.isin(lab, [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] < 40])
    px[small] = 0
    return px


# The front of the sun hat: everything above its front rim, plus the shaded strip over the forehead.
# The rest of the brim is behind the head, so loose hair must fall in front of it.
SUN_HAT_FRONT = [
    (200, 40), (840, 40), (840, 300), (790, 272), (740, 245), (700, 230), (660, 210), (620, 196), (620, 226),
    (405, 226), (405, 159), (380, 162), (340, 176), (300, 193), (250, 222), (200, 260),
]  # fmt: skip


def hat_front():
    px = np.array(Image.open(ROOT / "wardrobe/acc_head/hat_sun_tint.png").convert("RGBA"))
    # The slit in the band (a hole in the art) gets the colour around it.
    solid = cv2.morphologyEx((px[..., 3] > 0).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((15, 15)))
    solid[176:] = 0
    hole = ((solid > 0) & (px[..., 3] < 250)).astype(np.uint8)
    hole[:, :470] = hole[:, 575:] = 0
    hole[:150] = 0
    rgb = cv2.inpaint(px[..., :3].copy(), cv2.dilate(hole, np.ones((3, 3))), 4, cv2.INPAINT_TELEA)
    px[hole > 0] = np.dstack([rgb, np.full(rgb.shape[:2], 255, np.uint8)])[hole > 0]
    px[poly(SUN_HAT_FRONT)[..., None].repeat(4, 2) < 0.5] = 0
    return px


def save(px, file):
    path = ROOT / file
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(px).save(path, optimize=True)


def one(name):
    places = {}
    back, front, *strands = paint(name, Head())
    for layer, px, who, end in [("hair_back", back, strands[0], "_back"), ("hair_front", front, strands[1], "")]:
        px = clean(px)
        save(px, f"wardrobe/{layer}/{name}{end}_tint.png")
        who[px[..., 3] == 0] = 0
        path = ROOT / f"strands/{name}{end}.webp"
        path.parent.mkdir(parents=True, exist_ok=True)
        # Only the part with strands on it; `at` in the manifest says where on the master that lies.
        x, y, w, h = cv2.boundingRect((who[..., 0] > 0).astype(np.uint8))
        Image.fromarray(who[y : y + h, x : x + w]).save(path, lossless=True, method=6)
        places[f"{name}{end}"] = [x, y]
    return name, places


def row(id_, category, layer, file, tintable):
    return {"id": id_, "category": category, "layer": layer, "file": file, "tintable": tintable,
            "license": LICENSE, "source": SOURCE}


if __name__ == "__main__":
    names = sys.argv[1:] or list(STYLES)
    if not sys.argv[1:]:
        # Then run scripts/art/undersuit.py: it takes the grey suit off the new bald base.
        save(clean(Head().bald), "base/bald.png")
        save(clean(hat_front()), "wardrobe/acc_head/hat_sun_front_tint.png")
    with ProcessPoolExecutor(3) as pool:
        at = {}
        for name, places in pool.map(one, names):
            at |= places
            print(name)
    path = ROOT / "manifest.json"
    manifest = json.loads(path.read_text("utf-8"))
    rows = [row("base_bald", "base", "body", "base/bald.png", False),
            row("hat_sun_front", "acc_head", "acc_head", "wardrobe/acc_head/hat_sun_front_tint.png", True)]
    for n in STYLES:
        rows.append(row(n, "hair_front", "hair_front", f"wardrobe/hair_front/{n}_tint.png", True))
        rows.append(row(f"{n}_back", "hair_back", "hair_back", f"wardrobe/hair_back/{n}_back_tint.png", True))
        for id_ in (n, f"{n}_back"):
            old = next((a.get("at") for a in manifest["assets"] if a["id"] == f"{id_}_strands"), None)
            rows.append({**row(f"{id_}_strands", "strands", "strands", f"strands/{id_}.webp", False), "at": at.get(id_, old)})
    ids = {r["id"] for r in rows}
    manifest["assets"] = [a for a in manifest["assets"] if a["id"] not in ids] + rows
    path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", "utf-8")
