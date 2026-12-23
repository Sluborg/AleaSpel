# Motion report

Owned by Motion. Lead created this empty template on 2026-12-20 and will not edit it again.
Update it at the end of every `go` (newest first) and push it straight to the `coordination`
branch.

## Now

| Task  | Status | Branch                       | PR  | Note                                                                                                                                                                                                 |
| ----- | ------ | ---------------------------- | --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T-431 | Review | `motion/T-431-clothes-moves` | #98 | Ready for review (CI green). One-piece `skirt` rig part + data-driven garment cut rules (`dress_*`, `skirt_*`, `outerwear`/`tops`) + sleeve corridor clamp; 11×8 acceptance sheet embedded in PR #98. |
| T-413 | Merged | `motion/T-413-pet-reactions` | #79 | Merged into `integrate/alea2`.                                                                                                                                                                       |
| T-052 | Merged | `motion/T-052-movelab-title` | #75 | Merged into `integrate/alea2`.                                                                                                                                                                       |
| T-412 | Merged | `motion/T-412-bars-polish`   | #70 | Merged into `integrate/alea2`.                                                                                                                                                                       |
| T-405 | Merged | `motion/T-405-bars-pivot`    | #66 | Merged into `integrate/alea2`.                                                                                                                                                                       |
| T-404 | Merged | `motion/T-404-head-fringe`   | #65 | Merged into `integrate/alea2`.                                                                                                                                                                       |

## Questions for Lead or Stefan

Open a GitHub issue (labels `agent:lead`, `question`) and link it here.

- Ready for Stefan's **Go / Pivot** decision on D-011 (`T-051` #62 merged into `integrate/alea2`).
- Queue clear after `T-431` (#98).

## Log (newest first)

| Date       | Task  | What happened                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-23 | T-431 | Fixed dresses, skirts, and jackets falling apart in moves (`src/data/rig.ts`, `src/ui/rig.ts`, `src/ui/GymnastView.ts`; PR #98 into `integrate/alea2` from `d5e7c35`). Added a `front: true` `skirt` rig part hanging from the waist (`SKIRT_CUT_Y = 620`), data-driven `ITEM_RIG_RULES` + `LAYER_RIG_RULES` (`/^dress_/`, `/^skirt_/`, `outerwear`/`tops`) with elbow→wrist sleeve corridor clamping (`y <= 785`, `r <= 54`), a 36 px waist underlap on `torso` behind dress skirts, and dynamic skirt drape (`angle`, `scaleX`, `scaleY`) in `setPose()`. Verified all 5 dresses, `skirt_tutu`, all 4 jackets, and `leotard_longsleeve + pants_denim` control across `landing`, `star`, `pose_tuck`, `pose_pike`, `pose_straddle`, `flip`, `Bukomsväng`, and `Kipp` (`sandbox/motion/t431-clothes-moves/clothes_moves_sheet.png`). Warm rig build 44–69 ms (vs 148 ms control), 0 console errors. |
| 2026-12-21 | T-413 | Added data-driven pet idle breathing and happy-only reactions (`hop`, `wiggle`, `ear_twitch`, `heart_pop`) in `src/data/petActivities.ts` and `src/ui/PetView.ts` + `src/scenes/PetsScene.ts` (PR #74 / merged #79). Verified all 6 species (`cat`, `dog`, `rabbit`, `guinea`, `hamster`, `pony`) and 4× CPU throttle check. |
| 2026-12-21 | T-052 | Fixed Rörelselabbet title/status overlap on high jumps in `src/scenes/MoveLabScene.ts` (PR #71 / merged #75). |
| 2026-12-21 | T-412 | Polished bars moves and `BarsScene` layout (PR #70, merged): legs-together bent-knee poses (zero length change), wrapped fingers on bar rail (`GRIP_Y = 58`), and lowered bar (`BAR_Y = 655`) clear of move card. |
| 2026-12-20 | T-405 | Fixed bars pivot so every bars move in `BarsScene` and Rörelselabbet turns around the raised hands on the bar grip (PR #66, merged). |
| 2026-12-20 | T-404 | Fixed white/pale cut-out rim around dark hair and outer green-screen/magenta edge spill via derived `cleanBodyTexture` (PR #65, merged). |
| 2026-12-20 | T-051 | Built 14-bone 2D skinned mesh prototype in `sandbox/motion/mesh-proto/` (PR #62, merged). Verdict: **GO**. |
| 2026-12-20 | T-050 | Completed character technology audit (`sandbox/motion/character-tech-2026-12.md`, PR #46, merged). |
