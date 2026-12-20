import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  StageId,
  TerritoryExhibitionScene,
  ViewportContext,
  WorkChapterId,
} from '../core/types';
import { ResourceTracker } from '../core/ResourceTracker';
import {
  DEFAULT_PARK_LOOP_WAYPOINTS,
  RIVAL_TERRITORY_COORDS,
  TerritorySimulation,
  type PolygonValidationResult,
  type TerritoryPhoneScreen,
  type TerritorySimulationState,
  type TerritoryStorySnapshot,
} from './TerritorySimulation';

export type TerritoryViewMode = 'overview' | 'runner' | 'topdown' | 'phone';

export interface TerritoryDemoInfo {
  stageLabel: string;
  areaSqM: number;
  runnerPos: THREE.Vector3;
  phase: TerritorySimulationState['phase'];
  distanceMeters: number;
  distanceToStartMeters: number;
  snapToCloseActive: boolean;
  errorMessage: string | null;
}

type RunnerClipName = 'Idle' | 'Start' | 'Run' | 'Turn' | 'Stop' | 'Celebrate';

interface TrackedMaterialEntry {
  mat: THREE.Material;
  baseOpacity: number;
  baseTransparent: boolean;
  baseDepthWrite: boolean;
  baseColor: THREE.Color | null;
  baseEmissiveIntensity: number;
}

const RUNNER_SCALE = 0.54;
const TRACK_SURFACE_Y = 0.017;
const STRIDE_LENGTH_UNIT_SCALE = 2.15;
const MORPH_SAMPLES = 40;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function computePolygonCentroid(coords: readonly [number, number][]): [number, number] {
  if (coords.length === 0) return [1.68, 1.68];
  let sx = 0;
  let sz = 0;
  for (const [x, z] of coords) {
    sx += x;
    sz += z;
  }
  return [sx / coords.length, sz / coords.length];
}

function resampleClosedPolygon(
  coords: readonly [number, number][],
  sampleCount: number
): [number, number][] {
  const n = coords.length;
  if (n < 3) {
    return Array.from({ length: sampleCount }, () => [0, 0]);
  }
  const cum: number[] = [0];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = coords[i];
    const b = coords[(i + 1) % n];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(total);
  }
  if (total < 1e-5) {
    return Array.from({ length: sampleCount }, () => [coords[0][0], coords[0][1]]);
  }

  const out: [number, number][] = [];
  let seg = 0;
  for (let k = 0; k < sampleCount; k++) {
    const target = (k / sampleCount) * total;
    while (seg < n - 1 && cum[seg + 1] < target) seg++;
    const d0 = cum[seg];
    const d1 = cum[seg + 1];
    const span = Math.max(1e-6, d1 - d0);
    const t = (target - d0) / span;
    const p0 = coords[seg];
    const p1 = coords[(seg + 1) % n];
    out.push([lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t)]);
  }
  return out;
}

function buildRotatedParcelTarget(
  center: [number, number],
  sampleCount: number,
  referenceLoop: readonly [number, number][]
): { points: [number, number][]; corners: [number, number][] } {
  // Matches UlpinArchitecturalModel's 5.4 x 4.2 cadastral footprint rotated by yaw = 0.45
  const hw = 2.7 * 0.78;
  const hd = 2.1 * 0.78;
  const yaw = 0.45;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const rawCorners: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  const corners: [number, number][] = rawCorners.map(([x, z]) => [
    center[0] + x * cosY + z * sinY,
    center[1] - x * sinY + z * cosY,
  ]);

  let samples = resampleClosedPolygon(corners, sampleCount);

  // Align starting index + winding order to minimize vertex twist during morph
  const testCandidate = (arr: [number, number][]): { bestShift: number; cost: number } => {
    let bestShift = 0;
    let bestCost = Infinity;
    for (let shift = 0; shift < sampleCount; shift++) {
      let cost = 0;
      for (let i = 0; i < sampleCount; i++) {
        const a = referenceLoop[i];
        const b = arr[(i + shift) % sampleCount];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        cost += dx * dx + dz * dz;
      }
      if (cost < bestCost) {
        bestCost = cost;
        bestShift = shift;
      }
    }
    return { bestShift, cost: bestCost };
  };

  const fwd = testCandidate(samples);
  const revSamples = [...samples].reverse();
  const rev = testCandidate(revSamples);
  const chosen = rev.cost < fwd.cost ? revSamples : samples;
  const shift = rev.cost < fwd.cost ? rev.bestShift : fwd.bestShift;
  samples = chosen.map((_, i) => chosen[(i + shift) % sampleCount]);

  return { points: samples, corners };
}

export class TerritoryRunnerScene implements TerritoryExhibitionScene {
  public readonly id: StageId = 'territory';
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(42, 1.5, 0.1, 140);
  public readonly clearColor = 0x0b0d12;
  public readonly clearAlpha = 0;

  public readonly group = new THREE.Group();

  private readonly tracker = new ResourceTracker();
  private readonly sim = new TerritorySimulation();

  private isMobile = false;
  private isActive = false;
  private viewportAspect = 1.5;
  private pointerX = 0;
  private pointerY = 0;
  private manualIx = 0;
  private manualIz = 0;
  private rivalOverlapActive = false;

  // Upgraded Blender Park Environment Groups & Materials
  private parkRoot: THREE.Object3D | null = null;
  private parkPropsRootGroups: THREE.Object3D[] = [];
  private readonly parkPropMatEntries: TrackedMaterialEntry[] = [];
  private readonly parkTerrainMatEntries: TrackedMaterialEntry[] = [];
  private readonly skirtMatEntries: TrackedMaterialEntry[] = [];
  private readonly slateTargetColor = new THREE.Color(0x0d0f11);

  // Dark Slate Cadastral Plinth (surfaces during territory -> ulpin transition)
  private readonly plinthGroup = new THREE.Group();
  private plinthFillMat!: THREE.MeshStandardMaterial;
  private plinthGridMat!: THREE.LineBasicMaterial;
  private plinthRimMat!: THREE.LineBasicMaterial;

  // Runner & AnimationMixer
  private readonly runnerGroup = new THREE.Group();
  private readonly runnerModelHolder = new THREE.Group();
  private readonly runnerShadowMat: THREE.MeshBasicMaterial;
  private readonly runnerShadowMesh: THREE.Mesh;
  private readonly runnerMatEntries: TrackedMaterialEntry[] = [];
  private mixer: THREE.AnimationMixer | null = null;
  private readonly actions: Partial<Record<RunnerClipName, THREE.AnimationAction>> = {};
  private activeAction: THREE.AnimationAction | null = null;
  private activeClipName: RunnerClipName = 'Idle';
  private turnAction: THREE.AnimationAction | null = null;
  private runClipDuration = 1.0;
  private startSequencePending = false;
  private startTimeoutTimer = 0;
  private currentTurnBank = 0;

  // Smartphone mockup & screenshots
  private readonly phoneGroup = new THREE.Group();
  private readonly phoneMatEntries: TrackedMaterialEntry[] = [];
  private phoneHalfHeight = 1.45;
  private phoneCenterYOffset = 0;
  private screenMat: THREE.MeshBasicMaterial | null = null;
  private readonly texLoader = new THREE.TextureLoader();
  private readonly screenTextures: Partial<Record<TerritoryPhoneScreen, THREE.Texture>> = {};
  private currentPhoneScreen: TerritoryPhoneScreen = 'map';

  // Route & Territory Polygons
  private readonly routeLine: THREE.Line;
  private readonly routeMat: THREE.LineBasicMaterial;
  private readonly routePositions: Float32Array;
  private readonly maxTrailPts = 220;

  private rivalPolyMesh: THREE.Mesh | null = null;
  private rivalPolyMat: THREE.MeshStandardMaterial | null = null;
  private rivalBorderLoop: THREE.LineLoop | null = null;
  private rivalBorderMat: THREE.LineBasicMaterial | null = null;

  private playerPoly: THREE.Mesh | null = null;
  private playerPolyMat: THREE.MeshStandardMaterial | null = null;
  private playerBorder: THREE.LineLoop | null = null;
  private playerBorderMat: THREE.LineBasicMaterial | null = null;
  private polyAnim = 0;
  private activePolySignature = '';

  // Morphing Polygon & Parcel Corner Beacons (0..1 transition to ULPIN)
  private readonly morphGroup = new THREE.Group();
  private readonly morphFillGeo: THREE.BufferGeometry;
  private readonly morphFillPos: Float32Array;
  private readonly morphFillMat: THREE.MeshBasicMaterial;
  private readonly morphBorderGeo: THREE.BufferGeometry;
  private readonly morphBorderPos: Float32Array;
  private readonly morphBorderMat: THREE.LineBasicMaterial;
  private readonly morphCornerMeshes: THREE.Mesh[] = [];
  private readonly morphCornerMat: THREE.MeshBasicMaterial;
  private morphSourcePoints: [number, number][] = [];
  private morphTargetPoints: [number, number][] = [];
  private morphTargetCorners: [number, number][] = [];
  private morphCentroid: [number, number] = [1.68, 1.68];
  private morphSourceSignature = '';

  // Start / Snap-to-Close beacon
  private readonly beaconRing: THREE.Mesh;
  private readonly beaconMat: THREE.MeshBasicMaterial;
  private readonly beaconCore: THREE.Mesh;
  private readonly beaconCoreMat: THREE.MeshBasicMaterial;
  private parkLampLight!: THREE.PointLight;
  private beaconGlowLight!: THREE.PointLight;
  private spoofTestActive = false;

  // Dual Drivers: Manual vs Deterministic Scroll Story + ULPIN Transition
  private scrollStoryProgress = 0;
  private storyMotionTimer = 0;
  private storyActiveSpeed = 0;
  private storyTurnRate = 0;
  private storySnapActive = false;
  private transitionToUlpin = 0;
  private disposed = false;

  // Smooth Camera Rig
  private viewMode: TerritoryViewMode = 'overview';
  private viewSwitchBoostTimer = 0;
  private readonly camCurrentPos = new THREE.Vector3(3.4, 5.8, 10.2);
  private readonly camCurrentLook = new THREE.Vector3(0.9, 0.45, 0.5);
  private readonly camTargetPos = new THREE.Vector3(3.4, 5.8, 10.2);
  private readonly camTargetLook = new THREE.Vector3(0.9, 0.45, 0.5);
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpColor = new THREE.Color();
  private cameraInitialized = false;

  private lastPhase: TerritorySimulationState['phase'] = 'READY';

  constructor(isMobile = false) {
    this.isMobile = isMobile;
    this.scene.fog = new THREE.FogExp2(0x090a0c, 0.020);
    this.scene.add(this.group);

    this.setupLighting();

    // Load lightweight default map WebP texture first; lazy-load remaining phone screens on demand
    this.ensurePhoneTexture('map');

    // 1. Load Upgraded Blender Urban Park & Neighborhood GLB
    this.loadParkEnvironment();

    // 2. Build Dark Slate Cadastral Plinth (surfaces cleanly during Territory -> ULPIN)
    this.buildCadastralPlinth();

    // 3. Build Rival Territory Polygon in NW Courtyard
    this.buildRivalPolygon(RIVAL_TERRITORY_COORDS);

    // 4. Build Start / Snap-to-Close Beacon at loop origin
    const startPt = DEFAULT_PARK_LOOP_WAYPOINTS[0];
    const ringGeo = this.tracker.trackGeometry(new THREE.RingGeometry(0.18, 0.27, 32));
    ringGeo.rotateX(-Math.PI / 2);
    this.beaconMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.beaconRing = new THREE.Mesh(ringGeo, this.beaconMat);
    this.beaconRing.position.set(startPt[0], 0.024, startPt[1]);
    this.group.add(this.beaconRing);

    const coreGeo = this.tracker.trackGeometry(new THREE.CircleGeometry(0.10, 24));
    coreGeo.rotateX(-Math.PI / 2);
    this.beaconCoreMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({ color: 0xfafafa, transparent: true, opacity: 0.95 })
    );
    this.beaconCore = new THREE.Mesh(coreGeo, this.beaconCoreMat);
    this.beaconCore.position.set(startPt[0], 0.027, startPt[1]);
    this.group.add(this.beaconCore);

    // 5. Live GPS Route Trail (initially empty: drawRange 0)
    this.routePositions = new Float32Array(this.maxTrailPts * 3);
    const rGeo = this.tracker.trackGeometry(new THREE.BufferGeometry());
    rGeo.setAttribute('position', new THREE.BufferAttribute(this.routePositions, 3));
    rGeo.setDrawRange(0, 0);
    this.routeMat = this.tracker.trackMaterial(
      new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.95 })
    );
    this.routeLine = new THREE.Line(rGeo, this.routeMat);
    this.group.add(this.routeLine);

    // 6. Initialize Zero-Allocation 3D Polygon -> Parcel Morph Geometry
    this.morphFillPos = new Float32Array((MORPH_SAMPLES + 1) * 3);
    const indices: number[] = [];
    for (let i = 0; i < MORPH_SAMPLES; i++) {
      indices.push(0, i + 1, ((i + 1) % MORPH_SAMPLES) + 1);
    }
    this.morphFillGeo = this.tracker.trackGeometry(new THREE.BufferGeometry());
    this.morphFillGeo.setAttribute('position', new THREE.BufferAttribute(this.morphFillPos, 3));
    this.morphFillGeo.setIndex(indices);
    this.morphFillMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const morphFillMesh = new THREE.Mesh(this.morphFillGeo, this.morphFillMat);
    this.morphGroup.add(morphFillMesh);

    this.morphBorderPos = new Float32Array(MORPH_SAMPLES * 3);
    this.morphBorderGeo = this.tracker.trackGeometry(new THREE.BufferGeometry());
    this.morphBorderGeo.setAttribute('position', new THREE.BufferAttribute(this.morphBorderPos, 3));
    this.morphBorderMat = this.tracker.trackMaterial(
      new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.95 })
    );
    const morphBorderLine = new THREE.LineLoop(this.morphBorderGeo, this.morphBorderMat);
    this.morphGroup.add(morphBorderLine);

    const cornerGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.11, 0.045, 0.11));
    this.morphCornerMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({ color: 0xd98a3c, transparent: true, opacity: 0 })
    );
    for (let c = 0; c < 4; c++) {
      const m = new THREE.Mesh(cornerGeo, this.morphCornerMat);
      m.visible = false;
      this.morphCornerMeshes.push(m);
      this.morphGroup.add(m);
    }
    this.morphGroup.visible = false;
    this.group.add(this.morphGroup);
    this.rebuildMorphEndpoints(this.sim.getDefaultLoopPolygon());

    // 7. Rigged Athletic Human Runner (6 NLA animation clips) + Ground Contact Shadow
    const initState = this.sim.getState();
    this.runnerGroup.position.set(initState.runnerWorldPos[0], TRACK_SURFACE_Y, initState.runnerWorldPos[1]);
    this.runnerGroup.rotation.y = initState.runnerHeadingRad;

    const shadowGeo = this.tracker.trackGeometry(new THREE.CircleGeometry(0.24, 24));
    shadowGeo.rotateX(-Math.PI / 2);
    this.runnerShadowMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0x05070a,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    this.runnerShadowMesh = new THREE.Mesh(shadowGeo, this.runnerShadowMat);
    this.runnerShadowMesh.position.y = 0.003;
    this.runnerGroup.add(this.runnerShadowMesh);

    this.runnerModelHolder.scale.setScalar(RUNNER_SCALE);
    this.runnerGroup.add(this.runnerModelHolder);
    this.group.add(this.runnerGroup);

    const gltfLoader = new GLTFLoader();
    gltfLoader.load('./models/human_runner.glb', (gltf) => {
      if (this.disposed) return;
      gltf.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = false;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            this.recordMaterialEntry(mat, this.runnerMatEntries);
          }
        }
      });
      this.tracker.trackObject(gltf.scene);
      this.runnerModelHolder.add(gltf.scene);
      this.setupAnimations(gltf.scene, gltf.animations);
      this.applyTransitionVisuals();
    });

    // 8. Upright Smartphone Mockup displaying real app screenshots
    this.phoneGroup.position.set(isMobile ? 2.95 : 4.32, isMobile ? 1.60 : 1.72, 1.45);
    this.phoneGroup.scale.setScalar(isMobile ? 1.62 : 1.8);
    this.group.add(this.phoneGroup);

    gltfLoader.load('./models/smartphone.glb', (gltf) => {
      if (this.disposed) return;
      // smartphone.glb is modeled flat on XZ (+Y screen up); rotate +90deg on X so screen faces +Z
      gltf.scene.rotation.x = Math.PI / 2 - 0.16;
      gltf.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        if (obj.name === 'PhoneScreenMesh') {
          const prevMats = Array.isArray(obj.material) ? obj.material : [obj.material];
          prevMats.forEach((m) => m?.dispose());
          this.screenMat = this.tracker.trackMaterial(
            new THREE.MeshBasicMaterial({
              map: this.ensurePhoneTexture(this.currentPhoneScreen),
              transparent: true,
              opacity: 1,
            })
          );
          obj.material = this.screenMat;
        } else {
          obj.castShadow = true;
          obj.receiveShadow = false;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            this.recordMaterialEntry(mat, this.phoneMatEntries);
          }
        }
      });
      this.tracker.trackObject(gltf.scene);
      this.phoneGroup.add(gltf.scene);
      this.phoneGroup.updateMatrixWorld(true);
      const pBox = new THREE.Box3().setFromObject(this.phoneGroup);
      if (!pBox.isEmpty()) {
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        pBox.getSize(size);
        pBox.getCenter(center);
        this.phoneHalfHeight = Math.max(0.6, size.y * 0.5);
        this.phoneCenterYOffset = center.y - this.phoneGroup.position.y;
      }
      this.applyTransitionVisuals();
    });

    // Subscribe to manual simulation state changes
    this.sim.subscribe((state) => this.onSimulationState(state));
  }

  public init(ctx: ViewportContext): void {
    this.isMobile = ctx.isMobile;
    // Intentionally omit global PMREM IBL on matte park terrain/foliage for crisp shadows and high frame rate
    this.phoneGroup.position.set(
      this.isMobile ? 2.95 : 4.32,
      this.isMobile ? 1.60 : 1.72,
      1.45
    );
    this.phoneGroup.scale.setScalar(this.isMobile ? 1.62 : 1.8);
  }

  public resize(_width: number, _height: number, _dpr: number, aspect: number): void {
    this.viewportAspect = Math.max(0.25, aspect);
    this.camera.aspect = this.viewportAspect;
    this.camera.updateProjectionMatrix();
  }

  public setActive(active: boolean): void {
    this.isActive = active;
  }

  public setPointer(nx: number, ny: number): void {
    this.pointerX = THREE.MathUtils.clamp(nx, -1, 1);
    this.pointerY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xdce6f5, 0x111316, 0.80);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe9cb, 1.24);
    sun.position.set(7.5, 11.5, 6.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 26;
    sun.shadow.camera.left = -5.6;
    sun.shadow.camera.right = 5.6;
    sun.shadow.camera.top = 5.6;
    sun.shadow.camera.bottom = -5.6;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xb59b75, 0.44);
    rim.position.set(-7, 5, -6);
    this.scene.add(rim);

    // Warm urban plaza streetlamp pool + emerald turf capture beacon light
    this.parkLampLight = new THREE.PointLight(0xffb86c, 1.55, 9.0, 1.5);
    this.parkLampLight.position.set(1.68, 2.25, 1.68);
    this.scene.add(this.parkLampLight);

    const startPt = DEFAULT_PARK_LOOP_WAYPOINTS[0];
    this.beaconGlowLight = new THREE.PointLight(0x10b981, 0.7, 4.2, 1.6);
    this.beaconGlowLight.position.set(startPt[0], 0.65, startPt[1]);
    this.scene.add(this.beaconGlowLight);
  }

  private recordMaterialEntry(mat: THREE.Material, target: TrackedMaterialEntry[]): void {
    if (target.some((e) => e.mat === mat)) return;
    const std = mat as THREE.MeshStandardMaterial;
    target.push({
      mat,
      baseOpacity: mat.opacity,
      baseTransparent: mat.transparent,
      baseDepthWrite: mat.depthWrite,
      baseColor: std.color ? std.color.clone() : null,
      baseEmissiveIntensity: typeof std.emissiveIntensity === 'number' ? std.emissiveIntensity : 0,
    });
  }

  private cloneCategoryMaterial(
    mat: THREE.Material,
    cache: Map<string, THREE.Material>,
    entries: TrackedMaterialEntry[]
  ): THREE.Material {
    let cloned = cache.get(mat.uuid);
    if (!cloned) {
      cloned = this.tracker.trackMaterial(mat.clone());
      cache.set(mat.uuid, cloned);
      this.recordMaterialEntry(cloned, entries);
    }
    return cloned;
  }

  private loadParkEnvironment(): void {
    const loader = new GLTFLoader();
    loader.load('./models/territory_park.glb', (gltf) => {
      if (this.disposed) return;

      const root = gltf.scene;
      this.parkRoot = root;
      const propGroupNames = new Set([
        'BuildingsGroup',
        'FoliageGroup',
        'FurnitureGroup',
        'PlazaCenterpiece',
        'StreetGrid',
        'RunningTrack',
      ]);

      const propCache = new Map<string, THREE.Material>();
      const terrainCache = new Map<string, THREE.Material>();
      const skirtCache = new Map<string, THREE.Material>();

      const getAncestorCategory = (obj: THREE.Object3D): 'skirt' | 'terrain' | 'prop' => {
        let cur: THREE.Object3D | null = obj;
        while (cur) {
          if (cur.name === 'PerimeterSkirt' || cur.name === 'FeatheredPerimeterSkirt') {
            return 'skirt';
          }
          if (cur.name === 'ParkGround' || cur.name === 'ParkTerrainMesh') {
            return 'terrain';
          }
          if (propGroupNames.has(cur.name)) {
            return 'prop';
          }
          cur = cur.parent;
        }
        return 'prop';
      };

      for (const child of root.children) {
        if (propGroupNames.has(child.name)) {
          this.parkPropsRootGroups.push(child);
        }
      }

      root.updateMatrixWorld(true);
      const propBuckets = new Map<
        string,
        {
          mat: THREE.Material;
          castShadow: boolean;
          receiveShadow: boolean;
          geos: THREE.BufferGeometry[];
        }
      >();
      const sourcePropMeshes: THREE.Mesh[] = [];

      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const cat = getAncestorCategory(obj);

        const swapMat = (m: THREE.Material): THREE.Material => {
          if (cat === 'skirt') {
            const existing = skirtCache.get(m.uuid);
            const cloned = this.cloneCategoryMaterial(m, skirtCache, this.skirtMatEntries);
            if (!existing) {
              cloned.transparent = true;
              cloned.depthWrite = false;
              const entry = this.skirtMatEntries[this.skirtMatEntries.length - 1];
              if (entry) {
                entry.baseTransparent = true;
                entry.baseDepthWrite = false;
              }
            }
            return cloned;
          }
          if (cat === 'terrain') {
            return this.cloneCategoryMaterial(m, terrainCache, this.parkTerrainMatEntries);
          }
          return this.cloneCategoryMaterial(m, propCache, this.parkPropMatEntries);
        };

        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map(swapMat);
        } else if (obj.material) {
          obj.material = swapMat(obj.material);
        }

        if (cat === 'skirt') {
          obj.castShadow = false;
          obj.receiveShadow = false;
          obj.renderOrder = -1;
        } else if (cat === 'terrain') {
          obj.castShadow = false;
          obj.receiveShadow = true;
        } else {
          const isBuildings = Boolean(
            obj.name.startsWith('Bldg_') || obj.parent?.name.startsWith('Bldg_')
          );
          const isTree = Boolean(
            obj.name.startsWith('TreeOak_') ||
              obj.name.startsWith('TreePine_') ||
              obj.parent?.name.startsWith('TreeOak_') ||
              obj.parent?.name.startsWith('TreePine_')
          );
          const isTrack = Boolean(
            obj.name.includes('RunningTrack') ||
              obj.name.includes('TartanRunningTrack') ||
              obj.parent?.name.includes('RunningTrack')
          );
          const castShadow = isBuildings || isTree;
          const receiveShadow = isTrack;
          obj.castShadow = castShadow;
          obj.receiveShadow = receiveShadow;

          if (!Array.isArray(obj.material) && obj.material && obj.geometry) {
            const bucketKey = `${obj.material.uuid}_${castShadow ? 1 : 0}_${receiveShadow ? 1 : 0}`;
            let bucket = propBuckets.get(bucketKey);
            if (!bucket) {
              bucket = { mat: obj.material, castShadow, receiveShadow, geos: [] };
              propBuckets.set(bucketKey, bucket);
            }
            const g = obj.geometry.clone();
            g.applyMatrix4(obj.matrixWorld);
            // Strip unused UVs on solid-colored park props so attributes match cleanly for merge
            for (const attrName of Object.keys(g.attributes)) {
              if (attrName !== 'position' && attrName !== 'normal') {
                g.deleteAttribute(attrName);
              }
            }
            bucket.geos.push(g);
            sourcePropMeshes.push(obj);
          }
        }
      });

      // Batch repeated static park meshes by material to slash SwiftShader draw calls (~166 -> ~20)
      if (propBuckets.size > 0) {
        const mergedGroup = new THREE.Group();
        mergedGroup.name = 'MergedParkPropsGroup';
        for (const bucket of propBuckets.values()) {
          if (bucket.geos.length === 0) continue;
          const mergedGeo = mergeGeometries(bucket.geos, false);
          for (const g of bucket.geos) g.dispose();
          if (!mergedGeo) continue;
          const mergedMesh = new THREE.Mesh(mergedGeo, bucket.mat);
          mergedMesh.castShadow = bucket.castShadow;
          mergedMesh.receiveShadow = bucket.receiveShadow;
          mergedGroup.add(mergedMesh);
        }
        for (const src of sourcePropMeshes) {
          src.geometry.dispose();
          src.parent?.remove(src);
        }
        root.add(mergedGroup);
        this.parkPropsRootGroups = [mergedGroup];
      }

      this.tracker.trackObject(root);
      this.group.add(root);
      this.applyTransitionVisuals();
    });
  }

  private buildCadastralPlinth(): void {
    const [cx, cz] = this.morphCentroid;
    this.plinthGroup.position.set(cx, 0, cz);
    this.plinthGroup.rotation.y = 0.45;

    const fillGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(4.5, 0.06, 3.55));
    this.plinthFillMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x161a23,
        roughness: 0.9,
        metalness: 0.08,
        transparent: true,
        opacity: 0,
      })
    );
    const plinthMesh = new THREE.Mesh(fillGeo, this.plinthFillMat);
    plinthMesh.position.y = -0.028;
    plinthMesh.receiveShadow = true;
    this.plinthGroup.add(plinthMesh);

    const rimPts = [
      new THREE.Vector3(-2.25, 0.008, -1.775),
      new THREE.Vector3(2.25, 0.008, -1.775),
      new THREE.Vector3(2.25, 0.008, 1.775),
      new THREE.Vector3(-2.25, 0.008, 1.775),
    ];
    const rimGeo = this.tracker.trackGeometry(new THREE.BufferGeometry().setFromPoints(rimPts));
    this.plinthRimMat = this.tracker.trackMaterial(
      new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0 })
    );
    this.plinthGroup.add(new THREE.LineLoop(rimGeo, this.plinthRimMat));

    const gridPts: THREE.Vector3[] = [];
    for (let x = -1.8; x <= 1.81; x += 0.9) {
      gridPts.push(new THREE.Vector3(x, 0.006, -1.7), new THREE.Vector3(x, 0.006, 1.7));
    }
    for (let z = -1.35; z <= 1.36; z += 0.675) {
      gridPts.push(new THREE.Vector3(-2.15, 0.006, z), new THREE.Vector3(2.15, 0.006, z));
    }
    const gridGeo = this.tracker.trackGeometry(new THREE.BufferGeometry().setFromPoints(gridPts));
    this.plinthGridMat = this.tracker.trackMaterial(
      new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0 })
    );
    this.plinthGroup.add(new THREE.LineSegments(gridGeo, this.plinthGridMat));

    this.plinthGroup.visible = false;
    this.group.add(this.plinthGroup);
  }

  private buildRivalPolygon(coords: readonly [number, number][]): void {
    const shape = new THREE.Shape();
    coords.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
    shape.closePath();

    const geo = this.tracker.trackGeometry(
      new THREE.ExtrudeGeometry(shape, { depth: 0.075, bevelEnabled: false })
    );
    geo.rotateX(-Math.PI / 2);
    this.rivalPolyMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.36,
        roughness: 0.65,
      })
    );
    this.rivalPolyMesh = new THREE.Mesh(geo, this.rivalPolyMat);
    this.rivalPolyMesh.position.y = 0.014;
    this.group.add(this.rivalPolyMesh);

    const bPts = coords.map(([x, z]) => new THREE.Vector3(x, 0.095, z));
    const bGeo = this.tracker.trackGeometry(new THREE.BufferGeometry().setFromPoints(bPts));
    this.rivalBorderMat = this.tracker.trackMaterial(
      new THREE.LineBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.9 })
    );
    this.rivalBorderLoop = new THREE.LineLoop(bGeo, this.rivalBorderMat);
    this.group.add(this.rivalBorderLoop);
  }

  private setupAnimations(root: THREE.Object3D, clips: THREE.AnimationClip[]): void {
    this.mixer = new THREE.AnimationMixer(root);

    const clipNames: RunnerClipName[] = ['Idle', 'Start', 'Run', 'Turn', 'Stop', 'Celebrate'];
    for (const name of clipNames) {
      const clip = THREE.AnimationClip.findByName(clips, name);
      if (clip) {
        const action = this.mixer.clipAction(clip);
        if (name === 'Start' || name === 'Stop') {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        }
        if (name === 'Run') {
          this.runClipDuration = Math.max(0.1, clip.duration);
        }
        if (name === 'Turn') {
          action.setEffectiveWeight(0);
          action.play();
          this.turnAction = action;
        }
        this.actions[name] = action;
      }
    }

    if (this.actions.Idle) {
      this.actions.Idle.play();
      this.activeAction = this.actions.Idle;
      this.activeClipName = 'Idle';
    }

    // Sync clip if simulation/story started while GLB was still loading
    if (this.lastPhase === 'RUNNING' || this.lastPhase === 'APPROACHING_START') {
      this.fadeToClip('Run', 0.15);
    } else if (this.lastPhase === 'CELEBRATING') {
      this.fadeToClip('Celebrate', 0.18);
    } else if (this.lastPhase === 'LOOP_CLOSED' || this.lastPhase === 'CAPTURED') {
      this.fadeToClip('Stop', 0.15);
    }
  }

  private fadeToClip(name: RunnerClipName, duration = 0.22): void {
    const next = this.actions[name];
    if (!next || this.activeClipName === name) return;
    const prev = this.activeAction;
    next.reset().fadeIn(duration).play();
    if (prev && prev !== next) {
      prev.fadeOut(duration);
    }
    this.activeAction = next;
    this.activeClipName = name;
  }

  private rebuildMorphEndpoints(sourceCoords: readonly [number, number][]): void {
    const sig = sourceCoords.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(';');
    if (sig === this.morphSourceSignature && this.morphSourcePoints.length === MORPH_SAMPLES) {
      return;
    }
    this.morphSourceSignature = sig;
    this.morphCentroid = computePolygonCentroid(sourceCoords);
    this.morphSourcePoints = resampleClosedPolygon(sourceCoords, MORPH_SAMPLES);
    const target = buildRotatedParcelTarget(
      this.morphCentroid,
      MORPH_SAMPLES,
      this.morphSourcePoints
    );
    this.morphTargetPoints = target.points;
    this.morphTargetCorners = target.corners;
    this.plinthGroup.position.set(this.morphCentroid[0], 0, this.morphCentroid[1]);
  }

  private updateMorphGeometry(morphT: number): void {
    const src = this.morphSourcePoints;
    const dst = this.morphTargetPoints;
    if (src.length !== MORPH_SAMPLES || dst.length !== MORPH_SAMPLES) return;

    const [cx, cz] = this.morphCentroid;
    const fillY = lerp(0.085, 0.024, morphT);
    const borderY = lerp(0.115, 0.032, morphT);

    // Center vertex (index 0)
    this.morphFillPos[0] = cx;
    this.morphFillPos[1] = fillY;
    this.morphFillPos[2] = cz;

    for (let i = 0; i < MORPH_SAMPLES; i++) {
      const mx = lerp(src[i][0], dst[i][0], morphT);
      const mz = lerp(src[i][1], dst[i][1], morphT);

      const fIdx = (i + 1) * 3;
      this.morphFillPos[fIdx] = mx;
      this.morphFillPos[fIdx + 1] = fillY;
      this.morphFillPos[fIdx + 2] = mz;

      const bIdx = i * 3;
      this.morphBorderPos[bIdx] = mx;
      this.morphBorderPos[bIdx + 1] = borderY;
      this.morphBorderPos[bIdx + 2] = mz;
    }

    (this.morphFillGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.morphBorderGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    for (let c = 0; c < this.morphCornerMeshes.length; c++) {
      const corner = this.morphTargetCorners[c];
      const mesh = this.morphCornerMeshes[c];
      if (corner) {
        mesh.position.set(corner[0], 0.025, corner[1]);
        mesh.rotation.y = 0.45;
      }
    }
  }

  private setRouteTrailPoints(points: readonly [number, number][]): void {
    const trailCount = Math.min(points.length, this.maxTrailPts);
    for (let i = 0; i < trailCount; i++) {
      this.routePositions[i * 3] = points[i][0];
      this.routePositions[i * 3 + 1] = 0.038;
      this.routePositions[i * 3 + 2] = points[i][1];
    }
    this.routeLine.geometry.setDrawRange(0, trailCount >= 2 ? trailCount : 0);
    (this.routeLine.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  private onSimulationState(state: TerritorySimulationState): void {
    this.rivalOverlapActive = Boolean(state.rivalOverlapActive);
    this.runnerGroup.position.set(state.runnerWorldPos[0], TRACK_SURFACE_Y, state.runnerWorldPos[1]);
    this.setRouteTrailPoints(state.routeTrail);

    if (!state.capturedPolygon) {
      if (this.playerPoly && this.scrollStoryProgress < 0.84) {
        this.clearCapturedPolygonMesh();
      }
    } else {
      this.ensureCapturedPolygonMesh(state.capturedPolygon);
    }

    if (state.recommendedPhoneScreen !== this.currentPhoneScreen) {
      this.setPhoneScreen(state.recommendedPhoneScreen);
    }

    if (state.phase !== this.lastPhase) {
      if (state.phase === 'READY') {
        this.startSequencePending = false;
        this.fadeToClip('Idle', 0.25);
      } else if (state.phase === 'RUNNING' && this.lastPhase === 'READY') {
        if (this.actions.Start) {
          this.startSequencePending = true;
          this.startTimeoutTimer = 0;
          this.fadeToClip('Start', 0.12);
        } else {
          this.fadeToClip('Run', 0.2);
        }
      } else if (state.phase === 'LOOP_CLOSED' || state.phase === 'CAPTURED') {
        this.startSequencePending = false;
        this.fadeToClip('Stop', 0.18);
      } else if (state.phase === 'CELEBRATING') {
        this.fadeToClip('Celebrate', 0.22);
      } else if (state.phase === 'COMPLETE') {
        this.fadeToClip('Idle', 0.35);
      }
      this.lastPhase = state.phase;
    }
  }

  private clearCapturedPolygonMesh(): void {
    this.activePolySignature = '';
    if (this.playerPoly) {
      this.group.remove(this.playerPoly);
      this.playerPoly.geometry.dispose();
      this.playerPoly = null;
    }
    if (this.playerBorder) {
      this.group.remove(this.playerBorder);
      this.playerBorder.geometry.dispose();
      this.playerBorder = null;
    }
  }

  private ensureCapturedPolygonMesh(coords: readonly [number, number][]): void {
    if (coords.length < 3) return;
    const sig = coords.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(';');
    if (sig === this.activePolySignature && this.playerPoly) return;

    this.clearCapturedPolygonMesh();
    this.activePolySignature = sig;

    const shape = new THREE.Shape();
    coords.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.105, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);

    if (!this.playerPolyMat) {
      this.playerPolyMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: 0x10b981,
          transparent: true,
          opacity: 0.48,
          roughness: 0.55,
        })
      );
    }
    this.playerPoly = new THREE.Mesh(geo, this.playerPolyMat);
    this.playerPoly.position.y = 0.018;
    this.playerPoly.scale.y = 0.01;
    this.group.add(this.playerPoly);

    const bPts = coords.map(([x, z]) => new THREE.Vector3(x, 0.13, z));
    const bGeo = new THREE.BufferGeometry().setFromPoints(bPts);
    if (!this.playerBorderMat) {
      this.playerBorderMat = this.tracker.trackMaterial(
        new THREE.LineBasicMaterial({ color: 0x059669, transparent: true, opacity: 0.95 })
      );
    }
    this.playerBorder = new THREE.LineLoop(bGeo, this.playerBorderMat);
    this.group.add(this.playerBorder);

    this.polyAnim = 0;
  }

  private applyMaterialFadeList(
    entries: TrackedMaterialEntry[],
    alphaScale: number,
    tintHex?: THREE.Color,
    tintWeight = 0
  ): void {
    const a = clamp01(alphaScale);
    for (const entry of entries) {
      const m = entry.mat;
      const settled = a >= 0.995 && tintWeight <= 0.005;
      m.transparent = settled ? entry.baseTransparent : true;
      m.opacity = entry.baseOpacity * a;
      m.depthWrite = a >= 0.55 ? entry.baseDepthWrite : false;

      const std = m as THREE.MeshStandardMaterial;
      if (entry.baseColor && std.color) {
        if (tintHex && tintWeight > 0.005) {
          std.color.copy(entry.baseColor).lerp(tintHex, tintWeight);
        } else {
          std.color.copy(entry.baseColor);
        }
      }
      if (typeof std.emissiveIntensity === 'number') {
        std.emissiveIntensity = entry.baseEmissiveIntensity * a;
      }
    }
  }

  private applyTransitionVisuals(): void {
    const t = this.transitionToUlpin;
    const inTransition = t > 0.001;

    // 1. Park Props (buildings, trees, benches, lamps, fountain, streets, tartan track) fade out cleanly
    const propsAlpha = 1 - smoothstep(0.02, 0.44, t);
    const propsVisible = propsAlpha > 0.01;
    for (const grp of this.parkPropsRootGroups) {
      grp.visible = propsVisible;
      grp.position.y = -0.16 * (1 - propsAlpha);
    }
    this.applyMaterialFadeList(this.parkPropMatEntries, propsAlpha);

    // 2. Park Ground transitions into a dark slate cadastral plinth, then yields to ULPIN
    const slateMix = smoothstep(0.08, 0.45, t);
    const terrainAlpha = 1 - smoothstep(0.58, 0.94, t);
    const skirtAlpha = 1 - smoothstep(0.45, 0.88, t);
    this.applyMaterialFadeList(
      this.parkTerrainMatEntries,
      terrainAlpha,
      this.slateTargetColor,
      slateMix
    );
    this.applyMaterialFadeList(this.skirtMatEntries, skirtAlpha);
    if (this.parkRoot) {
      this.parkRoot.visible = terrainAlpha > 0.01 || propsVisible || skirtAlpha > 0.01;
    }

    // 3. Dark Slate Cadastral Plinth beneath morphing polygon
    const plinthIn = smoothstep(0.16, 0.46, t);
    const plinthOut = 1 - smoothstep(0.74, 0.98, t);
    const plinthAlpha = plinthIn * plinthOut;
    this.plinthGroup.visible = plinthAlpha > 0.01;
    if (this.plinthGroup.visible) {
      this.plinthFillMat.opacity = 0.88 * plinthAlpha;
      this.plinthRimMat.opacity = 0.65 * plinthAlpha;
      this.plinthGridMat.opacity = 0.42 * plinthAlpha;
    }

    // 4. Runner, Smartphone, Rival Turf, Start Beacon & GPS Trail fade out early (0..0.38)
    const actorAlpha = 1 - smoothstep(0.0, 0.36, t);
    this.runnerGroup.visible = actorAlpha > 0.01;
    this.applyMaterialFadeList(this.runnerMatEntries, actorAlpha);
    this.runnerShadowMat.opacity = 0.34 * actorAlpha;

    this.phoneGroup.visible = actorAlpha > 0.01;
    this.applyMaterialFadeList(this.phoneMatEntries, actorAlpha);
    if (this.screenMat) {
      this.screenMat.opacity = actorAlpha;
    }

    this.beaconRing.visible = actorAlpha > 0.01;
    this.beaconCore.visible = actorAlpha > 0.01;
    this.beaconCoreMat.opacity = 0.95 * actorAlpha;
    this.routeLine.visible = actorAlpha > 0.01;
    this.routeMat.opacity = 0.95 * actorAlpha;

    if (this.rivalPolyMesh && this.rivalPolyMat && this.rivalBorderLoop && this.rivalBorderMat) {
      const rivalAlpha = 1 - smoothstep(0.0, 0.34, t);
      this.rivalPolyMesh.visible = rivalAlpha > 0.01;
      this.rivalBorderLoop.visible = rivalAlpha > 0.01;
      this.rivalPolyMat.opacity = 0.36 * rivalAlpha;
      this.rivalBorderMat.opacity = 0.9 * rivalAlpha;
    }

    // 5. Polygon -> ULPIN Parcel Boundary Morph inside the 3D scene
    if (!inTransition) {
      this.morphGroup.visible = false;
      if (this.playerPoly && this.playerPolyMat) {
        this.playerPoly.visible = true;
        this.playerPolyMat.opacity = 0.48;
      }
      if (this.playerBorder && this.playerBorderMat) {
        this.playerBorder.visible = true;
        this.playerBorderMat.opacity = 0.95;
      }
      return;
    }

    // Prepare morph endpoints from captured polygon (if present) or default park loop
    const sourceCoords =
      this.sim.getState().capturedPolygon ?? this.sim.getDefaultLoopPolygon();
    this.rebuildMorphEndpoints(sourceCoords);

    // Crossfade static extruded polygon into flat morphing polygon cleanly at t = 0..0.18
    const staticFade = 1 - smoothstep(0.0, 0.18, t);
    if (this.playerPoly && this.playerPolyMat) {
      this.playerPoly.visible = staticFade > 0.01;
      this.playerPolyMat.opacity = 0.48 * staticFade;
    }
    if (this.playerBorder && this.playerBorderMat) {
      this.playerBorder.visible = staticFade > 0.01;
      this.playerBorderMat.opacity = 0.95 * staticFade;
    }

    const morphShapeT = smoothstep(0.18, 0.76, t);
    const morphOutAlpha = 1 - smoothstep(0.76, 0.99, t);
    this.morphGroup.visible = morphOutAlpha > 0.01;
    if (this.morphGroup.visible) {
      this.updateMorphGeometry(morphShapeT);
      // Color transitions emerald (#10b981) -> architectural amber (#d98a3c)
      this.tmpColor.setHex(0x10b981).lerp(new THREE.Color(0xd98a3c), morphShapeT);
      this.morphFillMat.color.copy(this.tmpColor);
      this.morphBorderMat.color.copy(this.tmpColor);
      this.morphFillMat.opacity = lerp(0.45, 0.16, morphShapeT) * morphOutAlpha;
      this.morphBorderMat.opacity = 0.95 * morphOutAlpha;

      const cornerFadeIn = smoothstep(0.54, 0.78, t);
      const cornerAlpha = cornerFadeIn * morphOutAlpha;
      this.morphCornerMat.opacity = cornerAlpha;
      for (const m of this.morphCornerMeshes) {
        m.visible = cornerAlpha > 0.02;
      }
    }
  }

  /**
   * Deterministic scroll storytelling driver (0..1) from WorkExhibitionController.
   * Non-destructive: runs only while simulation remains in READY phase so
   * Start Run, View toggles, Custom Draw, and Reset never break.
   */
  public setScrollStoryProgress(progress: number): void {
    const p = clamp01(progress);
    const delta = Math.abs(p - this.scrollStoryProgress);
    this.scrollStoryProgress = p;

    if (this.sim.getState().phase !== 'READY') {
      return;
    }

    if (delta > 0.0008) {
      this.storyMotionTimer = 0.24;
    }

    const snap = this.sim.getStorySnapshot(p);
    this.storyActiveSpeed = snap.runnerSpeedWorld;
    this.storyTurnRate = snap.turnRateRadPerSec;
    this.storySnapActive = snap.snapToCloseActive;

    this.runnerGroup.position.set(snap.runnerWorldPos[0], TRACK_SURFACE_Y, snap.runnerWorldPos[1]);
    this.runnerGroup.quaternion.setFromAxisAngle(this.tmpUp, snap.runnerHeadingRad);
    this.setRouteTrailPoints(snap.routeTrail);

    if (snap.recommendedPhoneScreen !== this.currentPhoneScreen) {
      this.setPhoneScreen(snap.recommendedPhoneScreen);
    }

    if (snap.previewPolygon) {
      this.ensureCapturedPolygonMesh(snap.previewPolygon);
      if (this.playerPoly) {
        this.playerPoly.scale.y = Math.max(0.01, snap.polygonExtrude);
        this.polyAnim = 1;
      }
    } else {
      this.clearCapturedPolygonMesh();
    }
  }

  /** Interactive DVR time-travel scrubber (0..1) across runner loop & territory extrusion. */
  public scrubStory(progress: number): TerritoryStorySnapshot {
    if (this.sim.getState().phase !== 'READY') {
      this.sim.reset();
    }
    const p = clamp01(progress);
    this.setScrollStoryProgress(p);
    return this.sim.getStorySnapshot(p);
  }

  /**
   * In-viewport Territory -> 3D ULPIN morph (0..1) inside #work-stage-viewport:
   * - Elevates camera overhead onto the captured green territory polygon
   * - Simplifies park buildings/trees into a crisp dark slate cadastral plinth
   * - Morphs the captured loop polygon into ULPIN's rectangular parcel boundary
   */
  public setTransitionToUlpin(t: number): void {
    this.transitionToUlpin = clamp01(t);
    this.applyTransitionVisuals();
  }

  public setExitTransition(t: number, nextChapter?: WorkChapterId): void {
    if (!nextChapter || nextChapter === 'ulpin') {
      this.setTransitionToUlpin(t);
    }
  }

  public startDemo(): void {
    this.scrollStoryProgress = 0;
    this.storyMotionTimer = 0;
    this.sim.startRun();
  }

  public startManualDemo(): void {
    this.scrollStoryProgress = 0;
    this.storyMotionTimer = 0;
    this.manualIx = 0;
    this.manualIz = 0;
    this.sim.startManualPlay();
  }

  public stopManualDemo(): void {
    this.manualIx = 0;
    this.manualIz = 0;
    this.sim.stopManualPlay();
  }

  public setManualInput(ix: number, iz: number): void {
    this.manualIx = ix;
    this.manualIz = iz;
  }

  public isManualDemoActive(): boolean {
    return this.sim.isManualPlayActive();
  }

  public setSpoofTest(enabled: boolean): void {
    this.spoofTestActive = enabled;
    if (!enabled) {
      this.runnerModelHolder.position.x = 0;
      this.routeMat.color.setHex(0x34d399);
      this.beaconGlowLight?.color.setHex(0x10b981);
    }
  }

  public isSpoofTestActive(): boolean {
    return this.spoofTestActive;
  }

  public reset(): void {
    this.spoofTestActive = false;
    this.runnerModelHolder.position.x = 0;
    this.routeMat.color.setHex(0x34d399);
    this.beaconGlowLight?.color.setHex(0x10b981);
    this.scrollStoryProgress = 0;
    this.storyMotionTimer = 0;
    this.storyActiveSpeed = 0;
    this.storyTurnRate = 0;
    this.storySnapActive = false;
    this.manualIx = 0;
    this.manualIz = 0;
    this.sim.reset();
    this.clearCapturedPolygonMesh();
    this.setPhoneScreen('home');
    this.applyTransitionVisuals();
  }

  public extrudeLoopPolygon(coords: [number, number][]): number {
    this.scrollStoryProgress = 0;
    this.storyMotionTimer = 0;
    this.clearCapturedPolygonMesh();
    const res: PolygonValidationResult = this.sim.captureCustomPolygon(coords);
    if (res.valid) {
      this.rebuildMorphEndpoints(coords);
    }
    return res.areaSqM;
  }

  private ensurePhoneTexture(mode: TerritoryPhoneScreen): THREE.Texture {
    const existing = this.screenTextures[mode];
    if (existing) return existing;
    const urlMap: Record<TerritoryPhoneScreen, string> = {
      home: './assets/territory/tex_home.webp',
      live: './assets/territory/tex_live.webp',
      map: './assets/territory/tex_map.webp',
      tools: './assets/territory/tex_tools.webp',
    };
    const tex = this.tracker.trackTexture(
      this.texLoader.load(urlMap[mode], (loaded) => {
        if (this.currentPhoneScreen === mode && this.screenMat) {
          this.screenMat.map = loaded;
          this.screenMat.needsUpdate = true;
        }
      })
    );
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    this.screenTextures[mode] = tex;
    return tex;
  }

  public setPhoneScreen(mode: TerritoryPhoneScreen): void {
    this.currentPhoneScreen = mode;
    const tex = this.ensurePhoneTexture(mode);
    if (this.screenMat) {
      this.screenMat.map = tex;
      this.screenMat.needsUpdate = true;
    }
  }

  public setViewMode(mode: TerritoryViewMode): void {
    if (mode === 'phone') {
      this.ensurePhoneTexture('home');
      this.ensurePhoneTexture('live');
    }
    if (this.viewMode !== mode) {
      this.viewMode = mode;
      this.viewSwitchBoostTimer = 0.75;
    }
  }

  public getViewMode(): TerritoryViewMode {
    return this.viewMode;
  }

  public getSimulationState(): TerritorySimulationState {
    return this.sim.getState();
  }

  public subscribe(listener: (state: TerritorySimulationState) => void): () => void {
    return this.sim.subscribe(listener);
  }

  public getDemoInfo(): TerritoryDemoInfo {
    const s = this.sim.getState();
    return {
      stageLabel: s.stageLabel,
      areaSqM: s.areaSqM,
      runnerPos: this.runnerGroup.position.clone(),
      phase: s.phase,
      distanceMeters: s.distanceMeters,
      distanceToStartMeters: s.distanceToStartMeters,
      snapToCloseActive: s.snapToCloseActive,
      errorMessage: s.errorMessage,
    };
  }

  private computeBaseCameraTarget(outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    const aspectScale = this.viewportAspect < 1.0 ? 1.0 / Math.max(0.55, this.viewportAspect) : 1.0;
    const rx = this.runnerGroup.position.x;
    const rz = this.runnerGroup.position.z;
    const heading =
      this.sim.getState().phase === 'READY' && this.scrollStoryProgress > 0.01
        ? this.sim.getStorySnapshot(this.scrollStoryProgress).runnerHeadingRad
        : this.sim.getState().runnerHeadingRad;

    if (this.viewMode === 'runner') {
      const fwdX = Math.sin(heading);
      const fwdZ = Math.cos(heading);
      outPos.set(rx - fwdX * 2.55, 1.75, rz - fwdZ * 2.55);
      outLook.set(rx + fwdX * 1.4, 0.58, rz + fwdZ * 1.4);
      return;
    }

    if (this.viewMode === 'topdown') {
      outPos.set(0.45, 12.8 * aspectScale, 1.15);
      outLook.set(0.45, 0.0, 0.85);
      return;
    }

    if (this.viewMode === 'phone') {
      const px = this.phoneGroup.position.x;
      const py = this.phoneGroup.position.y + this.phoneCenterYOffset;
      const pz = this.phoneGroup.position.z;
      const vFov = THREE.MathUtils.degToRad(this.camera.fov);
      const fitDist = (this.phoneHalfHeight * 1.38) / Math.tan(vFov / 2);
      const dist = Math.max(5.2, fitDist) * aspectScale;
      outPos.set(px + 0.08, py + 0.42, pz + dist);
      outLook.set(px, py, pz);
      return;
    }

    // Overview: balanced urban park + runner + upright smartphone with gentle story drift
    const ptrX = this.isActive ? this.pointerX * 0.32 : 0;
    const ptrY = this.isActive ? this.pointerY * 0.18 : 0;
    const storyDrift = this.sim.getState().phase === 'READY' ? this.scrollStoryProgress : 0;

    outPos.set(
      (this.isMobile ? 2.1 : 3.5) - storyDrift * 0.75 + ptrX,
      ((this.isMobile ? 6.4 : 5.5) - storyDrift * 0.65) * aspectScale + ptrY,
      ((this.isMobile ? 10.8 : 9.8) - storyDrift * 1.1) * aspectScale
    );
    outLook.set(
      (this.isMobile ? 0.5 : 0.9) + storyDrift * 0.45,
      0.42,
      0.6 + storyDrift * 0.55
    );
  }

  private updateCameraTargets(): void {
    this.computeBaseCameraTarget(this.camTargetPos, this.camTargetLook);

    const t = this.transitionToUlpin;
    if (t <= 0.001) return;

    const aspectScale = this.viewportAspect < 1.0 ? 1.0 / Math.max(0.55, this.viewportAspect) : 1.0;
    const [cx, cz] = this.morphCentroid;

    // Stage 1 (0..0.45): raise camera overhead onto the captured green territory polygon
    // Stage 2 (0.45..1.0): tilt smoothly to match ULPIN's architectural isometric perspective
    const overheadPos = this.tmpVecA.set(cx + 0.5, 8.2 * aspectScale, cz + 3.4 * aspectScale);
    const overheadLook = this.tmpVecB.set(cx, 0.1, cz);

    const tUp = smoothstep(0.0, 0.45, t);
    const tTilt = smoothstep(0.42, 1.0, t);

    const handoffPosX = cx + 4.95 * aspectScale;
    const handoffPosY = 4.75 * aspectScale;
    const handoffPosZ = cz + 5.95 * aspectScale;

    this.camTargetPos.lerp(overheadPos, tUp);
    this.camTargetLook.lerp(overheadLook, tUp);

    if (tTilt > 0) {
      this.camTargetPos.x = lerp(this.camTargetPos.x, handoffPosX, tTilt);
      this.camTargetPos.y = lerp(this.camTargetPos.y, handoffPosY, tTilt);
      this.camTargetPos.z = lerp(this.camTargetPos.z, handoffPosZ, tTilt);
      this.camTargetLook.x = lerp(this.camTargetLook.x, cx, tTilt);
      this.camTargetLook.y = lerp(this.camTargetLook.y, 1.12, tTilt);
      this.camTargetLook.z = lerp(this.camTargetLook.z, cz, tTilt);
    }
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const safeDt = Math.min(dt, 0.05);
    const speedMult = reducedMotion ? 0.35 : 1.0;

    // 1. Step manual play OR automatic simulation state machine
    if (this.sim.isManualPlayActive()) {
      this.sim.stepManualMove(this.manualIx, this.manualIz, safeDt);
      const mState = this.sim.getState();
      this.runnerGroup.position.set(mState.runnerWorldPos[0], TRACK_SURFACE_Y, mState.runnerWorldPos[1]);
      this.setRouteTrailPoints(mState.routeTrail);
      if (mState.runnerSpeedWorld > 0.1) {
        this.fadeToClip('Run', 0.15);
      } else {
        this.fadeToClip('Idle', 0.2);
      }
    } else {
      this.sim.step(safeDt * speedMult);
    }
    const state = this.sim.getState();

    const isManualReady = state.phase === 'READY';
    if (isManualReady && this.storyMotionTimer > 0) {
      this.storyMotionTimer = Math.max(0, this.storyMotionTimer - safeDt);
    }

    // 2. Determine effective runner clip, speed & turn rate (manual vs story preview)
    let activeSpeedWorld = state.runnerSpeedWorld;
    let activeTurnRate = state.turnRateRadPerSec;
    let snapBeaconActive = state.snapToCloseActive;

    if (isManualReady) {
      snapBeaconActive = this.storySnapActive;
      if (this.scrollStoryProgress >= 0.88) {
        this.fadeToClip('Celebrate', 0.2);
        activeSpeedWorld = 0;
        activeTurnRate = 0;
      } else if (this.storyMotionTimer > 0 && this.scrollStoryProgress > 0.01) {
        this.fadeToClip('Run', 0.14);
        activeSpeedWorld = this.storyActiveSpeed;
        activeTurnRate = this.storyTurnRate;
      } else {
        this.fadeToClip('Idle', 0.22);
        activeSpeedWorld = 0;
        activeTurnRate = 0;
      }
    } else if (this.startSequencePending) {
      this.startTimeoutTimer += safeDt * speedMult;
      if (this.startTimeoutTimer >= 0.35) {
        this.startSequencePending = false;
        this.fadeToClip('Run', 0.18);
      }
    }

    // 3. Velocity-synced stride (zero foot sliding) & smooth forward tangent orientation
    if (this.actions.Run && this.activeClipName === 'Run') {
      const targetTimeScale =
        (Math.max(0.25, activeSpeedWorld) * this.runClipDuration) /
        (STRIDE_LENGTH_UNIT_SCALE * RUNNER_SCALE);
      this.actions.Run.timeScale =
        THREE.MathUtils.clamp(targetTimeScale, 0.45, 2.5) * speedMult;
    }

    if (this.turnAction) {
      const turnWeight =
        this.activeClipName === 'Run'
          ? THREE.MathUtils.clamp(Math.abs(activeTurnRate) * 0.55, 0, 0.65)
          : 0;
      this.turnAction.setEffectiveWeight(turnWeight);
    }

    if (this.mixer) {
      this.mixer.update(safeDt * (this.activeClipName === 'Run' ? 1.0 : speedMult));
    }

    if (!isManualReady) {
      this.tmpQuat.setFromAxisAngle(this.tmpUp, state.runnerHeadingRad);
      this.runnerGroup.quaternion.slerp(this.tmpQuat, 1 - Math.exp(-12 * safeDt));
    }

    const desiredBank =
      this.activeClipName === 'Run'
        ? THREE.MathUtils.clamp(-activeTurnRate * 0.075, -0.14, 0.14)
        : 0;
    this.currentTurnBank += (desiredBank - this.currentTurnBank) * (1 - Math.exp(-9 * safeDt));
    this.runnerModelHolder.rotation.z = this.currentTurnBank;

    if (this.spoofTestActive) {
      this.runnerModelHolder.position.x = reducedMotion ? 0.03 : Math.sin(elapsed * 28) * 0.085;
      this.routeMat.color.setHex(Math.sin(elapsed * 12) > 0 ? 0xf59e0b : 0xef4444);
    } else {
      this.runnerModelHolder.position.x *= Math.exp(-10 * safeDt);
      this.routeMat.color.setHex(this.rivalOverlapActive ? 0xf59e0b : 0x34d399);
    }

    if (this.rivalPolyMesh && this.rivalPolyMat && this.rivalBorderMat && this.transitionToUlpin < 0.05) {
      if (this.rivalOverlapActive && !reducedMotion) {
        const p = 0.5 + 0.5 * Math.sin(elapsed * 10);
        this.rivalPolyMat.color.setHex(0xef4444).lerp(this.tmpColor.setHex(0xf59e0b), p * 0.65);
        this.rivalPolyMat.opacity = 0.44 + p * 0.18;
        this.rivalBorderMat.color.setHex(0xfbbf24);
      } else {
        this.rivalPolyMat.color.setHex(0xef4444);
        this.rivalPolyMat.opacity = 0.36;
        this.rivalBorderMat.color.setHex(0xdc2626);
      }
    }

    // 4. Snap-to-Close beacon pulse
    if (this.spoofTestActive) {
      const spoofPulse = 1.15 + Math.sin(elapsed * 11) * 0.3;
      this.beaconRing.scale.setScalar(spoofPulse);
      this.beaconMat.color.setHex(0xef4444);
      this.beaconMat.opacity = 0.94 * (1 - smoothstep(0.0, 0.36, this.transitionToUlpin));
      if (this.beaconGlowLight) {
        this.beaconGlowLight.color.setHex(0xef4444);
        this.beaconGlowLight.intensity = 2.1 + Math.sin(elapsed * 11) * 0.6;
      }
    } else if (snapBeaconActive) {
      const pulse = 1 + Math.sin(elapsed * 8) * 0.28;
      this.beaconRing.scale.setScalar(pulse);
      this.beaconMat.color.setHex(0xfafafa);
      this.beaconMat.opacity = 0.92 * (1 - smoothstep(0.0, 0.36, this.transitionToUlpin));
      if (this.beaconGlowLight) {
        this.beaconGlowLight.color.setHex(0x10b981);
        this.beaconGlowLight.intensity = 1.9 + Math.sin(elapsed * 8) * 0.6;
      }
    } else {
      const idlePulse = 1 + Math.sin(elapsed * 2.2) * 0.08;
      this.beaconRing.scale.setScalar(idlePulse);
      this.beaconMat.color.setHex(0x10b981);
      this.beaconMat.opacity = 0.68 * (1 - smoothstep(0.0, 0.36, this.transitionToUlpin));
      if (this.beaconGlowLight) {
        this.beaconGlowLight.color.setHex(0x10b981);
        this.beaconGlowLight.intensity =
          (state.phase === 'COMPLETE' ? 1.5 : 0.65) * (1 - smoothstep(0.0, 0.4, this.transitionToUlpin));
      }
    }
    if (this.parkLampLight) {
      this.parkLampLight.intensity = 1.55 * (1 - smoothstep(0.0, 0.45, this.transitionToUlpin));
    }

    // 5. Phone subtle float
    const basePhoneY = this.isMobile ? 1.60 : 1.72;
    this.phoneGroup.position.y =
      basePhoneY +
      Math.sin(elapsed * 1.1 * speedMult) * 0.035 -
      this.transitionToUlpin * 0.4;
    this.phoneGroup.rotation.y = -0.34 + Math.sin(elapsed * 0.45 * speedMult) * 0.05;

    // 6. Captured polygon extrusion animation (manual capture)
    if (!isManualReady && this.playerPoly && this.polyAnim < 1) {
      this.polyAnim = Math.min(1, this.polyAnim + safeDt * 1.9);
      this.playerPoly.scale.y = Math.max(0.01, 1 - Math.pow(1 - this.polyAnim, 3));
    }

    // 7. Smooth camera interpolation (with fast convergence on discrete view switches)
    if (this.viewSwitchBoostTimer > 0) {
      this.viewSwitchBoostTimer = Math.max(0, this.viewSwitchBoostTimer - safeDt);
    }
    this.updateCameraTargets();
    if (!this.cameraInitialized) {
      this.camCurrentPos.copy(this.camTargetPos);
      this.camCurrentLook.copy(this.camTargetLook);
      this.cameraInitialized = true;
    } else if (this.viewSwitchBoostTimer > 0) {
      // Rapid convergence so view-mode transitions settle cleanly even under lower FPS
      const boostAlpha = 1 - Math.exp(-22.0 * safeDt);
      this.camCurrentPos.lerp(this.camTargetPos, boostAlpha);
      this.camCurrentLook.lerp(this.camTargetLook, boostAlpha);
    } else {
      const rate = this.transitionToUlpin > 0.001 ? 12.5 : 7.2;
      const camAlpha = 1 - Math.exp(-rate * safeDt);
      this.camCurrentPos.lerp(this.camTargetPos, camAlpha);
      this.camCurrentLook.lerp(this.camTargetLook, camAlpha);
    }
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);
  }

  public dispose(): void {
    this.disposed = true;
    this.clearCapturedPolygonMesh();
    this.tracker.disposeAll();
  }
}
