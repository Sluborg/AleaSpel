# File ownership

Only the owner edits a file. Anyone else asks with a GitHub issue (`agent:<owner>`). **Shared**
files take small, separate commits; Lead resolves conflicts in them.

Map of `integrate/alea2` at `031a285` (2026-12-20). Astra's A-01 added files are included.

## Lead01 (Claude)

| Area                    | Paths                                                                                                                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Saves and services      | `src/services/` (SaveService, AssetStream, Difficulty, Gesture, Gifts, House, PetCare)                                                                     |
| World: rooms and houses | `src/scenes/RoomScene.ts`, `HomeScene.ts`, `ClubhouseScene.ts`, `GardenScene.ts`, `GymScene.ts`                                                            |
| World data              | `src/data/furniture.ts`, `exterior.ts`, `gymEquipment.ts`, `assets.ts`                                                                                     |
| World views             | `src/ui/furnitureView.ts`, `houseView.ts`, `trophy.ts`, `art.ts`                                                                                           |
| Progression and economy | `src/scenes/ShopScene.ts`, `GiftScene.ts`, `src/data/shop.ts`, `competition.ts`                                                                            |
| Games                   | `src/scenes/MinigameHubScene.ts`, `TeamCompetitionScene.ts`, `src/scenes/minigames/`, `src/data/minigames.ts`, `gestureShapes.ts`                          |
| Pets                    | `src/scenes/PetsScene.ts`, `src/scenes/pets/`, `src/data/pets.ts`, `petActivities.ts`, `src/ui/PetView.ts`, `petSvg.ts`                                    |
| App shell and deploy    | `src/main.ts`, `src/scenes/BootScene.ts`, `PreloadScene.ts`, `BaseScene.ts`, `PlaceholderScene.ts`, `vite.config.ts`, `package.json`, `.github/`, `tests/` |
| Docs                    | `coord/` (except other agents' reports), `docs/game-design.md`, `research/`, `CLAUDE.md`                                                                   |

## Astra (ChatGPT)

| Area             | Paths                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------- |
| Creative editors | `src/scenes/AvatarEditorScene.ts` (Mitt lag), `WardrobeScene.ts`, `MakeupScene.ts`          |
| Editor data      | `src/data/wardrobe.ts`, `wardrobe.json`, `occasions.ts`                                     |
| UI kit           | `src/ui/Button.ts`, `ScrollList.ts`, `NameInput.ts`, `itemBounds.ts`, new `src/ui/theme.ts` |
| Menus            | `src/scenes/MainMenuScene.ts`, `src/data/menu.ts`                                           |
| Design system    | `docs/design-system.md` (new), the `/design/` pages                                         |
| Wardrobe preview | `preview/`, `src/preview/`                                                                  |

## Motion (Gemini)

| Area                | Paths                                                                           |
| ------------------- | ------------------------------------------------------------------------------- |
| Character rendering | `src/ui/GymnastView.ts`, `src/ui/rig.ts`, `src/data/rig.ts`                     |
| Moves and poses     | `src/data/moves.ts`, `src/scenes/MoveLabScene.ts` (Rörelselabbet)               |
| Character art rules | `docs/asset-spec.md`, `docs/movement-plan.md`, `scripts/art/`, `assets/source/` |
| Research            | `research/motion/` (new)                                                        |

## Shared (small commits, Lead merges)

| Path                          | Rule                                                                   |
| ----------------------------- | ---------------------------------------------------------------------- |
| `src/services/SaveService.ts` | **Lead writes.** Others ask for fields in an issue (DECISIONS D-004)   |
| `public/assets/manifest.json` | Anyone appends rows; never edit or delete another owner's rows         |
| `public/assets/`              | Anyone adds files for their own rows; `npm run validate:art` must pass |
| `src/config.ts`               | Astra owns colours and sizes, Lead owns the rest                       |
| `docs/art-requests.md`        | Anyone adds rows                                                       |

## Notes from the A-01 review

- A-01 changed `src/ui/GymnastView.ts` and `src/ui/rig.ts` (Motion's area, Art's before): the
  rig now shows only during rig moves, and tints go through `wornTint`. Accepted as part of
  the integration; from now on changes there go through Motion.
- `src/services/SaveService.ts`: A-01 added optional `hunt` and `skyBest` (no version bump
  needed, old saves load). Next schema change is Lead's (D-004, D-008).

## Open ownership questions

- Who owns image generation and the art pipeline now that the old Claude "Art" session is not on
  the team? Proposal: Astra for UI, item and room art; Motion for the character master, rig and
  pose art. (Question to Stefan.)
