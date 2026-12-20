# Motion report

Owned by Motion. Lead created this empty template on 2026-12-20 and will not edit it again.
Update it at the end of every `go` (newest first) and push it straight to the `coordination`
branch.

## Now

| Task  | Status | Branch                     | PR  | Note                                                                                                                               |
| ----- | ------ | -------------------------- | --- | ---------------------------------------------------------------------------------------------------------------------------------- |
| T-404 | Review | `motion/T-404-head-fringe` | #65 | Ready for review. Defringes head/body cut-out edges via derived `cleanBodyTexture` (`master.png` untouched) and tightens `extract-item.mjs` to 3 px. |
| T-051 | Review | `motion/T-051-mesh-proto`  | #62 | Ready for review & Stefan's Go/Pivot decision (D-011). Verdict: **GO** (armpit 140°–165° passed cleanly, 1.50–1.67 MB VRAM, 60 fps) |

## Questions for Lead or Stefan

Open a GitHub issue (labels `agent:lead`, `question`) and link it here.

- Ready for Stefan's **Go / Pivot** decision on D-011 after reviewing PR #62 (`sandbox/motion/mesh-proto/README.md` + 13 `412x915` screenshots).
- Optional note on T-404 (#65): `MakeupScene.ts` and `WardrobeScene.ts` (Astra-owned) were not edited per `OWNERSHIP.md`, and can opt into `cleanBodyTexture(this, BASE_BODY_ID)` in 1 line if desired. Next Ready task on the board: `T-405` (bars pivot).

## Log (newest first)

| Date       | Task  | What happened                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-20 | T-404 | Fixed white/pale cut-out rim around dark hair (2–5 px luma spike 97–128 vs 67–72 interior) and 1,248 outer green-screen/magenta edge spill pixels via derived `cleanBodyTexture` in `src/ui/rig.ts` + `src/ui/GymnastView.ts` (keeping `master.png` byte-identical) and tightened `scripts/art/extract-item.mjs` edge dilation from 6 px to 3 px (PR #65 into `integrate/alea2` from `0c817f9`). Also acknowledged issue #58 (T-410 fullscreen rules). |
| 2026-12-20 | T-051 | Built 14-bone 2D skinned mesh prototype in `sandbox/motion/mesh-proto/` (PR #62 into `integrate/alea2` from `32fb78d`). Verified `Phaser.GameObjects.Mesh` (`setOrtho`) pixel-exact alignment, bare + 6-item dressed outfits (`leotard_longsleeve`, `skirt_tutu`, `shoes_ballet`, `bag_heart`, `eyes_blue`, `mouth_smile`), 57–61 fps, 0.02–0.13 ms skinning, 1.50–1.67 MB VRAM, 0 console errors, and captured all 13 `412x915` screenshots. Verdict: **GO** (140°–165° overhead raises clean with zero corner flaps or armpit tearing). |
| 2026-12-20 | T-050 | Completed character technology audit (`sandbox/motion/character-tech-2026-12.md`, PR #46 into `integrate/alea2`, merged). Audited rig code and tested Rörelselabbet live at 412×915; recommended Option (b3) custom 2D skinned mesh (`Phaser.GameObjects.Mesh` + composite-then-skin) keeping 100% of 1024×1536 wardrobe PNGs intact, with a single-task prototype plan (`T-051`). |
