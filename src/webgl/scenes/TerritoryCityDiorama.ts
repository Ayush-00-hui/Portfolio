import * as THREE from 'three';

interface Vehicle {
  axis: 'x' | 'z';
  lane: number;
  pos: number;
  speed: number;
  color: number;
}

/**
 * 03 — TERRITORY RUNNER: Living 3D Miniature City Diorama + Smartphone Mockup.
 * Includes roads, intersections, varied-height buildings, trees, streetlights,
 * moving vehicles, luminous GPS runner route, extruded polygon territory capture,
 * rival turf, and a 3D smartphone displaying the genuine app screenshot.
 */
export class TerritoryCityDiorama {
  public readonly group = new THREE.Group();

  private readonly cityGroup = new THREE.Group();
  private readonly phoneGroup = new THREE.Group();
  private readonly runnerMesh: THREE.Mesh;
  private readonly routeLine: THREE.Line;
  private readonly routePositions: Float32Array;
  private readonly maxRoutePts = 90;
  private routeCount = 0;

  private capturedPolyMesh: THREE.Mesh | null = null;
  private capturedBorder: THREE.LineLoop | null = null;
  private capturedProgress = 0;

  private readonly vehiclesMesh: THREE.InstancedMesh;
  private readonly vehicles: Vehicle[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  private loopPhase = 0;
  private captureCount = 1;
  private blockShift = 0;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];
  private screenTexture: THREE.Texture | null = null;

  constructor(isMobile: boolean) {
    // 1. Base City Terrain & Road Grid
    const baseGeo = new THREE.BoxGeometry(11.6, 0.3, 11.6);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.88 });
    const roadGeo = new THREE.PlaneGeometry(1.1, 11.2);
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.78 });
    this.disposableGeos.push(baseGeo, roadGeo);
    this.disposableMats.push(baseMat, roadMat);

    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.16;
    this.cityGroup.add(base);

    const avenueOffsets = [-3.4, 0, 3.4];
    for (const off of avenueOffsets) {
      const rNS = new THREE.Mesh(roadGeo, roadMat);
      rNS.rotation.x = -Math.PI / 2;
      rNS.position.set(off, 0.005, 0);

      const rEW = new THREE.Mesh(roadGeo, roadMat);
      rEW.rotation.x = -Math.PI / 2;
      rEW.rotation.z = Math.PI / 2;
      rEW.position.set(0, 0.008, off);
      this.cityGroup.add(rNS, rEW);
    }

    // 2. Instanced City Buildings (Varied heights & warm concrete/slate)
    const bCount = isMobile ? 28 : 44;
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const bMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.25 });
    this.disposableGeos.push(bGeo);
    this.disposableMats.push(bMat);

    const bMesh = new THREE.InstancedMesh(bGeo, bMat, bCount);
    const blockCenters = [
      [-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7],
      [-4.9, -1.7], [4.9, -1.7], [-4.9, 1.7], [4.9, 1.7],
      [-1.7, -4.9], [1.7, -4.9], [-1.7, 4.9], [1.7, 4.9],
    ];

    for (let i = 0; i < bCount; i++) {
      const [cx, cz] = blockCenters[i % blockCenters.length];
      const subX = ((i % 2) - 0.5) * 0.95;
      const subZ = ((Math.floor(i / 12) % 2) - 0.5) * 0.95;
      const h = 0.55 + ((i * 37) % 19) * 0.11;
      const w = 0.68 + (i % 3) * 0.14;
      this.dummy.position.set(cx + subX, h * 0.5, cz + subZ);
      this.dummy.scale.set(w, h, w);
      this.dummy.updateMatrix();
      bMesh.setMatrixAt(i, this.dummy.matrix);
      this.color.setHex(i % 5 === 0 ? 0x2c303a : i % 3 === 0 ? 0x242320 : 0x1c212b);
      bMesh.setColorAt(i, this.color);
    }
    bMesh.instanceMatrix.needsUpdate = true;
    if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
    this.cityGroup.add(bMesh);

    // 3. Instanced Park Trees
    const treeGeo = new THREE.ConeGeometry(0.18, 0.52, 6);
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x1e5c42, roughness: 0.8 });
    this.disposableGeos.push(treeGeo);
    this.disposableMats.push(treeMat);
    const trees = new THREE.InstancedMesh(treeGeo, treeMat, 16);
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const rad = 2.6 + (i % 3) * 1.1;
      this.dummy.position.set(Math.cos(angle) * rad, 0.26, Math.sin(angle) * rad);
      this.dummy.scale.set(1, 0.8 + (i % 3) * 0.25, 1);
      this.dummy.updateMatrix();
      trees.setMatrixAt(i, this.dummy.matrix);
    }
    trees.instanceMatrix.needsUpdate = true;
    this.cityGroup.add(trees);

    // 4. Moving Instanced Vehicles
    const vCount = isMobile ? 8 : 12;
    const vGeo = new THREE.BoxGeometry(0.18, 0.12, 0.34);
    const vMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    this.disposableGeos.push(vGeo);
    this.disposableMats.push(vMat);
    this.vehiclesMesh = new THREE.InstancedMesh(vGeo, vMat, vCount);
    for (let i = 0; i < vCount; i++) {
      this.vehicles.push({
        axis: i % 2 === 0 ? 'x' : 'z',
        lane: avenueOffsets[i % 3],
        pos: ((i / vCount) * 10.4) - 5.2,
        speed: 0.9 + (i % 3) * 0.3,
        color: i % 3 === 0 ? 0xf3efe6 : 0xd98a3c,
      });
    }
    this.cityGroup.add(this.vehiclesMesh);

    // 5. Contrasting Rival Territory (Red Extruded Polygon)
    this.buildRivalTerritory();

    // 6. Luminous Runner + GPS Route Ribbon
    const runnerGeo = new THREE.SphereGeometry(0.16, 12, 12);
    const runnerMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    this.disposableGeos.push(runnerGeo);
    this.disposableMats.push(runnerMat);
    this.runnerMesh = new THREE.Mesh(runnerGeo, runnerMat);
    this.cityGroup.add(this.runnerMesh);

    this.routePositions = new Float32Array(this.maxRoutePts * 3);
    const routeGeo = new THREE.BufferGeometry();
    routeGeo.setAttribute('position', new THREE.BufferAttribute(this.routePositions, 3));
    const routeMat = new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.9 });
    this.disposableGeos.push(routeGeo);
    this.disposableMats.push(routeMat);
    this.routeLine = new THREE.Line(routeGeo, routeMat);
    this.cityGroup.add(this.routeLine);

    this.spawnCapturedPolygon(0);

    // 7. 3D Smartphone Mockup with Genuine App Screenshot
    this.buildPhoneMockup();
    this.phoneGroup.position.set(isMobile ? 0 : 4.8, isMobile ? 2.5 : 1.6, 1.2);
    this.phoneGroup.rotation.y = -0.35;

    this.group.add(this.cityGroup, this.phoneGroup);
  }

  private buildRivalTerritory(): void {
    const shape = new THREE.Shape();
    shape.moveTo(-3.2, -3.2);
    shape.lineTo(-0.3, -3.2);
    shape.lineTo(-0.3, -0.3);
    shape.lineTo(-3.2, -0.3);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.52,
    });
    this.disposableGeos.push(geo);
    this.disposableMats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.04;
    this.cityGroup.add(mesh);
  }

  private spawnCapturedPolygon(shift: number): void {
    if (this.capturedPolyMesh) {
      this.cityGroup.remove(this.capturedPolyMesh);
      this.capturedPolyMesh.geometry.dispose();
    }
    if (this.capturedBorder) {
      this.cityGroup.remove(this.capturedBorder);
      this.capturedBorder.geometry.dispose();
    }

    const ox = shift % 2 === 0 ? 0.3 : -3.1;
    const oz = 0.3;
    const shape = new THREE.Shape();
    shape.moveTo(ox, oz);
    shape.lineTo(ox + 2.8, oz);
    shape.lineTo(ox + 2.8, oz + 2.8);
    shape.lineTo(ox, oz + 2.8);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x065f46,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.62,
    });
    this.disposableMats.push(mat);
    this.capturedPolyMesh = new THREE.Mesh(geo, mat);
    this.capturedPolyMesh.position.y = 0.04;
    this.capturedPolyMesh.scale.y = 0.01;
    this.cityGroup.add(this.capturedPolyMesh);

    const pts = [
      new THREE.Vector3(ox, 0.26, -oz),
      new THREE.Vector3(ox + 2.8, 0.26, -oz),
      new THREE.Vector3(ox + 2.8, 0.26, -(oz + 2.8)),
      new THREE.Vector3(ox, 0.26, -(oz + 2.8)),
    ];
    const bGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const bMat = new THREE.LineBasicMaterial({ color: 0x6ee7b7 });
    this.disposableMats.push(bMat);
    this.capturedBorder = new THREE.LineLoop(bGeo, bMat);
    this.cityGroup.add(this.capturedBorder);

    this.capturedProgress = 0;
  }

  private buildPhoneMockup(): void {
    const bodyGeo = new THREE.BoxGeometry(1.72, 3.45, 0.14);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x181a20, metalness: 0.85, roughness: 0.22 });
    const screenGeo = new THREE.PlaneGeometry(1.56, 3.24);
    const screenMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.disposableGeos.push(bodyGeo, screenGeo);
    this.disposableMats.push(bodyMat, screenMat);

    const loader = new THREE.TextureLoader();
    this.screenTexture = loader.load('./assets/territory/map_screen.png');
    this.screenTexture.colorSpace = THREE.SRGBColorSpace;
    screenMat.map = this.screenTexture;
    screenMat.needsUpdate = true;

    const body = new THREE.Mesh(bodyGeo, bodyMat);
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.z = 0.075;
    this.phoneGroup.add(body, screen);
  }

  public triggerCapture(): void {
    this.blockShift++;
    this.captureCount++;
    this.routeCount = 0;
    this.loopPhase = 0;
    this.spawnCapturedPolygon(this.blockShift);
  }

  public resetDemo(): void {
    this.blockShift = 0;
    this.captureCount = 1;
    this.routeCount = 0;
    this.loopPhase = 0;
    this.spawnCapturedPolygon(0);
  }

  public getCaptureCount(): number {
    return this.captureCount;
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.2 : 1.0;

    this.phoneGroup.position.y = 1.65 + Math.sin(elapsed * 1.1 * m) * 0.1;
    this.phoneGroup.rotation.y = -0.35 + Math.sin(elapsed * 0.5 * m) * 0.12;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      v.pos += dt * v.speed * m;
      if (v.pos > 5.3) v.pos = -5.3;
      if (v.axis === 'x') {
        this.dummy.position.set(v.pos, 0.08, v.lane + 0.18);
        this.dummy.rotation.set(0, Math.PI / 2, 0);
      } else {
        this.dummy.position.set(v.lane - 0.18, 0.08, v.pos);
        this.dummy.rotation.set(0, 0, 0);
      }
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.vehiclesMesh.setMatrixAt(i, this.dummy.matrix);
      this.color.setHex(v.color);
      this.vehiclesMesh.setColorAt(i, this.color);
    }
    this.vehiclesMesh.instanceMatrix.needsUpdate = true;
    if (this.vehiclesMesh.instanceColor) this.vehiclesMesh.instanceColor.needsUpdate = true;

    this.loopPhase = (this.loopPhase + dt * 0.22 * m) % 1;
    const t = this.loopPhase * 4;
    const side = Math.floor(t);
    const local = t - side;
    const min = 0.25, max = 3.15;
    let rx = min, rz = min;
    if (side === 0) { rx = THREE.MathUtils.lerp(min, max, local); rz = min; }
    else if (side === 1) { rx = max; rz = THREE.MathUtils.lerp(min, max, local); }
    else if (side === 2) { rx = THREE.MathUtils.lerp(max, min, local); rz = max; }
    else { rx = min; rz = THREE.MathUtils.lerp(max, min, local); }

    this.runnerMesh.position.set(rx, 0.22, -rz);

    if (this.routeCount < this.maxRoutePts) {
      this.routePositions[this.routeCount * 3] = rx;
      this.routePositions[this.routeCount * 3 + 1] = 0.12;
      this.routePositions[this.routeCount * 3 + 2] = -rz;
      this.routeCount++;
      this.routeLine.geometry.setDrawRange(0, this.routeCount);
      (this.routeLine.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    if (this.capturedPolyMesh && this.capturedProgress < 1) {
      this.capturedProgress = Math.min(1, this.capturedProgress + dt * 1.8);
      const ease = 1 - Math.pow(1 - this.capturedProgress, 3);
      this.capturedPolyMesh.scale.y = Math.max(0.01, ease);
    }
  }

  public dispose(): void {
    this.screenTexture?.dispose();
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
