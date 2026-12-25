# Council Session: council_20261225_0233_Aleaspeluimitt
**Date:** 2026-12-25 02:33 (Europe/Stockholm)
**Topic:** AleaSpel, every screen: what must change for the UI to be perfect and intuitive for Alea, 9 (Mitt)

---

## Turn 1 - Barnet

**Barnet, turn 1.** I am Alea. I tap pictures, not words.

**Lag:** I want to dress her. Three berry buttons sit close together, and nothing shows that I have three girls.
- `CREATE lag-001 "Pictures on Garderob and Ansikte" [severity: medium] [change: "leotard icon (icon_tab_clothes) before Garderob, her cropped head before Ansikte, like Butik's tabs; more air above the row, so berry Vardag stands apart"]`
- `CREATE lag-002 "Show my whole team" [severity: medium] [change: "small tappable heads of all gymnasts beside the name, chosen one ringed pink; arrows only if they don't fit"]`
- `CREATE lag-003 "Old swipe changes the look" [severity: low] [change: "code: a drag on her still switches Vardag/Träning. Remove it, no swipes"]`

**Name:** fine.

**Garderob:** It opens on Skor, unzoomed. I tap Skor and nothing happens (code: the selected tab ignores taps). Tröjor has two things above half a screen of empty lilac. I want more!
- `CREATE ward-001 "Open on Dräkter" [severity: medium] [change: "side order Dräkter, Tröjor, Byxor, Jackor, Strumpor, Skor, Väskor, Hattar, Glasögon, Pynt"]`
- `CREATE ward-002 "Way to more clothes" [severity: high] [change: "last tile in every list: shop icon + 'Butik', opens Butik, Kläder, at that kind; back returns here"]`
- `CREATE ward-003 "Bigger clothes tiles" [severity: medium] [change: "3 a row, about 176 units instead of 126"]`

**Före/Nu:** I tap Före to get my old look back. It only closes.
- `CREATE ward-004 "Tap the one you want" [severity: medium] [change: "tap Före figure = that look goes on (undo works); tap Nu or Klar = keep"]`

**Färg:** "Plagg" is a strange word for going back.
- `CREATE ward-005 "Klar instead of Plagg/Frisyr" [severity: low] [change: "one word, Klar, in both palettes"]`

**Ansikte:** Hår is great. Eyes are tiny in the tiles, and I can't tell the brown ones apart.
- `CREATE face-001 "Closer eyes, brows, mouths" [severity: high] [change: "3 wide tiles a row, cropped like the side tab. Mun has no close crop in the code: give it one"]`

**Smink:** Two rows of dots. I tap the top row for colour and get strength. That row also stands above the tab it belongs to. The frame says cheeks but covers nose, mouth and half the eyes.
- `CREATE makeup-001 "Order: kind, shape, colour, strength" [severity: high] [change: "Rouge/Ögon/Läppar/Ansikte at top, then shapes, colours, Styrka, buttons; strength dots grow small to big"]`
- `CREATE makeup-002 "Mark each cheek" [severity: medium] [change: "one soft oval per cheek and per eyelid; rubbing area unchanged"]`
- `CREATE makeup-003 "Same undo" [severity: low] [change: "bent arrow in Garderob, word in Smink: put 'Ångra' on both"]`

**Butik:** Möbler and Gym are good. Kläder has two filter rows, and Glasögon touches its edges. The bought Kaninväska comes first.
- `CREATE shop-001 "One filter row" [severity: medium] [change: "Glasögon goes into Pynt: six chips, 110 wide"]`
- `CREATE shop-002 "Köpt last" [severity: low] [change: "bought clothes sort to the end"]`

**Buying:** "Du har 64 medaljer" is already in the corner. I asked before where things end up.
- `CREATE shop-003 "Say where it goes" [severity: medium] [change: "replace that line with 'Hamnar i lådan i mitt rum.' / 'Hamnar i garderoben.'; button 'Köp 🏅 5'"]`

**Not enough medals, Köpt!:** clear, keep.

**Present:** It says Julklappar, but it's summer. I asked for more Christmas.
- `CREATE gift-001 "Make it Christmas" [severity: medium] [change: "during Jul: existing julgran left of the present, adventsljusstake right, julstjärna above"]`

Kritikern: which of these can't you see in the pictures?

---

## Turn 2 - Formgivaren

**Formgivaren, turn 1.** Sizes in design units (720 wide). On this phone about 160 lie unused below the design area.

**Lag**
- `+1 lag-001 [reason-new: r1 "three berry buttons, no main one"]` Sharpen: looks and buttons share edges 24–696; 36 between the rows.
- `OPTION lag-002 opt-side "Heads down the left, as in Garderob" [desc: "tiles 148 wide, 110–124 high: head and name, pink ring on the chosen; arrows go. Fits 8"]`, `VOTE lag-002 opt-side` [reason: beside the name, 8 heads can't be 110 wide]
- `+1 lag-003` [reason: swipes are banned]
- `CREATE lag-004 "Use the tall phone" [severity: medium] [change: "both button rows move down by view.bleed − 40 (120 here); gymnast grows 700 → 800"]` 110 px lie empty under Garderob, and she is small.

**Garderob**
- `+1 ward-001` [reason: big pieces first, details last]
- `+1 ward-002` Tile: icon_menu_shop, "Butik" under it. Hide it when nothing of that kind is left to buy.
- `+1 ward-003` Exact: 172 wide, gap 10.
- `concern ward-004 [reason-new: r1 "nothing says Före can be tapped"]` Make Före and Nu tab buttons, 150 × 110, Nu berry; figures 30 lower. Tapping Före's button or figure wears it.
- `+1 ward-005` [reason: "Klar" is our word for finished]
- `CREATE ward-006 "Straight right column" [severity: low] [change: "Zooma, Före, Ångra, Färg all end at x 706"]` Now 697–710.

**Ansikte**
- `+1 face-001` Exact: tile 172 × 110, using the side tab's crop (`region`), which Mun already has. Eyes become about 1.5 times larger.
- `CREATE face-002 "Före covers her ponytail" [severity: low] [change: "zoomed face 50 left, except in Hår"]` See `face`, Bea.

**Smink**
- `+1 makeup-001` Centres: tabs 716, shapes 828, colours 940, word Styrka 1018, dots 1088, buttons 1216. On tall phones everything moves down by view.bleed − 24 and the face grows into the space.
- `+1 makeup-002` [reason: the frame points at her nose]
- `+1 makeup-003` Garderob: "Ångra" and "Gör om", tab size, 150 wide.
- `CREATE makeup-004 "Same colour dots" [severity: low] [change: "white rim and pink ring, as in Garderob's Färg"]` Here the chosen colour has a plum ring, the chosen strength a pink one.
- `CREATE makeup-005 "Ansikte inside Ansikte" [severity: medium] [change: "fourth tab: Målning"]` It holds hearts, star, rainbow and freckles.

**Butik**
- `+1 shop-001 [reason-new: r1 "only one pair of glasses is for sale"]` Alla, Plagg, Skor, Väskor, Hattar, Pynt; 110 wide, gap 8. The list starts 120 higher.
- `+1 shop-002` Also no NY! on bought things.
- `+1 shop-003` Button: icon_medal before "Köp för 5"; the shared button already draws an icon first.

**Present**
- `+1 gift-001` Places: julgran 420 high at x 120, foot at y 830; ljusstake 180 wide on the window sill, x 610, y 625; julstjärna 120 wide at x 600, y 350. All behind the present, faded out when it opens, since rewards spread there.
- `CREATE gift-002 "One word" [severity: low] [change: "'11 julklappar väntar!' during Jul"]` The title says Julklappar, the pill presenter.

Name, Möbler, Gym and Köpt!: keep.

Kritikern: lag-002 costs most, since every girl's layers must load once for her head. Is it worth that?

---

## Turn 3 - Kritikern

**Kritikern, turn 1.** Checked in pictures, code and 360×640 shots.

**False**
- `-1 lag-002 [reason-new: r2 "layers need not load"]` The small pictures (thumbs, about 0.2 MB each) of hair, eyes, brows and mouth plus the shared bald base make a head.
- gift-001: x 610, y 625 is no window sill but the balance beam out in the garden.
- lag-004: `view.bleed − 40` lifts the rows 40 on small phones.
- face-001: Mun's tile lacks a close crop (`near`). Barnet is right.

**Do, best first**
1. ward-002: pass gymnast, look, tab and undo history to Butik and back. Otherwise she returns to Vardag, and "Ta på" dresses the wrong look. Load icon_menu_shop.
2. makeup-001 + makeup-004: Formgivaren's centres fit 1280.
3. face-001: tile 172 × 110, `region` for all three, Mun 128 × 76. All 11 eyes fit a small phone. Hår stays 4 a row.
4. ward-001.
5. ward-003: 172, clothes only.
6. makeup-002: ovals 38 % of the box width at each end, only Rouge and Ögon.
7. shop-003: the line only, "Hamnar i …" (gym too). Keep "Köp för 5 medaljer": no fault shown.
8. shop-001: keep today's order (she asked for shoes): Alla, Skor, Väskor, Plagg, Hattar, Pynt.
9. shop-002: Gym too. Sort in Butik only, since presents share the list.
10. makeup-003, ward-006: 150 wide, centre x 631.
11. ward-005, gift-002 (also "Nästa julklapp").
12. lag-003: keep the 24-unit limit, or a drag opens Garderob.

**Differently**
- lag-001: icons exist: icon_tab_clothes and icon_face (hand mirror). Looks y 1045, buttons y 1195.
- lag-002 opt-side: heads from thumbs, in a ScrollList (8 × 110 does not fit 360×640), hidden with one girl. Do it last.
- lag-004: `max(0, view.bleed − 40)`, redrawn on resize. Same for Smink's sheet, with `− 24`. Gymnast 800 only when the rows move. Smink's face keeps its size: Zooma does that.
- ward-004: buttons at y 190, figures scale 0.75 at y 465, else Nu hits Klar and her hair. Only the button dresses her. Copy the old look, or later colours change "Före".
- gift-001: julgran 340 high, x 110, foot y 800; julstjärna 130 at x 610, y 410, hanging from the window frame. No ljusstake.
- makeup-005: the fault is real, but "en målning" hangs on a wall. Add it to Stefan's question about names.

**Drop**
- face-002: 50 left pushes wide curls under the side column.

**Both missed**
- `CREATE ward-007 "Före before anything changed" [severity: medium] [change: "show the Före card only after her first change"]` `ward` and `face` show the same girl twice, and a tap gives two identical ones. It also frees Bea's ponytail at first.
- `CREATE makeup-006 "Two ways to erase" [severity: low] [change: "remove ✕ from Styrka; five growing dots, radius 12 to 30; Sudda erases"]` In the code both do the same.

Barnet: does a hand mirror mean "Ansikte" to you?

---

## Turn 4 - Barnet

**Barnet, turn 2.**

**Mirror:** no. I looked at it: pink rim, pale glass and a handle, so at button size I see a magnifying glass, and "Zooma" is already a button. The pink handle also fades on berry.
- `OPTION lag-001 opt-head "Her own head before Ansikte" [desc: "made from the same thumbs as lag-002, like the Hår tile in Ansikte; leotard before Garderob"]`, `VOTE lag-001 opt-head`

**Yes, as Kritikern wrote them:**
- `+1` ward-001, ward-002, ward-003, ward-005, ward-006, face-001
- `+1` makeup-001 to makeup-004, shop-001, shop-002, shop-003, gift-001, gift-002
- `+1` lag-003, lag-004
- `VOTE lag-002 opt-side`: from thumbs, scrolling, last.
- `+1 ward-007`: two identical girls look broken.
- `+1 makeup-006`: no ring then means no make-up.
- Drop face-002: yes.

**No, one part:**
- `concern ward-004 [reason-new: r2 "in ward-before the girl is many times bigger than her pill, so I tap the girl"]` Today that tap closes and keeps Nu, the opposite of what I wanted.
- `OPTION ward-004 opt-both "Girl and button do the same" [desc: "Före girl or Före button: old look on. Nu girl or Nu button: keep. Ångra saves a wrong tap. Kritikern's sizes stay"]`, `VOTE ward-004 opt-both`

**Words:**
- "Hamnar i lådan i mitt rum.", "Hamnar i lådan i lagrummet.", "Hamnar i garderoben.", "Hamnar i gymmet."
- "Ångra" and "Gör om": right, short Swedish.
- "11 julklappar väntar!", "Nästa julklapp kommer …". "Tryck på paketet!" stays.
- makeup-005: agreed, "Målning" is wrong. Ask Stefan, with my suggestion "Figurer" (hearts, star, rainbow). Until then it stays "Ansikte".

Two things are open for Kritikern: opt-head and opt-both. I would change my position on opt-both if a picture showed the Före and Nu girls standing so close that my thumb hits both.

---

## Turn 5 - Formgivaren

**Formgivaren, turn 2.**

**My errors, corrected**
- gift-001: it is the beam, not a sill. No ljusstake.
- lag-004: yes, `max(0, …)`.
- face-001: yes. `region` exists for Mun, `near` does not.
- face-002: withdrawn. Wide curls would reach x 135, and the side column ends at 164.

**Yes**
- ward-001, ward-002, ward-003 (Hår 4 a row), ward-005, ward-006, makeup-002, makeup-003, makeup-004, shop-001 in today's order, shop-002, shop-003 (line only), gift-002, lag-003.
- lag-001: icon_face is unused elsewhere and reads as a mirror. Rows 1045 and 1195 leave 40 between them.
- lag-002 opt-side from thumbs, last.
- makeup-001: the face keeps its size, but its centre moves down half the sheet's shift. Otherwise the new space opens only under her chin.
- makeup-005: ask Stefan.
- `+1 ward-007` [reason: `ward` shows two identical girls] After Ångra back to the start, the card hides again.
- `+1 makeup-006` [reason: ✕ and Sudda both set strength 0] Dots at x 132, 246, 360, 474, 588. With no make-up, none is ringed.

**One change**
- gift-001: I laid both pictures on the screenshot. The star at x 610, y 410 hangs neatly from the bunting: yes. The tree is 246 wide, so at x 110 its left branches are cut. Use x 130.

**No**
- `-1 ward-004 "only the button dresses her" [reason-new: r2 "a tap on the figure still closes and keeps the new look"]` That is exactly the fault Barnet reported. Före's button and figure should both wear the old look; Nu's button and figure keep the new one. Ångra repairs a wrong tap. The other numbers (y 190, scale 0.75, y 465) and copying the look: yes.

I would change my position on ward-004 if a picture showed the two figures' tap areas overlapping.

---

