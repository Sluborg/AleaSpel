# AleaSpel, conventions

Mobile web game for a child. Gymnastics theme, inspired by Avatar World and Toca Boca World:
avatar editor (a gymnast), own house and own gym with drag-and-drop, gymnastics minigames
(beam, bars, vault, trampoline), practice in the gym and beat your best. Pets with their own
minigames. Full design: `docs/game-design.md` (keep it updated when a design decision changes).

## Working together

Two Claude sessions build this game in parallel (Lead and Art). Read
`docs/collaboration.md` first: roles, file ownership, art requests (`docs/art-requests.md`), git.

## Player

- Alea, 9 years old, Swedish. All in-game text in Swedish, short and easy to read.
- Her wishes and the game research live in `research/` (interviews, reference-game notes). Read
  them before designing a new feature. Save new interviews as `research/interview-alea-YYYY-MM-DD.md`.
- Known wishes: very cute style, many items, great avatar maker, events with new cute things,
  several houses (exterior, garden, interior), a small gymnastics team, gesture-based minigames,
  pets (with their own minigames).

## Stack

- Phaser 3 + Vite + TypeScript (strict). Phaser is pinned to major 3.
- PWA via `vite-plugin-pwa`, `registerType: 'autoUpdate'`: a new release is fetched while she plays and comes
  in when she is in the main menu, never in the middle of something. The game starts without network after
  one visit (`npm run check:app` tests both). Pictures are kept by address, so `assetUrl` adds a version.
- ESLint (flat config, typescript-eslint) + Prettier. Run `npm run lint` and `npm run format:check`
  before committing; CI runs both.
- Save data: `src/services/SaveService.ts` (localStorage, versioned schema).

## Folder layout

```
src/
  main.ts            Phaser game config, SW registration, zoom/scroll blocking
  config.ts          design resolution, colors, MIN_TOUCH
  scenes/            Boot, Preload, MainMenu, AvatarEditor (Laget), Wardrobe (Garderob),
                     Pets (Djuren, games in scenes/pets/), RoomScene base for Home (Huset, Mitt rum),
                     Garden (Trädgården, house exterior builder; closed for now),
                     Clubhouse (Huset, Lagrummet; tabs in ui/roomTabs.ts) and Gym (Gymmet: every
                     apparatus, Uppvärmning, the way to Tävlingsdag),
                     TeamCompetition (Tävlingsdag), Gift (Fredagspaket),
                     minigames/ (PatternGameScene base: Floor, Trampoline, Beam, Bars, Vault;
                     QuickGameScene base: OrderGame, TimingGame, ColorMemory; challenges.ts
                     shared by both), Shop (Butiken)
                     BaseScene (title, back button), PlaceholderScene (empty scenes)
  data/              game content as data (menu (the five places), furniture, wardrobe, pets, pet games/foods,
                     minigames: shapes, moves, games; competition rivals; gym equipment; shop;
                     clothing occasions; skeleton (her joints, how far they go, how
                     they look) and moves (every move as joint angles; `npm run check:moves`);
                     colours (palette, first colour per garment); music (tunes as notes), sounds (effects))
  services/          SaveService, PetCare, Gesture (finger-pattern recognizer), Difficulty (levels),
                     House (exterior choices), Gifts (Fredagspaket), News (NY! on what she just got), Sound (music and effects,
                     made in code from data; use Sound.play(id), never audio files),
                     Back (the phone's back button), Dress (clothing rules for a look)
  ui/                reusable UI (Button, Panel (pop-ups), tap (onTap), toast, gameCards, IconText (text with our icons), effects (confetti, burst), GymnastView, headView (her head in small), NameInput, itemBounds, PetView, petSvg,
                     ScrollList, art helpers, furnitureView, cues (rings and arrows in the games))
public/
  assets/manifest.json   asset list, read by Preload and /preview
  assets/base/           shipped master + anchors.json
  assets/wardrobe/       wardrobe PNGs (<category>/<id>.png)
  icon*.png, icon.svg    placeholder app icons (scripts/gen-icons.mjs)
assets/source/         art sources and derived data, not shipped (master-raw, mask, debug)
preview/index.html     wardrobe preview page (/preview/), code in src/preview/
scripts/art/           key-master, derive-base, validate (Node + pngjs)
docs/game-design.md    systems, data model, roadmap
docs/asset-spec.md     character and wardrobe art rules
docs/image-prompts.md  ChatGPT image prompts and the image queue (Art)
docs/art-requests.md   art the features need (Lead -> Art)
docs/collaboration.md  how the sessions work together
docs/art-discussion.md Lead <-> Art thread (append-only)
art-tasks/             ChatGPT task queue (Art)
research/              interviews with Alea, reference-game research
.github/workflows/deploy.yml
```

## Rules

- **Data-driven.** Avatar parts, furniture, gym equipment and minigames are defined as data in
  `src/data/*.ts` (or JSON). Adding one must be a data row, not new code. If a new item needs new
  code, generalize the code once, then keep adding rows.
- **Character art follows `docs/asset-spec.md`.** The master (`assets/source/base/master.png`) is
  fixed: never modify, resize, crop or move it. Wardrobe items are 1024x1536 PNGs registered to it.
  Run `npm run validate:art` after adding art; CI runs it too.
- **Other graphics are placeholders.** Rooms, furniture, UI, pets: shapes and colours drawn in code
  until their style is decided. Do not download art, sprites, fonts or asset libraries.
- **Assets, when they arrive:** put files in `public/assets/` and add an entry to
  `public/assets/manifest.json` with `id, category, layer, file, license, source`. No asset
  without license and source. Then run `npm run art:webp`: everything but the master and the
  wardrobe layers ships as WebP (PNG was 10x larger).
- **Loading (`src/services/AssetStream.ts`):** Preload waits only for the main menu and the
  gymnasts; each scene loads what it draws (`SCENE_ART`, derived from data), and the rest is
  prefetched in the background once the menu is up. A phone throws out an app that takes much
  memory: a wardrobe layer is loaded without its empty parts (`public/assets/layers/`,
  `ui/layerPixels.ts`: read its pixels with `drawLayer`, never `getSourceImage`), lists show
  `thumbs/` (`thumbId`), and `letGoOfLayers` frees what is not worn. Pets are cut the same way (to
  powers of two, so they stay smooth when small); they, rooms and furniture are let go too. Both folders are made by
  `npm run art:thumbs`, run after every change of wardrobe art (`-- --pets` for pets only). A new scene or a new texture key in a scene
  needs its row there; art a modal opens later goes through `ensureArt`.
- **Controls.** One behaviour everywhere: `docs/design-system.md`, "One behaviour everywhere"
  (taps, pop-ups, back, words). Use the shared helpers, never a bare `pointerup` or a new pop-up.
- **Save schema.** Changing `SaveData` means: bump `SAVE_VERSION`, add a migration in
  `MIGRATIONS[oldVersion]`. Never break existing saves.

## Mobile

- Portrait, design resolution 720x1280, `Phaser.Scale.FIT`, centered.
- Touch first. Touch targets at least `MIN_TOUCH` (110 design units, about 55 CSS px on a 360px
  phone, above the 48px minimum).
- No pinch zoom, double-tap zoom or page scroll (viewport meta, `touch-action: none`, listeners
  in `main.ts`).
- Main menu shows the release name (A-Z per deploy, from the workflow run number, `__APP_NAME__`)
  and the version: `package.json` version + short commit hash, `__APP_VERSION__`.
- Browser checks (need Playwright on the machine, not in CI): `npm run check:screens` (every screen and
  state, `--size small`, `--save new`), `check:touch` (the control rules), `check:memory` (200 MB limit,
  also `-- --url <live site>`). Run them on a fresh `npm run build` before a release. A new scene or
  pop-up gets a row in `scripts/check/screens.mjs`.
- UI text in Swedish (the player is Swedish). Code, comments and docs in English.

## Deploy flow

- Push to `main` triggers `.github/workflows/deploy.yml`: `npm ci`, lint, format check,
  `validate:art`, build,
  upload `dist/` with `actions/upload-pages-artifact`, deploy with `actions/deploy-pages`.
  It can also be run by hand (workflow_dispatch).
- Vite `base` comes from the `BASE_PATH` env var, which the workflow derives from
  `GITHUB_REPOSITORY` (repo name casing preserved). Local builds default to `/`.
- Live URL: https://sluborg.github.io/AleaSpel/
