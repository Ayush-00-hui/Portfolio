import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface TerritoryDemoState {
  stage: 1 | 2 | 3 | 4;
  stageLabel: string;
  areaSqM: number;
}

/**
 * Territory Runner — Product Launch Showcase
 * Centerpiece: Blender-modeled beveled smartphone displaying genuine app screenshots,
 * paired with a clean cartographic map, luminous GPS route, and real Shoelace
 * closed-polygon 3D extrusion (zero traffic simulation).
 */
export class TerritoryShowcase {
  public readonly group = new THREE.Group();

  private readonly phoneGroup = new THREE.Group();
  private screenMesh: THREE.Mesh | null = null;
  private readonly screenTextures: Record<'map' | 'live' | 'home', THREE.Texture>;

  private readonly mapMesh: THREE.Mesh;
  private readonly mapTexture: THREE.CanvasTexture;
  private readonly runnerBeacon: THREE.Mesh;
  private readonly snapRing: THREE.Mesh;
  private readonly routeLine: THREE.Line;
  private readonly routePositions: Float32Array;
  private readonly maxPts = 120;
  private ptCount = 0;

  private playerPoly: THREE.Mesh | null = null;
  private playerBorder: THREE.LineLoop | null = null;
  private polyAnim = 0;

  private phase = 0;
  private demoStage: 1 | 2 | 3 | 4 = 1;
  private currentArea = 18400;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor(isMobile: boolean) {
    const loader = new THREE.TextureLoader();
    this.screenTextures = {
      map: loader.load('./assets/territory/map_screen.png'),
      live: loader.load('./assets/territory/live_run.png'),
      home: loader.load('./assets/territory/home_screen.png'),
    };
    Object.values(this.screenTextures).forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = true;
    });

    // 1. Clean Cartographic Map Surface
    this.mapTexture = this.createCartographicTexture();
    const mapGeo = new THREE.PlaneGeometry(9.6, 9.6);
    const mapMat = new THREE.MeshStandardMaterial({
      map: this.mapTexture,
      roughness: 0.78,
      metalness: 0.08,
    });
    this.disposableGeos.push(mapGeo);
    this.disposableMats.push(mapMat);
    this.mapMesh = new THREE.Mesh(mapGeo, mapMat);
    this.mapMesh.rotation.x = -Math.PI / 2;
    this.group.add(this.mapMesh);

    // Subtle Map Plinth Rim
    const rimGeo = new THREE.BoxGeometry(9.9, 0.2, 9.9);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x1c1e24, roughness: 0.6, metalness: 0.4 });
    this.disposableGeos.push(rimGeo);
    this.disposableMats.push(rimMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = -0.12;
    this.group.add(rim);

    // 2. Rival Territory Polygon (Static Red Zone with Shield Border)
    this.buildRivalPolygon([
      [-3.4, -3.2], [-1.1, -3.4], [-0.8, -1.2], [-3.2, -0.9],
    ]);

    // 3. Luminous Runner + Snap-to-Close Ring + GPS Polyline
    const rGeo = new THREE.SphereGeometry(0.15, 16, 16);
    const rMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const ringGeo = new THREE.RingGeometry(0.28, 0.36, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    this.disposableGeos.push(rGeo, ringGeo);
    this.disposableMats.push(rMat, ringMat);

    this.runnerBeacon = new THREE.Mesh(rGeo, rMat);
    this.snapRing = new THREE.Mesh(ringGeo, ringMat);
    this.snapRing.position.y = 0.03;
    this.group.add(this.runnerBeacon, this.snapRing);

    this.routePositions = new Float32Array(this.maxPts * 3);
    const routeGeo = new THREE.BufferGeometry();
    routeGeo.setAttribute('position', new THREE.BufferAttribute(this.routePositions, 3));
    const routeMat = new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.95 });
    this.disposableGeos.push(routeGeo);
    this.disposableMats.push(routeMat);
    this.routeLine = new THREE.Line(routeGeo, routeMat);
    this.group.add(this.routeLine);

    // Default initial polygon
    this.extrudePlayerPolygon([
      [0.4, 0.4], [3.1, 0.6], [2.9, 3.0], [0.6, 2.8],
    ]);

    // 4. Blender-modeled Flagship Smartphone
    this.phoneGroup.position.set(isMobile ? 0 : 4.2, isMobile ? 2.4 : 1.75, 0.9);
    this.phoneGroup.scale.setScalar(2.15);
    this.group.add(this.phoneGroup);

    const gltfLoader = new GLTFLoader();
    gltfLoader.load('./models/smartphone.glb', (gltf) => {
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && obj.name === 'PhoneScreenMesh') {
          this.screenMesh = obj as THREE.Mesh;
          const mat = new THREE.MeshBasicMaterial({ map: this.screenTextures.map });
          this.screenMesh.material = mat;
        }
      });
      this.phoneGroup.add(gltf.scene);
    });
  }

  private createCartographicTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 1024;
    const ctx = c.getContext('2d');
    if (ctx) {
      // Warm architectural map paper / slate dark-cartography
      ctx.fillStyle = '#181c24';
      ctx.fillRect(0, 0, 1024, 1024);

      // Park Zones (muted sage-emerald)
      ctx.fillStyle = '#192a24';
      ctx.fillRect(110, 560, 260, 220);
      ctx.fillRect(640, 130, 230, 190);

      // Subtle Building Footprints (cartographic 2D outlines, NOT cubes!)
      ctx.fillStyle = '#222733';
      for (let gx = 80; gx < 920; gx += 110) {
        for (let gy = 80; gy < 920; gy += 110) {
          if ((gx > 100 && gx < 370 && gy > 550 && gy < 780) || (gx > 630 && gx < 870 && gy > 120 && gy < 320)) continue;
          ctx.fillRect(gx + 16, gy + 16, 62, 48);
        }
      }

      // Arterial Roads
      ctx.strokeStyle = '#2d3444';
      ctx.lineWidth = 22;
      for (const pos of [180, 512, 840]) {
        ctx.beginPath(); ctx.moveTo(pos, 0); ctx.lineTo(pos, 1024); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, pos); ctx.lineTo(1024, pos); ctx.stroke();
      }

      // Pedestrian & Secondary Streets
      ctx.strokeStyle = '#252b38';
      ctx.lineWidth = 8;
      for (let pos = 70; pos < 1024; pos += 110) {
        ctx.beginPath(); ctx.moveTo(pos, 0); ctx.lineTo(pos, 1024); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, pos); ctx.lineTo(1024, pos); ctx.stroke();
      }

      // Subtle Cartographic Labels
      ctx.fillStyle = 'rgba(243, 239, 230, 0.28)';
      ctx.font = '600 18px monospace';
      ctx.fillText('CENTRAL PARK SECTOR', 125, 675);
      ctx.fillText('NORTH PLAZA', 665, 230);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildRivalPolygon(coords: [number, number][]): void {
    const shape = new THREE.Shape();
    coords.forEach(([x, z], idx) => {
      if (idx === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.55,
    });
    this.disposableGeos.push(geo);
    this.disposableMats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.02;
    this.group.add(mesh);
  }

  public extrudePlayerPolygon(coords: [number, number][]): number {
    if (coords.length < 3) return 0;

    // Shoelace area calculation (scaled to demo meters: 1 unit = 50m)
    let area = 0;
    for (let i = 0; i < coords.length; i++) {
      const [x1, z1] = coords[i];
      const [x2, z2] = coords[(i + 1) % coords.length];
      area += x1 * z2 - x2 * z1;
    }
    this.currentArea = Math.round(Math.abs(area) * 0.5 * 2500);

    if (this.playerPoly) {
      this.group.remove(this.playerPoly);
      this.playerPoly.geometry.dispose();
    }
    if (this.playerBorder) {
      this.group.remove(this.playerBorder);
      this.playerBorder.geometry.dispose();
    }

    const shape = new THREE.Shape();
    coords.forEach(([x, z], idx) => {
      if (idx === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.62,
    });
    this.disposableMats.push(mat);
    this.playerPoly = new THREE.Mesh(geo, mat);
    this.playerPoly.position.y = 0.02;
    this.playerPoly.scale.y = 0.01;
    this.group.add(this.playerPoly);

    const borderPts = coords.map(([x, z]) => new THREE.Vector3(x, 0.22, z));
    const bGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
    const bMat = new THREE.LineBasicMaterial({ color: 0x6ee7b7 });
    this.disposableMats.push(bMat);
    this.playerBorder = new THREE.LineLoop(bGeo, bMat);
    this.group.add(this.playerBorder);

    this.polyAnim = 0;
    this.demoStage = 3;
    return this.currentArea;
  }

  public setPhoneScreen(mode: 'map' | 'live' | 'home'): void {
    if (this.screenMesh && this.screenMesh.material instanceof THREE.MeshBasicMaterial) {
      this.screenMesh.material.map = this.screenTextures[mode];
      this.screenMesh.material.needsUpdate = true;
    }
  }

  public startSimulatedRun(): void {
    this.phase = 0;
    this.ptCount = 0;
    this.demoStage = 1;
    const altLoops: [number, number][][] = [
      [[0.4, 0.4], [3.2, 0.5], [3.0, 3.1], [0.5, 2.9]],
      [[-0.8, 0.5], [2.4, 0.4], [2.8, 2.9], [-0.4, 3.2]],
      [[0.2, -3.2], [3.3, -3.0], [3.1, -0.4], [0.4, -0.5]],
    ];
    const picked = altLoops[Math.floor(Math.random() * altLoops.length)];
    this.extrudePlayerPolygon(picked);
  }

  public reset(): void {
    this.phase = 0;
    this.ptCount = 0;
    this.demoStage = 1;
    this.extrudePlayerPolygon([[0.4, 0.4], [3.1, 0.6], [2.9, 3.0], [0.6, 2.8]]);
  }

  public getState(): TerritoryDemoState {
    const labels: Record<1 | 2 | 3 | 4, string> = {
      1: 'STAGE 1 · START RUNNING',
      2: 'STAGE 2 · SNAP-TO-CLOSE',
      3: 'TERRITORY CAPTURED',
      4: 'STAGE 4 · COMPETE & DEFEND',
    };
    return {
      stage: this.demoStage,
      stageLabel: labels[this.demoStage],
      areaSqM: this.currentArea,
    };
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.2 : 1.0;

    // Gentle floating & scroll-friendly rotation on Blender smartphone
    this.phoneGroup.position.y = 1.75 + Math.sin(elapsed * 1.1 * m) * 0.08;
    this.phoneGroup.rotation.y = -0.38 + Math.sin(elapsed * 0.5 * m) * 0.1;

    // Runner tracing loop
    this.phase = (this.phase + dt * 0.22 * m) % 1;
    const rx = 1.75 + Math.cos(this.phase * Math.PI * 2) * 1.35;
    const rz = 1.7 + Math.sin(this.phase * Math.PI * 2) * 1.25;
    this.runnerBeacon.position.set(rx, 0.14, rz);
    this.snapRing.position.set(rx, 0.04, rz);
    this.snapRing.scale.setScalar(1 + Math.sin(elapsed * 4.5 * m) * 0.18);

    if (this.ptCount < this.maxPts) {
      this.routePositions[this.ptCount * 3] = rx;
      this.routePositions[this.ptCount * 3 + 1] = 0.08;
      this.routePositions[this.ptCount * 3 + 2] = rz;
      this.ptCount++;
      this.routeLine.geometry.setDrawRange(0, this.ptCount);
      (this.routeLine.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    if (this.playerPoly && this.polyAnim < 1) {
      this.polyAnim = Math.min(1, this.polyAnim + dt * 1.8);
      const ease = 1 - Math.pow(1 - this.polyAnim, 3);
      this.playerPoly.scale.y = Math.max(0.01, ease);
    }
  }

  public dispose(): void {
    this.mapTexture.dispose();
    Object.values(this.screenTextures).forEach((t) => t.dispose());
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
