# Release v2 Playwright Verification Results

## Execution Matrix
- **Tooling**: `@playwright/test` `1.66.0` + Chromium (`--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`)
- **Total Suites**: 10 spec files (`23` tests)
- **Production Build (`npm run build`)**: `tsc && vite build` passed in `1.08 s` (`dist/index.html` 19.89 kB, CSS 26.75 kB / 6.22 kB gzip, app JS 267.48 kB / 77.16 kB gzip, `three` chunk 571.29 kB / 145.94 kB gzip)

| Cycle | Target | Result | Duration | Notes |
|---|---|---|---|---|
| **Review Cycle A** | `vite preview` (`127.0.0.1:4173`) | `17 / 23` passed, `6` failed | `4.0 m` | Caught & rejected 8 real defects (`A1`–`A4`, `P1`–`P3`, `C1`) |
| **Review Cycle B** | `vite preview` (`127.0.0.1:4173`) | **`23 / 23` passed** | `3.1 m` | Rebuilt `dist/`; verified all 8 fixes + 5 `.webm` recordings + visual review |
| **Review Cycle C** | `vite dev` (`127.0.0.1:5173`) | **`23 / 23` passed** | `3.1 m` | Dev/preview parity, 6 viewports, zero console/page errors |

## Suite Breakdown (Cycles B & C: 23 / 23 Passing)
| Spec File | Tests | Result | Verified Scope |
|---|---|---|---|
| `tests/accessibility.spec.ts` | 2 | PASS | `lang`, single `h1`, image `alt`, visible button names, hidden chapter controls `disabled` + `tabindex="-1"`, `EmotionKnob` `role="slider"` ARIA, keyboard Tab, `prefers-reduced-motion` stacked exhibition |
| `tests/intro.spec.ts` | 4 | PASS | Fullscreen `THE UNEXPECTED ENCOUNTER` opening without early `.hero-content` bleed, Split Hero reveal (`AYUSH ARYA.`, `#hero-artwork-viewport` transparent over `#nexus-canvas`, `SCROLL TO DISCOVER`, `SELECTED WORK // 01..03`), zero audio autoplay, zero replay on nav, `Skip`, `prefers-reduced-motion`, direct `#ulpin` hash |
| `tests/music.spec.ts` | 2 | PASS | Playlist `PLUEgsaImtsUk`, zero autoplay, mocked YT `PLAYING`/`PAUSED`/`ERROR` driving cats/notes/`#yt-player-panel`/`#retry-music-btn`, plus live unmocked YouTube Music embed test (`music-unmocked.png`) |
| `tests/navigation.spec.ts` | 2 | PASS | `.main-nav` active state, `/#ulpin` reload persistence, `/#robot` direct load, browser Back/Forward, Case Study modal restoring `#ulpin` and `#territory` cleanly |
| `tests/performance.spec.ts` | 1 | PASS | Navigation & SwiftShader frame timings across Hero, Territory, ULPIN, Robot + `Plain View` WebGL pause + GLB sizes (`docs/swarm-review/release-v2/perf-metrics.json`) |
| `tests/responsive.spec.ts` | 6 | PASS | `0` horizontal overflow & `0` right-edge header/`Plain View` clipping across `1920x1080`, `1440x900`, `1366x768`, `768x1024`, `390x844`, `360x800` + stacked `#*-mobile-viewport` visibility (`<=900px`) |
| `tests/robot.spec.ts` | 2 | PASS | `UPCOMING PROJECT — IN PROGRESS`, red `#dc2626` `Poke Me` placement above knob, 10 expressions synced via keyboard/detent/drag, 5-poke `STOP IT BROOO!` fullscreen red warning + active cooldown + reset to `Neutral`, 11s inactivity -> `Sleepy` |
| `tests/territory-runner.spec.ts` | 1 | PASS | `READY TO RUN` (`0 m²`), 4 app screenshot assets (`200 OK`), 4 camera views (`Overview`, `Follow Runner`, `GPS Map`, `Mobile App`), `Start Run` -> `COMPLETE` (`10,778 m² · 371 m`), `Draw Route`, `Reset` -> `READY` |
| `tests/ulpin.spec.ts` | 1 | PASS | Explode `1.0` framing, Floor 1 isolation, `2D Parcel`, `Underground`, `Rotate`, and `Reset` synchronizing DOM UI & 3D state |
| `tests/work-exhibition.spec.ts` | 2 | PASS | Zero `TransitionOverlay` canvas, zero occluded titles/controls across 14 intermediate scroll offsets (`Territory -> ULPIN -> Robot`) + 4 reverse scroll offsets + fast scroll + tab nav + transparent mobile chapter backgrounds (`390x844`) |

## Measured SwiftShader Performance & GLB Sizes (`perf-metrics.json`)
| Metric | `vite preview` | `vite dev` |
|---|---|---|
| `domContentLoadedMs` / `loadEventMs` | `273 ms` / `1064 ms` | `267 ms` / `966 ms` |
| Hero (`HeroArtwork`) | `37.2 fps` (`26.88 ms` avg, 34 frames) | `37.8 fps` (`26.48 ms` avg, 34 frames) |
| Territory (`TerritoryRunnerScene`) | `15.2 fps` (`65.63 ms` avg, 14 frames) | `18.0 fps` (`55.63 ms` avg, 17 frames) |
| ULPIN (`UlpinArchitecturalModel`) | `10.4 fps` (`96.33 ms` avg, 10 frames) | `10.9 fps` (`91.36 ms` avg, 10 frames) |
| Robot (`CompanionRobot`) | `16.9 fps` (`59.13 ms` avg, 16 frames) | `16.1 fps` (`62.06 ms` avg, 15 frames) |

- **3D Model Sizes (`public/models/`)**: `creeper.glb` (`37,144` B), `smartphone.glb` (`32,184` B), `companion_robot.glb` (`83,580` B), `ulpin_building.glb` (`208,764` B), `human_runner.glb` (`240,176` B), `territory_park.glb` (`364,336` B).

## Recordings (`docs/swarm-review/release-v2/recordings/`)
- `walkthrough-complete.webm` (`9,645,866` B)
- `intro-cinematic.webm` (`7,325,699` B)
- `transitions-forward-reverse.webm` (`7,307,289` B)
- `territory-runner.webm` (`5,622,627` B)
- `robot-5-poke.webm` (`2,267,097` B)
