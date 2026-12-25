# Council Session: council_20261225_0233_Aleaspeluispela
**Date:** 2026-12-25 02:33 (Europe/Stockholm)
**Topic:** AleaSpel, every screen: what must change for the UI to be perfect and intuitive for Alea, 9 (Spela)

---

## Turn 1 - Barnet

**Barnet, turn 1.** I also checked the code behind some pictures.

**Fine as they are:** pets-food, pets-games, timing-play, day-end, sky, beam-play. (The tramp-play ring is clear.)

**I get stuck here:**

CREATE play-001 "Klar ends the pet game with nothing" [severity: high] [change: "pets-ball, pets-brush: the big berry Klar is the only button, so I press it. In games it stops play with no joy and no points, same as the arrow. Make it light. Boll: add three dots under the hint that fill per throw. Borsta: show the Ren bar filling there."]

CREATE play-002 "Bars arrows all point right" [severity: high] [change: "bars-play: all three triangles look the same, because they are almost equal-sided and 120° apart. Make them long and narrow, so they follow the ring."]

CREATE play-003 "Whose turn now?" [severity: high] [change: "team-end: 'Nu är det nästa i laget' is small, grey and odd Swedish, and Klar sounds finished. Write 'Nu är det Beas tur!' in the big reward line, button 'Nästa'. After the last girl: 'Alla är klara!', button 'Se resultat'. Drop '6 ⭐ till laget', it repeats '6 av 12'."]

CREATE play-004 "New level is hidden" [severity: high] [change: "tramp-end, quick-end: 'Ny nivå: 2!' is small grey text among four lines. Make it a berry pill under the stars. Write '9 av 12 ⭐'. Remove 'Fler ⭐ ger fler 🏅!' when I level up."]

CREATE play-005 "Spring fort, but how?" [severity: high] [change: "vault-play: the lit arrow points left, but she runs right. I would hold it down. Hint: 'Tryck vänster, höger!'. Show feet instead of arrows if a picture exists; otherwise pulse the lit button."]

CREATE play-006 "Where do I draw?" [severity: medium] [change: "floor-play: I would draw on the white card. Until my first line, show the hand from bars-play tracing the shape over the gymnast. 'Rita: triangel' is thin and grey: bold plum."]

CREATE play-007 "Trick still wants a swipe" [severity: medium] [change: "Not pictured: the pet game Trick says 'Svep i pilarnas riktning'. I disliked swipe arrows. Tap the three arrow tiles in order instead, hint 'Tryck på pilarna!'."]

CREATE play-008 "Färgminne is pale" [severity: medium] [change: "colour-play: all four pads look faded, and 'Din tur!' does not say how many. Raise resting alpha from 0.45 to about 0.65, flash with a white frame, add one dot per colour that fills."]

CREATE play-009 "Three kinds of top row" [severity: medium] [change: "tramp, beam, bars, vault, floor: no stars shown. sky-play: 'Hopp 2 / 5 Träffar 0'. Use the Sifferhopp row everywhere: ⭐ left, 1 / 5 right."]

CREATE play-010 "Om Morris is three empty boxes" [severity: medium] [change: "pets-about: 'Inget än' three times, and Gillar inte has no icon. Show '?' tiles instead, and move '17 hemligheter kvar!' to the top."]

CREATE play-011 "Practice says it twice" [severity: low] [change: "prac-end: 'Bra kämpat!' and 'Bra tränat!' together. Keep the title only."]

CREATE play-012 "Small layout faults" [severity: low] [change: "order-play: 'Börja på 1' touches the card's top edge; use the height of 'Din tur!'. pets: empty strip under Stil/Om mig; move the sheet content down. intro, quick-intro: hole between text and Nivå; shorten the card. pets-color: no colour has the pink frame; check. pets-adopt: jagged fur on Hamster, Marsvin."]

CREATE play-013 "Tävlingsdag rows look like buttons" [severity: low] [change: "day: I would tap Bea. Tapping any row should wiggle Kör!. Shorten the top text to 'Alla tävlar en gång!'."]

---

## Turn 2 - Formgivaren

**Formgivaren, turn 1.** Numbers are design units, checked in the code.

-1 play-001 [reason-new: r1 "Boll: Klar only repeats the arrow. Borsta saves every stroke, so Klar is right there."] [change: "Pet games: remove Klar; Boll gets three 40-unit dots at y 1070. Borsta: light Klar, Ren bar (440 wide) at y 960"]

+1 play-002 [change: "bars-play: chevrons, 60 long, 14 thick, berry, ring opacity 0.8"]

+1 play-003 [change: "'Nu kör Bea!' avoids genitives like 'Linus'. Buttons 'Nästa' and 'Se resultat'. Status keeps only 'Nivå 1'"]

+1 play-004 [reason-new: r1 "A berry pill reads as a button; mint is our success colour."] [change: "Mint pill at y 742, white 36, pops after the stars. 'Du har 69 🏅' moves to y 794. Keep 'Fler ⭐ ger fler 🏅!' when there is no new level: Alea did not know this"]

+1 play-005 [change: "Vault pads only: footprints drawn in code (sole, five toes), next one pulses 1.0–1.08. Hint 'Vänster, höger, vänster!'. Intro: 'Tryck vänster, höger, vänster!'. Beam keeps arrows: there they are directions"]

+1 play-006 [reason-new: r1 "FloorScene's intro says 'Rita mönstret på kortet', which sends her to the card."] [change: "Intro: 'Rita mönstret med fingret innan hon landar!'. Hand traces round 1 until her first line. 'Rita: triangel' bold plum 36"]

+1 play-007 [change: "The next tile pulses; each tap makes the pet hop that way. Otherwise the arrows mean nothing"]

+1 play-008 [change: "DIM 0.65; flash scale 1.12, white 12-unit frame; dots at y 945"]

+1 play-009 [change: "Apparatus games: '⭐ 0' pill centred at y 79 (the floor card fills y 140–360). sky-play: '⭐ 0' left, '2 / 5' right at y 178; its pill now touches the title"]

+1 play-010 [change: "One 70-unit '?' tile per empty group; secrets line at y 270; close the gap at the bottom"]

+1 play-011 [change: "'Välj Tävla för att vinna 🏅' moves up to y 676, size 34"]

concern play-012 [reason-new: r1 "The fur is speckled, but the pictures are 1x. Check at 3x first. pets-color: the code frames exact matches only; an old colour outside the list gets none, so frame the nearest."] [change: "Hints at PLAY_TOP + 60 in order-play, timing-play and colour-play. Intro card as tall as its content: status 60 under the text, Kör! 115 under that"]

-1 play-013 [reason-new: r1 "Rows have no button edge, and Kör! is the only berry."] [change: "Shorten the text only: 'Alla tävlar en gång!'"]

CREATE play-014 "Tiny gymnast in the corner" [severity: medium] [change: "quick games: she is 226 high at x 110 beside an empty floor, yet her jump is the reward. Centre at x 360; on tall phones up to 320 high"]

CREATE play-015 "Pads cover the apparatus" [severity: medium] [change: "beam-play, vault-play: pads hide the mats while the floor below is empty. Move pads down by min(bleed, 90)"]

CREATE play-016 "Empty foot in Djur" [severity: medium] [change: "pets: about 160 units empty under Stil. Spread by bleed: name +15, bars +30, Mata row +50, Stil row +80"]

CREATE play-017 "Tävlingsdag shows no girls" [severity: medium] [change: "day: rows show only equipment. Stand Alma, whose turn it is, about 250 high at x 360 between badges and Kör!, waving; skip her when space is short"]

CREATE play-018 "Prize text says it twice" [severity: low] [change: "day-end: 'Ny pokal i prisskåpet i lagrummet!' above 'Visa pokaler'. Write '+12 🏅 och en ny pokal!'"]

CREATE play-019 "Uneven tile gaps" [severity: low] [change: "pets-adopt: 40 between rows, 16 between columns. Use 16 both ways, card 24 shorter"]

---

## Turn 3 - Kritikern

**Kritikern, turn 1.** Ranked by value for Alea against risk. d = min(bleed, 90), so 360x640 stays as it is.

**Do**
1. play-003: Reward line "Nu kör Bea!", button "Nästa". Last girl: "Nu räknar vi ⭐!" ("Alla" is wrong for a team of one), button "Se resultat".
2. play-007, high: swipes are banned. Tap the pulsing tile, the pet hops that way. Finish each hop before the final spin.
3. play-002: agree, the triangles really are near equal-sided. Formgivaren's chevrons.
4. play-006: Formgivaren's version. "Rita: …" at most 370 wide.
5. play-011, play-018, play-019: Formgivaren's versions.
6. play-013: text only.
7. play-016: his offsets times min(1, bleed/160).
8. play-015, low: pads d lower. They already hide during jumps and landings.

**Do differently**
- play-004 (rank 2): his pill (704–780) meets the medal line (774). Use size 32 at y 738, medals at y 800, no note. "9 av 12 ⭐" yes. **Both missed:** "Nivå 1, lite lättare nästa gång · Du har …" shrinks to about 23, under our 24 minimum. Same split there, no pill.
- play-001 (rank 3): no Klar in pet games. **Both missed Frisbee**, also three throws without a count. Boll and Frisbee get the "0 / 3" pill at y 300, like Fånga musen. Borsta as Formgivaren says.
- play-005 (rank 5): footprints yes, but "Vänster, höger, vänster!" drops "fort", and a quick run gives a star. Hint: "Spring fort: vänster, höger!". Intro: "Spring fort!\nTryck vänster, höger, vänster.\nTryck när ringarna möts\npå hoppbrädan." Pulse only until her first step.
- play-008: 0.65 while she watches weakens the blink, and Alea calls this game "jättesvårt". A white frame vanishes on the white plate. Dots at 945 lie under the score pop (955). Keep 0.45 during "Titta!", 0.75 from "Din tur!", and write "Din tur! 0 / 3".
- play-009: do it. In sky-play the caught star must fly to the new pill (x 80, y 178), not x 360. Hide the row until Kör!: now "Rekord 0 / 5" stands behind "Första gången!".
- play-010: two lines at y 270 hit the title. Put them at y 290, first group at y 370, card bottom = top + 220 + groups.
- play-012: Hint at PLAY_TOP + 40 in order-play and **Para ihop** (same fault, missed). +60 would hit its cards. Leave timing-play: its hint belongs to the bar. Intro card as tall as its content: yes. pets-color: **false**. The test save has colours outside our list, which has never changed. "Nearest" would mark a wrong colour. Fur: check at 3x.
- play-014: centred, the score pop covers her face as she jumps. Keep x 110, height 226 + d, feet d lower.

**Drop**
- play-017: **false fit**. With three girls about 215 units are free, not 250, so Alea would never see her.

CREATE play-020 "Tapping the ball does nothing" [severity: medium] [change: "pets-ball: only a drag throws, but Frisbee throws on a tap. A tap rolls the ball to the far side. Ignore throws while the pet runs."]

concern play-004 [reason-new: r2 "The pill must also show in team-end: levels change there too."]

I would change my position on play-014 if a picture showed her mid-jump at x 360 with the score pop clear of her face.

---

## Turn 4 - Barnet

**Barnet, turn 2.**

**Yes to Kritikern, as written:** play-001 (and Frisbee), 002, 006, 007, 008, 009, 010, 011, 013, 014, 015, 016, 018, 019.

- play-012: yes. I drop the pink frame point; the test save caused it.
- +1 play-020: I tap the ball first, always.
- play-003: yes, "Nu räknar vi ⭐!" is fun.
- play-004: yes, also in team-end. In team-end the level line stands alone, with no medals.
- play-005: yes.

**No, one:** play-017 [reason-new: r1 "Dropped only because she does not fit between the badges and Kör!. There is room beside Kör!: in day, the button starts 80 px from the left edge (140 units), and the pink floor there is empty. In order-play she is 40 px wide (70 units) at height 226."] [change: "Stand the girl whose turn it is at x 72, height 226, feet level with the bottom of Kör!, waving. Leave her out when the rows reach her head."] It is my team, and day shows none of my girls.

**Swedish words, settled:**
- team-end: "Nu kör Bea!" / "Nästa"; last girl "Nu räknar vi ⭐!" / "Se resultat"
- Level up: "Ny nivå: 2!"
- Level down: "Nästa gång blir det lättare!" "Nivå 1, lite lättare" sounds like I lost something.
- Hopp: "Spring fort: vänster, höger!"
- Fristående intro: "Rita mönstret med fingret innan hon landar!"
- Trick: "Tryck på pilarna!"
- Färgminne: "Din tur! 0 / 3"
- Tävlingsdag: "Du möter 3 lag!" / "Alla tävlar en gång!"
- Prize: "+12 🏅 och en ny pokal!"

I would change my position on play-017 if a picture showed her touching Kör! or a row.

No consensus yet: play-017 and the level-down words need an answer.

---

## Turn 5 - Formgivaren

**Formgivaren, turn 2.**

**Yes, as Kritikern writes them:** play-001 (I missed Frisbee), 002, 004 (r2 too), 005, 006, 007, 009, 011, 015, 016, 018, 019.

**My numbers corrected:**
- play-008: my dots at y 945 collide with the score pop. Use 0.45, then 0.75, and "Din tur! 0 / 3". `flash()` resets every pad to DIM, so it must reset to 0.75 during her turn.
- play-010: y 290 and 370, not 270.
- play-012: +40, not +60: Sifferhopp's tiles can start at about +82. Drop pets-color. Fur: check at 3x.
- play-014: keep x 110, height 226 + d, feet d lower. The pop drifts from 955 to 895, across her jump at x 360.

+1 play-003, and the same fault sits in play-013: "Alla tävlar en gång!" is wrong for a team of one. [change: "One gymnast: only 'Du möter 3 lag!'"]

**No:**

-1 play-020 [reason-new: r1 "No drag threshold is set, and Phaser then sends dragend after a plain tap too. By the code a tap already counts as a throw, but the ball only spins where it lies."] [severity: low] [change: "Keep the rest: a tap rolls it to the far side; ignore throws while the pet runs"]

concern play-017 [reason-new: r1 "My 250 did not fit: about 220 is free. But if Kör! goes d lower, as the pads do, a tall phone has about 310."] [severity: low] [change: "Kör! d lower, also the bottom buttons in day-end. The girl whose turn it is stands 240 high, only when 290 is free"]

I would change my position on play-020 if a test showed that tapping the ball gives no throw, and on play-017 if a picture at 412x915 showed her touching the badges or Kör!.

---

