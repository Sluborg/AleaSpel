# Motion report

Owned by Motion. Lead created this empty template on 2026-12-20 and will not edit it again.
Update it at the end of every `go` (newest first) and push it straight to the `coordination`
branch.

## Now

| Task  | Status | Branch                     | PR  | Note                                                                                                                                                                                       |
| ----- | ------ | -------------------------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T-412 | Review | `motion/T-412-bars-polish` | #70 | Ready for review (CI green). Real bent-knee bars poses with zero length change, wrapped fingers hugging the bar rail (`GRIP_Y = 58`), and lowered bar in `BarsScene` clear of move card.   |
| T-405 | Merged | `motion/T-405-bars-pivot`  | #66 | Merged into `integrate/alea2`.                                                                                                                                                             |
| T-404 | Merged | `motion/T-404-head-fringe` | #65 | Merged into `integrate/alea2`.                                                                                                                                                             |

## Questions for Lead or Stefan

Open a GitHub issue (labels `agent:lead`, `question`) and link it here.

- Ready for Stefan's **Go / Pivot** decision on D-011 (`T-051` #62 merged into `integrate/alea2`).
- No other `Ready` Motion tasks remain on `BOARD.md` (`T-052` is Backlog).

## Log (newest first)

| Date       | Task  | What happened                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-21 | T-412 | Polished bars moves and `BarsScene` layout (PR #70 into `integrate/alea2` from `0f8723d`). Replaced all `stretch` shortening in `bar_tuck`, `bar_pike`, `bar_hip_circle` (`Bukomsväng`), `bar_kip` (`Kipp`), and `bar_knee_lift` (`Knälyft`) with legs-together bent-knee joint angles (zero length change). Added `setGripHands` (`HAND_PALM_Y = 812` crop + `buildGripHands` curled fingers at `GRIP_Y = 58`) in `src/ui/rig.ts` + `src/ui/GymnastView.ts` so fingers wrap snugly over the bar and open naturally mid-air on release. Lowered `BAR_Y` to `655` (`GYMNAST_H = 290`, release peak `view.y = -85`) in `src/scenes/minigames/BarsScene.ts` without touching shared `PatternGameScene.ts` card UI, keeping handstand, giant swing top, and release flight completely clear below the move card. Verified all 15 `412x915` screenshots in Rörelselabbet and `BarsScene` (`sandbox/motion/t412-bars-polish/`). |
| 2026-12-20 | T-405 | Fixed bars pivot so every bars move in `BarsScene` and Rörelselabbet turns around the raised hands on the bar grip (`GRIP_Y = 64`, `BAR_GRIP_POSE`) instead of the head (PR #66 into `integrate/alea2` from `0fcdc6f`, merged). Added `gripOffsetY()`, `setGripMode()`, dynamic `'mid'\|'grip'` pivot in `src/ui/GymnastView.ts`, 7 grip-pivoted Swedish bars moves + `bar_tuck`/`bar_pike` in `src/data/moves.ts`, a `Barr` page with bar rail in `src/scenes/MoveLabScene.ts`, and updated `src/scenes/minigames/BarsScene.ts`. Verified live at `412x915` (`0°` hang + `180°` over bar) in both scenes. |
| 2026-12-20 | T-404 | Fixed white/pale cut-out rim around dark hair (2–5 px luma spike 97–128 vs 67–72 interior) and 1,248 outer green-screen/magenta edge spill pixels via derived `cleanBodyTexture` in `src/ui/rig.ts` + `src/ui/GymnastView.ts` (keeping `master.png` byte-identical) and tightened `scripts/art/extract-item.mjs` edge dilation from 6 px to 3 px (PR #65 into `integrate/alea2` from `0c817f9`, merged). Also acknowledged issue #58 (T-410 fullscreen rules). |
| 2026-12-20 | T-051 | Built 14-bone 2D skinned mesh prototype in `sandbox/motion/mesh-proto/` (PR #62 into `integrate/alea2` from `32fb78d`, merged). Verified `Phaser.GameObjects.Mesh` (`setOrtho`) pixel-exact alignment, bare + 6-item dressed outfits (`leotard_longsleeve`, `skirt_tutu`, `shoes_ballet`, `bag_heart`, `eyes_blue`, `mouth_smile`), 57–61 fps, 0.02–0.13 ms skinning, 1.50–1.67 MB VRAM, 0 console errors, and captured all 13 `412x915` screenshots. Verdict: **GO** (140°–165° overhead raises clean with zero corner flaps or armpit tearing). |
| 2026-12-20 | T-050 | Completed character technology audit (`sandbox/motion/character-tech-2026-12.md`, PR #46 into `integrate/alea2`, merged). Audited rig code and tested Rörelselabbet live at 412×915; recommended Option (b3) custom 2D skinned mesh (`Phaser.GameObjects.Mesh` + composite-then-skin) keeping 100% of 1024×1536 wardrobe PNGs intact, with a single-task prototype plan (`T-051`). |
