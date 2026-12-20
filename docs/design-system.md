# AleaSpel editor design system

Edit [theme.json](../src/ui/theme.json) first. Phaser uses 720 × 1280 design units.
Use paint() for numeric fills and the original strings for text and CSS. Config re-exports
the shared sizes, font and colours for existing scenes.

## Colour and hierarchy

Use berry (#BC3475) for primary or selected actions, paper (#FFFBFD) and plum (#473261)
for alternatives, mint (#287867) for success. Pressed berry becomes #902356. Light controls
press to lavender (#EEE4FA). Use a line (#D7C6EB) on pale surfaces, white letters on
dark fills, night (#2B1A3D) for dark panels and blush (#FFEDF5) behind wardrobe previews.
Accent pink marks the chosen item. Pair colour with an outline or a change of label.
The secondaryKey and successKey colours only translate legacy calls into tones.

## Layout and type

Use bold system sans. Start with 48 for titles, 40 for default buttons, 30 for actions,
26 for tabs and 24 for supporting text. Check the longest Swedish label at 412 × 915.
Leave 8 units between controls, 24 inside fields and 40 at dialog edges.
Use a 38 radius for sheets, 24 for inputs and half the short side for pills.

Reserve at least 110 × 110 per touch target including compact actions. At 360 CSS px
wide this gives 55 px with width-limited scaling. Reflow or page dense choices.
Keep targets separate. A scroll past 12 units cancels selection in a scrolling list.
Use ScrollList.wasDragged() before applying a tap. Verify drag-off releases do nothing.

## Words and pictures

Use text-only pills. Keep art in item previews, never inside an action label.
The shared back arrow is navigation. Keep it in the upper left. Use one familiar
Swedish word when possible, such as “Klar”, “Ångra” or “Fler”. Keep “Garderob”
for clothing and “Ansikte” for face editing. Give one short, concrete prompt such
as “Gnid på kinderna!” and offer another try without blame or loss.
