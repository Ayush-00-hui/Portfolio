# Asset Attribution & Procedural Provenance (Release v2)

All 3D models (`public/models/*.glb`) and textures in this portfolio are **100% originally generated procedurally via Blender 5.3 Python scripts** inside this repository. Zero third-party stock meshes, external textures, or proprietary game rips are used.

## 1. 3D Models (`public/models/`)

| Asset File | Size | Generator Script | Provenance & License | Key Structure & Notes |
| --- | --- | --- | --- | --- |
| `creeper.glb` | 37,144 B (36.3 KB) | `scripts/generate_creeper.py` | Original procedural voxel mesh & 32x32 pixel-art PNG textures generated in Blender 5.3 (Minecraft-inspired tribute, non-proprietary) | Pivots: `CreeperRoot`, `BodyPivot`, `TorsoPivot`, `HeadPivot`, `LegFLPivot`, `LegFRPivot`, `LegBLPivot`, `LegBRPivot`. Materials: `CreeperSkinMat`, `CreeperFaceMat`, `CreeperFootMat`. Features 1:1 square UV voxel pixels, 3D recessed eye/mouth sockets, and 4mm edge chamfers. |
| `territory_park.glb` | 364,336 B (355.8 KB) | `scripts/generate_park_env.py` | Original procedural architectural maquette & 128x128 feathered alpha gradient generated in Blender 5.3 | Groups under `TerritoryParkRoot`: `ParkGround`, `PerimeterSkirt`, `StreetGrid`, `RunningTrack`, `PlazaCenterpiece`, `BuildingsGroup`, `FoliageGroup`, `FurnitureGroup`. Aligns 1:1 with `DEFAULT_PARK_LOOP_WAYPOINTS` and `RIVAL_TERRITORY_COORDS` in `TerritorySimulation.ts`. |
| `human_runner.glb` | 240,176 B (234.5 KB) | `scripts/generate_runner.py` | Original sculpted skinned athlete & FK-verified gait animation clips generated in Blender 5.3 | Armature `RunnerRig` + 4 vertex-weighted meshes (`AthleteApparel`, `AthleteBody`, `AthleteHead`, `AthleteShoes`). 6 baked NLA clips: `Idle`, `Start`, `Run`, `Turn`, `Stop`, `Celebrate`. |
| `ulpin_building.glb` | 208,764 B (203.9 KB) | `scripts/generate_ulpin.py` | Original procedural multi-storey architectural twin generated in Blender 5.3 | Groups: `Floor_0`..`Floor_3` (`FloorStructure_{f}` + `FloorGlass_{f}`) and `RoofGroup` (`RoofStructure` + `RoofGlass`). Matte PBR (`ArchConcrete`, `CoreConcrete`, `ColumnSteel`, `MullionSteel`, `TimberAccent`, `SolarPanelMat`, `ArchGlass`). |
| `companion_robot.glb` | 83,580 B (81.6 KB) | `scripts/generate_glb_assets.py` | Original procedural ceramic companion robot generated in Blender | Matte ceramic body, dark visor surface, brushed base/wheels, amber ear accents. |
| `smartphone.glb` | 32,184 B (31.4 KB) | `scripts/generate_glb_assets.py` (baseline) | Original procedural smartphone mockup | Contains `PhoneScreenMesh` mapped with real Territory Runner app screenshots. |

## 2. Project Screenshots (`public/assets/`)

- `public/assets/territory/home_screen.png`, `live_run.png`, `logo.png`, `map_screen.png`, `tools_sheet.png`: Genuine screenshots & branding from Ayush Arya's [Territory Runner](https://github.com/Ayush-00-hui/Territory-Runner-Game) project.
- `public/assets/ulpin/snapshot.png`: Genuine architectural preview from Ayush Arya's 3D ULPIN project.

## 3. Blender Studio Preview Renders (`docs/swarm-review/release-v2/assets/`)

Rendered directly from exported GLBs via Blender 5.3 (`BLENDER_EEVEE`) and visually inspected:
- `creeper_preview.png`
- `human_runner_rest.png`, `human_runner_run.png`, `human_runner_celebrate.png`
- `territory_park_overview.png`, `territory_park_detail.png`
- `ulpin_building_preview.png`
