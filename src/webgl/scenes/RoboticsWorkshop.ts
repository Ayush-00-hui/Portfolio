import * as THREE from 'three';

/**
 * 05 — THE ROBOTICS WORKSHOP (IN PROGRESS)
 * Late-night engineering workbench with a partially assembled conceptual robot
 * (compact chassis, wheels, exposed compute deck, sensor mast, wiring)
 * + a subtle Minecraft voxel grass block Easter egg on the workbench corner.
 */
export class RoboticsWorkshop {
  public readonly group = new THREE.Group();

  private readonly chassisGroup = new THREE.Group();
  private readonly computeDeck = new THREE.Group();
  private readonly sensorMast = new THREE.Group();
  private readonly wheelGroup = new THREE.Group();
  private readonly blueprintWire: THREE.LineSegments;
  public readonly voxelEasterEgg: THREE.Mesh;

  private exploded = false;
  private explodeFactor = 0;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];
  private grassTex: THREE.CanvasTexture | null = null;

  constructor() {
    // 1. Brushed-Steel Workbench & Blueprint Mat
    const benchGeo = new THREE.BoxGeometry(8.8, 0.24, 5.6);
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.72, metalness: 0.45 });
    const matGeo = new THREE.PlaneGeometry(5.6, 3.8);
    const matMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    this.disposableGeos.push(benchGeo, matGeo);
    this.disposableMats.push(benchMat, matMat);

    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.y = -0.14;
    const cuttingMat = new THREE.Mesh(matGeo, matMat);
    cuttingMat.rotation.x = -Math.PI / 2;
    cuttingMat.position.y = 0.005;
    this.group.add(bench, cuttingMat);

    const grid = new THREE.GridHelper(5.4, 18, 0x3b82f6, 0x1e293b);
    grid.position.y = 0.01;
    this.group.add(grid);

    // 2. Conceptual Robot — Compact Chassis
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x3f434a, metalness: 0.85, roughness: 0.28 });
    const amberMat = new THREE.MeshStandardMaterial({ color: 0xd98a3c, metalness: 0.65, roughness: 0.35 });
    const pcbMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.4, metalness: 0.3 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.88 });
    this.disposableMats.push(metalMat, amberMat, pcbMat, tireMat);

    const chassisGeo = new THREE.BoxGeometry(1.5, 0.32, 2.0);
    const bpGeo = new THREE.EdgesGeometry(chassisGeo);
    const bpMat = new THREE.LineBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.0 });
    this.disposableGeos.push(chassisGeo, bpGeo);
    this.disposableMats.push(bpMat);

    const chassis = new THREE.Mesh(chassisGeo, metalMat);
    this.blueprintWire = new THREE.LineSegments(bpGeo, bpMat);
    this.chassisGroup.add(chassis, this.blueprintWire);
    this.chassisGroup.position.y = 0.45;
    this.group.add(this.chassisGroup);

    // 3. Mechanical Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    this.disposableGeos.push(wheelGeo);
    for (const [wx, wz] of [[-0.88, -0.68], [0.88, -0.68], [-0.88, 0.68], [0.88, 0.68]]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.28, wz);
      this.wheelGroup.add(w);
    }
    this.group.add(this.wheelGroup);

    // 4. Exposed Compute Deck & Wiring
    const pcbGeo = new THREE.BoxGeometry(1.15, 0.08, 1.35);
    const chipGeo = new THREE.BoxGeometry(0.45, 0.12, 0.45);
    this.disposableGeos.push(pcbGeo, chipGeo);

    const pcb = new THREE.Mesh(pcbGeo, pcbMat);
    const chip = new THREE.Mesh(chipGeo, amberMat);
    chip.position.y = 0.09;
    this.computeDeck.add(pcb, chip);
    this.computeDeck.position.y = 0.68;
    this.group.add(this.computeDeck);

    // 5. Conceptual Sensor Mast
    const mastGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.55, 12);
    const headGeo = new THREE.BoxGeometry(0.55, 0.2, 0.28);
    this.disposableGeos.push(mastGeo, headGeo);

    const mast = new THREE.Mesh(mastGeo, metalMat);
    const head = new THREE.Mesh(headGeo, amberMat);
    head.position.y = 0.34;
    this.sensorMast.add(mast, head);
    this.sensorMast.position.set(0, 0.96, -0.45);
    this.group.add(this.sensorMast);

    // 6. Subtle Minecraft Voxel Grass Block Easter Egg on Workbench Corner
    this.grassTex = this.createVoxelGrassTexture();
    const voxelGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const voxelMat = new THREE.MeshStandardMaterial({ map: this.grassTex, roughness: 0.85 });
    this.disposableGeos.push(voxelGeo);
    this.disposableMats.push(voxelMat);

    this.voxelEasterEgg = new THREE.Mesh(voxelGeo, voxelMat);
    this.voxelEasterEgg.position.set(2.35, 0.16, 1.45);
    this.voxelEasterEgg.rotation.y = 0.42;
    this.group.add(this.voxelEasterEgg);
  }

  private createVoxelGrassTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d');
    if (ctx) {
      // Dirt base
      ctx.fillStyle = '#5c4033';
      ctx.fillRect(0, 0, 32, 32);
      // Grass top band
      ctx.fillStyle = '#2e7d32';
      ctx.fillRect(0, 0, 32, 10);
      for (let i = 0; i < 48; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#388e3c' : '#4a3328';
        ctx.fillRect((i * 7) % 30, i % 2 === 0 ? (i % 8) : 12 + (i % 18), 2, 2);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    return tex;
  }

  public setExploded(enabled: boolean): void {
    this.exploded = enabled;
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.15 : 1.0;
    const target = this.exploded ? 1 : 0;
    this.explodeFactor += (target - this.explodeFactor) * Math.min(1, dt * 5.5);

    this.computeDeck.position.y = 0.68 + this.explodeFactor * 0.65;
    this.sensorMast.position.y = 0.96 + this.explodeFactor * 1.25;
    this.wheelGroup.scale.setScalar(1 + this.explodeFactor * 0.14);

    (this.blueprintWire.material as THREE.LineBasicMaterial).opacity = this.explodeFactor * 0.75;
    this.group.rotation.y = Math.sin(elapsed * 0.22 * m) * 0.22 - 0.25;

    // Gentle Easter-egg shimmer
    this.voxelEasterEgg.rotation.y = 0.42 + Math.sin(elapsed * 0.9 * m) * 0.12;
  }

  public dispose(): void {
    this.grassTex?.dispose();
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
