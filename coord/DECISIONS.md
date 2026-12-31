# Decisions

Numbered, never deleted. A changed decision gets a new entry that says which one it replaces.
Anyone may propose a decision in a GitHub issue; Lead writes it here once agreed, and Stefan
decides product questions.

Status: `Proposed`, `Accepted`, `Replaced by D-xxx`.

## Process and architecture (D-001 to D-099)

| ID    | Date       | Decision                                                                                                                                                                                                            | Status   |
| ----- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| D-001 | 2026-12-20 | Coordination lives in `coord/` on branch `coordination`; Lead owns BOARD, DECISIONS, OWNERSHIP, TESTS.                                                                                                              | Accepted |
| D-002 | 2026-12-20 | One task per branch `<agent>/<task-id>-<name>`, one PR into `integrate/alea2`; only Lead merges; only Lead deploys.                                                                                                 | Accepted |
| D-003 | 2026-12-20 | `integrate/alea2` = `main` plus Astra's AleaSpel 2 source, merged step by step. It reaches `main` by release PRs after Stefan has tried it. No rewrite from scratch.                                                | Accepted |
| D-004 | 2026-12-20 | Only Lead changes `SaveData`. Every change: bump `SAVE_VERSION`, migration, fixture test, backup of the previous save before migrating. Others request fields in an issue.                                          | Accepted |
| D-005 | 2026-12-20 | Stack stays Phaser 3 + Vite + TypeScript strict, PWA on GitHub Pages. A new runtime library needs a decision entry first.                                                                                           | Accepted |
| D-006 | 2026-12-20 | Content stays data-driven: new items, interactions, rewards and moves are data rows; code is generalised once.                                                                                                      | Accepted |
| D-007 | 2026-12-20 | Asynchronous questions go in GitHub issues with `agent:<name>` labels; `docs/art-discussion.md` is closed for new threads.                                                                                          | Proposed |
| D-008 | 2026-12-20 | The old reservation of save v16 for Visuals/Art (`docs/lead-loop.md`) is released: that session is not on the team. v16 is Lead's T-110.                                                                            | Accepted |
| D-009 | 2026-12-20 | `integrate/alea2` starts at `031a285` (A-01, Sites v3 source on `main` 4c79dba). `main` and the live deploy stay unchanged until a release PR.                                                                      | Accepted |
| D-010 | 2026-12-20 | Motion owns `sandbox/motion/` exclusively. Prototypes there are not imported by the game; wiring one in is a separate reviewed task.                                                                                | Accepted |
| D-011 | 2026-12-20 | Character tech direction: a custom 2D skinned mesh on Phaser's built-in `Mesh` (audit #46), proved first by the T-051 sandbox prototype; the cut-out rig stays as fallback. Stefan decides Go or Pivot after T-051. | Proposed |

## Product (D-100 and up), carried over from earlier sessions

| ID    | Date       | Decision                                                                                                                                         | Status   |
| ----- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| D-100 | 2026-09-30 | Minigames use drawn finger patterns scored by accuracy, no swipes (Alea).                                                                        | Accepted |
| D-101 | 2026-10    | Stay 2D, no 3D characters for now (Stefan: many cute things over fewer 3D figures). Motion's 3D work is research until Stefan decides otherwise. | Accepted |
| D-102 | 2026-10-13 | Real Swedish gymnastics words for moves; no twist moves (cannot be shown on a flat figure); poses from the cut-out rig.                          | Accepted |
| D-103 | 2026-10    | The figure must look like one body, not a paper doll: seams hidden; moves that cannot look good (spin) are removed.                              | Accepted |
| D-104 | 2026-10    | No back views of the gymnast; she faces the viewer.                                                                                              | Accepted |
| D-105 | 2026-10    | Face (Ansikte, Sminkbordet) and clothes (Garderob) are separate places.                                                                          | Accepted |
| D-106 | 2026-10    | Buttons are text-only pills that fit their label; no art on buttons.                                                                             | Accepted |
| D-107 | 2026-10    | Medals: apparatus games 1 per star, warm-up games 1 per 3 stars.                                                                                 | Accepted |
| D-108 | 2026-10-04 | More things to own (clothes, shoes, accessories, bags, plush toys) matters more than better competitions; also as gifts.                         | Accepted |
| D-109 | 2026-09-30 | No real money, ads, accounts or network features. Nothing is lost; no punishment for missed days.                                                | Accepted |
| D-110 | 2026-12-20 | Wardrobe content and make-up feedback come before new editor destinations (#45, in line with D-108).                                             | Accepted |

## D-111 Remove the star hunt from the main menu (Accepted 2026-12-20, Stefan)

Stars were picked up from far away and added little. Removed in T-408. The `hunt` save field is
left in place and dropped in a later save version.

## D-112 Pants and dress can be worn together (Accepted 2026-12-20, Stefan)

Wearing one no longer removes the other. Clipping is not acceptable: a pair that clips is fixed
or blocked. Done in T-402.

## D-113 One behaviour everywhere (Accepted 2026-12-22, Lead, under Stefan's goal on controls)

The same finger movement, pop-up, back step and word means the same thing on every screen. The rules
are in `docs/design-system.md`, "One behaviour everywhere". New screens use the shared helpers
(`ui/tap`, `ui/Panel`, `ui/toast`, `ui/gameCards`, `services/Back`) instead of their own. Done in
T-420 to T-422 (#88).

## D-114 Lead releases without asking each time (Accepted 2026-12-23, Stefan)

Lead may merge a release PR from `integrate/alea2` to `main` without a new yes from Stefan when:

- CI and all local checks are green on the exact commit (scenes, touch checks, save tests, art);
- the save format is unchanged. A release that bumps `SAVE_VERSION` still needs Stefan's yes;
- the live site and an old save are checked after the deploy, and the rollback commit is noted.

Lead tells Stefan after every release what changed. Replaces "after Stefan has tried it" in D-003.
Only Lead releases; this does not extend to Astra or Motion.

## D-115 The three buildings and Lagrummet go live (Accepted 2026-12-24, Stefan)

Stefan left the judgement to Lead: "You judge. Are style, angle and everything good? Release, otherwise
improve." Lead improved three things first (wallpaper stripes to the top, a shadow under each foot of the
apparatus, the mat is named Fristående) and judged the style good. It is now the pattern for every
later building and room.

## D-116 One game per apparatus (Accepted 2026-12-24, Stefan)

Every apparatus has its own game that is the same every round. Drawing patterns is Fristående. No swipes
at arrows (Alea, 30 September). A whole game pays about as many medals as before.

## D-117 Changes go in a file, not in the chat (Accepted 2026-12-24, Stefan)

Lead keeps `CHANGES.md` (Swedish, newest first, one line per thing). Chat messages are a few short lines
and name the file.

## D-118 Presents (Accepted 2026-12-24, Stefan)

Two presents a day, at 8 and 16, that wait when she is away. 10 % gold (three things), 25 % silver (two).
In the Christmas event every present has a Christmas thing the team lacks. Lead's own choices: at most
about twenty wait, a pile of ten extra at Christmas, 5 medals in the first present of a day, 2 in the others.

## D-119 Places have their base form (Accepted 2026-12-24, Stefan)

Hus, Gym, Djur, Lag, Butik, Lagrum, Låda, on signs, titles and buttons. It also translates well later.

## D-120 Astra's art goes to Art02 (Accepted 2026-12-24, Stefan)

Astra is out of usage until 26 December 23:00. A new Gemini chat, Art02, takes the art orders T-490, T-491, T-472,
T-474, T-481 and T-483. It has no access to the repo: it paints, Stefan passes the pictures on, Lead cuts them with
`scripts/art/` and shows them in the game. When Astra is back it reads the board before it starts anything.

## D-121 Astra and Art02 share the art (Accepted 2026-12-26, Lead, follows D-120)

Astra is back from 26 December 23:00 and takes what replaces pictures already in the repo: T-472, then T-474
(what is left), T-483 and T-499. New things stay with Art02: T-490, T-491 and T-481. Nobody paints the other's.

## D-122 New content is ordered from Astra (Accepted 2026-12-31, Stefan; replaces the split in D-121)

Stefan asks ChatGPT for new content where the game has little. Astra takes T-540 to T-543 and, from Art02, T-481 and T-491. No
picture has come from Art02. T-490 (Christmas) rests until next December, the event ends on 6 January. New content goes before the
repairs T-472, T-474, T-483 and T-499.
