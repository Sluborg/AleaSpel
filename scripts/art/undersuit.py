"""What she has on under her clothes: takes the grey suit off the master and makes garments of it.

The master stays as it is. From it come, with the same light and the same outline:
  base/bare.png    her with the painted hair, base/bald.png her without: arms and legs in her own skin.
                   A white leotard always stays on her, in the picture itself.
  wardrobe/undersuit/*_tint.png   the grey suit as garments to put on and colour.
Nothing is painted. Run after scripts/art/hair/build.py, then `npm run art:thumbs`:
    python3 scripts/art/undersuit.py
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "public/assets"
LICENSE = "Project-owned, AI-generated for AleaSpel"
SOURCE = "scripts/art/undersuit.py (the suit of assets/source/base/master.png)"
SKIN = np.array([253, 208, 181]) / 255  # her hands and feet
SHADE = np.array([0.75, 1.35, 1.6])  # skin gets redder where it gets darker


def read(path):
    return np.asarray(Image.open(path).convert("RGBA")).astype(np.float32) / 255


def save(px, name):
    path = ASSETS / name
    path.parent.mkdir(parents=True, exist_ok=True)
    out = np.round(px.clip(0, 1) * 255).astype(np.uint8)
    out[out[..., 3] == 0] = 0
    Image.fromarray(out).save(path, optimize=True)


master = read(ROOT / "assets/source/base/master.png")
rgb, alpha = master[..., :3], master[..., 3]
H, W = alpha.shape
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
D = np.abs(X - 511.5)  # from the middle line


deep = cv2.distanceTransform((alpha > 0.5).astype(np.uint8), cv2.DIST_L2, 5)  # from her outline


def suit():
    """(the edge of it across her skin, how much of each pixel is suit, how light it is there: 1 = its middle grey)."""
    hi, lo, lum = rgb.max(2), rgb.min(2), rgb.mean(2)
    sat = (hi - lo) / np.maximum(hi, 1e-3)
    grey = ((sat < 0.10) & (alpha > 0.02) & (Y > 375)).astype(np.uint8)
    grey = cv2.morphologyEx(grey, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    _, lab, stats, _ = cv2.connectedComponentsWithStats(grey)
    whole = lab == 1 + np.argmax(stats[1:, 4])
    skin = ~whole & (alpha > 0.9) & (sat > 0.15)
    # Her hands, feet and head: not the reddish bits of the outline.
    n, lab, stats, _ = cv2.connectedComponentsWithStats(skin.astype(np.uint8))
    skin = np.isin(lab, [i for i in range(1, n) if stats[i, 4] > 2000])
    # With its dark rim, which is not grey.
    rim = cv2.dilate(whole.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    m = (whole | (rim & (alpha > 0.02) & (Y > 375) & ~skin)).astype(np.float32)
    near = [cv2.dilate(z.astype(np.uint8), np.ones((13, 13), np.uint8)) for z in (whole, skin)]
    seam = (near[0] & near[1] & (Y > 385)).astype(np.float32)
    return seam, cv2.GaussianBlur(m, (0, 0), 1.0) * (alpha > 0), np.clip(lum / np.median(lum[whole]), 0, 1.12)


def under(line, soft=1.2):
    """1 below the line [(distance from the middle, y), ...], 0 above it."""
    d, y = zip(*line)
    return np.clip((Y - np.interp(D, d, y)) / soft + 0.5, 0, 1)


seam, m, light = suit()

# Arms: outside the crease at the armpit, and down along the gap to the body.
CREASE = [(446, 88), (470, 92), (500, 91), (530, 88), (560, 94), (600, 100), (640, 116), (700, 134), (900, 190)]
arm = np.clip(D - np.interp(Y, *zip(*CREASE)) + 0.5, 0, 1) * (Y < 830)
# Her shorts end above every hem there is, and her top without straps below every neckline.
hem = under([(0, 813), (22, 812), (60, 804), (124, 795)])
low = under([(0, 485), (58, 486), (74, 494), (84, 506), (92, 520), (100, 530)])
round_ = np.arange(0, 57)
scoop = under([(d, 400 + 57 * (1 - (d / 56) ** 2.4) ** 0.5) for d in round_] + [(57, 300), (512, 300)])
SIDE = [(300, 80), (440, 80), (458, 80.5), (474, 82.5), (488, 86), (502, 92), (512, 100)]  # to the armpit
straps = np.clip(np.interp(Y, *zip(*SIDE)) - D + 0.5, 0, 1)
straps[Y > 512] = 1
body = (1 - arm) * (1 - hem)
strapless = body * low
# What is always there: a little inside her leotards, so it never shows beside them.
always = np.min([read(ASSETS / f"wardrobe/onepiece/{n}_tint.png")[..., 3] for n in
                 ("leotard_basic", "leotard_sleeveless", "leotard_longsleeve")], axis=0) > 0.9
always = cv2.morphologyEx((always & (low > 0.5)).astype(np.float32), cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
always = cv2.erode(always, np.ones((5, 5), np.uint8))
always = cv2.GaussianBlur(always, (0, 0), 0.8)
vest = body * scoop * straps
legs = (Y > 760) * hem

skin = SKIN * np.where(light[..., None] > 1, 1 + (light[..., None] - 1) * 0.6, light[..., None] ** SHADE)
cloth = np.repeat(np.clip(light * 0.97, 0, 1)[..., None], 3, 2)


def edge(cover):
    """A thin darker line where cloth ends on her skin, like on her other clothes."""
    inside = cv2.erode(cover.astype(np.float32), np.ones((3, 3), np.uint8))
    return 1 - 0.22 * np.clip(cover - inside, 0, 1)[..., None]


def bare(px):
    out = px.copy()
    c = always[..., None]
    on = skin * (1 - c) + cloth * c
    out[..., :3] = px[..., :3] * (1 - m[..., None]) + on * m[..., None]
    # Where the suit ended at her neck, wrists and ankles its edge is a line across her skin. Inside the
    # outline of her arm it becomes the skin on both sides of it.
    whole = ((seam < 0.5) & (deep > 5)).astype(np.float32)
    blur = lambda v: cv2.GaussianBlur(v, (0, 0), 5)
    near = blur(out[..., :3] * whole[..., None]) / np.maximum(blur(whole), 1e-3)[..., None]
    k = (cv2.GaussianBlur(seam, (0, 0), 1.2) * np.clip((deep - 1.5) / 1.5, 0, 1))[..., None]
    out[..., :3] = out[..., :3] * (1 - k) + near * k
    return out


ITEMS = {
    "under_vest": vest,
    "under_vest_low": strapless,
    "under_legs": np.minimum(vest + legs, 1),
    "under_legs_low": np.minimum(strapless + legs, 1),
    "under_sleeves": 1 - hem,
    "under_full": np.ones_like(m),
}

if __name__ == "__main__":
    save(bare(master), "base/bare.png")
    bald = ASSETS / "base/bald.png"
    save(bare(np.dstack([read(bald)[..., :3], read(bald)[..., 3]])), "base/bald.png")
    rows = [{"id": "base_bare", "category": "base", "layer": "body", "file": "base/bare.png",
             "tintable": False, "license": LICENSE, "source": SOURCE}]
    for name, cover in ITEMS.items():
        file = f"wardrobe/undersuit/{name}_tint.png"
        a = m * cover * alpha
        a[a < 0.02] = 0
        save(np.dstack([cloth * edge(cover), a]), file)
        rows.append({"id": name, "category": "undersuit", "layer": "undersuit", "file": file,
                     "tintable": True, "license": LICENSE, "source": SOURCE})
    path = ASSETS / "manifest.json"
    manifest = json.loads(path.read_text("utf-8"))
    ids = {r["id"] for r in rows}
    manifest["assets"] = [a for a in manifest["assets"] if a["id"] not in ids] + rows
    path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", "utf-8")
