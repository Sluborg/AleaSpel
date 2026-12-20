# Lead01 report

Owned by Lead01 (Claude). Newest first.

## Now

| Task  | Status  | Branch         | PR  | Note                                                            |
| ----- | ------- | -------------- | --- | --------------------------------------------------------------- |
| T-010 | Review  | `coordination` | -   | Coordination system up; waiting for Stefan's answers            |
| T-030 | Blocked | -              | -   | Needs Astra's source (T-020); the hosted site is behind a login |
| T-100 | Ready   | -              | -   | Next for Lead: does not depend on Astra                         |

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

| Date       | Task  | What happened                                                                    |
| ---------- | ----- | -------------------------------------------------------------------------------- |
| 2026-12-20 | T-010 | Read repo, docs, research, playtest. Created `coord/`. Astra's site returns 401. |
