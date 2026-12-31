# The style, for a new Astra chat

You have not seen the game before. Look at these before you paint, and lay your new picture beside them before you hand it over.

- `coord/img/astra-style.jpg`: three leotards, clothes, furniture and gym apparatus that are in the game.
- `coord/img/art02-style.jpg`: three pets, a plush toy, a rug and small things.
- `art-tasks/STYLE.md` (house style) and `docs/asset-spec.md` (canvas, layers, colours, checks) on `integrate/alea2`.

**Two looks, do not mix them.** Clothes: soft cloth painting that lies on her body, thin darker edge in the cloth's own colour. Things
and pets: rounded, soft 3D with small highlights, no outline.

**What has gone wrong before, check each one:**

1. Clothes: grey edges or grey stumps at neck, wrists and hem when the clothes are white or yellow. Try white, yellow and black.
2. Clothes: holes, or skin showing at the side of the waist. The edge follows the old leotard to the pixel.
3. Clothes: a pattern that is too dark. White in the file is the colour she picks, so most of the cloth is nearly white.
4. Clothes: painted skin in the file. See-through cloth is a light colour with low alpha, not skin colour.
5. A new shape at the shoulder or the leg opening breaks when she lifts her arms or bends her knees.
6. Things: seen too much from above or from the side. Front, with a little of the top, like the bed. Feet on one level line.
7. Leftover green at the edges, or a shadow on the ground painted into the picture.

**After the first two leotards: stop and open the PR as a draft with a picture of them on her.** Lead answers OK or what to change, on the
PR. Then paint the other six.
