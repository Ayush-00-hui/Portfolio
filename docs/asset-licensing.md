# Asset Licensing & Originality Reference

All custom 3D geometry, procedural shaders, 2D canvas systems, and UI artwork in this portfolio are original procedural creations built specifically for Ayush Arya's portfolio unless noted below.

## Original Blender & Procedural 3D Assets (`public/models/`)
- `builders_desk.glb` (`scripts/generate_desk.py`, `scripts/generate_desk_textures.py`) — Original procedural studio desk, ultrawide monitor, 60% mechanical keyboard, ergonomic mouse, studio headphones, lamp, coffee mug, notebook, and SFF tower. Uses procedural PBR textures packed by Blender 5.3.
- `companion_robot.glb` (`scripts/generate_robot.py`) — Original bevel-modeled ceramic companion robot concept housing and illustrative internal conceptual engineering parts (`Internal_ControllerPCB`, `Internal_DisplayModule`, `Internal_AcousticDriver`, `Internal_BatteryPack`, `Internal_MotorL/R`).
- `creeper.glb` (`scripts/generate_creeper.py`) — Stylized voxel character silhouette inspired by classic voxel aesthetics with original procedural UV pixel textures.
- `ulpin_building.glb` (`scripts/generate_ulpin.py`) — Original procedural volumetric multi-storey cadastral building twin with architectural concrete, glazing, balconies, rooftop solar array, and subsurface conduits.
- `territory_park.glb` (`scripts/generate_park_env.py`), `human_runner.glb` (`scripts/generate_runner.py`), `smartphone.glb` (`scripts/generate_glb_assets.py`) — Original procedural park track environment, rigged runner character, and mobile preview hardware.

## Original Canvas, Audio & Shader Systems (`src/`)
- **Obsidian Spatial Field** (`src/ui/ObsidianSpatialField.ts`) & **Minecraft Torch Cursor** (`scripts/generate_cursors.py`, `public/cursors/`) — Original crisp 32×32 PNG pixel artwork oriented at 45° with pure-Canvas/CSS rendering.
- **Midnight Radio Lounge** (`src/ui/CatVibeCanvas.ts`) & **Playlist Embed** (`src/services/PlaylistPlayer.ts`) — Original HTML5 Canvas cat illustrations, turntable staging, and procedural Doge animation; music streams strictly via the official Google/YouTube IFrame Player API (`PLUEgsaImtsUk`) on explicit user interaction without audio extraction or bypassing embed controls.
- **Procedural Studio Audio** (`src/audio/StudioAudio.ts`) — Pure Web Audio API real-time oscillator synthesis (default OFF, zero bundled third-party audio samples).

## Certificates & Project Captures
- Redacted public certificate display assets live in `public/certificates/` and load strictly on click (`src/ui/CertificateViewer.ts`); team member names and unredacted private originals remain excluded from source control.
- Application preview images in `public/assets/territory/` and `public/assets/ulpin/` showcase Ayush Arya's own projects.
