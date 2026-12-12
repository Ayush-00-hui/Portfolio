import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SectionViewportScene, StageId, ViewportContext } from '../core/types';
import { ResourceTracker } from '../core/ResourceTracker';
import {
  DEFAULT_PARK_LOOP_WAYPOINTS,
  RIVAL_TERRITORY_COORDS,
  TerritorySimulation,
  type PolygonValidationResult,
  type TerritoryPhoneScreen,
  type TerritorySimulationState,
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

export class TerritoryRunnerScene implements SectionViewportScene {
  public readonly id: StageId = 'territory';
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(42, 1.5, 0.1, 140);
  public readonly clearColor = 0x161c24;
  public readonly clearAlpha = 1;

  public readonly group = new THREE.Group();

  private readonly tracker = new ResourceTracker();
  private readonly sim = new TerritorySimulation();

  private isMobile = false;
  private isActive = false;
  private viewportAspect = 1.5;
  private pointerX = 0;
  private pointerY = 0;

  // Runner & AnimationMixer
  private readonly runnerGroup = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private readonly actions: Partial<Record<RunnerClipName, THREE.AnimationAction>> = {};
  private activeAction: THREE.AnimationAction | null = null;
  private activeClipName: RunnerClipName = 'Idle';
  private turnAction: THREE.AnimationAction | null = null;
  private startSequencePending = false;
  private startTimeoutTimer = 0;

  // Smartphone mockup & screenshots
  private readonly phoneGroup = new THREE.Group();
  private screenMesh: THREE.Mesh | null = null;
  private readonly screenTextures: Record<TerritoryPhoneScreen, THREE.Texture>;
  private currentPhoneScreen: TerritoryPhoneScreen = 'home';

  // Route & Territory Polygons
  private readonly routeLine: THREE.Line;
  private readonly routePositions: Float32Array;
  private readonly maxTrailPts = 200;
  private playerPoly: THREE.Mesh | null = null;
  private playerBorder: THREE.LineLoop | null = null;
  private polyAnim = 0;

  // Start / Snap-to-Close beacon
  private readonly beaconRing: THREE.Mesh;
  private readonly beaconMat: THREE.MeshBasicMaterial;
  private readonly beaconCore: THREE.Mesh;

  // Smooth Camera Rig
  private viewMode: TerritoryViewMode = 'overview';
  private readonly camCurrentPos = new THREE.Vector3(3.8, 5.2, 8.8);
  private readonly camCurrentLook = new THREE.Vector3(0.4, 0.3, 0.4);
  private readonly camTargetPos = new THREE.Vector3(3.8, 5.2, 8.8);
  private readonly camTargetLook = new THREE.Vector3(0.4, 0.3, 0.4);
  private cameraInitialized = false;

  private lastPhase: TerritorySimulationState['phase'] = 'READY';

  constructor(isMobile = false) {
    this.isMobile = isMobile;
    this.scene.add(this.group);

    this.setupLighting();

    const loader = new THREE.TextureLoader();
    this.screenTextures = {
      home: this.tracker.trackTexture(loader.load('./assets/territory/home_screen.png')),
      live: this.tracker.trackTexture(loader.load('./assets/territory/live_run.png')),
      map: this.tracker.trackTexture(loader.load('./assets/territory/map_screen.png')),
      tools: this.tracker.trackTexture(loader.load('./assets/territory/tools_sheet.png')),
    };
    Object.values(this.screenTextures).forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;
    });

    // Build Cartographic Urban Park & Neighborhood Environment
    this.buildParkEnvironment();

    // Build Rival Territory Polygon
    this.buildRivalPolygon(RIVAL_TERRITORY_COORDS);

    // Build Start / Snap-to-Close Beacon at loop origin
    const startPt = DEFAULT_PARK_LOOP_WAYPOINTS[0];
    const ringGeo = this.tracker.trackGeometry(new THREE.RingGeometry(0.18, 0.28, 32));
    ringGeo.rotateX(-Math.PI / 2);
    this.beaconMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    this.beaconRing = new THREE.Mesh(ringGeo, this.beaconMat);
    this.beaconRing.position.set(startPt[0], 0.03, startPt[1]);
    this.group.add(this.beaconRing);

    const coreGeo = this.tracker.trackGeometry(new THREE.CircleGeometry(0.11, 24));
    coreGeo.rotateX(-Math.PI / 2);
    const coreMat = this.tracker.trackMaterial(new THREE.MeshBasicMaterial({ color: 0xfafafa }));
    this.beaconCore = new THREE.Mesh(coreGeo, coreMat);
    this.beaconCore.position.set(startPt[0], 0.035, startPt[1]);
    this.group.add(this.beaconCore);

    // Live GPS Route Trail (initially empty: drawRange 0)
    this.routePositions = new Float32Array(this.maxTrailPts * 3);
    const rGeo = this.tracker.trackGeometry(new THREE.BufferGeometry());
    rGeo.setAttribute('position', new THREE.BufferAttribute(this.routePositions, 3));
    rGeo.setDrawRange(0, 0);
    const rMat = this.tracker.trackMaterial(new THREE.LineBasicMaterial({ color: 0x10b981 }));
    this.routeLine = new THREE.Line(rGeo, rMat);
    this.group.add(this.routeLine);

    // Load Rigged Athletic Human Runner (6 NLA animation clips)
    this.runnerGroup.scale.setScalar(0.75);
    const initState = this.sim.getState();
    this.runnerGroup.position.set(initState.runnerWorldPos[0], 0.02, initState.runnerWorldPos[1]);
    this.runnerGroup.rotation.y = initState.runnerHeadingRad;
    this.group.add(this.runnerGroup);

    const gltfLoader = new GLTFLoader();
    gltfLoader.load('./models/human_runner.glb', (gltf) => {
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      this.tracker.trackObject(gltf.scene);
      this.runnerGroup.add(gltf.scene);
      this.setupAnimations(gltf.scene, gltf.animations);
    });

    // Load Smartphone Mockup (stand upright facing camera with subtle tilt)
    this.phoneGroup.position.set(isMobile ? 2.4 : 4.2, isMobile ? 1.55 : 1.45, 0.6);
    this.phoneGroup.scale.setScalar(1.85);
    this.group.add(this.phoneGroup);

    gltfLoader.load('./models/smartphone.glb', (gltf) => {
      // smartphone.glb is modeled flat on XZ (+Y screen up); rotate +90deg on X so screen faces +Z
      gltf.scene.rotation.x = Math.PI / 2 - 0.16;
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && obj.name === 'PhoneScreenMesh') {
          this.screenMesh = obj as THREE.Mesh;
          const mat = this.tracker.trackMaterial(
            new THREE.MeshBasicMaterial({ map: this.screenTextures[this.currentPhoneScreen] })
          );
          this.screenMesh.material = mat;
        }
      });
      this.tracker.trackObject(gltf.scene);
      this.phoneGroup.add(gltf.scene);
    });

    // Subscribe to simulation state changes
    this.sim.subscribe((state) => this.onSimulationState(state));
  }

  public init(ctx: ViewportContext): void {
    this.isMobile = ctx.isMobile;
    if (ctx.envTexture) {
      this.scene.environment = ctx.envTexture;
    }
    this.phoneGroup.position.set(this.isMobile ? 2.4 : 4.2, this.isMobile ? 1.55 : 1.45, 0.6);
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
    const hemi = new THREE.HemisphereLight(0xeef2f7, 0x2d3a30, 0.68);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4e0, 1.05);
    sun.position.set(7.5, 12.0, 6.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 32;
    sun.shadow.camera.left = -7;
    sun.shadow.camera.right = 7;
    sun.shadow.camera.top = 7;
    sun.shadow.camera.bottom = -7;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.25);
    rim.position.set(-6, 5, -6);
    this.scene.add(rim);
  }

  private buildParkEnvironment(): void {
    // 1. Cartographic Ground Plane (11.2 × 11.2 world units = 392m × 392m)
    const mapTex = this.tracker.trackTexture(this.createNeighborhoodMap());
    const mapGeo = this.tracker.trackGeometry(new THREE.PlaneGeometry(11.2, 11.2));
    const mapMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.88, metalness: 0.03 })
    );
    const mapMesh = new THREE.Mesh(mapGeo, mapMat);
    mapMesh.rotation.x = -Math.PI / 2;
    mapMesh.receiveShadow = true;
    this.group.add(mapMesh);

    // 2. Raised 3D Park Grass Lawn & Pond
    const lawnGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(3.15, 3.22, 0.025, 48));
    const lawnMat = this.tracker.trackMaterial(new THREE.MeshStandardMaterial({ color: 0xb7d1b5, roughness: 0.92 }));
    const lawn = new THREE.Mesh(lawnGeo, lawnMat);
    lawn.position.set(1.65, 0.008, 1.65);
    lawn.receiveShadow = true;
    this.group.add(lawn);

    const pondGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(0.78, 0.78, 0.03, 32));
    const pondMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x7cb5d2, roughness: 0.18, metalness: 0.15 })
    );
    const pond = new THREE.Mesh(pondGeo, pondMat);
    pond.position.set(1.72, 0.012, 1.72);
    pond.scale.set(1.25, 1, 0.85);
    pond.receiveShadow = true;
    this.group.add(pond);

    // 3. Curved 3D Park Running Track Ribbon matching DEFAULT_PARK_LOOP_WAYPOINTS
    const curvePts = DEFAULT_PARK_LOOP_WAYPOINTS.map(([x, z]) => new THREE.Vector3(x, 0.022, z));
    const pathCurve = new THREE.CatmullRomCurve3(curvePts, true);
    const pathSamples = pathCurve.getSpacedPoints(120);
    const pathShape = new THREE.Shape();
    const halfW = 0.22;
    const leftPts: THREE.Vector2[] = [];
    const rightPts: THREE.Vector2[] = [];
    for (let i = 0; i < pathSamples.length - 1; i++) {
      const curr = pathSamples[i];
      const next = pathSamples[(i + 1) % (pathSamples.length - 1)];
      const tx = next.x - curr.x;
      const tz = next.z - curr.z;
      const len = Math.max(1e-5, Math.hypot(tx, tz));
      const nx = -tz / len;
      const nz = tx / len;
      leftPts.push(new THREE.Vector2(curr.x + nx * halfW, -(curr.z + nz * halfW)));
      rightPts.push(new THREE.Vector2(curr.x - nx * halfW, -(curr.z - nz * halfW)));
    }
    if (leftPts.length > 2) {
      pathShape.moveTo(leftPts[0].x, leftPts[0].y);
      for (let i = 1; i < leftPts.length; i++) pathShape.lineTo(leftPts[i].x, leftPts[i].y);
      pathShape.closePath();
      const hole = new THREE.Path();
      hole.moveTo(rightPts[0].x, rightPts[0].y);
      for (let i = rightPts.length - 1; i >= 0; i--) hole.lineTo(rightPts[i].x, rightPts[i].y);
      hole.closePath();
      pathShape.holes.push(hole);

      const trackGeo = this.tracker.trackGeometry(new THREE.ExtrudeGeometry(pathShape, { depth: 0.018, bevelEnabled: false }));
      trackGeo.rotateX(-Math.PI / 2);
      const trackMat = this.tracker.trackMaterial(new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.85 }));
      const trackMesh = new THREE.Mesh(trackGeo, trackMat);
      trackMesh.position.y = 0.01;
      trackMesh.receiveShadow = true;
      this.group.add(trackMesh);
    }

    // 4. Detailed Multi-Tier Park Trees
    const trunkGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(0.045, 0.075, 0.42, 8));
    const crownLowGeo = this.tracker.trackGeometry(new THREE.IcosahedronGeometry(0.28, 1));
    const crownHighGeo = this.tracker.trackGeometry(new THREE.IcosahedronGeometry(0.20, 1));

    const trunkMat = this.tracker.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }));
    const crownMatA = this.tracker.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.82 }));
    const crownMatB = this.tracker.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x40916c, roughness: 0.80 }));

    const treeCoords: [number, number, number][] = [
      [-2.9, -0.3, 1.0],
      [-0.6, -2.5, 1.1],
      [2.5, -2.6, 0.95],
      [4.1, 2.3, 1.05],
      [3.7, 3.8, 0.9],
      [-1.1, 3.9, 1.1],
      [-2.6, 2.8, 0.95],
      [1.3, 1.1, 0.82],
      [2.4, 2.2, 0.85],
    ];
    treeCoords.forEach(([tx, tz, sc], idx) => {
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      tree.scale.setScalar(sc);

      const tr = new THREE.Mesh(trunkGeo, trunkMat);
      tr.position.y = 0.21;
      tr.castShadow = true;

      const c1 = new THREE.Mesh(crownLowGeo, idx % 2 === 0 ? crownMatA : crownMatB);
      c1.position.y = 0.52;
      c1.castShadow = true;

      const c2 = new THREE.Mesh(crownHighGeo, idx % 2 === 0 ? crownMatB : crownMatA);
      c2.position.set(0.05, 0.72, -0.04);
      c2.castShadow = true;

      tree.add(tr, c1, c2);
      this.group.add(tree);
    });

    // 5. Small Neighborhood Buildings along outer street blocks
    const bldgConcrete = this.tracker.trackMaterial(new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.85 }));
    const bldgWarm = this.tracker.trackMaterial(new THREE.MeshStandardMaterial({ color: 0xc8beb0, roughness: 0.86 }));
    const bldgRoof = this.tracker.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.8 }));

    const buildings: [number, number, number, number, number][] = [
      [-4.3, -4.4, 1.2, 0.85, 0.9],
      [-2.1, -4.4, 1.5, 0.65, 0.85],
      [1.6, -4.3, 1.4, 1.05, 0.95],
      [-4.4, 1.2, 0.95, 0.75, 1.4],
      [-4.4, 3.5, 1.0, 0.95, 1.2],
      [4.3, -2.5, 0.95, 0.8, 1.3],
    ];
    buildings.forEach(([bx, bz, bw, bh, bd], idx) => {
      const bGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(bw, bh, bd));
      const bMesh = new THREE.Mesh(bGeo, idx % 2 === 0 ? bldgConcrete : bldgWarm);
      bMesh.position.set(bx, bh * 0.5, bz);
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;

      const rGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(bw * 0.92, 0.05, bd * 0.92));
      const rMesh = new THREE.Mesh(rGeo, bldgRoof);
      rMesh.position.set(bx, bh + 0.025, bz);
      this.group.add(bMesh, rMesh);
    });

    // 6. Street Furniture (Park Benches & Path Lamps)
    const benchMat = this.tracker.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x7c5a3e, roughness: 0.82 }));
    const lampPoleMat = this.tracker.trackMaterial(new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.45, metalness: 0.6 }));
    const lampGlowMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.55 })
    );

    const benchCoords: [number, number, number][] = [
      [1.6, -0.35, 0.1],
      [3.75, 1.4, Math.PI * 0.5],
      [0.9, 3.45, -0.2],
    ];
    for (const [bx, bz, rot] of benchCoords) {
      const bGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.28, 0.07, 0.11));
      const bench = new THREE.Mesh(bGeo, benchMat);
      bench.position.set(bx, 0.055, bz);
      bench.rotation.y = rot;
      bench.castShadow = true;
      this.group.add(bench);
    }

    const lampCoords: [number, number][] = [
      [-0.2, 0.55],
      [3.55, 0.25],
      [2.65, 3.55],
    ];
    for (const [lx, lz] of lampCoords) {
      const poleGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(0.018, 0.024, 0.55, 8));
      const pole = new THREE.Mesh(poleGeo, lampPoleMat);
      pole.position.set(lx, 0.275, lz);
      pole.castShadow = true;

      const bulbGeo = this.tracker.trackGeometry(new THREE.SphereGeometry(0.045, 10, 8));
      const bulb = new THREE.Mesh(bulbGeo, lampGlowMat);
      bulb.position.set(lx, 0.57, lz);
      this.group.add(pole, bulb);
    }
  }

  private createNeighborhoodMap(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 1024;
    const ctx = c.getContext('2d');
    if (ctx) {
      // Cartographic muted stone base (prevents overexposure)
      ctx.fillStyle = '#dcd7ca';
      ctx.fillRect(0, 0, 1024, 1024);

      // Subtle metric grid lines
      ctx.strokeStyle = 'rgba(120, 113, 108, 0.10)';
      ctx.lineWidth = 1;
      for (let g = 0; g <= 1024; g += 64) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, 1024);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(1024, g);
        ctx.stroke();
      }

      // Parkland Greens
      ctx.fillStyle = '#cbe0ca';
      ctx.beginPath();
      ctx.ellipse(660, 660, 290, 260, 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Sidewalks & Neighborhood Streets
      ctx.strokeStyle = '#d1ccc0';
      ctx.lineWidth = 34;
      for (const p of [200, 480, 880]) {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, 1024);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(1024, p);
        ctx.stroke();
      }

      ctx.strokeStyle = '#f8f7f3';
      ctx.lineWidth = 22;
      for (const p of [200, 480, 880]) {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, 1024);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(1024, p);
        ctx.stroke();
      }

      // Subtle architectural lot outlines
      ctx.fillStyle = '#dcd7cb';
      for (const [bx, by, bw, bh] of [
        [60, 60, 110, 100],
        [250, 70, 170, 95],
        [60, 250, 110, 170],
        [250, 250, 160, 160],
      ]) {
        ctx.fillRect(bx, by, bw, bh);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildRivalPolygon(coords: readonly [number, number][]): void {
    const shape = new THREE.Shape();
    coords.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
    shape.closePath();

    const geo = this.tracker.trackGeometry(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }));
    geo.rotateX(-Math.PI / 2);
    const mat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xef4444, transparent: true, opacity: 0.42, roughness: 0.6 })
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.015;
    this.group.add(mesh);

    const bPts = coords.map(([x, z]) => new THREE.Vector3(x, 0.1, z));
    const bGeo = this.tracker.trackGeometry(new THREE.BufferGeometry().setFromPoints(bPts));
    const bMat = this.tracker.trackMaterial(new THREE.LineBasicMaterial({ color: 0xdc2626 }));
    this.group.add(new THREE.LineLoop(bGeo, bMat));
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

  private onSimulationState(state: TerritorySimulationState): void {
    // Sync runner position & forward tangent orientation
    this.runnerGroup.position.set(state.runnerWorldPos[0], 0.02, state.runnerWorldPos[1]);

    // Sync route trail
    const trailCount = Math.min(state.routeTrail.length, this.maxTrailPts);
    for (let i = 0; i < trailCount; i++) {
      this.routePositions[i * 3] = state.routeTrail[i][0];
      this.routePositions[i * 3 + 1] = 0.055;
      this.routePositions[i * 3 + 2] = state.routeTrail[i][1];
    }
    this.routeLine.geometry.setDrawRange(0, trailCount >= 2 ? trailCount : 0);
    (this.routeLine.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    // Sync captured polygon ONLY when loop closes or reset clears it
    if (!state.capturedPolygon && this.playerPoly) {
      this.clearCapturedPolygonMesh();
    } else if (state.capturedPolygon && !this.playerPoly) {
      this.buildCapturedPolygonMesh(state.capturedPolygon);
    }

    // Sync phone screenshot with simulation progress
    if (state.recommendedPhoneScreen !== this.currentPhoneScreen) {
      this.setPhoneScreen(state.recommendedPhoneScreen);
    }

    // Sync animation clip on phase transitions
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

  private buildCapturedPolygonMesh(coords: readonly [number, number][]): void {
    this.clearCapturedPolygonMesh();
    if (coords.length < 3) return;

    const shape = new THREE.Shape();
    coords.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.11, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x10b981, transparent: true, opacity: 0.48, roughness: 0.55 })
    );
    this.playerPoly = new THREE.Mesh(geo, mat);
    this.playerPoly.position.y = 0.018;
    this.playerPoly.scale.y = 0.01;
    this.group.add(this.playerPoly);

    const bPts = coords.map(([x, z]) => new THREE.Vector3(x, 0.135, z));
    const bGeo = new THREE.BufferGeometry().setFromPoints(bPts);
    const bMat = this.tracker.trackMaterial(new THREE.LineBasicMaterial({ color: 0x059669 }));
    this.playerBorder = new THREE.LineLoop(bGeo, bMat);
    this.group.add(this.playerBorder);

    this.polyAnim = 0;
  }

  public startDemo(): void {
    this.sim.startRun();
  }

  public reset(): void {
    this.sim.reset();
    this.clearCapturedPolygonMesh();
    this.setPhoneScreen('home');
  }

  public extrudeLoopPolygon(coords: [number, number][]): number {
    this.clearCapturedPolygonMesh();
    const res: PolygonValidationResult = this.sim.captureCustomPolygon(coords);
    return res.areaSqM;
  }

  public setPhoneScreen(mode: TerritoryPhoneScreen): void {
    this.currentPhoneScreen = mode;
    if (this.screenMesh && this.screenMesh.material instanceof THREE.MeshBasicMaterial) {
      this.screenMesh.material.map = this.screenTextures[mode];
      this.screenMesh.material.needsUpdate = true;
    }
  }

  public setViewMode(mode: TerritoryViewMode): void {
    this.viewMode = mode;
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

  private updateCameraTargets(): void {
    const aspectScale = this.viewportAspect < 1.0 ? 1.0 / Math.max(0.55, this.viewportAspect) : 1.0;
    const state = this.sim.getState();
    const rx = state.runnerWorldPos[0];
    const rz = state.runnerWorldPos[1];

    if (this.viewMode === 'runner') {
      // Follow Runner: smooth chase camera behind & above runner facing forward tangent
      const fwdX = Math.sin(state.runnerHeadingRad);
      const fwdZ = Math.cos(state.runnerHeadingRad);
      this.camTargetPos.set(rx - fwdX * 2.8, 1.95, rz - fwdZ * 2.8);
      this.camTargetLook.set(rx + fwdX * 1.4, 0.72, rz + fwdZ * 1.4);
      return;
    }

    if (this.viewMode === 'topdown') {
      // GPS Map: crisp cartographic top-down view bounded cleanly to park
      this.camTargetPos.set(0.4, 13.0 * aspectScale, 1.2);
      this.camTargetLook.set(0.4, 0.0, 0.8);
      return;
    }

    if (this.viewMode === 'phone') {
      const px = this.phoneGroup.position.x;
      const py = this.phoneGroup.position.y;
      const pz = this.phoneGroup.position.z;
      this.camTargetPos.set(px - 0.85, py + 0.12, pz + 5.6 * aspectScale);
      this.camTargetLook.set(px, py, pz);
      return;
    }

    // Overview: bounded 3/4 park + runner + upright smartphone framing
    const ptrX = this.isActive ? this.pointerX * 0.35 : 0;
    const ptrY = this.isActive ? this.pointerY * 0.2 : 0;
    this.camTargetPos.set(
      (this.isMobile ? 2.0 : 3.4) + ptrX,
      (this.isMobile ? 6.6 : 5.8) * aspectScale + ptrY,
      (this.isMobile ? 11.2 : 10.2) * aspectScale
    );
    this.camTargetLook.set(this.isMobile ? 0.5 : 0.9, 0.45, 0.5);
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const safeDt = Math.min(dt, 0.05);
    const speedMult = reducedMotion ? 0.35 : 1.0;

    // 1. Step simulation state machine
    this.sim.step(safeDt * speedMult);
    const state = this.sim.getState();

    // 2. Transition Start -> Run after brief push-off
    if (this.startSequencePending) {
      this.startTimeoutTimer += safeDt * speedMult;
      if (this.startTimeoutTimer >= 0.35) {
        this.startSequencePending = false;
        this.fadeToClip('Run', 0.18);
      }
    }

    // 3. Velocity-synced stride & smooth forward-facing tangent orientation
    if (this.actions.Run && this.activeClipName === 'Run') {
      const strideScale = THREE.MathUtils.clamp(state.runnerSpeedWorld * 1.45, 0.85, 2.35);
      this.actions.Run.timeScale = strideScale * speedMult;
    }

    if (this.turnAction) {
      const turnWeight =
        this.activeClipName === 'Run'
          ? THREE.MathUtils.clamp(Math.abs(state.turnRateRadPerSec) * 0.55, 0, 0.55)
          : 0;
      this.turnAction.setEffectiveWeight(turnWeight);
    }

    if (this.mixer) {
      this.mixer.update(safeDt * (this.activeClipName === 'Run' ? 1.0 : speedMult));
    }

    // Smoothly slerp runner orientation toward path tangent
    const targetQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      state.runnerHeadingRad
    );
    this.runnerGroup.quaternion.slerp(targetQuat, 1 - Math.exp(-12 * safeDt));

    // 4. Snap-to-Close beacon pulse
    if (state.snapToCloseActive) {
      const pulse = 1 + Math.sin(elapsed * 8) * 0.28;
      this.beaconRing.scale.setScalar(pulse);
      this.beaconMat.color.setHex(0xfafafa);
      this.beaconMat.opacity = 0.92;
    } else {
      const idlePulse = 1 + Math.sin(elapsed * 2.2) * 0.08;
      this.beaconRing.scale.setScalar(idlePulse);
      this.beaconMat.color.setHex(0x10b981);
      this.beaconMat.opacity = 0.65;
    }

    // 5. Phone subtle float
    const basePhoneY = this.isMobile ? 1.55 : 1.45;
    this.phoneGroup.position.y = basePhoneY + Math.sin(elapsed * 1.1 * speedMult) * 0.04;
    this.phoneGroup.rotation.y = -0.32 + Math.sin(elapsed * 0.45 * speedMult) * 0.06;

    // 6. Captured polygon extrusion animation
    if (this.playerPoly && this.polyAnim < 1) {
      this.polyAnim = Math.min(1, this.polyAnim + safeDt * 1.9);
      this.playerPoly.scale.y = Math.max(0.01, 1 - Math.pow(1 - this.polyAnim, 3));
    }

    // 7. Smooth camera interpolation
    this.updateCameraTargets();
    if (!this.cameraInitialized) {
      this.camCurrentPos.copy(this.camTargetPos);
      this.camCurrentLook.copy(this.camTargetLook);
      this.cameraInitialized = true;
    } else {
      const camAlpha = 1 - Math.exp(-6.5 * safeDt);
      this.camCurrentPos.lerp(this.camTargetPos, camAlpha);
      this.camCurrentLook.lerp(this.camTargetLook, camAlpha);
    }
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);
  }

  public dispose(): void {
    this.clearCapturedPolygonMesh();
    this.tracker.disposeAll();
  }
}
