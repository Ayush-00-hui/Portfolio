import * as THREE from 'three';

interface VoxelBlock {
  x: number;
  y: number;
  z: number;
  color: number;
}

/**
 * WORLD 01 — THE SANDBOX
 * Original instanced voxel landscape (layered terrain, trees, water, lantern)
 * with interactive Day / Sunset lighting and block placement/removal.
 */
export class VoxelSandbox {
  public readonly group = new THREE.Group();

  private readonly maxBlocks = 260;
  private readonly instancedMesh: THREE.InstancedMesh;
  private readonly blocks: VoxelBlock[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly sunLight: THREE.DirectionalLight;
  private sunsetMode = false;

  private readonly geo: THREE.BoxGeometry;
  private readonly mat: THREE.MeshStandardMaterial;

  constructor() {
    this.geo = new THREE.BoxGeometry(0.48, 0.48, 0.48);
    this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.05 });
    this.instancedMesh = new THREE.InstancedMesh(this.geo, this.mat, this.maxBlocks);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sunLight.position.set(5, 8, 5);
    this.group.add(this.sunLight, this.instancedMesh);

    this.seedIsland();
  }

  private seedIsland(): void {
    this.blocks.length = 0;
    for (let x = -3; x <= 3; x++) {
      for (let z = -3; z <= 3; z++) {
        // Stone base
        this.blocks.push({ x, y: -1, z, color: 0x475569 });
        // Water pool corner
        if (x >= 1 && z >= 1) {
          this.blocks.push({ x, y: 0, z, color: 0x0ea5e9 });
        } else {
          // Layered dirt + grass
          this.blocks.push({ x, y: 0, z, color: 0x2e7d32 });
        }
      }
    }

    // Small Voxel Tree at (-2, 1, -2)
    this.blocks.push({ x: -2, y: 1, z: -2, color: 0x6d4c41 });
    this.blocks.push({ x: -2, y: 2, z: -2, color: 0x6d4c41 });
    for (let lx = -3; lx <= -1; lx++) {
      for (let lz = -3; lz <= -1; lz++) {
        this.blocks.push({ x: lx, y: 3, z: lz, color: 0x15803d });
      }
    }
    this.blocks.push({ x: -2, y: 4, z: -2, color: 0x16a34a });

    // Warm Lantern Pillar
    this.blocks.push({ x: 0, y: 1, z: -1, color: 0x64748b });
    this.blocks.push({ x: 0, y: 2, z: -1, color: 0xf59e0b });

    this.syncInstances();
  }

  private syncInstances(): void {
    const count = Math.min(this.blocks.length, this.maxBlocks);
    this.instancedMesh.count = count;
    for (let i = 0; i < count; i++) {
      const b = this.blocks[i];
      this.dummy.position.set(b.x * 0.5, b.y * 0.5, b.z * 0.5);
      this.dummy.updateMatrix();
      this.instancedMesh.setMatrixAt(i, this.dummy.matrix);
      this.color.setHex(b.color);
      this.instancedMesh.setColorAt(i, this.color);
    }
    this.instancedMesh.instanceMatrix.needsUpdate = true;
    if (this.instancedMesh.instanceColor) this.instancedMesh.instanceColor.needsUpdate = true;
  }

  public addRandomBlock(): void {
    if (this.blocks.length >= this.maxBlocks) return;
    const x = Math.floor(Math.random() * 5) - 2;
    const z = Math.floor(Math.random() * 5) - 2;
    let maxY = 0;
    for (const b of this.blocks) {
      if (b.x === x && b.z === z && b.y > maxY) maxY = b.y;
    }
    const colors = [0x2e7d32, 0xd98a3c, 0x64748b, 0x3b82f6];
    this.blocks.push({ x, y: Math.min(4, maxY + 1), z, color: colors[this.blocks.length % colors.length] });
    this.syncInstances();
  }

  public removeLastBlock(): void {
    if (this.blocks.length <= 98) return;
    this.blocks.pop();
    this.syncInstances();
  }

  public toggleLighting(): boolean {
    this.sunsetMode = !this.sunsetMode;
    if (this.sunsetMode) {
      this.sunLight.color.setHex(0xf97316);
      this.sunLight.intensity = 1.65;
      this.sunLight.position.set(-6, 3, 4);
    } else {
      this.sunLight.color.setHex(0xfff1d6);
      this.sunLight.intensity = 2.2;
      this.sunLight.position.set(5, 8, 5);
    }
    return this.sunsetMode;
  }

  public reset(): void {
    this.seedIsland();
  }

  public update(elapsed: number, _dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.15 : 1.0;
    this.group.rotation.y = elapsed * 0.25 * m;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
