# Pieces cut or moved from delivered wardrobe art (nothing is painted), as items of their own:
#   shoes_boots_front, shoes_snow_front   the boot without the back of its shaft, which goes behind her leg
#   skirt_tutu_low                        the tutu lower down, for under a jacket or a long top
# Usage: python3 scripts/art/pieces.py, then npm run art:thumbs
from PIL import Image

ROOT = 'public/assets/wardrobe/'


def front(src, out, closed):
    """Everything from row `closed` (where the front rim meets the sides) down."""
    im = Image.open(ROOT + src).convert('RGBA')
    im.paste((0, 0, 0, 0), (0, 0, im.width, closed))
    im.save(ROOT + out)


front('shoes/shoes_boots_tint.png', 'shoes/shoes_boots_front_tint.png', 1277)
front('shoes/shoes_snow.png', 'shoes/shoes_snow_front.png', 1275)

tutu = Image.open(ROOT + 'bottoms/skirt_tutu_tint.png').convert('RGBA')
low = Image.new('RGBA', tutu.size)
low.paste(tutu, (0, 86))
low.save(ROOT + 'bottoms/skirt_tutu_low_tint.png')
