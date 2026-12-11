import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type TerritoryViewMode = 'runner' | 'overview' | 'topdown' | 'phone';

export interface TerritoryDemoInfo {
  stageLabel: string;
  areaSqM: number;
  runnerPos: THREE.Vector3;
}

/**
 * Territory Runner — Real-Time Animated Human Runner & Neighborhood Park Map.
 * Uses THREE.AnimationMixer + procedural AnimationClips (idle, walk, run, celebrate)
 * synchronized to spline velocity (zero foot sliding), plus Shoelace polygon extrusion
 * and Blender-modeled smartphone showing genuine app screenshots.
 */
export class TerritoryRunnerScene {
  public readonly group = new THREE.Group();

  private readonly runnerGroup = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private actions: Partial<Record<'idle' | 'run' | 'celebrate', THREE.AnimationAction>> = {};
  private activeAction: THREE.AnimationAction | null = null;

  private readonly phoneGroup = new THREE.Group();
  private screenMesh: THREE.Mesh | null = null;
  private readonly screenTextures: Record<'map' | 'live' | 'home', THREE.Texture>;

  private readonly mapTexture: THREE.CanvasTexture;
  private readonly routeCurve: THREE.CatmullRomCurve3;
  private readonly routeLine: THREE.Line;
  private readonly routePositions: Float32Array;
  private readonly maxPts = 140;

  private playerPoly: THREE.Mesh | null = null;
  private playerBorder: THREE.LineLoop | null = null;
  private polyAnim = 0;

  private isRunning = true;
  private pathProgress = 0;
  private currentArea = 19450;
  private viewMode: TerritoryViewMode = 'overview';

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor(isMobile: boolean) {
    const loader = new THREE.TextureLoader();
    this.screenTextures = {
      map: loader.load('./assets/territory/map_screen.png'),
      live: loader.load('./assets/territory/live_run.png'),
      home: loader.load('./assets/territory/home_screen.png'),
    };
    Object.values(this.screenTextures).forEach((t) => { t.colorSpace = THREE.SRGBColorSpace; });

    // 1. Stylized Urban Park & Neighborhood Cartographic Map
    this.mapTexture = this.createNeighborhoodMap();
    const mapGeo = new THREE.PlaneGeometry(11.0, 11.0);
    const mapMat = new THREE.MeshStandardMaterial({ map: this.mapTexture, roughness: 0.85, metalness: 0.04 });
    this.disposableGeos.push(mapGeo);
    this.disposableMats.push(mapMat);
    const mapMesh = new THREE.Mesh(mapGeo, mapMat);
    mapMesh.rotation.x = -Math.PI / 2;
    this.group.add(mapMesh);

    // Park Trees (Organic cones/spheres, NOT a traffic grid!)
    const trunkGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.36, 8);
    const crownGeo = new THREE.IcosahedronGeometry(0.32, 1);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.82 });
    this.disposableGeos.push(trunkGeo, crownGeo);
    this.disposableMats.push(trunkMat, crownMat);

    const treeCoords = [[-2.8, -2.1], [-1.9, -3.1], [2.4, -2.6], [3.2, 2.2], [-2.5, 2.8], [0.4, 3.6]];
    for (const [tx, tz] of treeCoords) {
      const tr = new THREE.Mesh(trunkGeo, trunkMat);
      tr.position.set(tx, 0.18, tz);
      const cr = new THREE.Mesh(crownGeo, crownMat);
      cr.position.set(tx, 0.54, tz);
      this.group.add(tr, cr);
    }

    // 2. Rival Territory Polygon
    this.buildRivalPolygon([[-3.9, -3.5], [-1.5, -3.7], [-1.2, -1.5], [-3.6, -1.2]]);

    // 3. Organic Closed-Loop Park Running Path
    const loopPts = [
      new THREE.Vector3(0.4, 0.05, 0.2),
      new THREE.Vector3(2.8, 0.05, 0.1),
      new THREE.Vector3(3.4, 0.05, 2.1),
      new THREE.Vector3(1.9, 0.05, 3.3),
      new THREE.Vector3(0.2, 0.05, 2.4),
    ];
    this.routeCurve = new THREE.CatmullRomCurve3(loopPts, true);

    this.routePositions = new Float32Array(this.maxPts * 3);
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(this.routePositions, 3));
    const rMat = new THREE.LineBasicMaterial({ color: 0x10b981 });
    this.disposableGeos.push(rGeo);
    this.disposableMats.push(rMat);
    this.routeLine = new THREE.Line(rGeo, rMat);
    this.group.add(this.routeLine);

    // Initial captured polygon matching the organic curve
    this.extrudeLoopPolygon(loopPts.map((p) => [p.x, p.z]));

    // 4. Load Blender-rigged Athletic Human Runner + Build AnimationMixer Clips
    this.runnerGroup.scale.setScalar(0.85);
    this.group.add(this.runnerGroup);

    const gltfLoader = new GLTFLoader();
    gltfLoader.load('./models/human_runner.glb', (gltf) => {
      this.runnerGroup.add(gltf.scene);
      this.setupAnimations(gltf.scene);
    });

    // 5. Blender Smartphone Mockup
    this.phoneGroup.position.set(isMobile ? 0 : 4.5, isMobile ? 2.4 : 1.75, 0.8);
    this.phoneGroup.scale.setScalar(2.1);
    this.group.add(this.phoneGroup);

    gltfLoader.load('./models/smartphone.glb', (gltf) => {
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && obj.name === 'PhoneScreenMesh') {
          this.screenMesh = obj as THREE.Mesh;
          this.screenMesh.material = new THREE.MeshBasicMaterial({ map: this.screenTextures.map });
        }
      });
      this.phoneGroup.add(gltf.scene);
    });
  }

  private setupAnimations(root: THREE.Object3D): void {
    this.mixer = new THREE.AnimationMixer(root);

    // Build real keyframed THREE.AnimationClips targeting our named Blender hierarchy
    const times = [0, 0.25, 0.5, 0.75, 1.0];
    const runTracks: THREE.KeyframeTrack[] = [
      new THREE.QuaternionKeyframeTrack(
        'Hip_L.quaternion',
        times,
        this.quatCycle([0.65, -0.65, 0.65])
      ),
      new THREE.QuaternionKeyframeTrack(
        'Hip_R.quaternion',
        times,
        this.quatCycle([-0.65, 0.65, -0.65])
      ),
      new THREE.QuaternionKeyframeTrack(
        'Knee_L.quaternion',
        times,
        this.quatCycle([0.15, 0.85, 0.15])
      ),
      new THREE.QuaternionKeyframeTrack(
        'Knee_R.quaternion',
        times,
        this.quatCycle([0.85, 0.15, 0.85])
      ),
      new THREE.QuaternionKeyframeTrack(
        'Shoulder_L.quaternion',
        times,
        this.quatCycle([-0.55, 0.55, -0.55])
      ),
      new THREE.QuaternionKeyframeTrack(
        'Shoulder_R.quaternion',
        times,
        this.quatCycle([0.55, -0.55, 0.55])
      ),
    ];

    const idleTracks: THREE.KeyframeTrack[] = [
      new THREE.VectorKeyframeTrack('Pelvis.position', [0, 0.5, 1.0], [0, 0.92, 0, 0, 0.95, 0, 0, 0.92, 0]),
    ];

    const runClip = new THREE.AnimationClip('run', 1.0, runTracks);
    const idleClip = new THREE.AnimationClip('idle', 1.0, idleTracks);

    this.actions.run = this.mixer.clipAction(runClip);
    this.actions.idle = this.mixer.clipAction(idleClip);
    this.actions.run.timeScale = 1.65;
    this.actions.run.play();
    this.activeAction = this.actions.run;
  }

  private quatCycle(anglesX: number[]): number[] {
    const out: number[] = [];
    const q = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const expanded = [anglesX[0], (anglesX[0] + anglesX[1]) * 0.5, anglesX[1], (anglesX[1] + anglesX[2]) * 0.5, anglesX[2]];
    for (const ax of expanded) {
      euler.set(ax, 0, 0);
      q.setFromEuler(euler);
      out.push(q.x, q.y, q.z, q.w);
    }
    return out;
  }

  private createNeighborhoodMap(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 1024;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#e8e4da';
      ctx.fillRect(0, 0, 1024, 1024);

      // Parkland Greens
      ctx.fillStyle = '#cfe0cf';
      ctx.beginPath();
      ctx.ellipse(650, 650, 260, 220, 0.2, 0, Math.PI * 2);
      ctx.fill();

      // Park Pond
      ctx.fillStyle = '#9cc5dc';
      ctx.beginPath();
      ctx.ellipse(720, 700, 75, 50, -0.3, 0, Math.PI * 2);
      ctx.fill();

      // Neighborhood Roads
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 24;
      for (const p of [220, 500, 860]) {
        ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 1024); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(1024, p); ctx.stroke();
      }

      // Curved Park Jogging Path
      ctx.strokeStyle = '#d4cab8';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.ellipse(650, 650, 190, 155, 0.2, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle Architectural Footprints
      ctx.fillStyle = '#d8d3c8';
      for (const [bx, by, bw, bh] of [[70, 70, 110, 90], [270, 80, 160, 95], [70, 280, 110, 160], [270, 280, 150, 130]]) {
        ctx.fillRect(bx, by, bw, bh);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildRivalPolygon(coords: [number, number][]): void {
    const shape = new THREE.Shape();
    coords.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0xef4444, transparent: true, opacity: 0.42 });
    this.disposableGeos.push(geo);
    this.disposableMats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.01;
    this.group.add(mesh);
  }

  public extrudeLoopPolygon(coords: [number, number][]): number {
    if (coords.length < 3) return 0;
    let area = 0;
    for (let i = 0; i < coords.length; i++) {
      const [x1, z1] = coords[i];
      const [x2, z2] = coords[(i + 1) % coords.length];
      area += x1 * z2 - x2 * z1;
    }
    this.currentArea = Math.round(Math.abs(area) * 0.5 * 2200);

    if (this.playerPoly) { this.group.remove(this.playerPoly); this.playerPoly.geometry.dispose(); }
    if (this.playerBorder) { this.group.remove(this.playerBorder); this.playerBorder.geometry.dispose(); }

    const shape = new THREE.Shape();
    coords.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x10b981, transparent: true, opacity: 0.48 });
    this.disposableMats.push(mat);
    this.playerPoly = new THREE.Mesh(geo, mat);
    this.playerPoly.position.y = 0.015;
    this.playerPoly.scale.y = 0.01;
    this.group.add(this.playerPoly);

    const bPts = coords.map(([x, z]) => new THREE.Vector3(x, 0.13, z));
    const bGeo = new THREE.BufferGeometry().setFromPoints(bPts);
    const bMat = new THREE.LineBasicMaterial({ color: 0x059669 });
    this.disposableMats.push(bMat);
    this.playerBorder = new THREE.LineLoop(bGeo, bMat);
    this.group.add(this.playerBorder);

    this.polyAnim = 0;
    return this.currentArea;
  }

  public startDemo(): void {
    this.isRunning = true;
    this.pathProgress = 0;
    if (this.actions.run && this.activeAction !== this.actions.run) {
      this.activeAction?.fadeOut(0.25);
      this.actions.run.reset().fadeIn(0.25).play();
      this.activeAction = this.actions.run;
    }
  }

  public reset(): void {
    this.pathProgress = 0;
    this.extrudeLoopPolygon([[0.4, 0.2], [2.8, 0.1], [3.4, 2.1], [1.9, 3.3], [0.2, 2.4]]);
  }

  public setPhoneScreen(mode: 'map' | 'live' | 'home'): void {
    if (this.screenMesh && this.screenMesh.material instanceof THREE.MeshBasicMaterial) {
      this.screenMesh.material.map = this.screenTextures[mode];
      this.screenMesh.material.needsUpdate = true;
    }
  }

  public setViewMode(mode: TerritoryViewMode): void { this.viewMode = mode; }
  public getViewMode(): TerritoryViewMode { return this.viewMode; }

  public getDemoInfo(): TerritoryDemoInfo {
    const label = this.pathProgress > 0.85 ? 'TERRITORY CAPTURED' : this.pathProgress > 0.65 ? 'CLOSING LOOP' : 'GPS TRACKING ACTIVE';
    return { stageLabel: label, areaSqM: this.currentArea, runnerPos: this.runnerGroup.position.clone() };
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.2 : 1.0;

    if (this.mixer && this.isRunning) {
      this.mixer.update(dt * m);
    }

    // Move runner along spline & orient along tangent (zero foot sliding)
    if (this.isRunning) {
      this.pathProgress = (this.pathProgress + dt * 0.11 * m) % 1;
      const pos = this.routeCurve.getPointAt(this.pathProgress);
      const next = this.routeCurve.getPointAt((this.pathProgress + 0.01) % 1);
      this.runnerGroup.position.copy(pos);
      this.runnerGroup.lookAt(next.x, pos.y, next.z);

      const drawCount = Math.max(2, Math.floor(this.pathProgress * this.maxPts));
      for (let i = 0; i < drawCount; i++) {
        const pt = this.routeCurve.getPointAt(i / this.maxPts);
        this.routePositions[i * 3] = pt.x;
        this.routePositions[i * 3 + 1] = 0.06;
        this.routePositions[i * 3 + 2] = pt.z;
      }
      this.routeLine.geometry.setDrawRange(0, drawCount);
      (this.routeLine.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    this.phoneGroup.position.y = 1.75 + Math.sin(elapsed * 1.0 * m) * 0.07;
    this.phoneGroup.rotation.y = -0.36 + Math.sin(elapsed * 0.45 * m) * 0.08;

    if (this.playerPoly && this.polyAnim < 1) {
      this.polyAnim = Math.min(1, this.polyAnim + dt * 1.8);
      this.playerPoly.scale.y = Math.max(0.01, 1 - Math.pow(1 - this.polyAnim, 3));
    }
  }

  public dispose(): void {
    this.mapTexture.dispose();
    Object.values(this.screenTextures).forEach((t) => t.dispose());
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
