# AleaSpel, game design

Living document. Graphics-independent design: systems, data model, screens and roadmap.
Art style is decided separately; everything here works with placeholder shapes.

Inputs: `research/interview-alea-2026-09-30.md`, `research/avatar-world.md`,
`research/toca-boca-world.md`.

## 1. Pillars

1. **Cute and cozy.** Nothing can fail badly, nothing is lost, no timers that punish absence.
2. **Lots of stuff.** Many items from few rows: shapes x colours x patterns (combinatorial data).
3. **Make it yours.** Gymnasts, pets, houses, gardens and the gym are all editable.
4. **Gymnastics with a light goal.** Practice moves by finger patterns, beat your own best.
5. **Free and safe.** No real money, no ads, no accounts, no network features. Basic items are free;
   nicer items are bought in the in-game shop with medals won in competitions (Alea's wish).
6. **Swedish, icon-first.** Short Swedish labels, but every action is readable from its icon.

## 2. World map (screens)

| Order | Scene (code)    | Swedish name | Purpose                                                |
| ----- | --------------- | ------------ | ------------------------------------------------------ |
| 10    | MainMenu        | Start        | Entry, version, (later) a street/map view              |
| 20    | AvatarEditor    | Laget        | Team roster plus the gymnast editor                    |
| 30    | Home, Clubhouse | Huset        | Two rooms with tabs: Mitt rum and Lagrummet            |
| 40    | Gym             | Gymmet       | All gymnastics: tap an apparatus, Träna or Tävla       |
| 60    | Pets            | Djuren       | Pet roster plus the pet editor, pet care and pet games |
| 70    | Collection      | Samlarboken  | Stickers, medals, found secrets (later)                |

Shared UI: a **bench bar** at the bottom of Home and Gym holding all gymnasts and pets. Drag one
out to place it in the scene, drag it back to put it away (Toca Boca's character bar pattern).

## 3. Gymnastics team (Laget)

- A list of gymnasts (built: up to 8, "+ Ny gymnast" in Laget, browse with arrows; the shown
  gymnast is the active one, `SaveData.activeGymnastId` v7, used in Gymmet).
- Each gymnast: name, look, personal bests per move, unlocked moves.
- **Gymnast editor** with icon tabs: Kropp, Ansikte, Hår, Dräkt (leotard), Tillbehör, Skor.
  - Each tab is a row of swatches; tap to apply. Colour dots under the selected part.
  - **Slumpa** (randomize) picks from curated palettes so every result looks good.
  - **Dräktdesigner**: leotard base colour, pattern (ränder, prickar, stjärnor, glitter), sleeves.
- Avatar is layered: each part has a `layer` (body, face, hair-back, leotard, hair-front, ...).
  Layers are data, so art can later replace placeholder shapes part by part.
- **Clothing occasions** (built, Stefan 2026-09-30): Vardag, Träning, Fest
  (`src/data/occasions.ts`). Face and hair are shared; clothes, shoes, make-up and accessories
  are one look per occasion (`Gymnast.looks`, save v11, the old outfit became Vardag). Chips in
  Garderob pick which look is dressed; a new look starts as a copy of Vardag. Scenes choose the
  look: Lagrummet, Laget and Mitt rum = Vardag, everything in the gym = Träning, Fest is for
  events. Tävling and Chill are put aside (Stefan 2026-12-23, too many to choose from); what was
  saved in them stays in the save.
- Slingor (Alea's wish, 2026-12-28): in Frisyr, Färg, she comes close to the hair and taps one strand at a time to
  colour it; the same colour once more takes it away. Every hairstyle remembers its own (`Gymnast.strands`). Two fingers or Zooma
  bring her hair closer (up to three times); then one finger moves the picture and a tap still colours.
- **Underställ** (Stefan 2026-12-28): the grey suit is gone as soon as she wears clothes. Garderob >
  Underställ: none, vest, long legs, long sleeves or full, in any colour, saved per look like other
  clothes. With none she has a vest and short shorts in the colour of her top (`dressedIn` in
  `data/occasions.ts`); a leotard needs nothing.
- **Garderob** (Stefan 2026-12-23): the kinds of clothes down the left side, the things to the right,
  her above. It opens on Dräkter: the big pieces first, what goes with them after. Every piece has its
  own first colour (`src/data/colours.ts`), never plain white.
  - **Före** (a small picture of how she looked when it opened) shows once something has changed. A
    tap shows both beside each other: she taps the one she wants, Före or Nu, the button or the girl.
    Ångra takes that back too.
  - **Butik**, the last tile, leads to more of the same kind while there is something left to buy, and
    back to the same girl, look, kind and Ångra. Ta på there dresses the same girl in the same look.
- **Laget** (`AvatarEditorScene`): everyone's head down the left side (`ui/headView.ts`, made from the
  small pictures), hidden while there is only one. Only a tap does something, no swipes. On a tall
  phone the buttons lie lower and she is bigger.
- **Smink**: the sheet asks from the top: what, which shape, which colour, how strong. Strength is five
  growing dots; Sudda takes it off.

## 4. Huset

Decided with Alea (2026-09-30):

- **Lagrummet** (was Klubbstugan) is the team's room, next door to Mitt rum (tabs on top). The
  team's pets live there. Built: `scenes/ClubhouseScene.ts` on the shared `RoomScene` base
  (drag-and-drop, tap, depth, saved positions, also used by Mitt rum and Gymmet): club
  furniture rows (`room: 'clubhouse'` in `data/furniture.ts`, two of them for sale), the pets
  sit in the room (drag them, tap to care), and the active gymnast stands there with two of the team (tap for
  Laget). She is in Mitt rum too, and can be moved there for as long as the room is open.
  Positions in `SaveData.clubhouse` (v9).
  **Lagfest** (built): a 🎉 Fest button, unlocked by the team's first cup from Tävlingsdag, turns
  the room into a party (lights down, disco spots, confetti); the gymnast switches to her Fest look,
  all who are there dance and the pets hop. The same button, now Stoppa, ends it.
- **Each gymnast has her own house.** A new gymnast gets a house.
- **Rooms, built (Stefan's feedback 2026-09-30):** every room (Mitt rum, Lagrummet, Gymmet)
  is about two screens wide; drag the floor to look around, dragging an item to the screen edge
  scrolls along (‹ › arrows show there is more). Depth follows where things stand (lower on
  screen = in front); flat things (rug, mat, pet bed, wall items: `flat: true`) are always
  behind. Tap a thing to pick it: it reacts and a bar says what
  she can do (furniture: Framför, Bakom, Lägg undan; a pet: Lek med ...; the gymnast: Klä om ...),
  Klar lets go. Framför/Bakom step past the next piece it touches, and the chosen layer follows the
  piece when it is dragged. Dropping a piece on Lådan puts it away. Furniture is a list
  of pieces (`SaveData.furniture`, v12): several of a kind, each placed or stored. The 📦
  Lådan button lists stored pieces of that room; tap one to put it in the middle of the view.
  Furniture is sized to the painted room (T-406, Stefan: the window was huge next to the bed):
  in Mitt rum a bed is nearly as wide as the window, in Lagrummet pieces match the gymnast. Taps and the selection outline use the visible part of
  the art, and a piece can stand right down to the edge of the screen.
  Rooms are drawn at 0.64 of their size (`Lens` in `RoomScene.ts`, T-450, Stefan: too zoomed in),
  painting and things alike. The save keeps room units, so the scale can change without a new save.

- **Tap reactions (built):** tapping a piece of furniture selects it and, when its row has a
  `reaction`, the piece wobbles and a few small pictures float up (hearts, stars, apples...).

- **Trädgården (built, closed for now, Stefan 2026-12-23):** nothing leads there and its things are
  not in Butiken or Daglig present (`CLOSED_ROOMS` in `src/data/furniture.ts`). The house from outside, reached with 🌳 Ute in Mitt rum
  (the door leads back in). The house is put together from one part per slot: Vägg, Tak, Dörr,
  Fönster (`src/data/exterior.ts`: art rows times `HOUSE_HUES` colour shifts). 🎨 Bygg opens the
  part picker. The choice is saved as one piece per slot in `SaveData.furniture` (no schema
  change). Garden things (tree, path, flowers free; bush and fence in Butiken) are furniture
  rows with `room: 'garden'`, so drag, layers and Lådan work as in the rooms.

- Every house has:
  - **Exterior**: wall colour, roof shape and colour, door, windows, fence. Parts are data rows.
  - **Rooms**: 1 to N rooms, each with wallpaper, floor and placed items.
  - **Garden**: a placement area like a room, with garden items (flowers, trees, trampoline, pool,
    fence pieces, pet house).
- **New house** starts either empty ("Tom") or furnished ("Klar att leka") from a preset.
- **Design mode** (pencil button): in play mode, tapping items triggers reactions; in design mode,
  items can be dragged, flipped, recoloured and deleted (drag to the bin). Avoids accidental moves.
- **Decorate menu**: category tabs (Sovrum, Kök, Vardagsrum, Badrum, Trädgård, Väggar och golv),
  drag an item from the menu into the room.
- **Snap slots**: beds, chairs, sofas and equipment have slots; a gymnast or pet dropped near a slot
  snaps to it (sit, lie, stand on beam).

### Vänner and the copy in the cloud

`cloud/` (server), `src/services/Cloud.ts`, only in a build with `VITE_CLOUD_URL`. The save on the phone
is always the one that counts, and nothing goes to the cloud before she presses Börja.

- **New phone:** the secret code reads the game, puts it in place, and only then takes over from the
  old phone. The game that was there is sent first and stays on the phone as a dated copy (five).
- **Two phones:** the one that lost the game shows a ! on Vänner and two choices: Hämta hit laget or
  Spela vidare här. Both say what goes away.
- **Friends:** a friend code, a yes, and ten ready-made pictures; no free text. After a no or Ta bort
  the other one cannot ask again for 30 days. Byt vänkod makes the old code useless.
- **Names:** others see a name when the daily check has said ok, or when it is plainly a name (letters,
  a number of two digits at most). Who asks to be a friend is a code until the check has said ok.

## 5. Gymmet

- Built: `scenes/GymScene.ts`, rows in `data/gymEquipment.ts` (trampoline, beam, bars, vault,
  mat). Drag to move (positions in `SaveData.gym.equipment`, v8), tap to practise the apparatus'
  minigame in practice mode: same game, no medals, records untouched, "Bra tränat!".
- **Rekordtavla**: a board showing each gymnast's personal best per apparatus.

## 6. Minigames

**One game per apparatus, the same every round** (Stefan 2026-12-24: "a minigame per event is fine, it
gets strange when they change"). No round turns into another game. Drawing patterns, which Alea
likes, is a game of its own: Fristående.

| Game       | What she does                                                                                                                                                                                                                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fristående | Draw the pattern on the card, in one line or several; 13 moves, each with its own pattern, a new one each round                                                                                                                                                                                                                                  |
| Studsmatta | Tap when she lands, three times: higher every time, then her move                                                                                                                                                                                                                                                                                |
| Bom        | She walks and leans: hold the arrow on the other side to keep her straight                                                                                                                                                                                                                                                                       |
| Barr       | Keep the finger on a track around the bar: she swings along. Three things a round, a star each: a lap, change way, handstand, let go and catch, let go in the green (dismount). The track gets narrower by round and level, higher levels mix more tricks. Which tricks and in what order is drawn anew every game (`routine` in `BarsScene.ts`) |
| Hopp       | Left, right, left, right to run, then tap when the rings meet on the board                                                                                                                                                                                                                                                                       |

The same sign means the same thing in all of them (`src/ui/cues.ts`): a ring closing in on another =
tap when they meet, two big arrows = left and right.

Move names (Stefan 2026-10-13: "good words that make Swedish sense"): real Swedish gymnastics
terms from `research/gymnastics-vocabulary-sv.md` (grupperat, pikhopp, gren, frivolt, sittstuds,
katthopp), never made-up words. No twist moves: a turn around the long axis cannot be shown on a
flat 2D figure, so Halv skruv, Barani, Piruett, Skruvsväng, Skruvhopp and Jurtjenko became
Spagathopp, Bakåtvolt, Benlyft, Knälyft, Grupperat hopp and Bakåtvolt. Body poses (grupperad,
pikerad, gren) come from the cut-out rig (`pose_<pose>` rows in `data/moves.ts`).

Decision (Alea's feedback 2026-09-30): she likes to draw patterns and does not like "swipe left or
right" at an arrow. No swipes in these games.

- Recognizer: `src/services/Gesture.ts`, template matching (resample, centre, scale, average
  point distance; direction and start point free, rotation not), accuracy 0..1, no dependencies.
  Shapes are point lists in `src/data/gestureShapes.ts` (drawn on the move card with a start
  dot); moves and minigames are rows in `src/data/minigames.ts`.
- Built: `scenes/minigames/PatternGameScene.ts` is the shared engine (start card, rounds, stars,
  medals, records, result panel, and the drawing for Fristående); each game adds its world and plays
  its rounds. Every round gives 0 to 3 stars. A miss only costs stars: she catches herself and goes on.
  Doing nothing gives nothing, and following the signs on the screen gives full marks on level 1.
  - In Gymmet a tap on an apparatus shows the active gymnast's level and record, Tävla, Träna and
    (trampoline) Stjärnhopp; Uppvärmning lists the quick games. Then the
    **Uppvärmning** quick games (built after Stefan's feedback 2026-09-30) on
    `scenes/minigames/QuickGameScene.ts` (intro, 5 rounds of 0-3 stars, medals, record):
    Sifferhopp and Bokstavsjakt (`OrderGameScene`, tap 1, 2, 3 … or A, B, C … in order, Å Ä Ö
    included), Pricka rätt (`TimingGameScene`, stop the sliding marker on the line), Färgminne
    (`ColorMemoryScene`, repeat the blinking colours, one more each round), Para ihop
    (`OrderGameScene` with `variant: 'pairs'`, a memory card game; 3 to 8 pairs by level and
    round, levels 1-2 show all cards for a moment first). They are rows in
    `data/minigames.ts` with `kind: 'warmup'`; Tävlingsdag uses the apparatus games only.
  - 16 symbols to draw (added Topp, U, L, M, Våg, Diamant, Hus, Åtta) and new moves using them
    (Ryggstuds, Bakåtvolt, Språng, Bukomsväng, Flygande avhopp, Rondat).
  - **Levels** (`services/Difficulty.ts`, `Gymnast.levels`, save v13): each gymnast has a level
    1-5 per game, starting at 1. 75 % of the stars or more moves her up, under 40 % down, so she
    mostly wins but is challenged. Apparatus: lower levels play slower (time scale 0.7-1.1) and use
    easier moves; Uppvärmning: longer rows, faster markers, longer colour rows. Practice in Mitt
    gym does not change the level. Level shows on the intro card, and a new one on a
    green pill on the result card.
  - Drawing: a stroke may start as soon as the card shows; stray taps (under 60 px) do not count
    as an attempt.
- Scoring: 0 to 3 stars per round, 15 in a game. Medals per star follow the level (0.6 to 0.9, so a
  whole game pays 9 to 14). Personal bests saved per gymnast per minigame.
- Unlocks: practising a move unlocks the next one in that apparatus track.
- **Tävlingsdag** (built): every gymnast in the team performs one routine (apparatus rotate
  through the lineup and start one further on each day) in team mode of the same minigame scenes (stars go to the team, no medals
  per routine). The total meets three rival clubs (`src/data/competition.ts`, random share of the
  same maximum), placement gives 12/8/5/2 medals. Whose turn it is stands beside Kör!, and the result
  card names the next one. Wins and podiums are saved (`team`).
  Every top-three place adds a cup (gold, silver, bronze) to `team.trophies` (save v14); the
  Prisskåp in Lagrummet shows the count and, when tapped, "Visa pokaler" opens the shelf. So do Pokalhylla in Mitt rum and the result board of Tävlingsdag.
  A day under way is kept beside the save (`aleaspel.teamday` in localStorage), so it goes on after
  a restart. Later: pets as mascots.

## 7. Pets (Mina djur)

Requested by the parent; Alea (2026-09-30): she wants to play with the pets and take care of
them, and **the pets belong to the team**, not to single gymnasts. They live in Lagrummet.

Built:

- Step 1: adoption (species + colour + name), care (Mata, Borsta, Klappa, Leka), gentle needs.
- Step 2 (Alea's feedback): sitting placeholder pets; six games, each with a small interaction
  (Boll: throw, or just tap the ball; Hopplek: tap fast; Trick: tap the arrows in turn; Balans: hold; Magkli: rub circles;
  Kurragömma: find the box; later Fånga musen: tap the running mouse; Frisbee: tap to throw; Bubblor: pop six rising soap bubbles);
  eight foods; a **secret personality** per pet (loves, likes or
  dislikes each game and food, species favourite foods always loved), discovered by trying and
  shown in "Om mig". Games and foods are data rows in `src/data/petActivities.ts`.
- Art: `pet_<species>_fur` (tinted with the pet colour) + `pet_<species>_face` from the manifest,
  drawn by `src/ui/PetView.ts`; SVG placeholder (`src/ui/petSvg.ts`) when the ids are missing.

- **Species** as data rows: katt, hund, kanin, marsvin, hamster, ponny, renkalv, kapybara, myskatt (a round cat), lama.
- **Pet editor** ("Välj stil", for new pets and from Stil by the name): species, colour, pattern
  (fläckar, ränder, tigrerad) and accessory (rosett, halsband, täcke) on one card; a pet
  she has wears what she taps at once, and Klar or ✕ keeps it. Later: ears and tail variants.
- **Pet furniture**: bed, bowl, toy, cat tree, rabbit hutch, stable. Normal furniture rows with a
  `petSlot` so a pet snaps to them.
- **Care without guilt**: feed, brush, pet and play give happy reactions and hearts. Needs (Mat,
  Ren, Lek) drop slowly over real time but never below 20%; a low need only shows a small thought
  bubble, never sadness or illness (cozy pillar).
- **Following**: a pet can be set as a gymnast's buddy and follows her between scenes.
- **Pet minigames**, same gesture engine as gymnastics:
  - **Agility (hundagility)**: draw the path through a course of jumps, tunnels and slalom poles.
  - **Hoppning (ponny)**: time taps or swipes to clear fences.
  - **Kaninhoppning**: rabbit show jumping, rhythm taps.
  - **Trick school**: draw a gesture to teach tricks (circle = rulla runt, swipe up = sitt vackert).
- Pets can join Tävlingsdag as team mascots (cosmetic).
- Pet courses are placeable in the garden or gym, so the same builder is reused.

## 8. Economy: medals and the shop

Alea's wish: nicer furniture and clothes are bought with prizes from winning competitions.

- **Medaljer** (currency): won in Gymmet (more for more stars) and in pet shows.
- **Butiken**: nicer furniture, clothes, pet accessories. Every item row gets an optional `price`;
  no price = free from the start. Bought items are kept forever. Furniture can be bought again
  and again (goes to Lådan, tiles show ×N); clothes once. A tap on a tile opens the thing big
  (clothes on the active gymnast) with Köp; afterwards Gå dit leads to where it is.
- Built: **Gym tab** in Butiken: extra apparatus and mats (`price` rows in `data/gymEquipment.ts`),
  bought once, they appear in Gymmet. Colour variants reuse the apparatus art with a hue shift
  (`hue` in the row): Rosa and Lila matta, Mintbom, Minitramp, Guldbock.
- No real money, no timers, no loot boxes. Prices tuned so a new item comes every few games.
- Built: **Butiken** (`scenes/ShopScene.ts`, data in `data/shop.ts`): tabs Möbler and Kläder,
  tiles with price, "Köp" when affordable, "Har" when owned, "N till" otherwise. Furniture rows
  with a `price` in `data/furniture.ts` are for sale and appear in Mitt rum once bought. Clothes
  for sale are manifest ids in `CLOTHES_PRICES`: a wardrobe item without a row is a free starter,
  every row is sold in Butiken (the wardrobe hides it until owned). Rows with `gift: true` are
  also Daglig present surprises (T-403: they used to be gift-only). The Kläder tab has filter
  chips by wardrobe category in one row (`CLOTHES_GROUPS`: Alla, Skor, Väskor, Plagg, Hattar, Pynt;
  chips without items are hidden), and Alla lists shoes first. What is bought once and for all lies
  last, without NY!. Before she buys it the pop-up says where a thing ends up ("Hamnar i ...").
  Owned ids in `SaveData.owned` (v6).

## 9. Retention without pressure

- **Daglig present** (built, save v15; was Fredagspaket; D-118): two a day, at 8 and 16 (the phone's
  clock). Unopened ones wait, up to about twenty; the first waits from the start, and an event can add
  a pile (`gifts` in `events.ts`: ten at Christmas). The 🎁 button in the main menu shows how many.
  Every present looks the same at first. After three taps it opens, or turns into silver (25 %, two
  things, three more taps) and then perhaps gold (10 %, three things, five more). Each tap is bigger,
  brighter and higher in pitch. Things come from Butiken (clothes and apparatus only if not owned);
  during an event the first is one of the event's that the team lacks. 5 medals in the day's first
  present, 2 in the others. Which kind it is comes from the present itself, so leaving the scene
  changes nothing. At Christmas they are called julklappar, with a tree and a star around them (`word`
  and `around` in `events.ts`). `gifts.claimed` = last day fully opened; the rest is counted in `GiftCount.ts`.
  Half of the gifts are **gift-only surprises** while any are left: colour variants of furniture
  (`giftOnly` + `hue` rows in `furniture.ts`, e.g. Mintsäng, Blå soffa, Rosa träd) that Butiken
  never sells.
- **NY!** (built): what she just got or bought comes first with NY! in Låda and Garderob until she uses it
  (`src/services/News.ts`, beside the save). A present leads there like Butik does: Gå dit, Ta på, or a
  tap on one of several things.
- **Seasonal sets** by date: Halloween, Lucia och jul, påsk, midsommar, sommarlov. Items are kept
  forever once received.
- **Hidden secrets**: tap an object three times, move a mat, and find a sticker, rare leotard pattern
  or a new pet colour. Rows: object id, trigger, reward.
- **Samlarboken**: pages with silhouettes to fill (stickers, medals, secrets, seasonal items).

## 10. Data model

All content is catalog data in `src/data/`. Player state is in `SaveData` (SaveService).

Catalogs (read-only data rows):

| Catalog          | Key fields                                                              |
| ---------------- | ----------------------------------------------------------------------- |
| avatarParts      | id, slot, layer, name, colours[], unlock                                |
| petSpecies       | id, name, parts slots, minigames[]                                      |
| petParts         | id, species[], slot, layer, colours[]                                   |
| furniture        | id, name, category, size, colours[], slots (sit/lie/pet), placeableIn[] |
| gymEquipment     | furniture row + minigame id                                             |
| exteriorParts    | id, slot (walls, roof, door, windows, fence), colours[]                 |
| moves            | id, name, apparatus, gesture id, difficulty, unlockAfter                |
| gestures         | id, template points or direction sequence                               |
| minigames        | id, name, apparatus or pet species, moves[]                             |
| gifts / seasonal | id, date rule, rewards[]                                                |
| secrets          | id, scene, object id, trigger, reward                                   |

Player state (SaveData v2):

```
SaveData {
  version: 2
  gymnasts: Gymnast[]        { id, name, look: {slot -> {partId, colour}}, bests: {minigameId -> score} }
  pets: Pet[]                { id, name, speciesId, look, buddyOf?: gymnastId }
  houses: House[]            { id, name, exterior: {slot -> {partId, colour}},
                               rooms: Room[] { id, wall, floor, items: PlacedItem[] },
                               garden: { items: PlacedItem[] } }
  activeHouseId: string
  gym: { items: PlacedItem[] }
  unlocked: string[]         item ids unlocked beyond the defaults (gifts, secrets, seasons)
  collection: string[]       found stickers, medals, secrets
  gifts: { lastClaimedWeek: string, pending: number }
}
PlacedItem { uid, defId, x, y, flip, colour? }
```

- `uid` lets the same furniture appear many times.
- Everything unlocked by default except rewards, so "lots of stuff" is there from day one.

## 11. Roadmap (graphics-independent first)

| Order | Step                                                                         | Needs art? |
| ----- | ---------------------------------------------------------------------------- | ---------- |
| 10    | Data model v2: team, pets, houses, rooms, gym in SaveData, migration from v1 | No         |
| 20    | Decorate menu + design mode + bin + flip + recolour in Home                  | No         |
| 30    | Gesture recognizer + one gymnastics minigame (trampoline) with stars         | No         |
| 40    | Team roster + gymnast editor with tabs, swatches, Slumpa (shape avatar)      | No         |
| 50    | Gym builder with equipment that starts minigames, Rekordtavla                | No         |
| 60    | Pets roster + pet editor + one pet minigame (agility)                        | No         |
| 70    | Several houses + exterior editor + garden                                    | No         |
| 80    | Bench bar + snap slots + tap reactions                                       | No         |
| 90    | Fredagspaket, secrets, Samlarboken                                           | No         |
| 100   | Art pass: replace placeholder shapes via assets/manifest.json                | Yes        |
| 110   | Sound pass                                                                   | Yes        |

## 12. Open questions

- Art style and asset source (decided in a separate discussion).
- Sound and music: first version in the game (made in code, `src/data/music.ts` and
  `src/data/sounds.ts`, on/off on the main menu). Does Alea like the tunes?
- Names: does Alea want to name the game something else than AleaSpel?
- How many gymnasts in the team UI by default (3 suggested)?
