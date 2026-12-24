<div align="center">

# Ayush Arya — Engineering Portfolio

**Midnight Studio · Interactive 3D Systems, AI/ML & Spatial Web Architecture**

[![Live Site](https://img.shields.io/badge/Live-www.ayusharya.online-B49A76?style=flat-square&logo=vercel&logoColor=08090B)](https://www.ayusharya.online)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.174-111316?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![GSAP](https://img.shields.io/badge/GSAP-3.15-88CE02?style=flat-square&logo=greensock&logoColor=08090B)](https://gsap.com/)
[![Vite](https://img.shields.io/badge/Vite-6.2-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Playwright](https://img.shields.io/badge/Playwright-E2E_Verified-2EAD33?style=flat-square&logo=playwright&logoColor=white)](https://playwright.dev/)

**[Live Portfolio](https://www.ayusharya.online)** · **[About](https://www.ayusharya.online/about)** · **[Territory Runner Case Study](https://www.ayusharya.online/projects/territory-runner)** · **[3D ULPIN Case Study](https://www.ayusharya.online/projects/3d-ulpin)** · **[GitHub](https://github.com/Ayush-00-hui)**

<sub>Single shared WebGL2 context (`SharedRenderer`) · Blender 5.x OptiX AO GLBs · Client-side ML & Schema Sandboxes · 16 Playwright E2E Suites</sub>

</div>

---

<p align="center">
  <img src="docs/media/intro-preview.gif" alt="Creeper opening encounter and voxel blast reveal into The Builder's Desk hero" width="880" />
</p>

## Overview

A production multi-entry web experience built around a **single shared WebGL2 context (`SharedRenderer`)**, Blender-modeled GLB scenes with Cycles OptiX contact ambient occlusion, scroll-choreographed 3D case studies, pure-TypeScript ML & spatial SQL sandboxes, and accessible zero-WebGL fallbacks (`Plain View` and `prefers-reduced-motion`).

> Designed for zero layout jump across desktop (`2560×1440` → `1024px`) and mobile (`430px` → `360px`), strict lazy loading of heavy scenes and credential assets, and deterministic E2E verification in headless Chromium.

---

## Architecture Highlights

- **Unified Single-Context WebGL2 Engine (`SharedRenderer` + `ViewportRegistry`)** — Renders all visible 3D stages through a single `THREE.WebGLRenderer` using DOM-measured scissor and viewport clipping rectangles. Dynamically scales DPR and switches to `PCFSoftShadowMap` / higher anisotropy across `Low`, `Medium`, `High`, `Ultra`, and `Auto` graphics tiers while automatically pausing behind full-screen modals (`CertificateViewer`), off-screen viewports, or `Plain View`.
- **Wall-Clock Decoupled Simulation Timers** — Visual spring damping remains clamped to safe physics deltas while interactive countdowns (Robot 5-poke cooldown, Sleepy inactivity, After Hours animations) read real `performance.now()` deltas so timings stay accurate even under low-FPS software WebGL.
- **Blender GLB Pipeline + Cycles Contact AO** — Custom `.glb` scenes grounded with baked `1024×1024` OptiX Cycles ambient occlusion (`desk_contact_ao.webp`), paired with procedural dynamic canvas textures for monitors, CRT screens, notebooks, and OLED robot faces.
- **Role-Adaptive Lens, Vernier Scroll Rail & Shareable Deep-Links** — Switch portfolio focus (`Overview`, `AI / ML Focus`, `Systems & 3D Focus`), jump across sections via the desktop architectural **Vernier Scroll Rail** (`VernierScrollRail.ts`), or export deep-link URLs (`?lens=spatial&work=ulpin&explode=0.75&xray=1`) that hydrate the exact section, 3D parameters, and Master Key theme on load.
- **Multi-Entry Code Splitting, Entity SEO & Privacy Guardrails** — `vite.config.ts` compiles `/` plus standalone crawlable pages (`/about`, `/projects/territory-runner`, `/projects/3d-ulpin`) with unified `@graph` JSON-LD (`WebSite`, `Person`, `ProfilePage`, `SoftwareSourceCode`, `BreadcrumbList`), verified `sameAs` links, optimized `1200×630` Open Graph images, and `<noscript>` fallback visibility. `scripts/build/prerender-seo.mjs` injects verified Experience, Skills, and Credentials HTML into `dist/index.html` and validates headings, canonicals, JSON-LD, privacy rules, `robots.txt`, and `sitemap.xml` across every built page, paired with strict CSP and `X-Robots-Tag` rules in `vercel.json`.

---

## Portfolio Sections & Interactive Capabilities

### 01 · Creeper Opening Cinematic & The Builder's Desk (`#hero`)
- **Opening Sequence (`CreeperHero`):** Wall-clock-timed WebGL approach, charge telegraph, instanced voxel burst, and feathered dissolve into the hero on fresh root visits (skippable immediately via `Skip`, bypassed on direct section hashes or reduced motion).
- **Interactive Desk Diorama (`BuildersDeskScene`):**
  - **Studio Terminal (`Terminal >_`):** Live read-only shell rendered onto the 3D ultrawide monitor & mirrored onto the angled laptop (`help`, `whoami`, `projects`, `skills`, `experience`, `credentials`, `inspect <item>`, `lamp`, `synth`, `quake`/`zerog`, `theme <obsidian|blueprint|phosphor|dojo>`, `perf`, `discoveries`, `clear`, `exit`), while idle mode renders live **FPS, Secrets `x/5`, Lamp & Synth telemetry** alongside the `@Ayush-00-hui` GitHub card.
  - **Tactile Desk Physics & Zero-G Quake (`quake`):** Float mouse, mug, notebook, and Creeper figurine in bounded 3D spring space (`Ctrl+K` / Terminal `quake`), or click and fling props with rotational flywheel inertia.
  - **Mechanical Keyboard & `synth` Mode:** Typing anywhere on Hero depresses corresponding 3D keycaps; toggling **`synth`** turns the keyboard into a stereo-panned pentatonic Rhodes synth.
  - **Arcade Bot (`gg` / Table Switch):** Switches setup lighting to violet-purple gaming ambience while the mini Companion Robot dons headphones and plays **Shadow Fight // Cyber Dojo** with controller mash physics.
  - **Tactile Desk Props:** Click and fling desk props with rotational flywheel inertia, flip the **notebook** across 3 engineering sketches (*Territory Loop Snap*, *3D ULPIN Strata*, *LLM Pipeline*), click the **Architect Lamp** for true dark-room cutoff, click the **espresso mug** for rising steam wisps, click the **laptop** for GitHub confirmation, click the **mini Creeper** for a voxel pop burst, or unlock **5/5 Secrets** for the golden voxel **Master Key** (`Midnight Gold`).

<p align="center">
  <img src="docs/media/hero-desk.png" alt="The Builder's Desk interactive 3D workspace hero at www.ayusharya.online" width="880" />
</p>

---

### 02 · Selected Work — Sticky Scroll Exhibition (`#selected-work`)
On desktop (`> 900px`), `WorkExhibitionController` maps scroll across a sticky single-stage showcase (`01 Territory Runner` → `02 3D ULPIN` → `03 Companion Robotics Concept`); on tablet/mobile (`<= 900px`) and `prefers-reduced-motion`, chapters degrade cleanly into individual stacked cards.

| Chapter | Project | Interactive 3D & Engineering Sandboxes |
| :--- | :--- | :--- |
| **01** | **Territory Runner**<br>[GitHub](https://github.com/Ayush-00-hui/Territory-Runner-Game) · [Case Study](https://www.ayusharya.online/projects/territory-runner) | Animated park runner diorama (`human_runner.glb`, `territory_park.glb`, `smartphone.glb`), **`Start Run`** & WASD/D-pad **`Play Demo`**, **GPS DVR Scrubber (`0% → 100%`)** time-travel replay, **GeoJSON / GPX Drag-and-Drop** route parser + *India Gate Loop* preset, live **rival turf overlap detection**, `76×76` circular GPS telemetry radar, freehand **`Draw Route`** canvas, **`SQL Repair`** `ST_MakeValid` drawer, **`Spoof Test`**, physics-damped orbit inertia, camera views, and lazy **GPS Anti-Cheat ML Lab + Real LightGBM Tree Inspector**. |
| **02** | **3D ULPIN**<br>[GitHub](https://github.com/Ayush-00-hui/3D-ULPIN) · [Case Study](https://www.ayusharya.online/projects/3d-ulpin) | Volumetric multi-storey building twin (`ulpin_building.glb`) with `Explode Floors`, horizontal **`Section Cut`** plane, **`Solar Angle`** (`06:00 → 18:00`) real-time azimuth shadow sweep, hovering **`#ulpin-hover-pill`** floor/unit callouts, **`GeoJSON` Parcel Drop-Zone** (*CyberHub Block* preset + `2–6` storey extruder), **`Export CAD SVG`** dimensioned orthographic floorplate exporter, perimeter **`Measure`**, `Ground → Penthouse` isolation, `2D Parcel`, `Underground` utility conduits, and `X-Ray`. |
| **03** | **Companion Robotics Concept** | OLED companion robot (`companion_robot.glb`) with **`Track Target`** 2-DOF optical orb tracking, **`Sensor FOV`** ultrasonic/camera cone schematic, opt-in **`Mic React`** live Web Audio acoustic equalizer + pulse fallback, live **Yaw / Pitch / IMU / Sonar telemetry**, secondary damped ear-spring physics, anchored `#robot-bubble` speech bubbles, 10-expression rotary `EmotionKnob`, ear/antenna diagnostic check, fast-torch chase, and 5-poke **`STOP IT BROOO!`** warning cooldown. |

<p align="center">
  <img src="docs/media/territory-runner.png" alt="Territory Runner 3D GPS territory conquest simulation" width="49%" />
  <img src="docs/media/ulpin-twin.png" alt="3D ULPIN exploded architectural land twin" width="49%" />
</p>
<p align="center">
  <img src="docs/media/companion-robot.png" alt="Companion Robot interactive 3D stage with rotary EmotionKnob" width="880" />
</p>

---

### 03 · Intelligence Labs, Role Lens & Interactive Chronology (`#who-i-am`, `#experience`)
- **Role Lens, Transformer Attention Bio & Ask Stack (`#who-i-am`):** Toggle **Overview / AI-ML Focus / Systems & 3D Focus**, hover **Transformer Attention-Weight Bio Tokens** (`α=0.94`), launch the **`15-Second Hiring Brief`**, or tap **"Ask Stack"** preset pills (`studioQa.ts`) for instant verified answers with direct section jump CTAs.
- **Interactive System Architecture Chaos Simulator (`ArchitectureSimulator.ts`):** Clickable 4-node service graphs for **Territory Runner**, **3D ULPIN**, and **Max Power LLM Agent (300+ req/day)** supporting real-time fault injection (`Kill DB`, `502 Timeout`, `429 Rate Limit`) & circuit-breaker recovery telemetry.
- **Career Chronology Console (`#experience`):** Filterable timeline (`All Roles`, `Production`, `AI & Agents`, `MLOps & DevOps`, `Data Science`), horizontal era scrubber, animated spine fill, sticky blueprint card, clickable capability cross-filters, and expandable **Inspect Pipeline** drawers featuring both **`Step Replay ▶`** (live per-stage latency telemetry trace) and **`Simulate Failure → Auto-Recover`** (`502` circuit-breaker + exponential backoff demo).
- **Client-Side ML & AI Agent Labs:** Lazy-loaded **Real LightGBM Tree #0 Decision Path Inspector** (`treeInspector.ts` on `anticheatModel.json`), **LLM Agent Schema Guard & Retry Lab** (`schemaGuardLab.ts`), **2D Neural Playground** (`neuralPlayground.ts`), and **GPS Anti-Cheat Lab** (`antiCheatLab.ts`).
- **Prompt-to-Theme Engine, Mic Reactivity & Showcase Orbit:** Switch global CSS tokens + `ObsidianSpatialField` vector glyphs (`obsidian`, `blueprint`, `phosphor`, `dojo`), sync **Robot + After Hours Cats** to opt-in live Web Audio microphone FFT (`MicReactive.ts`), or launch ambient **Showcase Orbit** screensaver autopilot.
- **Live WebGL2 Profiler HUD (`Ctrl+Shift+P` / `perf`) & Engine X-Ray (`Shift+X`):** Floating diagnostics panel paired with **`Engine X-Ray`** live DOM-scissor bounding overlay across active 3D viewports.

<p align="center">
  <img src="docs/media/experience-console.png" alt="Interactive Experience Chronology with Pipeline Step Replay debugger" width="880" />
</p>

---

### 04 · Achievement Vault, After Hours Lounge & Final Transmission
- **The Achievement Vault (`#credentials`):** Six custom Blender 3D exhibition sculptures on basalt/bronze plinths (`Pixel Forge — Ignite AI 2K26` silver chalice, `Internal SIH 2025` mechanical medallion, `OCI AI Foundations` plaque, `ML & DevOps` workstation, `Gen AI Security` shield, `Gen AI Data` strata tower) illuminated by a pointer-tracking **Museum Loupe Spotlight**, **`PBR` / `Wireframe` / `AO Pass`** real-time sculpture inspection shaders, `360° Spin`, keyboard tour (`←` / `→` / `Enter`), and strict click-to-load archival viewing (`CertificateViewer`).
- **After Hours Listening Lounge (`#after-hours`):** User-initiated auto-shuffled YouTube Music player (`PlaylistPlayer`), animated cream/charcoal headphone cats (`CatVibeCanvas`), scratchable vinyl turntable (`playVinylScratch`), procedural Web Audio **Rain Ambience** toggle, and hidden 7-click **Doge Party Mode** Easter egg.
- **The Final Transmission (`#contact`):** Interactive 3D desktop terminal (`FinalTransmissionScene` / `transmission_terminal.glb`) with tactile switches & rotary dial (`Hire Me`, `Collaborate`, `Say Hello`), interactive **CW Morse decoder** (`.` / `-`), live Draft Composer **CRT buffering & ACK capsule animation**, `.vcf` vCard export, downloadable **`Obsidian Studio Explorer Pass`** PNG card, thumbs-up cat toast on clipboard copy (`CatThumbsUpToast`), specular magnetic CTAs, and pointer-illuminated backdrop (`VoxelContactBg` + `ObsidianSpatialField`).

<p align="center">
  <img src="docs/media/credentials-gallery.png" alt="The Achievement Vault 3D trophy gallery and archive controls" width="49%" />
  <img src="docs/media/contact-cta.png" alt="The Final Transmission 3D communication terminal and contact section" width="49%" />
</p>

---

## Shortcuts & Secrets

| Trigger | Action |
| :--- | :--- |
| `?` | Open the **Studio Shortcut Blueprint HUD** (`synth`, `perf`, `Engine X-Ray`, `Photo Mode`, `Studio Pass` & secrets count) |
| `Shift+X` | Toggle **Engine X-Ray** (`SharedRenderer` live WebGL2 scissor viewports & draw budget overlay) |
| `Ctrl+K` / `Cmd+K` | Open Search & Command Palette (sections, case studies, ML/Schema labs, Director Tour, Photo Mode, Studio Pass, X-Ray) |
| `Ctrl+Shift+P` or Terminal `perf` | Toggle live WebGL2 Performance Profiler HUD (`FPS`, `ms`, `draws`, `tris`, `tier`) |
| Type `gg` on `#hero` or click Desk Switch | Engage Purple Arcade Mode |
| Terminal `synth` | Toggle Hero mechanical keyboard pentatonic synth |
| Unlock `5/5` secrets (`DiscoveryTracker`) | Unlock **Studio Master Key** gold voxel burst & `Midnight Gold` Hero lighting preset (toggable via Terminal `gold`) |
| `.` / `-` on `#contact` | Key live CW Morse signals into the 3D MK-IV terminal |
| 7 clicks on After Hours cat while playing | Trigger hidden 8s Doge Party celebration |

---

## Standalone SEO Pages (`/about`, `/projects/*`)

Built as independent zero-bundle HTML/CSS routes (zero WebGL, zero Three.js) with self-referencing canonicals, `1200×630` Open Graph & Twitter metadata, skip links, and unified `@graph` JSON-LD referencing `https://www.ayusharya.online/#person` and `https://www.ayusharya.online/#website`:

- **`/about`** — Lightweight, accessible profile page (`about/index.html`) presenting verified education, professional experience, featured projects (with the Companion Robotics Concept accurately labelled **Upcoming Project — In Progress**), technical skills, public-safe credential metadata, quick facts, and `ProfilePage` / `Person` / `BreadcrumbList` schema.
- **`/projects/territory-runner`** — Problem framing, Go + PostGIS + Clipper2 architecture, mobile screens, `og-territory-runner.jpg` (`1200×630`), `BreadcrumbList` + `SoftwareSourceCode` schema, and interactive Canvas 2D **Loop Closure & Anti-Cheat Speed-Spike Sandbox** (`11.4 m/s` gate).
- **`/projects/3d-ulpin`** — Volumetric cadastral data model, FastAPI + PostGIS + Gemini Vision notes, `og-3d-ulpin.jpg` (`1200×630`), `BreadcrumbList` + `SoftwareSourceCode` schema, and interactive isometric **Volumetric Strata & Footprint Inspector** (`Storey Explosion`, parcel scaling, subsurface → penthouse layers).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend & 3D** | TypeScript `5.7`, Three.js `0.174` (`GLTFLoader`, `PMREMGenerator`, `InstancedMesh`, custom GLSL dissolve/clipping shaders), GSAP `3.15`, Canvas 2D, Web Audio API (`StereoPannerNode`) |
| **Asset & Build Tooling** | Blender Python scripts (`scripts/blender/*.py`), Cycles OptiX AO baking (`scripts/blender/bake_desk_ao.py`), Vite `6.2` multi-entry bundler, `scripts/build/prerender-seo.mjs` |
| **Client-Side ML & Spatial** | Pure-TS binary MLP playground (`src/ml/neuralPlayground.ts`), LLM `CampaignBriefV2` schema validator & repair simulator (`src/ml/schemaGuardLab.ts`), synthetic GPS anti-cheat scorer (`src/ml/antiCheatLab.ts`), deterministic stack Q&A (`src/ml/studioQa.ts`) |
| **Verification Suite** | Playwright `1.66` (`accessibility`, `contact`, `credentials`, `cursor`, `intro`, `music`, `navigation`, `performance`, `responsive`, `robot`, `seo`, `territory-runner`, `ulpin`, `unreal-edition`, `v2-features`, `work-exhibition`) |
| **Deployment & Security** | Vercel (`vercel.json` strict CSP headers, `microphone=(self)` Permissions-Policy, immutable hashed asset caching, `/certificates/*` `X-Robots-Tag: noindex, nofollow, noimageindex`, `/404` `noindex, nofollow`, clean rewrites for `/about` & `/projects/*`), `robots.txt` & `sitemap.xml` |

---

## Local Development & Verification

### Prerequisites
- **Node.js** `20+` and `npm`
- **Blender** `5.x` *(optional — required only when regenerating `.glb` assets or `.webp` AO maps from `scripts/blender/`)*

### Setup & Build

```bash
# 1. Clone repository
git clone https://github.com/Ayush-00-hui/Portfolio.git
cd Portfolio

# 2. Install dependencies cleanly
npm ci

# 3. Start local Vite dev server (http://localhost:5173)
npm run dev

# 4. Type-check only
npm run typecheck

# 5. Type-check, build multi-entry bundle, prerender SEO HTML & validate all 4 pages
npm run build

# 6. Serve production preview locally (http://localhost:4173)
npm run preview
```

### Automated Playwright E2E Suite

```bash
# Install Chromium browser binaries once
npx playwright install chromium

# Run E2E suite (or via npm script)
npm run test:e2e

# Run full E2E verification against built production preview
PW_PREVIEW=1 npx playwright test --reporter=list

# Windows PowerShell:
$env:PW_PREVIEW='1'; npx playwright test --reporter=list
```

---

### GitHub → Vercel Deployment Workflow

Pushing verified commits to **`main`** triggers Vercel production deployment automatically:
1. Build command executes `npm run build` (`tsc` strict type-check → multi-entry `vite build` → `scripts/build/prerender-seo.mjs` semantic snapshot injection + SEO/JSON-LD/privacy validation across `/`, `/about`, `/projects/territory-runner`, and `/projects/3d-ulpin`).
2. `vercel.json` enforces strict CSP headers, `Permissions-Policy: camera=(), microphone=(self), geolocation=()`, `X-Robots-Tag: noindex, nofollow, noimageindex` on `/certificates/*`, `X-Robots-Tag: noindex, nofollow` on `/404(.html)?`, immutable asset caching, canonical `https://www.ayusharya.online` routing, and standalone clean rewrites for `/about`, `/projects/territory-runner`, and `/projects/3d-ulpin`.

---

## Project Structure

```text
├── index.html                  # Primary portfolio shell, semantic sections & @graph JSON-LD metadata
├── about/                      # Lightweight, WebGL-free, accessible About Me page
│   └── index.html
├── projects/                   # Standalone SEO case studies & interactive Canvas sandboxes
│   ├── territory-runner/
│   └── 3d-ulpin/
├── vite.config.ts              # Multi-entry build configuration & isolated manualChunks
├── vercel.json                 # CSP, Permissions-Policy, certificate/404 noindex & clean rewrites
├── public/
│   ├── assets/                 # Case-study screenshots, Cycles baked AO & sculpture maps (.webp)
│   ├── certificates/           # Lazy click-to-load archival certificates (.webp, noindex)
│   ├── cursors/                # Crisp 32×32 45° Minecraft torch pointer PNG frames
│   ├── models/                 # Optimized Blender GLBs (desk, park, runner, building, robot, terminal, trophies)
│   └── favicon.svg / og-image.png / og-territory-runner.jpg / og-3d-ulpin.jpg / robots.txt / sitemap.xml / 404.html
├── scripts/                    # Organized script pipelines
│   ├── blender/                # 3D scene generators, cursors & Cycles OptiX AO baking scripts
│   ├── ml/                     # Synthetic trajectory trainer (`train_anticheat.py`)
│   └── build/                  # Post-build SEO HTML prerenderer & validator (`prerender-seo.mjs`)
├── src/
│   ├── audio/                  # StudioAudio (opt-in stereo SFX, Rhodes synth, Morse tones & rain) + MicReactive FFT listener
│   ├── core/                   # IntroController, WorkExhibitionController, NavigationController, Director, DiscoveryTracker
│   ├── data/                   # Typed portfolio profile, credentials & music playlist config
│   ├── features/               # StaticSections, ProjectSandboxes, ModalViews, ContactTransmission, EngineXRayOverlay,
│   │                           # StudioPassGenerator, StudioThemeEngine, AttentionBio, ArchitectureSimulator, GeoFileParser, UlpinSvgExporter, ShowcaseOrbit
│   ├── ml/                     # antiCheatLab, anticheatModel.json, treeInspector, neuralPlayground, schemaGuardLab & studioQa
│   ├── services/               # YouTube Music player service (user-initiated, auto-shuffled)
│   ├── styles/                 # Midnight Studio design tokens, main.css entry & modular CSS partials
│   │                           # (shell-work.css, contact-experience-vault.css, overlays-responsive.css)
│   ├── ui/                     # CommandPalette, CertificateViewer, ExperienceChronology, EmotionKnob, VernierScrollRail,
│   │                           # ObsidianSpatialField, CatVibeCanvas, CatThumbsUpToast, CursorParticles, RobotWarningOverlay, VoxelContactBg
│   └── webgl/                  # SharedRenderer, ViewportRegistry, SceneManager, CameraFraming, BuildersDeskScene,
│                               # TerritoryRunnerScene, UlpinArchitecturalModel, CompanionRobot, AchievementVaultScene, FinalTransmissionScene
└── tests/                      # 16 Playwright E2E specification suites (incl. seo.spec.ts)
```

---

<p align="center">
  Engineered by <strong>Ayush Arya</strong> · <a href="https://www.ayusharya.online">www.ayusharya.online</a> · <a href="https://github.com/Ayush-00-hui">GitHub</a> · <a href="https://www.linkedin.com/in/ayush-arya-0b7b89331">LinkedIn</a> · <a href="mailto:ayusharya.25a@gmail.com">Email</a>
</p>
