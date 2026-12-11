# Swarm Review — Baseline Audit

See also [swarm-audit.md](../../swarm-audit.md) for the full technical breakdown.

## Summary of Findings
- **Rendering isolation**: Currently a single fullscreen `#nexus-canvas` renders a single `THREE.Scene` with Z-stacked groups and `group.visible` toggling. Sections do not own bounded WebGL viewports, causing layout overlap and abrupt transitions.
- **Lifecycle & Navigation**: `IntersectionObserver` (`threshold: 0.45`) in `src/main.ts` is non-deterministic across viewport sizes and fast scroll. Closing the `3d-ulpin` case study modal resets the hash to `#territory`. Plain View hides `#nexus-canvas` visually without pausing WebGL rendering.
- **Specialist Modules**:
  - `MinecraftSteveHero.ts` is active in `NexusEngine.ts`; `TerritoryArena.ts`, `TerritoryShowcase.ts`, and `UlpinWorld.ts` are unused.
  - `TerritoryRunnerScene.ts`, `UlpinArchitecturalModel.ts`, `CompanionRobot.ts`, `musicConfig.ts`, and `CatVibeCanvas.ts` are being upgraded by their respective specialists to conform to `SectionViewportScene` and dedicated DOM slots.
