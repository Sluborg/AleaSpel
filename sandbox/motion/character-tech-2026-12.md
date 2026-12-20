# Character Technology Audit (T-050)

- **Author:** Motion01 (Gemini)
- **Date:** 2026-12-20
- **Task / Issue:** T-050 (#41, handoff thread #38)
- **Base:** `integrate/alea2` at `031a285`
- **Scope:** Research only — no game code changed; nothing outside `sandbox/motion/`.

---

## 1. Context & Constraints

Any character technology choice for AleaSpel 2 must satisfy both the existing product decisions (`coord/DECISIONS.md`) and mobile PWA budgets (`coord/TESTS.md`):

- **Stay 2D for the shipped game (D-101):** 3D is research only unless Stefan decides otherwise ("many cute things over fewer 3D figures").
- **One body, not a paper doll (D-103):** Seams must stay hidden; moves that cannot look good are removed.
- **Front-facing, real Swedish gymnastics moves (D-102, D-104):** The gymnast always faces the viewer (no back views) and does not perform flat twist/spin moves; moves use real Swedish gymnastics vocabulary (`Ljushopp`, `Grupperat hopp`, `Pikhopp`, `Grenhopp`, `Handstående`, `Hjul`, `Landning`, etc.).
- **Wardrobe velocity comes first (D-108):** Alea's strongest ask is _more clothes, shoes, bags, accessories, hairstyles, and plush toys_. Today's art pipeline (`docs/asset-spec.md`) produces a pixel-registered `1024x1536` PNG in a single ChatGPT prompt + `#FF4FA3` extraction (`scripts/art/extract-item.mjs`), with **64 wardrobe PNGs** (~2.4 MB total) and `master.png` (364 KB) already shipped.
- **Stack & budgets (D-005, `coord/TESTS.md`):** Phaser 3.90 + Vite + TypeScript strict PWA (`Phaser.AUTO`). Any new runtime library requires a decision entry. Budgets: ≤ 5 MB download before main menu, ≤ 4 s first load / ≤ 1.5 s repeat, ≤ 1 s scene switch, **60 fps target (never < 30 fps)**, **≤ 150 MB GPU texture memory per scene**.

---

## 2. Audit of Today's Rig & Rörelselabbet

### 2.1 Codebase Findings

Inspected `src/ui/GymnastView.ts`, `src/ui/rig.ts`, `src/data/rig.ts`, `src/data/moves.ts`, `src/scenes/MoveLabScene.ts`, `src/ui/wornTint.ts`, `docs/movement-plan.md`, and `docs/asset-spec.md`:

1. **10-part rigid cut-out hierarchy (`src/data/rig.ts`):** Splits every worn `1024x1536` layer at runtime via a distance-field label map (`rigLabelMap`) into `torso`, `head`, `thighL/R`, `shinL/R`, `upperArmL/R`, and `lowerArmL/R`. It hides cut seams using mirrored joint caps (`cap`, `capFill`, `round`), 2 px `bleed`, 2 px `fade`, and 8-connected `dropIslands`.
2. **Missing anatomical degrees of freedom:** The torso is a single rigid block (no waist/chest bend), feet have no ankle pivot (cannot point toes for `sträckt` gymnastics form), hands have no wrist bend, and there is no secondary motion (hair/skirt bounce).
3. **Wardrobe breakage on loose and cross-body items:**
   - `LAYER_SKIPS` (`src/data/rig.ts:159`) only skips `ARMS` on `bottoms`/`socks`/`shoes` and `LEGS` on `tops`/`outerwear`.
   - `skirt_tutu_tint.png` (`bottoms`) and `dress_basic_tint.png` (`onepiece`) are **not** skipped on `LEGS`, so wide leg moves (`Stjärna`, `Gren`) slice skirts and dresses vertically down the middle like trousers.
   - `bag_heart_tint.png` and `bag_small_tint.png` (`acc_bag`) hang from the shoulder strap over the right hip/thigh, and `acc_bag` is missing from `LAYER_SKIPS` — leg moves slice the purse off its strap.
   - `acc_neck` is not restricted away from `head`, and `acc_wrist` is not restricted to arms.
4. **CPU cutting cost & unbounded GPU texture cache:**
   - `cutLayer` (`src/ui/rig.ts:200`) draws each layer onto a temporary canvas, runs `getImageData` + connected-component `dropIslands`, and creates up to 10 new `CanvasTexture`s per worn layer across ~10–15 `setTimeout(0)` frames on an uncached outfit.
   - Cut textures are stored globally in `scene.textures` as `<key>@<part>@<res>` and are **never evicted**. Because `res` depends on `viewHeight` — which differs across scenes (`198` in MainMenu, `260` in QuickGame, `286` in Sky, `580` in MoveLab, `640` in Wardrobe) — trying on outfits across scenes steadily accumulates canvas textures in VRAM toward the 150 MB ceiling.
   - Each rigged gymnast renders ~40–60 individual `Phaser.GameObjects.Image` sprites (every worn layer × every touched part).
5. **Rest-to-pose pop on `integrate/alea2`:** `GymnastView.showRig(enabled)` (`src/ui/GymnastView.ts:132`) hides the cut rig at rest and swaps it in only during rig moves. That hides rest-pose cap artifacts on standing screens, but causes a visible snap whenever a pose begins or ends.

### 2.2 Live Test of Rörelselabbet (`https://sluborg.github.io/AleaSpel/`)

Tested on a `412x915` mobile viewport (live build `Idun · v0.1.0+4c79dba`, zero console errors, responsive taps across all 14 active moves: `Andas`, `Glad`, `Hoppa`, `Volt`, `Vingla`, `Buga`, `Vinka`, `Seger`, `Armar upp`, `Stjärna`, `Landning`, `Grupperad`, `Pikerad`, `Gren`, plus disabled `Sitta snart`):

- **What works well:** Subtle whole-body moves (`Andas`, `Glad`, `Vingla`) look clean and charming; animations return smoothly to idle (~0.95–2.0 s) with zero errors.
- **Paper-doll artifacts observed:**
  - **Outer hips & crotch:** Even while standing in `Andas`, small grey nubs protrude on both outer hips (`thighL/R` mirrored `cap: 66` + `capFill: true` extending past the curved hip outline). During `Gren` (±62°) and `Stjärna` (±22°), the inner thigh pulls away from the pelvis, opening a jagged dark crotch notch.
  - **Shoulders & armpits:** Raising arms in `Vinka` (-125°), `Seger` (±140°), `Armar upp` (±165°), `Stjärna` (±115°), and `Landning` (±75°) exposes sharp grey sleeve corner flaps, armpit crevices, and narrowing/pinching at the shoulder join.
  - **Knees & elbows:** Bent poses (`Landning`, `Grupperad`, `Pikerad`) show step-notches at the outer knees and slight angular creases at the elbows.
  - **Flat depth tricks:** `Grupperad` (`stretch: 0.35`) and `Pikerad` (`stretch: 0.3`) compress the rigid legs vertically while the torso stays upright, making the legs look stunted rather than folded; `Buga` tilts the whole rigid figure ~12° sideways instead of bowing.
  - **Minor Rörelselabbet layout note:** High jumps (`Hoppa`, `Volt`, `Armar upp`, `Seger`) overlap the `"Rörelselabbet"` title text.

---

## 3. Comparison of the Three Options

### Summary Matrix

| Criterion                             | (a) Improve 2D cut-out rig                                          | (b1) Spine / (b2) DragonBones                                   | (b3) Custom 2D skinned mesh (`Phaser.Mesh`)                           | (c) 3D overlay (Three.js / Babylon.js)                             |
| ------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **Looks like one body (D-103)?**      | Partial — better at ≤ 45°, still paper-doll on big gymnastics poses | **Yes** — smooth mesh bends, IK, physics                        | **Yes** — smooth joints, waist bend, pointed toes                     | **Yes** (3D), but clashes with 2D rooms/UI                         |
| **Respects D-101 (stay 2D)?**         | Yes                                                                 | Yes                                                             | Yes                                                                   | **No** (research only)                                             |
| **1024×1536 wardrobe keeps working?** | **Yes (100%)**                                                      | **Partially / clunky** (needs custom dynamic texture-swap glue) | **Yes (100%)** via composite-then-skin                                | **No** (flat projection breaks; real 3D clothes need full rebuild) |
| **Per-new-item art cost**             | Zero (optional tag for skirts/bags)                                 | Low–Medium (mesh binding if silhouette differs)                 | Zero (optional tag for skirts/bags)                                   | **Very high** (hours of 3D modelling + rigging per item)           |
| **Mobile FPS & VRAM**                 | **Excellent** (60 fps, ~2 MB VRAM if composited)                    | Good (60 fps, +150–250 KB JS for Spine)                         | **Excellent** (60 fps, 1–3 draw calls, ~1.5 MB VRAM, **0 KB new JS**) | **Poor–Medium** (dual WebGL risk, +200–900 KB JS, z-order issues)  |
| **New runtime library (D-005)?**      | No                                                                  | **Yes** (plus Spine Pro USD 369+)                               | **No** (built into Phaser 3.90 WebGL)                                 | **Yes** (Three.js / Babylon.js)                                    |
| **Effort**                            | Low (1–2 weeks)                                                     | Medium–High (3–5 weeks + GUI workflow)                          | Medium (2–3 weeks across 3–4 small tasks)                             | Very high (2–4+ months + ongoing 3D art tax)                       |

---

### Option (a): Improve Today's 2D Cut-Out Rig

**What it involves:**
Keep the 10–12 part rigid container rig, but: (1) clip mirrored caps to an anatomical ellipse/inset mask so hip nubs and shoulder flaps stop poking out, (2) add a waist/chest split and ankle/foot pivots (pointed toes), (3) add item-level `rigSplit` metadata (`torso` for dresses/tutus/bags/necklaces, `arms` for wristbands) so loose items never slice apart, (4) bake worn layers into **1 composited texture per part** (10–12 small textures instead of 40–60) and dispose them on outfit change / scene exit, and (5) enrich poses with anticipation, follow-through, and head/hair lag.

- **Look and feel for Alea:** Cleaner than today — hip nubs vanish at rest, dresses and bags stay intact, and pointed toes + waist lean add charm. However, rigid cut-outs hit a hard anatomical ceiling: bends past ~50–60° at shoulders, elbows, hips, and knees still show circular seams, armpit creases, and crotch notches. `Armar upp` (165°) and `Gren` (±62°) will still read as a jointed doll rather than one organic body (D-103).
- **Mobile performance:** Best raw compatibility and lowest risk. Baking per-part reduces draw calls by ~4–5× and caps VRAM at ~2–3 MB per gymnast (with eviction). Zero added bundle bytes. Works identically in WebGL and Canvas.
- **Do the 1024×1536 wardrobe items keep working? What does it cost?** **Yes, 100%.** All 64 existing PNGs and the 1-prompt ChatGPT pipeline keep working unchanged. Cost: a small data flag on ~8 loose/crossbody items (`skirt_tutu`, `dress_basic`, `acc_bag`, `acc_neck`, `acc_wrist`) — under half a day.
- **Effort:** Low (1–2 weeks / 2–4 small tasks). Zero new libraries (no D-005 decision needed).
- **Risks:** High risk of diminishing returns — tuning `cap`, `round`, `xMin/xMax`, and `fade` constants is brittle across varying sleeve/pants silhouettes and still cannot solve large shoulder or hip bends cleanly.

---

### Option (b): 2D Skeletal Animation with Mesh Deformation

There are three very different ways to build Option (b):

1. **(b1) Spine (`@esotericsoftware/spine-phaser`):** Best-in-class 2D bone/mesh/IK/physics editor, _but_ mesh deformation requires **Spine Professional (~USD 369)**, adds ~150–250 KB gzipped runtime (requires D-005), and locks all rig/pose editing into binary `.spine` files inside a desktop GUI that AI agents cannot edit or diff in git.
2. **(b2) DragonBones:** Free editor with 2D meshes, _but_ poorly maintained ecosystem, fragile integration with Phaser 3.90 + Vite 8 + TypeScript strict, and the same binary-GUI bottleneck as Spine.
3. **(b3) Custom Lightweight 2D Skinned Mesh in Phaser 3 (`Phaser.GameObjects.Mesh` + Composite-Then-Skin):**
   - Look closely at `public/assets/base/master.png`: her arms hang ~15° clear of the torso below the armpits (`armpitL/R` to `wristL/R`), and her thighs separate cleanly below the crotch (`y = 792`). A body-conforming ~250–400 triangle 2D mesh generated directly from `master.png`'s alpha silhouette and `anchors.json` has zero topological fusion between limbs and torso.
   - **Composite-Then-Skin pipeline (3 render objects per gymnast instead of 40–60):**
     1. **`hair_back`** — attached to `head` bone (or simple 2-bone spring chain for bouncy ponytails/long hair), drawn behind the body.
     2. **`body` composite mesh (`Phaser.GameObjects.Mesh`)** — on outfit change, draw `master` + face/makeup + tight clothes (`socks`, tight `bottoms`, tight `onepiece`, `tops`, `outerwear`, `shoes`, `acc_wrist`, `acc_neck`) in standard layer order onto **one** offscreen `512×768` (or `640×960` on high-DPR close-ups) CanvasTexture. Deform that single texture smoothly via a **14-bone 2D skeleton** (`pelvis` → `torso` → `head` [100% rigid so eyes/makeup never warp], `upperArmL/R` → `lowerArmL/R` → `handL/R`, `thighL/R` → `shinL/R` → `footL/R`) using ~120 lines of pure-TS 2D Linear Blend Skinning (LBS) + smooth joint weight falloff.
     3. **`overlay` layer (`hair_front`, `acc_head`, `acc_face`, plus loose `skirts`/`dresses`/`acc_bag`)** — head accessories and `hair_front` ride rigidly on the `head` bone; loose skirts/tutus/dress hems use a lightweight 4-column draped mesh weighted gently across `(pelvis, thighL, thighR)` so they stretch/sway across a straddle without ever tearing down the middle; crossbody bags (`acc_bag`) attach to `torso`/`pelvis` with gentle pendulum lag.

Evaluating **(b3) Custom 2D Skinned Mesh** (the recommended form of Option b):

- **Look and feel for Alea:** **Huge visual upgrade toward D-103.** Shoulders, armpits, elbows, waist, hips, knees, and ankles deform continuously as one unified, soft-shaded body while keeping 100% of the painterly ChatGPT illustration style Alea loves. Adding waist bend, pointed toes (`sträckt`), and bouncy hair/skirt secondary motion makes gymnastics poses (`Armar upp`, `Seger`, `Gren`, `Stjärna`, `Landning`, `Vinka`, `Handstående`, `Hjul`) feel alive and cohesive. Still front-facing 2D (D-101, D-104), so true out-of-plane 3D moves (side-profile splits, back bridges) remain Stage 3 hero poses if ever needed.
- **Mobile performance:** **Better than today's rig.**
  - **Bundle size:** **0 KB** new runtime library (uses Phaser 3.90's built-in WebGL `Phaser.GameObjects.Mesh`; no D-005 exception needed).
  - **Draw calls:** Drops from ~40–60 sprites per gymnast to **1–3**.
  - **CPU:** 2D LBS over ~300–400 vertices (2 bone weights each) takes **< 0.15 ms/frame** on mid-range Android — negligible against the 16.6 ms (60 fps) budget.
  - **Startup / outfit switch:** Compositing 10–15 layers onto a `512×768` canvas takes **~3–8 ms** in a single frame (vs ~15 frames of `getImageData` + `dropIslands` today).
  - **GPU VRAM:** ~1.5 MB per gymnast (`512×768` RGBA) and explicitly destroyed when the `GymnastView` is destroyed or outfit changes — 5 gymnasts on screen use < 8 MB (far below the 150 MB budget).
  - **Canvas renderer fallback:** `Phaser.GameObjects.Mesh` is WebGL-only. When `renderer.type === Phaser.CANVAS` (rare on modern phones, possible in headless tests), `GymnastView` cleanly falls back to the existing flat/cut-out rig.
- **Do the 1024×1536 wardrobe items keep working? What does it cost?** **Yes, 100% of existing and future 1024×1536 PNGs keep working untouched.** The 1-prompt ChatGPT + `extract-item.mjs` workflow needs **zero changes**. Cost:
  - One-time mesh & bone weight definition on `master.png` (data-driven from `anchors.json` + silhouette mask, no per-item authoring).
  - A tiny metadata tag (`meshGroup: 'body' | 'skirt' | 'torso' | 'head' | 'hair_back' | 'hair_front'`) defaulting cleanly by category, with ~4–6 per-item overrides (`skirt_tutu`, `dress_basic`, `acc_bag`).
- **Effort:** Medium (**2–3 weeks**, cleanly split into 3–4 small tasks):
  1. Sandbox mesh + LBS proof-of-concept (`sandbox/motion/`).
  2. Outfit baker + skirt/bag/hair layering + VRAM cleanup.
  3. Gymnastics pose polish (waist bend, pointed toes, hair/skirt spring) in Rörelselabbet.
  4. Wire into `GymnastView.ts` behind a clean WebGL check with Canvas fallback.
- **Risks:**
  - **Underarm UV stretching at extreme raises (140–165°):** Because `master.png` is drawn with arms down (~15°), raising arms straight overhead stretches the armpit triangles. **Must be tested early in Prototype 1**; mitigable with shoulder vertex slide, tuned weight falloff, or capping extreme poses slightly (~145–155°).
  - **2D self-overlap & elbow/knee volume pinch:** Naive LBS pinches volume on bends > 100° ("candy wrapper" collapse) and requires deterministic triangle draw order when an arm crosses in front of the torso. Mitigable with localized joint helper vertices / dual-quaternion-style 2D blending and explicit sub-mesh draw ordering (torso behind arms).
  - **Phaser 3 `Mesh` projection setup:** `Phaser.GameObjects.Mesh` defaults to a 3D perspective camera unless configured with `setOrtho()` — must verify pixel-exact 2D alignment, tinting, alpha, and `Container` transforms in Phaser 3.90 during Prototype 1.

---

### Option (c): 3D (Three.js or Babylon.js in a Phaser Overlay)

_Evaluated strictly as research per D-101 ("stay 2D for now")._

**What it involves:**
A rigged stylized 3D humanoid (`glTF`/`VRM`, ~8k–15k triangles, ~40 bones) rendered via **Three.js** (~160–220 KB gzipped + `GLTFLoader`) or **Babylon.js** (~500–900 KB+ gzipped — far too heavy for a mobile PWA) in a transparent WebGL `<canvas>` layered over Phaser's `Scale.FIT` canvas, or blitted each frame into a Phaser texture.

- **Look and feel for Alea:** For pure gymnastics choreography, 3D unlocks every real skill (`Frivolt`, `Barani`, `Halv vändning`, `Piruett`, `Brygga`, `Spagat`, `Handstående`, `Hjulomsväng` around bars, sitting cleanly on room furniture) with zero seams. **However**, across the rest of AleaSpel it creates a harsh visual clash against 211 painted 2D backdrops, furniture pieces, pets, and UI — and severely slows down adding new clothes and accessories (directly opposing D-108).
- **Mobile performance:**
  - **Download & startup:** Three.js + loader + rigged 3D base + textures add ~1.5–3.5 MB to download, eating most of the 5 MB pre-menu budget (`TESTS.md`). Babylon.js alone threatens the budget before any art loads.
  - **Dual WebGL contexts & z-ordering:** Running a second WebGL context on top of Phaser doubles GPU context overhead, risks `webglcontextlost` on iOS Safari / mid-range Android, and **breaks z-ordering with Phaser scenes** (an overlay canvas cannot naturally stand _behind_ a Phaser table, bed, or modal popup without brittle masking). Copying the 3D canvas into Phaser via `texImage2D` each frame fixes z-ordering at the cost of a heavy GPU upload that risks dropping below 30 fps on mid-range phones.
- **Do the 1024×1536 wardrobe items keep working? What does it cost?** **No — not as real 3D clothing.**
  - _Workaround 1 (projecting 2D PNGs onto a 3D body):_ Only works for flat front-side decals (face, makeup, skin-tight unitards). There is no back-view texture (mirroring breaks collars, faces, straps), and anything with silhouette volume (`skirt_tutu`, `dress_basic`, `jacket_track`, `shoes_boots`, `hat_sun`, `headband_bunny`, `bag_heart`, `glasses_heart`, hair) has no 3D geometry and looks painted onto bare skin.
  - _Workaround 2 (rebuilding wardrobe as rigged 3D glTF garments):_ Requires re-authoring all 64 existing items and every future drop in 3D (modelling/AI-to-3D + retopology + weight painting + anti-poke-through testing across splits and flips). Cost: **hours of specialist work per item**, destroying the 1-prompt wardrobe pipeline.
  - _Workaround 3 (hybrid: 2D dress-up in Garderob/Rooms, generic 3D gymnast in minigames copying only leotard/hair colour):_ Technically feasible, but Alea would immediately notice her tutu, bunny ears, shoes, and facepaint vanishing during competitions.
- **Effort:** Very high (2–4+ months for base model, lighting/toon shader matching, animation set, overlay sync, and 3D wardrobe pipeline), plus a D-005 library decision and reversing D-101.
- **Risks:** Breaks the 64-item wardrobe and D-108 velocity; mobile dual-WebGL context loss and z-order bugs; high battery/bundle cost; visual mismatch with painted 2D rooms and pets.

---

## 4. Recommendation

**Recommend Option (b3): Custom lightweight 2D Skinned Mesh using Phaser 3.90's built-in `Phaser.GameObjects.Mesh` with a Composite-Then-Skin pipeline**, keeping a cleaned-up Option (a) only as the Canvas-renderer fallback (and zero-waste safety net).

Why this is the right call for AleaSpel 2:

1. **Protects Alea's wardrobe 100%:** Every existing `1024x1536` PNG (all 64 items) and the 1-prompt ChatGPT art pipeline keep working with zero redrawing and zero per-item rigging.
2. **Directly solves D-103 ("one body, not a paper doll"):** Smooth bone-weighted mesh deformation eliminates the hip nubs, shoulder flaps, armpit crevices, crotch notches, and knee/elbow steps seen in Rörelselabbet, while unlocking waist bend, pointed toes, and gentle skirt/hair motion.
3. **Improves performance with zero new libraries (D-005):** Built on Phaser 3.90's native `Mesh`, cuts draw calls from ~40–60 to 1–3 per gymnast, replaces unbounded `<key>@<part>@<res>` textures with a single evicted `512×768` composite (~1.5 MB VRAM), and keeps code 100% text-based TypeScript that all agents can review and test in CI.
4. **Honours D-101 (stay 2D) while keeping future options open:** 3D stays parked as research. If Stefan ever decides to add a standalone 3D competition showcase later, **Three.js** (not Babylon.js) is the lighter pick, and Lead's planned `character` block in Save v2 (T-110) needs no special fields right now for Option (b3).

---

## 5. First Prototype Plan (Single Task)

- **Proposed task:** `T-051` — 2D Skinned Mesh Proof-of-Concept
- **Location:** `sandbox/motion/mesh-proto/` only (zero edits to `src/`, `package.json`, or `public/`; not imported by the game per D-010).
- **Fits in one focused task (~1–2 days).**

### What the Prototype Builds

1. **Standalone Phaser 3.90 harness (`sandbox/motion/mesh-proto/`):** Loads `public/assets/base/master.png`, `anchors.json`, and two real wardrobe test sets directly:
   - **Outfit 1 (baseline):** `master.png` bare unitard (direct apples-to-apples check against Rörelselabbet).
   - **Outfit 2 (wardrobe stress test):** `leotard_longsleeve_tint` + `skirt_tutu_tint` + `shoes_ballet_tint` + `bag_heart_tint` + `eyes_blue` + `mouth_smile` (proves tinting, face crispness, tutu draping, and crossbody bag preservation).
2. **Silhouette-conforming 2D mesh generator (`meshGen.ts`):** Builds a ~250–350 triangle mesh from `master.png` alpha + `anchors.json`, with denser triangulation at shoulders, armpits, elbows, waist, hips/crotch, knees, and ankles, and clean cuts separating arms from torso and left leg from right leg.
3. **14-bone 2D skeleton + LBS deformer (`skin2d.ts`):** Pure TypeScript forward kinematics + 2D Linear Blend Skinning updating a `Phaser.GameObjects.Mesh` configured with `setOrtho()`. Head vertices weighted 100% to `head` (zero face warp). Separate overlay handling for `skirt_tutu` (draped 4-column mesh) and `bag_heart` (pelvis/torso spring).
4. **4 seam-stress poses from `src/data/moves.ts` + rest toggle:**
   - `Andas` (rest/idle — confirms zero hip nubs and zero rest-to-pose pop)
   - `Vinka` (`upperArmR: -125°`, `lowerArmR: -25°`)
   - `Seger` / `Armar upp` (`±140°` to `±165°` overhead raise — primary stress test for armpit UV stretch!)
   - `Gren` (`thighL/R: ±62°` — primary stress test for crotch seam & tutu/bag integrity!)
   - `Landning` (bent knees + waist give + pointed/flexed ankles)
5. **On-screen metrics & visual checklist (tested at `412x915`):** Live FPS, JS skinning time (ms/frame), composite bake time (ms), estimated texture VRAM (MB), and side-by-side wireframe toggle.

### Acceptance Criteria & Go / Pivot Gate

- **Visual pass (D-103):** No outer hip nubs at rest; no shoulder corner flaps, crotch notch, or knee step-cuts on `Vinka`, `Seger`, `Gren`, and `Landning`; `eyes`/`mouth` stay razor-sharp; `skirt_tutu` and `bag_heart` stay intact without splitting.
- **Performance pass (`coord/TESTS.md`):** ≥ 60 fps on `412x915` viewport, skinning < 0.5 ms/frame, outfit composite < 15 ms, ≤ 3 MB VRAM per gymnast, zero console errors, `Phaser.Mesh.setOrtho()` alignment verified pixel-accurate.
- **Go / Pivot decision after review by Stefan & Lead01:**
  - **Go:** Armpit UV stretch at `140–165°` looks natural → follow up with Task 2 (full `OutfitBaker` + all 16 wardrobe categories + Canvas fallback) and Task 3 (wire into `GymnastView.ts`).
  - **Pivot (zero wasted work):** If `165°` raises stretch `master.png`'s armpits unacceptably even with tuned weights and shoulder slide, either add a small seamless armpit-fill patch in the baker or pivot the exact same baker + `skirt`/`bag` metadata straight into Option (a)'s cleaned-up cut-out rig.
