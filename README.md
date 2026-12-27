# Our Future Home — 3D Interactive House

A walkable, free-roam 3D POV web experience built with **Three.js** (ES modules, no bundler required) and custom assets sculpted/baked in **Blender 5.3.1**.

Walk freely from the front doorstep through the Living Room, Kitchen, curved 18-step floating oak staircase (with a 5-slot portrait gallery), and upstairs canopy Bedroom — complete with a living couple, a Golden Retriever companion, dynamic lighting (`Morning / Golden Dusk / Cozy Night`), ambient audio, and a clickable `OUR DIARY` hardcover book.

---

## Quick Start

**Requirements:** [Node.js](https://nodejs.org/) v18+

```bash
npm start
```

Open **`http://localhost:5180`** in your browser.

*(No Vite/bundler step is required — `server.mjs` serves the app directly using locally vendored Three.js in `public/vendor/`.)*

---

## Highlights

- **Architecture & Rooms:** Warm limewash plaster, light oak flooring, honed marble island & kitchen/living divider, full sealed villa roof with skylights, lush courtyard garden (palms, frangipani, olive trees, ferns), and open pivot oak front door.
- **Living Room (Hall):** Sculpted oatmeal bouclé sofa facing a 65" Frame OLED TV (Fireplace / Sunset Art / Off), walnut & bronze vinyl turntable, floor speakers, Akari ribbed paper pendant, and a framed **Fingerprint Tree** painting (`1024×1280` canvas with concentric papillary-ridge fingerprints).
- **Kitchen:** Waterfall marble island, Poly Haven bar stools, induction cooktop with steam wisps, espresso machine (`espresso.glb`), retro toaster (`toaster.glb`), kettle, cookware, fruit bowl, and wall oven.
- **Curved Floating Staircase:** 18-step rounded oak staircase with under-tread LEDs, vertical oak slats, bronze tie-bar, a 5-slot warm-lit portrait gallery, and an oak bench with the clickable **`OUR DIARY`** book.
- **Upstairs Canopy Bedroom:** Hinged white-oak bedroom door (click or press `E`), floating oak platform bed (`bed.glb`) with flat pillows, 4-pillar oak canopy frame with corner globe bulbs and swooping warm serial fairy lights, vanity, mirrors, bookshelf, and pleated linen drum pendant.
- **Living Couple & Dog:**
  - Articulated Blender-sculpted couple (`couple_her.glb`, `couple_him.glb`) with a full living-day routine (couch conversation, chores, climbing stairs, sleeping peacefully under a draped blanket) + a *Fight & Make Up* turntable arc, plus dynamic non-repeating floating speech bubbles.
  - Articulated Golden Retriever (`companion_dog.glb`) with momentum steering, stair elevation tracking, automatic sitting pose, and curious head tilt.
  - Built-in support to drop in custom rigged `partner_a.glb`, `partner_b.glb`, or `dog.glb` models that replace the built-in characters across the full routine.
- **Lighting & Performance:** Blender Cycles-baked GI bounce & AO floor lightmaps (`public/textures/gi/`), Poly Haven HDRIs & PBR textures, and `Low / Medium / High` render quality presets (`Medium` default for integrated GPUs).

---

## Controls

| Action | Control |
|---|---|
| Walk | `W` `A` `S` `D` or Arrow keys |
| Look around | Click + drag mouse (or click canvas to lock cursor) |
| Open/close bedroom door / open Diary | Click object or press `E` |
| Crouch / Jump | `C` / `Space` |
| Quick teleport | Bottom room bar (`Doorstep`, `Living`, `Kitchen`, `Staircase`, `Bedroom`) |
| Lighting, audio, portraits, music, diary URL, quality | **Controls** drawer |

---

## Personal Assets (Optional, Git-Ignored)

For privacy and copyright reasons, personal photos and MP3s are ignored by Git. Drop your own files locally into:

- **Staircase portraits (up to 5):** `public/assets/portraits/` (`01.jpg`–`05.jpg`)
- **Footstep sound:** `public/assets/audio/` (`footstep.mp3`)
- **House music:** `public/assets/music/` (`reconcile.mp3`, `morning.mp3`, `romantic.mp3`, `sleep.mp3`)
- **Custom photoreal rigged characters:** `public/models/custom/` (`partner_a.glb`, `partner_b.glb`, `dog.glb`) — see `public/models/custom/README.txt`

You can also upload portraits, footstep audio, music, and paste your Diary website URL directly inside the **Controls** drawer (saved in IndexedDB).

---

## Project Structure

```
server.mjs              # Lightweight Node static + /api/* server (port 5180)
index.html              # App shell & Controls drawer UI
src/
  config.js             # House dimensions, stair math & collision logic
  main.js               # Renderer, camera, physics loop, UI & post-processing
  buildHouse.js         # Villa architecture, lighting, canopy bed, fingerprint tree, GI overlay
  buildStaircase.js     # Rounded 18-step staircase, portrait gallery & diary book
  buildGarden.js        # Courtyard trees, palms, ferns & outdoor depth
  buildLife.js          # Couple routines, fight/make-up arc, speech bubbles, dog AI & physics
  loadRealAssets.js     # HDRIs, Poly Haven GLTF models & custom GLB slot loader
  textures.js           # Procedural + scanned PBR texture setup
  audio.js / ambiance.js / musicPlayer.js / storage.js
scripts/                # Reproducible Blender 5.3.1 asset, GI bake & FBX→GLB scripts
public/
  vendor/               # Locally vendored Three.js r172
  models/               # Poly Haven + Blender-sculpted GLB assets
  textures/             # Poly Haven PBR maps + Cycles GI/AO lightmaps
  references/           # Cropped 16:9 room inspiration thumbnails
  assets/               # Drop-in folders for portraits, footsteps & music
```

---

## Credits

- **3D Engine:** [Three.js](https://threejs.org/) (`r172`)
- **CC0 HDRIs, PBR Textures & Furniture/Plant Models:** [Poly Haven](https://polyhaven.com/)
- **Custom Sculpted Models & GI Baking:** [Blender](https://www.blender.org/) (`5.3.1`) via scripts in `scripts/`
- **Rigged Couple Characters (`partner_a.glb`, `partner_b.glb`):** Microsoft Rocketbox (MIT License — see `public/models/custom/ROCKETBOX-LICENSE.md`)
