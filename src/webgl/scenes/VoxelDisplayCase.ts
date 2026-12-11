import * as THREE from 'three';

interface VoxelBlock {
  x: number;
  y: number;
  z: number;
  color: number;
}

/**
 * Miniature Voxel Art Installation inside a Glass Display Case.
 * Original procedural geometry & palette (zero proprietary Minecraft assets).
 * Includes layered terrain, small tree, water, tiny house, clouds, and Day/Night toggle.
 */
export class VoxelDisplayCase {
  public readonly group = new THREE.Group();

  private readonly maxBlocks = 240;
  private readonly instanced: THREE.InstancedMesh;
  private readonly blocks: VoxelBlock[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly sunLight: THREE.DirectionalLight;
  private readonly cloudsGroup = new THREE.Group();

  private nightMode = false;
  private userYaw = 0.5;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor() {
    // 1. Museum Glass Display Case + Dark Pedestal
    const pedGeo = new THREE.BoxGeometry(4.4, 0.28, 4.4);
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x16171b, roughness: 0.5, metalness: 0.6 });
    const glassGeo = new THREE.BoxGeometry(4.2, 3.2, 4.2);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const frameGeo = new THREE.EdgesGeometry(glassGeo);
    const frameMat = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.35 });

    this.disposableGeos.push(pedGeo, glassGeo, frameGeo);
    this.disposableMats.push(pedMat, glassMat, frameMat);

    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.68;
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.y = 1.05;
    const frame = new THREE.LineSegments(frameGeo, frameMat);
    frame.position.y = 1.05;
    this.group.add(ped, glass, frame);

    // 2. Instanced Voxel Terrain
    const bGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const bMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    this.disposableGeos.push(bGeo);
    this.disposableMats.push(bMat);
    this.instanced = new THREE.InstancedMesh(bGeo, bMat, this.maxBlocks);
    this.group.add(this.instanced);

    // 3. Atmospheric Clouds
    const cGeo = new THREE.BoxGeometry(0.95, 0.2, 0.55);
    const cMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9, transparent: true, opacity: 0.85 });
    this.disposableGeos.push(cGeo);
    this.disposableMats.push(cMat);
    for (const [cx, cy, cz] of [[-0.9, 2.25, -0.7], [0.85, 2.35, 0.6]]) {
      const cl = new THREE.Mesh(cGeo, cMat);
      cl.position.set(cx, cy, cz);
      this.cloudsGroup.add(cl);
    }
    this.group.add(this.cloudsGroup);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sunLight.position.set(4, 7, 4);
    this.group.add(this.sunLight);

    this.seedWorld();
  }

  private seedWorld(): void {
    this.blocks.length = 0;
    for (let x = -3; x <= 3; x++) {
      for (let z = -3; z <= 3; z++) {
        this.blocks.push({ x, y: -1, z, color: 0x475569 });
        if (x >= 1 && z >= 1) {
          this.blocks.push({ x, y: 0, z, color: 0x38bdf8 });
        } else {
          this.blocks.push({ x, y: 0, z, color: 0x2e7d32 });
        }
      }
    }

    // Small Tree
    this.blocks.push({ x: -2, y: 1, z: -2, color: 0x6d4c41 });
    this.blocks.push({ x: -2, y: 2, z: -2, color: 0x6d4c41 });
    for (let lx = -3; lx <= -1; lx++) {
      for (let lz = -3; lz <= -1; lz++) {
        this.blocks.push({ x: lx, y: 3, z: lz, color: 0x15803d });
      }
    }

    // Tiny House (Walls + Warm Lantern Window + Roof)
    for (const [hx, hz] of [[0, -2], [1, -2], [0, -1], [1, -1]]) {
      this.blocks.push({ x: hx, y: 1, z: hz, color: hx === 0 && hz === -1 ? 0xf59e0b : 0xd6d3d1 });
      this.blocks.push({ x: hx, y: 2, z: hz, color: 0x991b1b });
    }

    this.syncInstances();
  }

  private syncInstances(): void {
    const count = Math.min(this.blocks.length, this.maxBlocks);
    this.instanced.count = count;
    for (let i = 0; i < count; i++) {
      const b = this.blocks[i];
      this.dummy.position.set(b.x * 0.44, b.y * 0.44, b.z * 0.44);
      this.dummy.updateMatrix();
      this.instanced.setMatrixAt(i, this.dummy.matrix);
      this.color.setHex(b.color);
      this.instanced.setColorAt(i, this.color);
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;
  }

  public addBlock(): void {
    if (this.blocks.length >= this.maxBlocks) return;
    const x = Math.floor(Math.random() * 5) - 2;
    const z = Math.floor(Math.random() * 5) - 2;
    let maxY = 0;
    for (const b of this.blocks) if (b.x === x && b.z === z && b.y > maxY) maxY = b.y;
    this.blocks.push({ x, y: Math.min(4, maxY + 1), z, color: 0xd98a3c });
    this.syncInstances();
  }

  public removeBlock(): void {
    if (this.blocks.length <= 114) return;
    this.blocks.pop();
    this.syncInstances();
  }

  public toggleDayNight(): boolean {
    this.nightMode = !this.nightMode;
    if (this.nightMode) {
      this.sunLight.color.setHex(0x60a5fa);
      this.sunLight.intensity = 1.1;
    } else {
      this.sunLight.color.setHex(0xfff1d6);
      this.sunLight.intensity = 2.2;
    }
    return this.nightMode;
  }

  public rotateBy(d: number): void { this.userYaw += d; }
  public reset(): void { this.seedWorld(); }

  public update(elapsed: number, _dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.15 : 1.0;
    this.group.rotation.y = this.userYaw + elapsed * 0.12 * m;
    this.cloudsGroup.position.x = Math.sin(elapsed * 0.35 * m) * 0.25;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
