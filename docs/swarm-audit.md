# Portfolio Swarm Audit — Baseline Architecture & Defects

## 1. Build & Asset Baseline
- `npm run build` (`tsc && vite build`) passes in 1.10s at baseline, producing:
  - `dist/index.html` (14.26 kB)
  - `dist/assets/index-*.css` (11.16 kB)
  - `dist/assets/index-*.js` (96.80 kB)
  - `dist/assets/three-*.js` (567.65 kB — exceeds 500 kB chunk warning)
- `public/models/` contains `companion_robot.glb`, `human_runner.glb`, `smartphone.glb`, `steve_builder.glb`, `ulpin_building.glb`.
- `public/assets/territory/` contains `home_screen.png`, `live_run.png`, `logo.png`, `map_screen.png`, `tools_sheet.png`.
- `public/assets/ulpin/` contains `snapshot.png`.

## 2. Critical Architectural Defects Identified
1. **Fullscreen Single-Scene Canvas Overlap (`NexusEngine.ts`, `main.css`)**:
   - `#nexus-canvas` is `position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 0;`.
   - `NexusEngine` places all 5 scenes (`steveHero`, `territory`, `ulpin`, `robot`, `sandbox`) into a single `THREE.Scene` at different Z offsets (`0`, `-40`, `-72`, `-104`, `-140`) and toggles `group.visible` for one `activeStage` at a time.
   - Because there are no section-owned DOM viewport containers, 3D models float behind/over section headings, copy, and controls, and cannot be rendered simultaneously inside bounded regions during scroll.
2. **Unreliable `IntersectionObserver` Section Detection (`src/main.ts:211-224`)**:
   - Uses `IntersectionObserver` with `{ threshold: 0.45 }`. On tall sections (especially mobile) or fast/reverse scrolling, no section or the wrong section can cross 0.45, leaving `activeStage` stale or racing.
3. **Case Study Modal Restore Hash Bug (`src/main.ts:113-116`)**:
   - `closeModal()` unconditionally executes `history.replaceState(null, '', '#territory')` whenever `window.location.hash.startsWith('#case-study=')`, so closing the `#case-study=3d-ulpin` modal incorrectly rewrites the URL hash to `#territory` instead of restoring `#ulpin`.
4. **Plain View & Navigation Gaps (`src/styles/main.css`, `src/main.ts`)**:
   - `body.plain-view #nexus-canvas { display: none; }` hides the canvas via CSS, but `NexusEngine`'s `requestAnimationFrame` loop continues running and calling `renderer.render(...)` every frame.
   - Fixed `.top-bar` header lacks `scroll-margin-top` on target sections for hash navigation.
5. **Obsolete / Unused Scene Files (`src/webgl/scenes/`)**:
   - `MinecraftSteveHero.ts` (to be replaced by `CreeperHero.ts` + `IntroController.ts`)
   - `TerritoryArena.ts` (unused)
   - `TerritoryShowcase.ts` (unused)
   - `UlpinWorld.ts` (unused)

## 3. Baseline Screenshots
Captured at `1440x900` and `390x844` in `docs/swarm-review/before/`:
- `01-hero.png`
- `02-territory.png`
- `03-ulpin.png`
- `04-robot.png`
- `05-after-hours.png`
- `06-mobile-hero.png`
