import * as THREE from 'three';

export interface TrafficTelemetry {
  mode: 'PPO MARL' | 'Fixed-Time';
  avgWaitSec: number;
  throughputIdx: number;
  densityLabel: string;
}

interface VehicleAgent {
  axis: 'NS' | 'EW';
  lane: number; // -1 or +1
  pos: number; // -4.5 .. 4.5
  speed: number;
  colorHex: number;
}

/**
 * Miniature 2x2 Urban Intersection Simulation for Traffic Lights RL.
 * Compares 16-agent PPO adaptive signal control vs Fixed-Time phasing.
 */
export class TrafficWorld {
  public readonly group = new THREE.Group();

  private readonly vehiclesMesh: THREE.InstancedMesh;
  private readonly signalMeshes: THREE.Mesh[] = [];
  private readonly vehicles: VehicleAgent[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  private ppoMode = true;
  private densityMultiplier = 1.0;
  private phaseTimer = 0;
  private nsGreen = true;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor(isMobile: boolean) {
    // 1. Urban Grid Slab & Intersecting Roads
    const slabGeo = new THREE.BoxGeometry(9.6, 0.2, 9.6);
    const slabMat = new THREE.MeshStandardMaterial({ color: 0x0c1016, roughness: 0.85, metalness: 0.2 });
    const roadGeo = new THREE.PlaneGeometry(1.4, 9.4);
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.75 });
    const blockGeo = new THREE.BoxGeometry(2.0, 0.8, 2.0);
    const blockMat = new THREE.MeshStandardMaterial({ color: 0x151a24, roughness: 0.55, metalness: 0.35 });

    this.disposableGeos.push(slabGeo, roadGeo, blockGeo);
    this.disposableMats.push(slabMat, roadMat, blockMat);

    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.y = -0.11;
    this.group.add(slab);

    // 2 N/S roads and 2 E/W roads at -1.8 and +1.8
    for (const offset of [-1.8, 1.8]) {
      const ns = new THREE.Mesh(roadGeo, roadMat);
      ns.rotation.x = -Math.PI / 2;
      ns.position.set(offset, 0.01, 0);

      const ew = new THREE.Mesh(roadGeo, roadMat);
      ew.rotation.x = -Math.PI / 2;
      ew.rotation.z = Math.PI / 2;
      ew.position.set(0, 0.015, offset);

      this.group.add(ns, ew);
    }

    // Instanced Urban City Blocks around intersections
    const blockMesh = new THREE.InstancedMesh(blockGeo, blockMat, 9);
    const coords = [-3.6, 0, 3.6];
    let bIdx = 0;
    for (const bx of coords) {
      for (const bz of coords) {
        const h = 0.5 + ((Math.abs(bx + bz) * 1.3) % 1.4);
        this.dummy.position.set(bx, h * 0.4, bz);
        this.dummy.scale.set(0.85, h, 0.85);
        this.dummy.updateMatrix();
        blockMesh.setMatrixAt(bIdx++, this.dummy.matrix);
      }
    }
    blockMesh.instanceMatrix.needsUpdate = true;
    this.group.add(blockMesh);

    // 2. 4 Intersection Signal Beacons
    const sigGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.45, 10);
    this.disposableGeos.push(sigGeo);
    for (const sx of [-1.8, 1.8]) {
      for (const sz of [-1.8, 1.8]) {
        const sigMat = new THREE.MeshStandardMaterial({
          color: 0x22c55e,
          emissive: 0x22c55e,
          emissiveIntensity: 0.9,
        });
        this.disposableMats.push(sigMat);
        const sig = new THREE.Mesh(sigGeo, sigMat);
        sig.position.set(sx + 0.85, 0.35, sz + 0.85);
        this.signalMeshes.push(sig);
        this.group.add(sig);
      }
    }

    // 3. Instanced Vehicles
    const vCount = isMobile ? 20 : 32;
    const vGeo = new THREE.BoxGeometry(0.32, 0.22, 0.56);
    const vMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.6 });
    this.disposableGeos.push(vGeo);
    this.disposableMats.push(vMat);

    this.vehiclesMesh = new THREE.InstancedMesh(vGeo, vMat, vCount);
    for (let i = 0; i < vCount; i++) {
      const axis = i % 2 === 0 ? 'NS' : 'EW';
      const lane = i % 4 < 2 ? -1.8 : 1.8;
      this.vehicles.push({
        axis,
        lane,
        pos: ((i / vCount) * 9.0) - 4.5,
        speed: 1.5 + (i % 3) * 0.35,
        colorHex: axis === 'NS' ? 0x38bdf8 : 0xe8b86d,
      });
    }
    this.group.add(this.vehiclesMesh);
  }

  public setPpoMode(enabled: boolean): void {
    this.ppoMode = enabled;
  }

  public setDensity(mult: number): void {
    this.densityMultiplier = mult;
  }

  public getTelemetry(): TrafficTelemetry {
    return {
      mode: this.ppoMode ? 'PPO MARL' : 'Fixed-Time',
      avgWaitSec: this.ppoMode ? Number((11.4 * this.densityMultiplier).toFixed(1)) : Number((16.8 * this.densityMultiplier).toFixed(1)),
      throughputIdx: this.ppoMode ? 1.3 : 1.0,
      densityLabel: this.densityMultiplier > 1.2 ? 'HIGH CONGESTION' : 'NOMINAL FLOW',
    };
  }

  public update(_elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.25 : 1.0;

    // PPO switches adaptively faster (2.6s) vs Fixed-Time (5.0s)
    const switchInterval = this.ppoMode ? 2.6 : 5.0;
    this.phaseTimer += dt * m;
    if (this.phaseTimer >= switchInterval) {
      this.phaseTimer = 0;
      this.nsGreen = !this.nsGreen;
    }

    for (const sig of this.signalMeshes) {
      const mat = sig.material as THREE.MeshStandardMaterial;
      const hex = this.nsGreen ? 0x22c55e : 0xf59e0b;
      mat.color.setHex(hex);
      mat.emissive.setHex(hex);
    }

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const canGo = v.axis === 'NS' ? this.nsGreen : !this.nsGreen;
      const nearIntersection = Math.abs(Math.abs(v.pos) - 1.8) < 0.95;

      const moveSpeed = (!canGo && nearIntersection) ? 0.08 : v.speed * (this.ppoMode ? 1.2 : 0.85);
      v.pos += dt * moveSpeed * m;
      if (v.pos > 4.6) v.pos = -4.6;

      if (v.axis === 'NS') {
        this.dummy.position.set(v.lane + 0.28, 0.14, v.pos);
        this.dummy.rotation.set(0, 0, 0);
      } else {
        this.dummy.position.set(v.pos, 0.14, v.lane - 0.28);
        this.dummy.rotation.set(0, Math.PI / 2, 0);
      }
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.vehiclesMesh.setMatrixAt(i, this.dummy.matrix);
      this.color.setHex(v.colorHex);
      this.vehiclesMesh.setColorAt(i, this.color);
    }

    this.vehiclesMesh.instanceMatrix.needsUpdate = true;
    if (this.vehiclesMesh.instanceColor) this.vehiclesMesh.instanceColor.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
