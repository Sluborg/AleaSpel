"""Makes the hair bow whole. Its source hides one half behind her ear, so the picture had one loop and
one tail. The other half here is the first one mirrored in the knot; nothing is painted.
Reads the half from git, so it can be run again: python3 scripts/art/whole-bow.py
"""
import io
import subprocess
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HALF = "c0a26c0:public/assets/wardrobe/acc_head/bow_hair_tint.png"
OUT = Path(__file__).resolve().parents[2] / "public/assets/wardrobe/acc_head/bow_hair_tint.png"
KNOT = (567.5, 170.5)
UPRIGHT = 27  # degrees the half leans
LEAN = 14  # and the whole bow, with the side of her head
AT = (581, 168)  # the knot on her hair
SIZE = 0.92
ZOOM = 8
SIDE = 180  # of the working picture, on her

half = Image.open(io.BytesIO(subprocess.check_output(["git", "show", HALF]))).convert("RGBA")
# Premultiplied, or the empty pixels darken the edges.
part = half.convert("RGBa").transform(
    (SIDE * ZOOM, SIDE * ZOOM),
    Image.Transform.AFFINE,
    (1 / ZOOM, 0, KNOT[0] - SIDE / 2, 0, 1 / ZOOM, KNOT[1] - SIDE / 2),
    Image.Resampling.BICUBIC,
)
part = part.rotate(UPRIGHT, Image.Resampling.BICUBIC)
other = part.transpose(Image.Transpose.FLIP_LEFT_RIGHT)


def over(top: Image.Image, below: Image.Image) -> Image.Image:
    rest = top.getchannel("a").point(lambda v: 255 - v)
    dim = Image.merge("RGBa", [ImageChops.multiply(c, rest) for c in below.split()])
    return Image.merge("RGBa", [ImageChops.add(a, b) for a, b in zip(top.split(), dim.split())])


mid = SIDE * ZOOM / 2
knot_mask = Image.new("L", part.size)
rx, ry = 7.2 * ZOOM, 9.6 * ZOOM
ImageDraw.Draw(knot_mask).ellipse((mid - rx, mid - ry, mid + rx, mid + ry), fill=255)
knot_mask = knot_mask.filter(ImageFilter.GaussianBlur(ZOOM * 0.5))
knot = Image.merge("RGBa", [ImageChops.multiply(c, knot_mask) for c in part.split()])

whole = over(knot, over(part, other)).rotate(-LEAN, Image.Resampling.BICUBIC)
small = whole.resize((round(SIDE * SIZE),) * 2, Image.Resampling.BOX).convert("RGBA")
out = Image.new("RGBA", half.size)
out.paste(small, (round(AT[0] - small.width / 2), round(AT[1] - small.height / 2)))
out.save(OUT, optimize=True)
