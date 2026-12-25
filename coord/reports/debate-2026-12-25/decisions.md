# Decisions after the debate (Lead)

Units are design units (720x1280). `d` = min(view.bleed, 90). Where the three did not agree, Lead has decided (marked *).

## Mitt (Lag, Garderob, Ansikte, Smink, Butik, present)
- **lag-001*** icon_tab_clothes before "Garderob"; before "Ansikte" her own small head made of thumbs (as lag-002). Looks row y 1045, buttons y 1195; both rows share the edges 24-696.
- **lag-002** the team as heads down the left side (as the side column in Garderob): tiles about 148 wide, 110-124 high, head and name, pink ring on the chosen one, in a ScrollList when they do not fit; the left/right arrows go; hidden with one gymnast. Heads come from thumbs (hair, eyes, brows, mouth on the shared bald base): never load whole layers for them.
- **lag-003** a drag on her no longer changes the look; a tap still opens Garderob.
- **lag-004** on tall phones both rows move down by max(0, view.bleed - 40), gymnast 700 -> 800 only when they move.
- **ward-001** order of the side column: Dräkter, Tröjor, Byxor, Jackor, Strumpor, Skor, Väskor, Hattar, Glasögon, Pynt. Opens on Dräkter.
- **ward-002** last tile in every clothes list: icon_menu_shop and the word "Butik"; opens Butik > Kläder at that kind; hidden when nothing of the kind is left to buy. Gymnast, look, tab and undo history survive the trip, and "Ta på" there dresses the same gymnast and look.
- **ward-003** clothes tiles 172 wide, 3 a row, gap 10. (Hår stays 4 a row.)
- **ward-004*** Före and Nu are buttons (150x110 at y 190, Nu berry), figures scale 0.75 at y 465. Tapping Före's button OR figure puts the old look on (undo works); Nu's button OR figure, or Klar, keeps the new one. Copy the old look so that later colour changes do not reach it. The two figures' touch areas must not overlap.
- **ward-005** the palettes' way back is "Klar".
- **ward-006 / makeup-003** the right column is 150 wide, centre x 631: "Zooma", Före card, "Ångra", "Gör om" (words, tab size), "Färg". Smink uses "Ångra" as today.
- **ward-007** the Före card shows only when something has changed; back at the start it hides again.
- **face-001** Ögon, Bryn, Mun: tiles 172x110, 3 a row, cropped as the side tab (`region`); Mun about 128x76 of its picture. All 11 eyes visible on a 360x640 phone.
- **makeup-001/004/006** order from the top: kinds (Rouge, Ögon, Läppar, Ansikte) y 716, shapes 828, colours 940, the word Styrka 1018, strength 1088, buttons 1216. Strength is five dots growing from radius 12 to 30 at x 132, 246, 360, 474, 588, no ✕ (Sudda erases); no make-up = no ring. Colour dots with white rim and pink ring as in Garderob's Färg. On tall phones the sheet moves down by max(0, view.bleed - 24) and the face half as much; the face keeps its size.
- **makeup-002** Rouge and Ögon: one soft oval per cheek / eyelid (38 % of the box' width at each end) instead of one frame; where rubbing counts is unchanged.
- **shop-001** one row of filters: Alla, Skor, Väskor, Plagg, Hattar, Pynt (Glasögon goes in Pynt), 110 wide, gap 8; the list starts higher.
- **shop-002** bought clothes and gym things last in Butiken only; no NY! on bought things.
- **shop-003** the line "Du har N medaljer" becomes where it goes: "Hamnar i lådan i mitt rum." / "Hamnar i lådan i lagrummet." / "Hamnar i garderoben." / "Hamnar i gymmet." The button stays as it is.
- **gift-001** during Jul: julgran 340 high at x 130, foot y 800; julstjärna 130 at x 610, y 410. Behind the present, faded out when it opens. Existing pictures, loaded only then.
- **gift-002** during Jul the words are "11 julklappar väntar!" and "Nästa julklapp ...".
- Dropped: face-002. Asked of Stefan: another name for the fourth kind in Smink (makeup-005).

## Spela (pets, games, Tävlingsdag)
- play-001 no Klar in Boll and Frisbee, "0 / 3" pill at y 300 as in Fånga musen; Borsta keeps a light Klar and shows the Ren bar (440 wide, y 960).
- play-002 bars: chevrons 60 long, 14 thick, berry, ring opacity 0.8.
- play-003 "Nu kör Bea!" / "Nästa"; last girl "Nu räknar vi ⭐!" / "Se resultat".
- play-004 "9 av 12 ⭐"; new level as a mint pill (size 32, y 738), medals y 800, no note then; level down in its own line "Nästa gång blir det lättare!"*; also in team-end.
- play-005 vault: drawn footprints on the pads, the next one pulses until her first step; hint "Spring fort: vänster, höger!"; the intro in the same words.
- play-006 floor: intro "Rita mönstret med fingret innan hon landar!"; the hand traces round 1 until her first line; "Rita: ..." bold plum 36, at most 370 wide.
- play-007 Trick: tap the pulsing arrow tile, the pet hops that way; hint "Tryck på pilarna!".
- play-008 Färgminne: pads 0.45 during "Titta!", 0.75 in her turn; "Din tur! 0 / 3".
- play-009 one top row in all games: ⭐ left, round right; hidden until Kör!; the caught star flies to the pill.
- play-010 "Om mig": one 70-unit "?" tile per empty group; the secrets' line first (y 290), groups from y 370; card as tall as its content.
- play-011 practice says it once; play-018 "+12 🏅 och en ny pokal!"; play-019 even gaps, 16.
- play-012 hint at PLAY_TOP + 40 in Sifferhopp and Para ihop; intro card as tall as its content; look at the fur at 3x.
- play-013 "Du möter 3 lag!\nAlla tävlar en gång!", only the first line with one gymnast.
- play-014 quick games: she stays in the corner, height 226 + d, feet d lower.
- play-015 pads d lower; play-016 Djur's sheet spread on tall phones.
- play-017* the girl whose turn it is stands beside Kör! or above it, only where she touches nothing.
- play-020 a tap on the ball rolls it to the far side; no throw while the pet runs.
