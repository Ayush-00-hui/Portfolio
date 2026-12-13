<div align="center">

# Ayush Arya — Portfolio

**Midnight Studio · Interactive 3D Engineering Portfolio**

Built with **TypeScript**, **Three.js**, **GSAP**, **Blender**, and **Vite** — pairing a single shared-context WebGL2 pipeline and a reactive **Obsidian Spatial Field** background with an interactive desk diorama, scroll-choreographed project stages, real client-side ML playgrounds, and a click-to-load credentials vault.

**[www.ayusharya.online](https://www.ayusharya.online)** · **[Territory Runner Case Study](https://www.ayusharya.online/projects/territory-runner)** · **[3D ULPIN Case Study](https://www.ayusharya.online/projects/3d-ulpin)**

<p>
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.7" />
  <img src="https://img.shields.io/badge/Three.js-0.174-111316?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js 0.174" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Blender-GLB_Pipeline-F5792A?style=flat-square&logo=blender&logoColor=white" alt="Blender GLB Pipeline" />
  <img src="https://img.shields.io/badge/Playwright-E2E-2EAD33?style=flat-square&logo=playwright&logoColor=white" alt="Playwright E2E" />
  <img src="https://img.shields.io/badge/Vercel-Hosted-111316?style=flat-square&logo=vercel&logoColor=white" alt="Vercel Hosted" />
</p>

</div>

---

<p align="center">
  <img src="docs/media/intro-preview.gif" alt="Creeper opening encounter and voxel blast reveal into The Builder's Desk hero" width="880" />
</p>

## Highlights

- **Single-Context WebGL2 Engine (`SharedRenderer`)** — One persistent `WebGLRenderer` clipped cleanly to DOM viewport containers via `ViewportRegistry`. Only visible scenes render each frame, pausing automatically for **Plain View**, off-screen stages, or `prefers-reduced-motion: reduce`.
- **Obsidian Spatial Field & 45° Torch Cursor** — Coordinated 2D backdrop canvas (`ObsidianSpatialField`) shifting geometric motifs per section (voxel contours, neural traces, GPS parcels, CAD gridlines, waveform, blueprint arcs) with localized warm illumination around crisp 32×32 PNG Minecraft torch cursors and ember click particles.
- **Code-Split Studio & Client-Side ML** — Interactive modules (`CommandPalette`, `CertificateViewer`, `neuralPlayground`, `antiCheatLab`, and each stage scene) load on demand while prerendered SEO HTML (`scripts/prerender-seo.mjs`) keeps initial markup crawlable.

---

## Experience Walkthrough

### 1. Opening Cinematic & The Builder's Desk
- **Creeper Encounter:** Fresh root visits play a wall-clock-timed WebGL sequence built around `creeper.glb` — approach, charge, instanced voxel fragments, and feathered dissolve into the hero (never replayed on internal navigation, instantly skippable via **Skip**, and bypassed cleanly on direct hash routes or reduced motion).
- **The Builder's Desk:** Custom Obsidian Carbon Blender workspace (`builders_desk.glb`) featuring a curved ultrawide monitor cycling featured projects or switching into the read-only **Studio Terminal** (`help`, `whoami`, `projects`, `skills`, `resume`, `inspect`, `clear`), an open studio laptop rendering Ayush's dark GitHub profile (`@Ayush-00-hui`) with a click-to-open confirmation prompt, RGB mechanical keyboard and mouse, articulated lamp with full-darkness toggle, dual-character figurine vignette, and a **bottom-right arcade toggle switch** that transforms the desk lights and laptop into a violet overdrive state, flies the studio headphones onto the Companion Robot's head, and turns its serious gaze onto an animated **Shadow Fight // Cyber Dojo** silhouette duel while mashing a mini gamepad. Clicking desk props smoothly orbits the camera to inspect individual objects.

<p align="center">
  <img src="docs/media/hero-desk.png" alt="The Builder's Desk interactive 3D hero at www.ayusharya.online" width="880" />
</p>

---

### 2. Selected Work — Sticky Scroll Exhibition
On desktop (`> 900px`), `WorkExhibitionController` choreographs vertical scroll across a sticky single-stage showcase and degrades cleanly into stacked project chapters below `900px`:

| Chapter | Project | Engineering & Interactive Capabilities |
| :--- | :--- | :--- |
| **01** | **Territory Runner** ([GitHub](https://github.com/Ayush-00-hui/Territory-Runner-Game) · [Case Study](https://www.ayusharya.online/projects/territory-runner)) | GPS multiplayer territory conquest demo (`human_runner.glb`, `territory_park.glb`, `smartphone.glb`) with live `Start Run` / WASD `Play Demo` movement, closed-loop polygon turf capture telemetry, camera presets (`Overview`, `Follow Runner`, `Mobile App`), freehand route canvas (`Draw Route`), and a lazy **GPS Anti-Cheat ML Lab** (`antiCheatLab.ts`). |
| **02** | **3D ULPIN** ([GitHub](https://github.com/Ayush-00-hui/3D-ULPIN) · [Case Study](https://www.ayusharya.online/projects/3d-ulpin)) | Volumetric cadastral digital twin (`ulpin_building.glb`) with floor explosion slider, horizontal `Section Cut` clipping plane, strata isolation (`All`, `Ground`, `Floor 1`, `Floor 2`, `Penthouse`), `2D Parcel`, `Underground` conduits, and `X-Ray` inspection. |
| **03** | **Companion Robotics Concept** | In-progress physical robotics concept paired with an interactive OLED companion (`companion_robot.glb`). |

<p align="center">
  <img src="docs/media/territory-runner.png" alt="Territory Runner 3D GPS territory capture simulation" width="49%" />
  <img src="docs/media/ulpin-twin.png" alt="3D ULPIN exploded architectural land twin with section cut" width="49%" />
</p>

---

### 3. Companion Robot & Stateful Expressions
- **Rotary EmotionKnob:** Accessible 10-expression dial (`role="slider"`, drag, click, and arrow keys) synced bidirectionally with the robot's live OLED canvas (`Neutral`, `Happy`, `Excited`, `Curious`, `Confused`, `Shy`, `Suspicious`, `Annoyed`, `Angry`, `Sleepy`).
- **World-Anchored Speech & 5-Poke Sequence:** A projected 3D head anchor keeps speech bubbles locked above head tilt and idle bounce. Five consecutive pokes escalate dialog (`Heyyy!`, `You again?`, `Bro, seriously?`, `I'm warning you...`) into a timed red `STOP IT BROOO!` warning sequence, while inactivity gently transitions into `Sleepy`.

<p align="center">
  <img src="docs/media/companion-robot.png" alt="Companion Robot stage with EmotionKnob and world-anchored speech bubble" width="880" />
</p>

---

### 4. Interactive Labs, Navigation & Closing Sections
- **Command Palette (`Ctrl+K` / `Cmd+K`):** Instant search across sections, projects, skills, credentials, **Director Tour** guided exhibition, **Photo Mode** PNG capture, graphics presets (`Auto`, `Medium`, `High`, `Ultra`, `Low`), and opt-in Web Audio tactile cues (`StudioAudio`).
- **2D Neural Playground (`neuralPlayground.ts`):** Lazy-loaded client-side binary MLP classifier training live on `XOR Quadrants`, `Two Clusters`, `Concentric Rings`, or custom points with real-time decision boundaries and loss curves.
- **After Hours Lounge:** User-initiated shuffled YouTube Music embed (`PlaylistPlayer`) paired with animated headphone-wearing cats on a vinyl turntable (`CatVibeCanvas`) and a hidden 7-click Easter egg.
- **The Achievement Vault (`Beyond the code.`):** Six custom 3D trophies and plaques (`AchievementVaultScene` / `public/models/achievements/`) on drag-to-orbit inspection pedestals paired with **strict click-to-load** certificate viewing (`CertificateViewer`, lazy-loaded only on click with zoom, pan, fullscreen, `Escape` close, and focus/scroll restoration; redacted display copies used where team identifiers appear).
- **The Final Transmission (`#contact`):** Interactive 3D desktop communication station (`FinalTransmissionScene` / `transmission_terminal.glb`) with mode switches (`Hire Me`, `Collaborate`, `Say Hello`), tactile Morse key, live screen telemetry, one-click email copy, vCard download, résumé modal, social tiles, and torch-reactive architectural canvas (`VoxelContactBg`).

<p align="center">
  <img src="docs/media/credentials-gallery.png" alt="Credentials and Achievements click-to-load archive" width="49%" />
  <img src="docs/media/contact-cta.png" alt="Midnight Studio contact section and footer controls" width="49%" />
</p>

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend & Motion** | TypeScript `5.7`, Three.js `0.174` (`GLTFLoader`, `PMREMGenerator`, `InstancedMesh`, custom GLSL dissolve/clipping shaders), GSAP `3.15`, Canvas 2D |
| **3D & Tooling** | Blender Python GLB asset generators (`scripts/*.py`), Vite `6`, client-side MLP + synthetic GPS anti-cheat scorer (`src/ml/`) |
| **Verification** | Playwright `1.66` (`accessibility`, `contact`, `credentials`, `cursor`, `intro`, `music`, `navigation`, `performance`, `responsive`, `robot`, `territory-runner`, `ulpin`, `unreal-edition`, `v2-features`, `work-exhibition`) |
| **Hosting & SEO** | Vercel (`vercel.json` CSP/caching headers, `/certificates/*` `noindex`, static `/projects/*` rewrites), prerendered semantic snapshot (`scripts/prerender-seo.mjs`), `robots.txt` & `sitemap.xml` |

---

## Local Development

### Prerequisites
- Node.js `20+` and npm
- Blender `5.x` *(optional — only needed to regenerate `.glb` assets from `scripts/`)*

### Commands

```bash
# 1. Clone the repository
git clone https://github.com/Ayush-00-hui/Portfolio.git
cd Portfolio

# 2. Install dependencies
npm ci

# 3. Start development server (http://localhost:5173)
npm run dev

# 4. Type-check, bundle, and prerender SEO markup into dist/
npm run build

# 5. Preview the production build (http://localhost:4173)
npm run preview
```

### End-to-End Verification

```bash
# Install Chromium once if running Playwright for the first time
npx playwright install chromium

# Run E2E suite against the built production preview
PW_PREVIEW=1 npx playwright test    # PowerShell: $env:PW_PREVIEW='1'; npx playwright test
```

---

## Deployment Workflow (GitHub -> Vercel)

Pushes to `main` automatically deploy to **https://www.ayusharya.online** via Vercel:

1. Build step executes `npm run build` (`tsc && vite build && node scripts/prerender-seo.mjs`) into `dist/`.
2. `vite.config.ts` bundles multi-entry outputs for `/` alongside standalone case studies (`/projects/territory-runner`, `/projects/3d-ulpin`) and isolated lazy chunks (`three`, `antiCheatLab`, `neuralPlayground`, `CertificateViewer`, `CommandPalette`, and individual 3D stages).
3. `vercel.json` enforces strict CSP and security headers, immutable caching for hashed `/assets/*`, `X-Robots-Tag: noindex, nofollow, noimageindex` on `/certificates/*`, and clean rewrites for static case-study routes.

---

## Project Structure

```text
├── index.html                  # Primary portfolio shell, semantic sections & Open Graph metadata
├── projects/                   # Standalone SEO case-study pages (territory-runner, 3d-ulpin)
├── vite.config.ts              # Multi-entry Vite build & manual chunk config
├── vercel.json                 # CSP, security/caching headers, certificate noindex & rewrites
├── public/
|   ├── assets/                 # App snapshots & vault/terminal UI textures (.webp)
│   ├── certificates/           # Public click-to-load credentials (.webp, lazy on interaction)
│   ├── cursors/                # Crisp 32x32 45-deg Minecraft torch cursor frames (.png)
│   ├── models/                 # Optimized Blender GLB scenes, props, terminal & achievement trophies
│   └── favicon.svg / og-image.png / robots.txt / sitemap.xml
├── scripts/                    # Blender Python GLB pipelines, ML training & prerender-seo.mjs
├── src/
│   ├── audio/                  # StudioAudio (opt-in Web Audio API feedback, default OFF)
│   ├── core/                   # Intro, WorkExhibition, Navigation, Director, Discovery & Lifecycle
│   ├── data/                   # Typed portfolio profile, credentials & music metadata
│   ├── ml/                     # antiCheatLab (synthetic scorer) & interactive neuralPlayground
│   ├── services/               # YouTube Music player wrapper (user-initiated, auto-shuffled)
│   ├── styles/                 # Midnight Studio design tokens & responsive layouts
│   ├── ui/                     # ObsidianSpatialField, CommandPalette, EmotionKnob, CertificateViewer,
│   │                           # CatVibeCanvas, CursorParticles, RobotWarningOverlay, VoxelContactBg
│   └── webgl/                  # SharedRenderer, ViewportRegistry, SceneManager, CameraFraming, BuildersDeskScene,
│                               # AchievementVaultScene, FinalTransmissionScene & project stage scenes
└── tests/                      # Playwright E2E specs (desktop, mobile, accessibility, performance)
```

---

<p align="center">
  Built by <strong>Ayush Arya</strong> · <a href="https://www.ayusharya.online">www.ayusharya.online</a> · <a href="https://github.com/Ayush-00-hui">GitHub</a> · <a href="https://linkedin.com/in/ayush-arya-0b7b89331">LinkedIn</a> · <a href="mailto:ayusharya.25a@gmail.com">Email</a>
</p>
