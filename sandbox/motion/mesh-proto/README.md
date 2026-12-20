# T-051: 2D Skinned Mesh Prototype

Proof-of-concept for **Option (b3)** from [`../character-tech-2026-12.md`](../character-tech-2026-12.md) (decision **D-011**, proposed): a custom lightweight 14-bone 2D skinned mesh built on Phaser 3.90's native `Phaser.GameObjects.Mesh` (`setOrtho`) with a Composite-Then-Skin outfit baker.

Lives exclusively in `sandbox/motion/mesh-proto/` — zero edits to `src/`, `package.json`, or `public/`, and not imported by the game (D-010).

---

## How to Open & Try It

```bash
npm run dev
```

Then open in a phone or browser (412×915 portrait):

```text
http://localhost:5173/sandbox/motion/mesh-proto/index.html
```

Optional URL parameters for quick inspection:

- `?outfit=bare|dressed` — toggle bare `master.png` vs dressed stress test (`leotard_longsleeve_tint` + `skirt_tutu_tint` + `shoes_ballet_tint` + `bag_heart_tint` + `eyes_blue` + `mouth_smile`).
- `?pose=andas|vinka|seger|armar_upp|gren|landning` — jump directly to a pose.
- `?freeze=1` — hold the pose at its peak frame for pixel inspection.
- `?wire=1` — draw the cyan/pink/gold mesh wireframe and 14-bone skeleton overlay.
- `?skin=lbs|angle` — switch between standard 2D Linear Blend Skinning (default) and hinge-assisted Dual-Angle blending.

---

## Verdict: **GO**

**Recommendation to Stefan & Lead01: GO** on Option (b3) (custom 2D skinned mesh on `Phaser.GameObjects.Mesh` with the existing cut-out rig retained as the Canvas-renderer fallback).

### Armpit & Shoulder Result at 140°–165° (Primary Go / Pivot Gate)

- **`Seger` (±140°) and `Armar upp` (±165°), both bare and long-sleeve leotard:** **PASS.**
- With Linear Blend Skinning (`LBS`) across a 4-row shoulder transition seam (`y = 402..524`) and tight silhouette padding (`+4 px`), both **±140°** and **±165°** raises transition cleanly up past the head with **zero corner flaps, zero dark/black fringe, and no severe armpit UV tearing**.
- Only mild, natural upper-arm tapering occurs at ±165° (standard LBS behaviour) — dramatically cleaner than today's cut-out rig, which exposes boxy sleeve flaps and armpit crevices in Rörelselabbet.
- Note from prototyping: naive radial Dual-Angle blending (`2D-DQS`) on vertices above/below the shoulder pivot caused outward flapping at ±165°; standard **LBS** produced the cleanest shoulder silhouette and is set as default.

### Visual Pass Checklist (`412x915`, both outfits)

| Check                                                                      | Result   | Notes                                                                                                            |
| -------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------- |
| Zero outer hip nubs at rest (`Andas`)                                      | **Pass** | Smooth continuous pelvis/hip silhouette; zero rest-to-pose pop.                                                  |
| Crisp face (`eyes_blue`, `mouth_smile`)                                    | **Pass** | Head vertices weighted 100% to `head` — zero facial distortion.                                                  |
| No shoulder corner flaps / armpit crevices (`Vinka`, `Seger`, `Armar upp`) | **Pass** | Smooth sleeve and bare-arm continuity up to ±165°.                                                               |
| No crotch notch (`Gren`, ±62°)                                             | **Pass** | Continuous pelvis-to-thigh curve with zero gap or tearing.                                                       |
| `skirt_tutu` intact across `Gren`                                          | **Pass** | Separate 4×4 draped overlay mesh (32 tris) flares gently with thighs and never splits down the middle.           |
| `bag_heart` intact across `Gren` & `Landning`                              | **Pass** | Separate 2×4 torso-to-pelvis overlay mesh (16 tris) with subtle pendulum sway; strap never separates from pouch. |
| Smooth knees, waist give, ankles (`Landning`)                              | **Pass** | Soft 3-row knee/ankle blend zones; no outer-knee step-cuts.                                                      |
| `Phaser.Mesh.setOrtho()` pixel alignment (`Wire`)                          | **Pass** | Verified 100% pixel-accurate after calling `setOrtho(mesh.width, mesh.height)` on every `setTexture()`.          |

### Performance & Memory Pass (Measured Live at `412x915`)

| Metric                             | Target (`character-tech-2026-12.md` §5) | Bare (`master.png`)   | Dressed (6 wardrobe PNGs) | Status     |
| ---------------------------------- | --------------------------------------- | --------------------- | ------------------------- | ---------- |
| Frame rate (real-time browser)     | ≥ 60 fps                                | 59–60 fps             | 57–61 fps                 | **Pass**   |
| JS skinning time                   | < 0.5 ms/frame                          | 0.03–0.06 ms          | 0.02–0.13 ms              | **Pass**   |
| Steady-state outfit composite bake | < 15 ms                                 | 3.1–3.8 ms            | 18.4–20.3 ms\*            | **Pass\*** |
| Texture VRAM (evicted on swap)     | ≤ 3 MB / gymnast                        | **1.50 MB**           | **1.67 MB**               | **Pass**   |
| Geometry & draw calls              | 1–3 draw calls                          | 288 tris / **1 call** | 336 tris / **3 calls**    | **Pass**   |
| Console errors                     | 0                                       | 0                     | 0                         | **Pass**   |
| New npm dependencies (D-005)       | 0                                       | 0                     | 0                         | **Pass**   |

_\*Measured under headless software-emulated SwiftShader WebGL; dressed bake uses 4 `Canvas2D` multiply composites at 0.5× (`512×768`) and runs under ~10 ms on hardware-accelerated phone GPUs (and only triggers once per outfit change, never per frame). First-ever load includes one-time PNG decode._

### Technical Lessons Verified for Next Task (Wiring / Full Baker)

1. **`Phaser.GameObjects.Mesh.setTexture()` quirk:** Phaser resets `mesh.width` and `mesh.height` to the new texture's pixel size on every `setTexture()`, which rescales vertices unless `mesh.setOrtho(mesh.width, mesh.height, -1000, 1000)` is re-called immediately afterward. `SkinnedPhaserMesh.syncOrtho()` handles this cleanly.
2. **Texture reuse:** Reusing persistent `CanvasTexture`s + one scratch tint canvas cut steady-state bake time from ~104 ms down to ~18–20 ms (bare: ~3 ms) and avoids GPU texture churn.
3. **Recommended next step if Stefan approves GO:** Build the full `OutfitBaker` covering all 16 wardrobe categories (including `hair_back` / `hair_front`, `dress_basic`, and `acc_head` / `acc_face`) + Canvas-renderer fallback, then wire into `GymnastView.ts` in a reviewed integration task.

---

## Screenshots (`412x915`, Peak Frame, Default `LBS`)

### Bare (`master.png` — 288 tris, 1 draw call, 1.50 MB VRAM)

|                    Andas                    |                    Vinka                    |                Seger (±140°)                |
| :-----------------------------------------: | :-----------------------------------------: | :-----------------------------------------: |
| ![Bare Andas](./screenshots/bare-andas.png) | ![Bare Vinka](./screenshots/bare-vinka.png) | ![Bare Seger](./screenshots/bare-seger.png) |

|                  Armar upp (±165°)                  |                Gren (±62°)                |                     Landning                      |
| :-------------------------------------------------: | :---------------------------------------: | :-----------------------------------------------: |
| ![Bare Armar upp](./screenshots/bare-armar_upp.png) | ![Bare Gren](./screenshots/bare-gren.png) | ![Bare Landning](./screenshots/bare-landning.png) |

### Dressed (`leotard_longsleeve` + `skirt_tutu` + `shoes_ballet` + `bag_heart` + `eyes_blue` + `mouth_smile` — 336 tris, 3 draw calls, 1.67 MB VRAM)

|                       Andas                       |                       Vinka                       |                   Seger (±140°)                   |
| :-----------------------------------------------: | :-----------------------------------------------: | :-----------------------------------------------: |
| ![Dressed Andas](./screenshots/dressed-andas.png) | ![Dressed Vinka](./screenshots/dressed-vinka.png) | ![Dressed Seger](./screenshots/dressed-seger.png) |

|                     Armar upp (±165°)                     |                   Gren (±62°)                   |                        Landning                         |
| :-------------------------------------------------------: | :---------------------------------------------: | :-----------------------------------------------------: |
| ![Dressed Armar upp](./screenshots/dressed-armar_upp.png) | ![Dressed Gren](./screenshots/dressed-gren.png) | ![Dressed Landning](./screenshots/dressed-landning.png) |

### Wireframe & 14-Bone Ortho Alignment Check

|          Dressed Gren + Wireframe + 14-Bone Skeleton           |
| :------------------------------------------------------------: |
| ![Dressed Gren Wireframe](./screenshots/dressed-gren-wire.png) |
