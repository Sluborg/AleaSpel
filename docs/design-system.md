# AleaSpel editor design system

Edit [theme.json](../src/ui/theme.json) first. Phaser uses 720 × 1280 design units.
Use paint() for numeric fills and the original strings for text and CSS. Config re-exports
the shared sizes, font and colours for existing scenes.

## Colour and hierarchy

Use berry (#BC3475) for primary or selected actions, paper (#FFFBFD) and plum (#473261)
for alternatives, mint (#287867) for success. Pressed berry becomes #902356. Light controls
press to lavender (#EEE4FA). Use a line (#D7C6EB) on pale surfaces, white letters on
dark fills, night (#2B1A3D) for the shade behind a pop-up and blush (#FFEDF5) behind wardrobe previews.
Accent pink marks the chosen item. Pair colour with an outline or a change of label.
The secondaryKey and successKey colours only translate legacy calls into tones.

## Layout and type

Use bold system sans. Start with 48 for titles, 34 for buttons, 26 for tabs and 24
for supporting text. Check the longest Swedish label at 412 × 915.
Leave 8 units between controls, 24 inside fields and 40 at dialog edges.
Use a 38 radius for sheets, 24 for inputs and half the short side for pills.

Reserve at least 110 × 110 per touch target including compact actions. At 360 CSS px
wide this gives 55 px with width-limited scaling. Reflow or page dense choices.
Keep targets separate. A scroll past 12 units cancels selection in a scrolling list.
ScrollList and the shared tap rule handle this. Verify drag-off releases do nothing.

## Words and pictures

A button is a word, with one of our own painted icons before it when that says the same thing
(Mata: the bowl). Never an icon that needs explaining.
The shared back arrow is navigation. Keep it in the upper left. Use one familiar
Swedish word when possible, such as “Klar”, “Ångra” or “Fler”. Keep “Garderob”
for clothing and “Ansikte” for face editing. Give one short, concrete prompt such
as “Gnid på kinderna!” and offer another try without blame or loss.

## One behaviour everywhere

- **Tap:** press and release on the same thing. Use `createButton`, or `onTap` (`ui/tap.ts`) for
  other objects, never a bare `pointerup`. A press that became a scroll, pan or drag is no tap:
  lists and rooms call `cancelTap`. Only games and drawing react on `pointerdown`.
- **Buttons:** one height and one letter size everywhere (`createButton`). Only two others exist:
  `tab` for rows of choices and `huge` for the one button of a reaction game. Make a button wide
  enough for its word; alone it is 440 wide, two side by side are 290 each. An `icon` is optional.
- **Colours:** berry is the main thing to do or the selected tab, violet goes back, lavender is
  everything else.
- **Back:** the arrow leads to the place she just came from. From inside a place go on with `visit`
  (`BaseScene`), never `scene.start`: it keeps every place only once on the way back, so the arrow
  always ends at the menu.
- **One more:** a new gymnast or pet is `+ Ny` in the upper right corner, apart from the buttons for
  the one she sees.
- **Shadows:** what stands on a floor has a `groundShadow` (`ui/art.ts`); RoomScene adds it.
- **Pop-ups:** `openPanel` (`ui/Panel.ts`). Title on top, round ✕ in the upper right; a tap outside
  and the phone's back button close it too. Closing never changes or creates anything. The card
  is only as tall as its content.
- **Scenes:** each one stands in front of a painting (`backdrop`), never on a dark or empty ground.
  Its name is on a light pill at the top (`addTitle`; the wardrobe shows whose look it is), her medals in the right corner
  (`addMedals`), and the buttons of a big scene lie on a `bottomSheet`.
- **Rooms:** nothing lies over the floor. Buttons stand at the top (Låda, under it Fest); the card
  for a picked thing lies at the bottom, or at the top when the thing stands there.
- **Tiles:** `tileShape` (`ui/Panel.ts`), light, with the pink frame on the chosen one. Pictures of
  clothes lie on `PICTURE_BG`, so white things show too.
- **Icons:** our own painted ones, never the phone's emoji. `iconText` (`ui/IconText.ts`) draws signs
  such as 🏅 and ⭐ in a text as our art; a new sign is a row in `SIGNS`. The same thing has the same
  picture everywhere.
- **More this way:** `arrowButton`. **Change a name:** `nameTag` (tap the name with the pencil).
- **A gymnast in small:** her head, `headView` (`ui/headView.ts`): round with a light rim, on a tile or
  on a button. Never a whole GymnastView just to say who.
- **Tall phones:** what she taps most lies lower (`view.bleed`, `onResize` in `ui/fit.ts`), and what
  she looks at gets the space.
- **Joy:** `burst`, `confetti` and `scorePop` (`ui/effects.ts`), in one set of pastel colours.
- **Short messages:** `toast` (`ui/toast.ts`), a light pill, never loose text over a picture.
- **Games:** `introCard` and `resultCard` (`ui/gameCards.ts`): Kör! to start, Igen to the left and
  Klar to the right at the end. ⭐ so far and the round (2 / 5) stand in the top row, from the first
  round on. A new level is good news: a green pill (`badge`). A hand (`icon_hand`) shows a drawing
  or a turn until her first try. Two arrows mean left and right, two footprints mean a step each.
- **Back:** the arrow and the phone's back button do the same (`BaseScene.goBack`). Enter a place
  from inside another with `visit`, then back returns there; from the menu it returns to the menu.
  Leaving an editor keeps the work.
- **Words:** Klar (finished here), Igen (once more), Kör! (start), Gå ut / Gå in / Gå dit (go
  somewhere), Lägg undan and Låda (the box), Köp. Never Stäng, Avbryt, Sluta or Förråd.
  Places have their base form on signs, titles and buttons: Hus, Gym, Djur, Lag, Butik, Mitt rum,
  Lagrum, Garderob, Låda. A sentence says it as she would: "Ligger i lådan i mitt rum."
- **Lists:** `ScrollList` rolls on after a flick, shows a slim bar when there is more, and limits
  taps to its visible part. Call `setContentHeight` after filling it.
