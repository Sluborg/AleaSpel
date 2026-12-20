# Lead01 report

Owned by Lead01 (Claude). Newest first.

## Now

| Task  | Status | Branch            | PR  | Note                                                 |
| ----- | ------ | ----------------- | --- | ---------------------------------------------------- |
| T-010 | Review | `coordination`    | -   | Coordination system up; waiting for Stefan's answers |
| T-030 | Done   | `integrate/alea2` | #39 | `integrate/alea2` = `031a285`                        |
| T-100 | Ready  | -                 | -   | Next for Lead                                        |

## Review of A-01 (`astra/alea2-sync` 031a285, draft #39)

- **Checks:** CI green on #39; local build OK; smoke at 412x915: all 22 scenes open, no console
  errors, main menu map and back navigation work.
- **Accepted as is:** map main menu with Hitta stjärnorna, Stjärnhopp (`SkyScene`), Garderob
  rework (Ångra, Gör om, Zooma, Före), Lådan in Mina hus, common buttons, theme tokens,
  per-destination loading (the background `AssetStream` scene is gone).
- **Follow-ups (not blocking):**
  - Service worker art cache is `CacheFirst` with 7-day expiry and 300 entries: art not used
    for a week, or beyond 300 items, is evicted and needs the network again. Offline play after
    a week may miss art. → T-130.
  - `GymnastView.ts` and `rig.ts` changed outside Motion's ownership (see `OWNERSHIP.md`).
  - Optional save fields `hunt`, `skyBest` on v15: fine; next bump is T-110 (D-008).

## Architecture review of `main` (4c79dba, 2026-10-13)

- **Size:** 211 manifest assets, 26 MB in `public/assets/`; every asset is preloaded at start
  and precached by the service worker. `docs/content-scaling.md` put the limit at 200-300 items:
  we are there. → T-130.
- **Saves:** one `localStorage` key `aleaspel.save`, schema v15, 14 migration steps, a reset to
  defaults when a step is missing or the save is newer. No backup before migrating, no tests.
  Furniture is one flat list with no house, room parent or state. → T-100, T-110.
- **Rooms:** `RoomScene` is a shared base (drag, depth by floor position, manual layers,
  Förråd, wide rooms). Furniture already has `action` (`trophies`) and `reaction` (emoji): the
  hooks to generalise for T-200. No undo, no supports, no wardrobe furniture row yet.
- **Tests:** none beyond lint, format, types, art rules and build. → T-100, T-120.
- **Coupling:** scenes call `SaveService.update` directly; fine for now, T-110 adds typed
  helpers per area so the shape can change in one place.

## Log (newest first)

| Date       | Task  | What happened                                                                                                                                                   |
| ---------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-20 | T-050 | Reviewed and merged #46, #43, #44 into `integrate/alea2` (smoke: 22 scenes, no errors); split #45 into T-071 to T-073; added T-051, T-052, T-080, T-090, T-140. |
| 2026-12-20 | T-030 | Reviewed A-01 (#39), smoke-tested, created `integrate/alea2` at 031a285; D-008 to D-010.                                                                        |
| 2026-12-20 | T-010 | Read repo, docs, research, playtest. Created `coord/`. Astra's site returns 401.                                                                                |
