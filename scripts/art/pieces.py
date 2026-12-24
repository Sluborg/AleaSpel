# Pieces cut or moved from delivered wardrobe art (nothing is painted), as items of their own:
#   shoes_boots_front, shoes_snow_front   the boot without the back of its shaft, which goes behind her leg
#   skirt_tutu_low                        the tutu lower down, for under a jacket or a long top
#   bg_team_room                          the wallpaper stripes go on to the top edge
# Usage: python3 scripts/art/pieces.py, then npm run art:thumbs
import numpy as np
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


def wallpaper():
    """bg_team_room: the wallpaper's stripes began below the top edge, so they stopped in mid-wall on
    tall phones. The clean strip under the window is moved up to the top, around the two stars."""
    file = 'public/assets/backdrops/bg_team_room.webp'
    room = np.asarray(Image.open(file).convert('RGB')).copy()
    strip = room[752:760].mean(axis=0)
    starts, stars = 86, [(118, 160), (560, 602)]
    if abs(room[0] - strip).max() < 12:
        return  # done already, or the painting has them
    top = np.repeat(strip[None], starts, axis=0).round().astype(np.uint8)
    for left, right in stars:
        top[68:, left:right] = room[68:starts, left:right]
    room[:starts] = top
    Image.fromarray(room).save(file, quality=95, method=6)


wallpaper()
