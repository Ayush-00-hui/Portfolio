# Portfolio Rendering & Lifecycle Architecture

## 1. Section-Owned Rendering Viewports (`src/webgl/core/`)
Instead of a single fullscreen `THREE.Scene` with Z-stacked groups and `group.visible` toggling, the portfolio uses a single shared `THREE.WebGLRenderer` (`SharedRenderer`) that renders independent `SectionViewportScene` instances into section-owned DOM containers:

- **`types.ts`**: Defines `StageId`, `ViewportRect`, `ViewportContext`, and `SectionViewportScene`.
- **`ViewportRegistry.ts`**: Tracks DOM containers (`#hero-viewport`, `#territory-viewport`, `#ulpin-viewport`, `#robot-viewport`, `#sandbox-viewport`), observes size changes via `ResizeObserver`, and computes visibility + clipped bounding rects.
- **`SceneManager.ts`**: Registers `SectionViewportScene` instances, propagates `ViewportContext`, and manages active stage transitions (`setActive`).
- **`SharedRenderer.ts`**: Runs a single `requestAnimationFrame` loop. On each frame:
  - Skips any scene whose DOM viewport is offscreen (`!rect.visible`) unless `isFullscreenActive()` returns `true` (used briefly by the Hero intro blast).
  - Applies `renderer.setScissorTest(true)`, `renderer.setViewport(...)`, and `renderer.setScissor(...)` clipped to the container's live `DOMRect`.
  - Updates camera aspect ratios when containers resize or DPR changes.
  - Pauses completely and clears the canvas when `Plain View` (`body.plain-view`) is enabled or `document.hidden` is true.
- **`CameraFraming.ts`**: Provides `fitCameraToBounds(camera, targetObject, aspect, options)` for aspect-aware bounding-box camera framing.
- **`ResourceTracker.ts`**: Tracks geometries, materials, and textures for deterministic disposal.

## 2. Deterministic Section Lifecycle & Navigation (`src/core/`)
- **`SectionLifecycle.ts`**: Computes the active section deterministically on `scroll` and `resize` (throttled via `requestAnimationFrame`) using a viewport anchor line (`headerH + (vh - headerH) * 0.35`) with top/bottom edge clamps, eliminating `IntersectionObserver` `threshold: 0.45` races.
- **`NavigationController.ts`**:
  - Supports direct hash links, reload-at-hash, and `hashchange`/`popstate` browser history.
  - Fixes case study modal hash restoration so closing `#case-study=3d-ulpin` restores `#ulpin` (or the prior section hash) instead of `#territory`.
  - Coordinates `Plain View` toggling with `SharedRenderer.setPlainView(...)` and layout-reflow lifecycle recomputation.
