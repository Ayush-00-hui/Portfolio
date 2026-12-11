# QA Playwright Test Results (SWARM FINAL POLISH)

## Summary
- **Tooling**: `@playwright/test` `1.66.0` + Chromium `v1259` (`playwright.config.ts`)
- **Total Suites**: 10 spec files (`23` tests)
- **Final Polish Verification Passes**: 3 passes completed
  - **Pass 1**: `npm run build` (`984 ms`), 22 passed, 1 failed (`robot.spec.ts` `RobotWarningOverlay` mounts hidden `[role="alert"]` in DOM -> updated assertion from `toHaveCount(0)` to `toBeHidden()`).
  - **Pass 2**: `npm run build` (`1.01 s`), **23 / 23 passed** (`2.1 m`).
  - **Pass 3 (Final)**: `npm run build` (`1.02 s`), **23 / 23 passed** (`2.0 m`).

## Suite Breakdown (Final Pass 3)
| Spec File | Tests | Result | Key Coverage |
|---|---|---|---|
| `tests/accessibility.spec.ts` | 2 | PASS | `lang`, `h1`, image `alt`, button accessible names, `EmotionKnob` `role="slider"` ARIA, keyboard focus, `reducedMotion` |
| `tests/intro.spec.ts` | 4 | PASS | Fullscreen Creeper `"OH NO."` intro (`0-3.5s`, `uh oh.`), clean editorial hero without `#hero-viewport` or `#poke-creeper-btn`, `SCROLL TO EXPLORE`, zero audio autoplay, Skip Intro, `reducedMotion`, direct `#ulpin` hash |
| `tests/music.spec.ts` | 2 | PASS | Exact playlist `PLUEgsaImtsUk`, no autoplay, mocked YT `PLAYING`/`PAUSED`/`ERROR` driving cats/notes/`#yt-player-panel`/`#retry-music-btn`, plus live embed check |
| `tests/navigation.spec.ts` | 2 | PASS | `.main-nav` active section, hash reload, browser back/forward, `#case-study=3d-ulpin` restores `#ulpin`, `#case-study=territory-runner` restores `#territory` |
| `tests/performance.spec.ts` | 1 | PASS | Navigation timing, frame timing on `#hero` & `#territory`, Plain View WebGL pause, model asset sizes |
| `tests/responsive.spec.ts` | 7 | PASS | Zero horizontal overflow across `1920x1080`, `1536x864`, `1440x900`, `1366x768`, `768x1024`, `390x844`, `360x800` |
| `tests/robot.spec.ts` | 2 | PASS | Red `Poke Me` (`rgb(220, 38, 38)`) on right side, rotary `EmotionKnob` keyboard/detent/drag, all 10 expressions synced, 5-poke escalation (`Heyyy!` -> `You again?` -> `Bro, seriously?` -> `I'm warning you...` -> `STOP IT BROOO!` fullscreen red warning + auto-reset), and inactivity -> `Sleepy` |
| `tests/scene-isolation.spec.ts` | 1 | PASS | Bounded viewports (`#territory-viewport`, `#ulpin-viewport`, `#robot-viewport`), `TransitionOverlay` `pointer-events: none`, zero overlap/stale controls across reversible scroll |
| `tests/territory-runner.spec.ts` | 1 | PASS | `READY` (`0 m²`) initial state, 4 real app screenshots (`200 OK`), view cycling, `Start Run` -> `COMPLETE` (`10,778 m²`), `Reset` -> `READY` |
| `tests/ulpin.spec.ts` | 1 | PASS | Max explode framing, Floor 1 selection, `2D Parcel`, `Underground`, `Rotate`, and `Reset` synchronizing DOM UI & 3D state |

## Performance & Asset Metrics (Final Pass 3)
- **Production Build (`npm run build`)**: `1.02 s` (`dist/index.html` 14.27 kB, CSS 13.53 kB, app JS 184.24 kB, `three` chunk 570.63 kB / 145.91 kB gzip)
- **Page Load (`#hero`)**: `domContentLoadedMs`: `249 ms`, `loadEventMs`: `807 ms`
- **Frame Timing (SwiftShader software WebGL)**:
  - `#hero` (post-blast clean editorial): `60.6 fps` (`16.51 ms` avg frame, `16.8 ms` max)
  - `#territory`: `32.1 fps` (`31.14 ms` avg frame, `33.4 ms` max)
- **3D Model Sizes (`public/models/`)**:
  - `creeper.glb`: `14,664` bytes
  - `smartphone.glb`: `32,184` bytes
  - `companion_robot.glb`: `83,580` bytes
  - `human_runner.glb`: `184,996` bytes
  - `ulpin_building.glb`: `409,188` bytes

## Artifacts
- Screenshots: `docs/swarm-review/after/` (`intro-complete-hero.png`, `territory-ready.png`, `territory-running.png`, `territory-complete.png`, `ulpin-exploded.png`, `ulpin-reset.png`, `robot-stop-it-brooo-warning.png`, `music-playing-cats.png`, `responsive-robot-1440x900.png`, `responsive-robot-390x844.png`)
- Recordings: `docs/swarm-review/recordings/` (`intro-hero.webm`, `project-transitions.webm`, `robot-warning.webm`, `territory-runner.webm`, `ulpin.webm`)
