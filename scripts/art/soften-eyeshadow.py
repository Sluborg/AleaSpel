"""The soft eye shadow ran down as a point beside her nose: its inner end fades out before that.

Reads the first one from git, so it can run again: python3 scripts/art/soften-eyeshadow.py
"""
import io
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FILE = "public/assets/wardrobe/eyeshadow/shadow_soft_tint.png"
first = subprocess.check_output(["git", "show", f"c0a26c0:{FILE}"], cwd=ROOT)
a = np.array(Image.open(io.BytesIO(first)).convert("RGBA"))
from_middle = np.abs(np.arange(a.shape[1]) - 512)
share = ((from_middle - 17) / 22).clip(0, 1)
share = share * share * (3 - 2 * share)
a[..., 3] = (a[..., 3] * share[None, :]).round()
a[a[..., 3] == 0] = 0
Image.fromarray(a).save(ROOT / FILE, optimize=True)
