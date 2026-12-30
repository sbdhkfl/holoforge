# ⬡ HOLOFORGE — Holographic Touch 3D CAD · Atomic Lab · AI Mode

A touch-first, direct-manipulation 3D modeling studio for your laptop screen — built to feel like a real holographic workshop. Every model is made of **separate, named, editable parts** you can pick up, move, rotate, scale, hollow out, repaint, hide, explode, take apart and rebuild — from a single subatomic particle to a whole car.

It ships as **one self-contained HTML file** (`dist/index.html`, ~1.2 MB) that runs offline straight from disk — no server, no install, no internet needed — and also installs as a **PWA app** (installable, offline, homescreen icon) when served from `npm run app` or GitHub Pages.

![AI Mode building a holographic lamp](docs/ai-mode.png)

| Atomic Lab — Iron with live transmutation controls | World library — 16 multi-part models & 118 elements |
| --- | --- |
| ![Atomic Lab](docs/atomic-lab.png) | ![Sports car](docs/sports-car.png) |

**Live demo (GitHub Pages):** https://sbdhkfl.github.io/holoforge/ — installable as an app from Chrome/Edge on Windows, Android, macOS or Linux.

> New: **Atomic Lab** — add/remove protons, neutrons and electrons from any element and watch it transmute into the element matching those counts, become an isotope or an ion, or invent predicted superheavy elements (Z > 118) with estimated properties and decay modes.
>
> New: **How to make it** — every atom now carries its full synthesis plan: cosmic origin, feed/target, production route (mining, reactor neutron capture, heavy-ion fusion), reaction equation, conditions, facility, scale, a live **criteria checklist** for the selected isotope/ion and the physics factors (binding energy, Coulomb barrier, magic shells, island of stability) that decide whether it can be made at all. Works for all 118 elements, historical routes for Z = 104–118, and proposed beam + target pairs for the never-synthesised Z = 119–126.
> New: **AI Mode (optional)** — a built-in AI co-pilot that can design and build models, discover new elements, transmute atoms, style parts and drive the camera. Works with an API key (OpenAI, Anthropic, Gemini, OpenRouter) or a **local model** (Ollama, LM Studio, any OpenAI-compatible server), directly or via the bundled local proxy. The API key stays in your browser.

---

## Run it

```bash
npm install        # once
npm run dev        # live dev server (also on your LAN → open on a tablet / touch laptop)
npm run build      # builds the single-file dist/index.html (+ PWA assets)
npm run app        # build-agnostic app launcher: serves dist/ on localhost + opens an app window
                   # also enables the AI proxy and PWA install (works on localhost)
npm run serve      # same server without opening a browser  (--port 4173 to change)
npm test           # all end-to-end tests (needs Chrome + Playwright)
```

**On a touch-screen laptop:** open `dist/index.html` by double-clicking it, or run `npm run app` for a frameless app window with offline install support.

### Install it as an app (PWA)

1. Run `npm run app` (or open the deployed GitHub Pages URL) in Chrome or Edge.
2. Click the **Install** chip in the top bar (or the install icon in the address bar → *Install HOLOFORGE*).
3. HOLOFORGE then opens in its own window, appears in your Start menu / apps, and works fully offline (service worker `sw.js` caches the app shell; projects and AI keys stay in local storage).

`public/manifest.webmanifest` + `public/sw.js` + generated icons (`npm run icons`) provide the installable app experience. The single-file `dist/index.html` stays portable for `file://` use.

---

## Touch & mouse controls

| Action | Touch | Mouse |
| --- | --- | --- |
| Orbit camera | drag empty space (1 finger) | left-drag empty space |
| Zoom / pan | pinch / two-finger drag | wheel / right-drag |
| Select a part | tap it | click it |
| Select several | long-press a part | Shift/Ctrl + click, or long-press |
| Focus a part | double-tap it (or `F`) | double-click / `F` |
| Transform | pick Move / Rotate / Scale, drag the glowing handles | same |
| Snap | 5 cm grid, 15° rotation | same |
| Undo / Redo | top-bar buttons | `Ctrl+Z` / `Ctrl+Y` |
| Clone / Delete | dock buttons | `Ctrl+D` / `Del` |
| Tools | dock | `1`–`4`, `A` P–`P`, `B`, `D`, `S`, `M` |
| View modes | dock | `X` X-Ray · `T` Section · `E` Explode · `F` Focus |

## What it can do

- **World library (left panel)**
  - **16 real-world multi-part models** — Sports Car, Bicycle, Rocket, Quadcopter Drone, Smartphone, Laptop, Headphones, Smart Watch, Camera, House, Chair, Table, Desk Lamp, Engine, Globe, Telescope. Each is assembled from 10–47 named, separate parts.
  - **Atomic elements (118)** — a full interactive **Periodic Table** with real measured properties (mass, melting/boiling point, density, electronegativity, phase, configuration, shell occupancy, ionization energy, electron affinity). Drop any element in as a real 3D atom: proton + neutron nucleus cluster, per-shell orbit rings and orbiting electrons, all as editable parts. Electron shells follow the Madelung filling order.
  - **Subatomic particles** — proton, neutron, electron, quark, alpha particle, photon.
  - **22 primitives** — box, rounded box, sphere, hemisphere, cylinder, cone, capsule, torus, torus knot, tube, pipe, gear, star, prism, heart, arrow, cross, bolt, wedge, lens, spring, text.
  - Search across every element, model and primitive by name or symbol.
- **Atomic Lab (transmutation)** — select any atom (or any of its particle parts) and the inspector shows:
  - **+ / − buttons for protons, neutrons and electrons** (`.ac-row` controls). Protons = atomic number → the atom instantly changes into the element with that Z (e.g. Fe +1p → Co). Neutrons pick the isotope (with a stability badge, half-life and decay mode). Electrons set the charge (ion labels like Fe³⁺, O²⁻). The 3D model rebuilds with the right nucleus, shells and orbit rings.
  - **Real behaviour text** from the dataset: phase, melting/boiling point, density, electronegativity, common oxidation states and typical ion, plus chemistry notes for the resulting element.
  - **Isotope science**: most abundant isotope per element, stable neutron ranges, known nuclide half-lives and decay modes (α, β⁻, β⁺/EC, spontaneous fission), neutron gap and “stabilise” button.
  - **Beyond the table**: add enough protons to go past Z = 118 — the lab creates a predicted superheavy element using IUPAC systematic naming (e.g. Z=120 *Unbinilium*, Z=126 *Unbihexium*), with predicted period/block/group, estimated half-life, and notes about the **island of stability** around Z≈126, N≈184. Maximum Z = 200, N = 400, E = 300.
  - Deleting a proton/neutron/electron part with the Delete tool or key also removes that particle (and transmutes); deleting all parts removes the atom.
  - **How to make it — synthesis, criteria & factors** (`.synth-sec`), shown for every atom (Z = 1–200) and summarised in the Periodic Table card:
    - **Origin & class** — big-bang/stellar nucleosynthesis, natural decay chain, nuclear reactor, particle accelerator, or predicted (never synthesised), with a 1–5 difficulty rating.
    - **Production plan** — feed/target, route, reaction equation, conditions (temperature, neutron flux or beam energy), facility (e.g. HFIR, JINR Dubna, GSI, RIKEN, LBNL) and typical scale (Mt/yr → tonnes → grams → picograms → atoms).
    - **Curated real routes** for every element: industrial extraction (blast furnace, Hall–Héroult, Kroll, cyanide leach…), reactor chains (²³⁸U(n,γ)²³⁹U → β⁻ → ²³⁹Np → β⁻ → ²³⁹Pu, HFIR actinide build-up to ²⁵⁷Fm, ⁹⁹Mo → ⁹⁹ᵐTc generators) and accelerator reactions (²⁵³Es(α,n)²⁵⁶Md, ²⁴⁸Cm(¹⁸O,α3n)²⁵⁹No, ²⁰⁸Pb(⁵⁸Fe,n)²⁶⁵Hs, ²⁴⁹Cf(⁴⁸Ca,3n)²⁹⁴Og…).
    - **Live criteria checklist** evaluated on the selected particles: protons, neutrons vs. the standard product isotope, electrons/ion charge (with ionisation energy or electron affinity hint), lifetime, N/Z balance, occurrence / neutron flux / Coulomb barrier, target or feed, magic shell closure, facility & yield. Each row is rated met / info / attention / not achievable.
    - **Feasibility factors**: cosmic origin, liquid-drop binding energy (MeV/nucleon vs. the ⁶²Ni peak), Coulomb barrier (CM and lab MeV, MeV/u beam) from the actual beam + target pair, neutron-economy limits, isotope/yield notes, charge engineering and the **island of stability** (N = 184) for superheavies.
    - **Predicted elements (Z = 119–200)**: proposed beam + target pairs for Z = 119–126 (⁵⁰Ti + ²⁴⁹Bk → ²⁹⁶Uue, ⁵⁰Ti + ²⁴⁹Cf, ⁵⁴Cr + ²⁴⁹Bk, ⁵⁸Fe + ²⁴⁸Cm, ⁶⁴Ni + ²⁴⁹Cf…), multinucleon transfer as the alternative, an honest warning when the selected isotope is too neutron-rich for the pair (e.g. Z=120, N=184 asks for A=304 while ⁵⁰Ti + ²⁴⁹Cf only reaches A=299), and “beyond current technology” for Z > 126.
    - The AI system prompt knows this system too, so in AI Mode you can ask *“how would I make element 120 with 184 neutrons?”* and get the route, criteria and factors in the reply while the atom is added.
- **Optional AI Mode** — the ✦ **AI** chip in the top bar opens the HOLO co-pilot panel:
  - Chat in plain language: *“Design a Mars rover with six wheels and a solar deck”*, *“Discover element 126 with 184 neutrons”*, *“Transmute iron into gold step by step”*, *“Add a glowing lamp”*.
  - The model replies with a short explanation plus a JSON **action plan** that is executed in the scene: `new_scene`, `add_catalog`, `add_primitive`, `add_model_parts` / `build`, `add_atom`, `adjust_atom` / `transmute`, `add_subatomic`, `transform` / `move` / `rotate` / `scale`, `set_part` / `style_part`, `delete`, `boolean`, `select`, `view` (focus/iso…), `style` (X-Ray / section / explode), plus atomic actions. Each action is shown as a chip in the reply, and the scene is live-updated (undo works on every step).
  - **Providers**: OpenAI, Anthropic, Gemini, OpenRouter, **Ollama** (`http://localhost:11434/v1`, run with `OLLAMA_ORIGINS=*`), **LM Studio** (`http://localhost:1234/v1`), or any custom OpenAI-compatible base URL. Model name, base URL and API key are editable in the panel’s ⚙ settings and persist in `localStorage` (`holoforge-ai-v2`); the key never leaves your browser except to the provider you choose.
  - **Local proxy**: `npm run app` serves `/api/ai/health` and `/api/ai/chat`, forwarding requests server-side for all three protocols (OpenAI-compatible, Anthropic Messages, Gemini generateContent) so local models work without CORS friction and API keys are not exposed to the page. The panel auto-detects the proxy and routes through it.
  - Fallback safety: if the model does not return JSON, its plain text is shown as a chat answer without touching the scene. Errors (bad key, unreachable local server, rate limit) appear as friendly chat bubbles.
- **Direct manipulation gizmo** — big, constant-size holographic arrows, plane squares, rotation rings and scale handles drawn for fingers, with snap-to-grid, pivot at the selection centre and multi-part transforms.
- **Parametric inspector (right panel)** — every primitive stays live-editable: exact size/number fields, position / rotation / scale, name, material, colour, visibility, drop-to-floor, reset rotation, focus, clone, delete, group.
- **Solid modeling (CSG booleans)** — Union, Cut, Intersect across two or more parts, powered by `three-bvh-csg`. Result is a real baked mesh that stays editable.
- **Draw 3D** — tap points on any face or the floor to draw a closed outline, then extrude it into a solid with a chosen depth.
- **Sketch 2D** — top-down sketch pad on the floor; tap a profile and pull it up into a solid.
- **Measure** — tap two points (surface or floor) to get the distance in metres/cm/mm.
- **X-Ray · Section · Explode** — see through parts, slice the whole model along X/Y/Z with a live cut plane (flip option), or pull every part apart with a slider to study the assembly.
- **14 physical materials** — steel, iron, aluminium, gold, copper, chrome, plastic, rubber, wood, glass, concrete, ceramic, glowing emissive, matte — plus 24 colour swatches and a custom colour picker. Mass estimates use real densities and the computed volume of every part.
- **Structure tools** — named groups / assemblies, hidden groups, an outliner (left panel *Parts* tab) listing every part and group with per-part show/hide/delete, grouping and ungrouping.
- **Undo / Redo** — 60 steps, covering every action including affine drags as one step, CSG, adds, edits, deletes, atomic transmutations and AI actions.
- **Save / Open / Export / Import**
  - `.holo.json` projects (parts + section + X-ray, camera-independent) — Save/Open buttons
  - **STL** (binary, 3D printing) and **GLB** (PBR materials, AR/Blender/games), with an option to export only the selected parts
  - **PNG** snapshot of the current view
  - Import `.glb/.gltf/.stl/.obj/.json` by Open
- **Views** — Iso, Front, Back, Top, Side, Left, Fit all, plus Focus on selection; snap toggle.

---

## Project layout

```
index.html                  HUD skeleton (top bar, panels, dock, modals)
public/                     PWA assets: manifest.webmanifest, sw.js, generated icons
src/main.js                 boot + render loop + PWA install wiring
src/app.js                  App controller: tools, picking, actions, atom API, AI helpers
src/core/state.js           Model: plain part records, scene nodes, selection, groups, undo/redo
src/core/geometry.js        parametric geometry factory (shape builders + cache)
src/core/materials.js       PBR material presets, densities, swatches
src/core/viewport.js        renderer, camera, OrbitControls, lights, grid, section plane, fly-to
src/core/io.js              save/load/export/import (GLB, STL, PNG, holo json)
src/core/util.js            helpers & formatting
src/tools/gizmo.js          custom holographic touch gizmo
src/tools/controller.js     pointer/touch state machine
src/tools/boolean.js        CSG booleans (three-bvh-csg)
src/data/library.js         16 models, 118 elements, subatomic particles, primitives
src/data/elements-data.js   scientific periodic-table dataset (generated, 118 elements)
src/data/atomic.js          Atomic Lab science engine: identity, isotopes, ions, decay, superheavies, 3D atom builder
src/data/synthesis.js       "How to make it": curated origin/feed/route/reaction/facility data for Z=1–118, proposed routes for predicted Z>118, live criteria checklist, liquid-drop binding energy, Coulomb barrier, factors
src/ai/providers.js         AI provider settings + chat protocols (OpenAI/Anthropic/Gemini/Ollama/LM Studio/custom/proxy)
src/ai/actions.js           AI action language, system prompt, scene summary, action executor
src/ui/*.js                 HUD, inspector, world panel, outliner, AI panel, modals
src/style.css               holographic HUD styling
scripts/serve.mjs           local app server + AI proxy (/api/ai/chat, /api/ai/health)
scripts/build-element-data.mjs  regenerates elements-data.js from the open periodic-table JSON
scripts/build-icons.mjs     generates PWA icons with headless Chrome
scripts/test.mjs            43 end-to-end browser checks (Playwright + Chrome)
scripts/test-atom.mjs       49 Atomic Lab checks (science engine + UI, incl. "How to make it")
scripts/test-synthesis.mjs  32 unit checks for the synthesis engine (every Z=1–200, curated facts, predicted routes, physics estimates)
scripts/test-ai.mjs         AI Mode E2E checks with a mock model, local proxy and PWA verification
scripts/visual.mjs          screenshot pass at several laptop sizes & all models
research/                   survey of top AI GitHub repos + findings (see research/README.md)
.github/workflows/deploy.yml  GitHub Pages deployment of dist/
```

## Testing

```bash
npm run build
npm test            # = test.mjs && test-atom.mjs && test-synthesis.mjs && test-ai.mjs
```

The Playwright tests launch real Chrome against `file://…/dist/index.html` (and, for AI mode, against the local server), driving real mouse/touch events: welcome modal, demo car, tap-select, gizmo transforms with snapping, undo/redo, parametric edits, materials, library search, periodic table + atom build, Atomic Lab transmutation (protons/neutrons/electrons, ions, isotopes, superheavy elements), CSG cut + undo, Draw 3D, Sketch 2D, Measure, X-Ray, Section, Explode, Save/Open round-trip, Help modal, STL/GLB/PNG exports, touch gestures, AI actions against a mock OpenAI-compatible model (direct and via the local proxy), and PWA manifest/service-worker checks.

1 unit = 1 metre. Parts sit on the y = 0 floor grid.
