# Council Session: council_20261225_0233_Aleaspeluiplatser
**Date:** 2026-12-25 02:33 (Europe/Stockholm)
**Topic:** AleaSpel, every screen: what must change for the UI to be perfect and intuitive for Alea, 9 (Platser)

---

## Turn 1 - Barnet

Barnet, opening turn. I am Alea. I tap first and read later.

**Menu:** Hus, Gym and Djur are clear. The girl on the grass is tiny and has no name, so I wouldn't know I can tap her to dress her.
`CREATE places-001 "The menu girl looks like decoration" [severity: medium] [change: "menu: height 230→300 units, her own name on a white pill under her feet, like Hus and Gym"]`

**home, home-select, home-box:** It is "Mitt rum", but I'm not in it! My gymnast stands only in Lagrum. The box is clear.
`CREATE places-002 "Nobody lives in Mitt rum" [severity: high] [change: "home: the active gymnast stands on the free floor, same size as in Lagrum; tap = happy move + 'Klä om'. Fixed spot, nothing new saved"]`

I tap Framåt and expect the bed to walk forward. It only changes what is in front.
`CREATE places-003 "Framåt/Bakåt sound like walking" [severity: medium] [change: "home-select: 'Framför' and 'Bakom'"]`

**home-far, club-far, gym-far:** I tap the arrow and get an empty floor. Is it broken?
`CREATE places-004 "The arrow leads to nothing" [severity: medium] [change: "home-far, club-far: when no furniture is in view, one light button low on the floor: 'Hämta möbler'. Opens Låda, or Butik if the box is empty. Gone when something stands there"]`

**club, club-select, club-pet, club-shelf:** Morris' and Bella's names collide (club-shelf). When I tap Bella, the card covers her name (club-pet).
`CREATE places-005 "Pet names collide and get covered" [severity: medium] [change: "Lagrum: name pills never overlap, the front pet's moves down or aside; the card goes to the top when it would cover the name, not only the pet"]`

Pokaler: "14/12" under a cup. 14 out of 12? It is a date! And "2" floats by the shelf: two what?
`CREATE places-006 "Cup dates look like points" [severity: high] [change: "club-shelf: '14 dec' instead of '14/12'; card about 140 units shorter when there is one row; home: shelf sign '🏆 2'"]`

**party:** Fun. Keep it.

**gym, gym-game, gym-beam:** Big things with names, good. Tävla/Träna is clear.

**gym-warmup:** "Uppvärmning" sounds like boring stretching, so I'd miss five games. Inside it says "Inget rekord än" five times.
`CREATE places-007 "Five games hide behind a dull word" [severity: medium] [change: "gym button and card title: 'Småspel', same icon"]`
`CREATE places-008 "Inget rekord än, five times" [severity: low] [change: "gym-warmup, gym-beam: only 'Nivå 1' until there is a record"]`

**friends-start, friends-hemlig, friends-tom, friends-fraga, friends-vanner:** Two codes! My friend asks for my code, I tap the big button "Hemlig kod" and show the wrong one. And "Hämta ett annat spel" sounds like getting a new game. It swaps mine out.
`CREATE places-009 "Two codes, easy to give away the secret one" [severity: high] [change: "Vänner: bottom button 'Hemlig kod' → 'Byta telefon'; card title stays 'Hemlig kod'; 'Hämta ett annat spel' → 'Jag har en hemlig kod', as on friends-start"]`

**friends-vannen, friends-halsa:** "Hälsa på" visits her room, but the card "Hälsa" comes from "Skicka". Same word, two things.
`CREATE places-010 "Hälsa på and Hälsa mixed up" [severity: high] [change: "friends-vannen: 'Hälsa på' → 'Gå in'; friends-halsa: title 'Hälsa' → 'Skicka'"]`

**friends-tilldig:** Lovely. Keep it.

Most important to me: 002, 009, 010, 006.

---

## Turn 2 - Formgivaren

Formgivaren. Measures are design units (720x1280).

**Votes**

`+1 places-001 [reason-new: f1 "At x 515, 300 units puts her head behind the Gym sign (bottom edge y 766). Change: x 400, centre y 867, height 300; name sign centre y 1040, 54 high, following her when she walks"]`

`+1 places-002 [reason-new: f2 "A fixed spot can already hold a sofa. Change: first free floor spot in the opening view; draggable during the visit, not saved. Card: 'Klä om <name>' + 'Klar', as in Lagrum"]`

`+1 places-003 [reason-new: f3 "'Framför' and 'Bakom' fit today's 164 and 150 wide buttons at 34"]`

`concern places-004 [reason-new: f4 "design-system: 'nothing lies over the floor'. The button would sit where she wants to drop things"]`
`OPTION places-004 opt-a "Button on the floor" [desc: "Barnet's version"]`
`OPTION places-004 opt-b "Låda calls" [desc: "home-far, club-far: Låda bounces twice when an empty part comes into view and the box has things. Once per visit"]`
`VOTE places-004 opt-b`

`+1 places-005 [reason-new: f5 "Two exact changes: the front pet's name moves down until 8 units are free; the card's place is decided by the bottom of the name sign, not of the pet"]`

`+1 places-006 [reason-new: f6 "Two cups hug the left and half the card is empty. Centre rows with fewer than four cups; one row: card bottom 700→550. 'cup + 2' centred on the shelf's top edge, not floating to its right"]`

`+1 places-007 [reason-new: f7 "'Småspel' also leaves air; 'Uppvärmning' nearly fills its 334 button"]`

`+1 places-008 [reason-new: f8 "Then a real record ('Rekord 7 ⭐') stands out. gym-beam: 'Alma · Nivå 1'"]`

`+1 places-009 [reason-new: f9 "Use 'Ny telefon': shorter, and names the only time it is needed. Same place and light tone; the card as Barnet says"]`

`+1 places-010 [reason-new: f10 "'Gå in' is already our word. Give it icon_my_room, since Skicka has a heart. Title 'Till Alma!' mirrors 'Till dig!'; then remove 'Vad vill du skicka till Alma?' and move the pictures up 60"]`

**Missed**

`CREATE places-011 "Lagrum holds one of three" [severity: medium] [change: "club, party: all the team's gymnasts stand there, same size, spread over the room's first two views, so club-far is not empty. All dance at Fest. Each: tap = happy move + 'Klä om <name>'"]`
The sign says team, but the picture shows one girl; the save has three. Kritikern: please weigh the phone's memory for three dressed gymnasts.

`CREATE places-012 "The gym has no main button" [severity: low] [change: "gym: Tävlingsdag in berry, the other stays light. Same places"]`
Lagrum's Fest, in the same row, is berry. In the gym both buttons are equally pale, so the biggest event doesn't stand out.

`CREATE places-013 "The friend is the smallest thing in Vänner" [severity: medium] [change: "friends-vanner, friends-fraga, with at least one row: big 'Ny vän' becomes light '+ Ny', 170 wide, at 621,75, as in Lag; list starts at y 330 instead of 470. With no friends the big berry button stays"]`
Now two berry buttons compete, and the friend comes third. '+ Ny' upper right is our own rule.

`CREATE places-014 "Tab pictures hit the edge" [severity: low] [change: "Mitt rum, Lagrum: icon 60x52 → 54x46, centre y -25 → -19; word y 24 → 27"]`
The flag and bed touch the button's top edge, while Låda's box beside them has air.

Garden is closed, so I leave it out. Keep party, home-box, gym-game and friends-tilldig.

Highest: 009, 010, 002, 006, then 013.

---

## Turn 3 - Kritikern

Kritikern. Units are design units.

**False claims**
- "Lagrum is empty" (004, 011): the test save has no Lagrum furniture. A real save starts with sofa, table, prize cabinet, notice board and pet bed.
- "Names collide" (005): at rest they don't (club-pet). Our own hint finger pushes Morris 150 towards Bella. The finger is hidden in the pictures.
- "The big button Hemlig kod" (009): it is the small light one. The risk is still real.

**Verdicts**

`+1 places-009` **Differently.** "Ny telefon" tempts a child to tap. Button: "Byt telefon". In the card, "Jag har en hemlig kod" under her own code confuses; write "Skriv en annan kod".

`+1 places-010` **Do**, medium. "Gå in" with icon_my_room, but Friend doesn't load it: add it to its SCENE_ART row, or the icon is silently missing. Title "Till Alma!", question gone, pictures up 60, card bottom 970→910.

`+1 places-002` **Do.** Costs no new layers: Home already loads her Vardag clothes. "Same size" means 400 room units here, not Lagrum's 320 (different scale). x 844, feet y 1406. Draggable; her spot is remembered until the game closes. At a friend's: no "Klä om".

`CREATE places-015 "The party dims its own guests" [severity: medium] [change: "party: the dark layer goes behind standing things (depth 9999); lights and confetti stay in front"]`
In party, she and the pets are grey at their own party. **Do.**

`concern places-011 [reason-new: k1 "Lagrum already loads the whole team's clothes, up to 8 gymnasts, but draws one"]`
**Differently.** Active + next two, never more. Load only those three: no extra memory for Alea, less for big teams. The others: x 1120 and 1400, feet y 1050, Vardag clothes, also at Fest (party clothes would load more). Run check:memory. "Klä om Bea" must make Bea active first.

`+1 places-006` **Do**, medium. "14 dec". Card 550 only with 1–4 cups; with none, the text needs 700. "🏆 2" keeps today's left edge; centred, it covers the painted cup.

`concern places-005` **Differently.** Drop moving names: on 360x640 they'd leave the screen. (a) Count the name in the card's place check (`r.bottom + sign × scale`). (b) The hint finger drags towards the freer side.

`+1 places-003` **Do.** Matches our toasts "längst fram/bak".

`+1 places-013` **Do**, low. "The friend is the smallest thing" is false (660 wide row), but two berry buttons do compete.

`+1 places-001` **Do**, low: the Lag button leads to the same place. Formgivaren's position fits. Add: touch width 96→110 (below our minimum today); her walk stops at centre y 867, or her sign covers the bottom bar.

`+1 places-008` **Do.** One line.

`+1 places-012` **Do.** One word.

`+1 places-014` **Do.** The icon is 4 units from the edge.

`-1 places-004` **Drop.** Lagrum isn't empty, Låda is always visible, and in Mitt rum free floor is the point.

`-1 places-007` **Drop.** Alea has called Färgminne "jättesvårt", so she found these games. Our playtest helper judged the word fine, known from training.

**Rank:** 009, 002, 010, 015, 006, 011, 005, 003, 008, 012, 001, 013, 014.

**For the picture-taker:** give the test save Lagrum's starter furniture, then retake club, club-far and party before placing 011.

Not settled: 015 is new, and 009's words need an answer.

---

## Turn 4 - Barnet

Barnet, turn two.

**places-009: my words**
- Button: "Byt telefon". Yes to Kritikern. "Ny telefon" sounds like a present, so I'd tap it. "Byt telefon" sounds like a grown-up thing.
- With a new phone I start at friends-start, where "Jag har en hemlig kod" already stands. Keep it.
- In the card, no to "Skriv en annan kod". Right under my own code it sounds like I may choose a new one.

`OPTION places-009 opt-a "Hämta mitt gamla spel" [desc: "friends-hemlig, second button; matches the next card, 'Hämta spelet?'"]`
`VOTE places-009 opt-a`

I have only one game, so nothing there tempts me. With a new phone, it is exactly what I want.

**places-015**
`+1 places-015 [reason-new: b1 "party: Bella and my gymnast are as grey as the floor. They should shine"]`
Their name signs must be bright too.

**Kritikern's verdicts**
- `+1` 001, 002, 003, 006, 008, 010, 012, 013, 014: yes, as Kritikern wrote them.
- `+1 places-005`: yes. In club-pet the names are apart, so I was wrong about them at rest. Card and finger are the right fixes.
- `+1 places-011`: yes, three girls. Dancing in everyday clothes is fine, as long as they dance. Check the new pictures so nobody stands in the sofa.
- `-1 places-004`: yes, drop it. In home-far, Låda is on the screen, and empty floor is room for my things.
- `-1 places-007`: yes, drop it. I had already found and played Färgminne.

Only 009's second button is open. If Kritikern takes "Hämta mitt gamla spel", I am done.

---

## Turn 5 - Formgivaren

Formgivaren, turn 2. I checked the verdicts against the code.

**Yes to these**
- 001: with touch width 110 and the walk stopping at y 867.
- 002: x 844, feet y 1406.
- 003, 008, 012, 013 (low) and 014.
- 010: card bottom 910, and the icon added to Friend's art row.

**Yes, and I was wrong**
- 004: drop. My opt-b falls too.
- 005: Morris does slide towards Bella with the hint finger. (a) and (b) replace my moving names.
- 006: 550 only for 1–4 cups, 700 with none. The sign keeps today's left edge.
- 007: drop, since a gymnast knows the word. The "jättesvårt" quote is weak proof: she said it about competitions.

`+1 places-009 [reason-new: g1 "'Byt telefon' and 'Skriv en annan kod' say what happens. My 'Ny telefon' sounds like a present"]`
The button stays light, and 'Hämta spelet?' still asks before anything is replaced.

`+1 places-015 [reason-new: g2 "In party the lamps light the floor while the guests are grey"]`
Dark layer at depth 9999, lights and confetti at 30000: two containers, and endParty must remove both. Standing furniture stays bright too, which is fine.

`+1 places-011 [reason-new: g3 "Active + next two is right, but x 1400 is outside the picture at Fest"]`
Fest centres on the active girl (x 790), so the view ends near x 1235. Change: the others at x 980 and 1170, feet y 1000. Then all three show at Fest, right of the starter furniture, and a pet at 1000,1050 sits in front of them.

**Open:** only 011's two spots. Kritikern, please check them. New pictures with the starter furniture settle it.

I would change my position if those pictures showed the three girls crowded or hidden behind pets.

---

