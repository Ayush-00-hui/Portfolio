<div align="center">

# Ayush Arya — Portfolio

Interactive 3D developer portfolio built with **TypeScript**, **Three.js**, **Blender**, and **Vite** — featuring **The Builder's Desk**, a sticky scroll-driven work exhibition, a stateful OLED companion robot, and a lazy-loaded credentials gallery.

**[Visit Live Portfolio — www.ayusharya.online](https://www.ayusharya.online)**

<p>
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Three.js-0.174-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Vite-6.2-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Blender-GLB_Assets-F5792A?style=flat-square&logo=blender&logoColor=white" alt="Blender" />
  <img src="https://img.shields.io/badge/Playwright-E2E-2EAD33?style=flat-square&logo=playwright&logoColor=white" alt="Playwright" />
  <img src="https://img.shields.io/badge/Vercel-Deployed-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel" />
</p>

</div>

---

<p align="center">
  <img src="docs/media/intro-preview.gif" alt="Creeper opening cinematic and voxel blast reveal into The Builder's Desk hero" width="840" />
</p>

## Architecture & Interactive Experience

Instead of managing separate WebGL contexts per section, the application runs a single persistent WebGL2 canvas (`SharedRenderer`) clipped deterministically to DOM viewport containers via `ViewportRegistry`. Only scenes currently inside or near the viewport execute render passes, while **Plain View** or `prefers-reduced-motion: reduce` cleanly pauses the 3D pipeline.

### 1. Opening Cinematic & The Builder's Desk Hero
- **Creeper Encounter:** Fresh root visits launch a wall-clock timed 3.85s WebGL sequence built around `creeper.glb` — approach, charge, GPU-instanced voxel blast fragments, feathered dissolve shader, and staggered typography reveal into the hero (never replayed on internal navigation, skippable via **Skip**, and bypassed cleanly on reduced motion or direct section hashes).
- **The Builder's Desk:** Custom Blender diorama (`builders_desk.glb`) featuring a dual-character setup (mini companion robot + Creeper figurine), illuminated mechanical keyboard, architect lamp, pointer parallax, and a live 3D monitor cycling previews of the featured projects. Clicking the monitor navigates directly to the active project chapter.

<p align="center">
  <img src="docs/media/hero-desk.png" alt="The Builder's Desk 3D workspace hero at www.ayusharya.online" width="840" />
</p>

### 2. Selected Work — Sticky Scroll Exhibition
`WorkExhibitionController` maps vertical scroll progress cleanly across a pinned single-stage exhibition on desktop (`> 900px`) and gracefully falls back to stacked cards with dedicated per-chapter viewports on mobile (`<= 900px`):

| Chapter | Project | Interactive Capabilities |
| :--- | :--- | :--- |
| **01** | **Territory Runner** ([Repo](https://github.com/Ayush-00-hui/Territory-Runner-Game)) | GPS multiplayer territory conquest simulation in a custom Blender park (`human_runner.glb`, `territory_park.glb`, `smartphone.glb`), closed-loop turf capture, camera presets (`Overview`, `Follow Runner`, `Mobile App`), and freehand GPS route drawing canvas. |
| **02** | **3D ULPIN** ([Repo](https://github.com/Ayush-00-hui/3D-ULPIN)) | Volumetric cadastral land-record architectural twin (`ulpin_building.glb`) with smooth floor explosion slider, strata isolation (`Ground`, `Floor 1`, `Floor 2`, `Penthouse`, `2D Parcel`, `Underground`), and deterministic bounding-box camera framing. |
| **03** | **Companion Robotics Concept** | In-progress physical robotics concept paired with an interactive OLED companion (`companion_robot.glb`). |

<p align="center">
  <img src="docs/media/territory-runner.png" alt="Territory Runner 3D GPS conquest simulation" width="49%" />
  <img src="docs/media/ulpin-twin.png" alt="3D ULPIN exploded architectural land twin" width="49%" />
</p>

### 3. Companion Robot & Stateful Expressions
- **Rotary EmotionKnob:** Accessible 10-expression dial (`role="slider"`, mouse/touch drag, click, and arrow-key navigation) synced bidirectionally with the robot's canvas OLED display (`Neutral`, `Happy`, `Excited`, `Curious`, `Confused`, `Shy`, `Suspicious`, `Annoyed`, `Angry`, `Sleepy`).
- **World-Anchored Speech & 5th-Poke Sequence:** A 3D head anchor projects onto the stage so speech bubbles follow head tilt and bounce directly above the robot. Poking five consecutive times escalates across custom lines (`Heyyy!`, `You again?`, `Bro, seriously?`, `I'm warning you...`) and triggers a timed red `STOP IT BROOO!` warning overlay; inactivity eases the robot into `Sleepy`.

<p align="center">
  <img src="docs/media/companion-robot.png" alt="Companion Robot with rotary EmotionKnob and world-anchored speech bubble" width="840" />
</p>

### 4. After Hours & Click-to-Load Credentials Gallery
- **After Hours:** Embedded YouTube Music playlist integration (`PlaylistPlayer`) paired with a 2D headphone-wearing cat duo (`CatVibeCanvas`) synced strictly to user-initiated player state, plus an optional voxel sandbox overlay (`VoxelDisplayCase`).
- **Credentials & Achievements (`Beyond the code.`):** Six verified credential cards rendered with category icons, competition gold accenting, staggered `IntersectionObserver` scroll reveals, and a strict **click-to-load** `CertificateViewer` chunk (`src/ui/CertificateViewer.ts`). Certificate `.webp` assets under `public/certificates/` are never preloaded before clicking **View Certificate**, support zoom/fullscreen/Escape/focus restoration/scroll restoration, and use redacted public display copies where team metadata appears in the original scan.

<p align="center">
  <img src="docs/media/credentials-gallery.png" alt="Credentials and Achievements click-to-load gallery" width="840" />
</p>

---

## Tech Stack

- **Core & 3D:** TypeScript 5.7, Three.js 0.174 (`GLTF`, `PMREMGenerator`, `InstancedMesh`, custom GLSL dissolve shaders), GSAP 3.15
- **Build & Tooling:** Vite 6.2 (`es2022`, `three` manual chunk + dynamic `CertificateViewer` split), Blender Python asset pipeline (`scripts/*.py`)
- **Verification:** Playwright (`accessibility`, `credentials`, `intro`, `music`, `navigation`, `performance`, `responsive`, `robot`, `territory-runner`, `ulpin`, `work-exhibition`)
- **Hosting & Edge Config:** Vercel (`vercel.json` security/caching headers, `noindex` header + `robots.txt` exclusion for raw `/certificates/` files, SPA rewrite preserving static 404s)

---

## Local Development

### Prerequisites
- Node.js `20+` and npm
- Blender `5.x` (optional — only required if regenerating `.glb` assets from `scripts/`)

### Setup & Commands

```bash
# 1. Clone the repository
git clone https://github.com/Ayush-00-hui/Portfolio.git
cd Portfolio

# 2. Install dependencies
npm ci

# 3. Start local dev server (http://localhost:5173)
npm run dev

# 4. Type-check & build production bundle into dist/
npm run build

# 5. Preview the production bundle locally (http://localhost:4173)
npm run preview
```

### Automated Verification

```bash
# Install Playwright browser binaries if running E2E tests for the first time
npx playwright install chromium

# Run full Playwright suite against the dev server
npx playwright test

# Run full Playwright suite against the built production preview
PW_PREVIEW=1 npx playwright test   # PowerShell: $env:PW_PREVIEW='1'; npx playwright test
```

---

## Deployment Workflow (GitHub -> Vercel)

This repository is configured for zero-config static deployment on **Vercel** connected to `https://github.com/Ayush-00-hui/Portfolio` (`main` branch):

1. Pushes to `main` trigger a Vercel build running `npm run build` (`tsc && vite build`), outputting static assets into `dist/`.
2. `vite.config.ts` uses `base: '/'`, serving root domain assets cleanly for **https://www.ayusharya.online**.
3. `vercel.json` applies strict security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), immutable caching for `/assets/*`, cache directives for `/models/*`, `X-Robots-Tag: noindex, nofollow, noimageindex` on `/certificates/*`, and an SPA fallback rewrite that avoids masking missing static assets.
4. `public/robots.txt`, `public/sitemap.xml`, `public/favicon.svg`, `public/og-image.png`, standalone `/projects/territory-runner` & `/projects/3d-ulpin` pages, and `<link rel="canonical" href="https://www.ayusharya.online/" />` are bundled automatically.

---

## Project Structure

```text
├── index.html                  # Document shell, SEO/OG metadata, section layout
├── vite.config.ts              # Vite production build & manual chunk config
├── vercel.json                 # Vercel headers, certificate noindex, & SPA routing
├── public/
│   ├── assets/                 # Verified app snapshots & textures
│   ├── certificates/           # Public click-to-load .webp display certificates
│   ├── models/                 # Optimized Blender .glb scenes & characters
│   ├── favicon.svg / og-image.png / robots.txt / sitemap.xml
├── scripts/                    # Blender procedural/rigged GLB build scripts
├── src/
│   ├── core/                   # IntroController, WorkExhibitionController, Navigation, Lifecycle
│   ├── data/                   # Typed verified portfolio, credentials & music config
│   ├── services/               # YouTube Music player wrapper (user-initiated)
│   ├── styles/                 # Design tokens & responsive styles
│   ├── ui/                     # EmotionKnob, CertificateViewer, CatVibeCanvas, VoxelContactBg
│   └── webgl/                  # SharedRenderer, ViewportRegistry, SceneManager & 3D scenes
└── tests/                      # Playwright E2E, responsiveness, performance & accessibility specs
```

---

<p align="center">
  Built by <strong>Ayush Arya</strong> · <a href="https://www.ayusharya.online">www.ayusharya.online</a> · <a href="https://github.com/Ayush-00-hui">GitHub</a> · <a href="https://linkedin.com/in/ayush-arya-0b7b89331">LinkedIn</a>
</p>
