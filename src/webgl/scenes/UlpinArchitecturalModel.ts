import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * 3D ULPIN Architectural Digital Twin
 * Loads the Blender-modeled multi-storey building (beveled concrete slabs,
 * structural columns, glass curtain walls, rooftop pergola) + 2D parcel
 * boundary, selectable volumetric units, and subsurface utility conduits.
 */
export class UlpinArchitecturalModel {
  public readonly group = new THREE.Group();

  private readonly buildingRoot = new THREE.Group();
  private readonly floorGroups: THREE.Group[] = [
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
  ];
  private readonly roofGroup = new THREE.Group();
  private readonly unitMeshes: THREE.Mesh[] = [];
  private readonly undergroundGroup = new THREE.Group();

  private explode = 0.2;
  private targetExplode = 0.2;
  private is2D = false;
  private selectedFloor: number | null = null;
  private userYaw = 0.45;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor() {
    // 1. 2D Cadastral Parcel Boundary
    const parcelPts = [
      new THREE.Vector3(-2.7, 0.02, -2.1),
      new THREE.Vector3(2.7, 0.02, -2.1),
      new THREE.Vector3(2.7, 0.02, 2.1),
      new THREE.Vector3(-2.7, 0.02, 2.1),
    ];
    const pGeo = new THREE.BufferGeometry().setFromPoints(parcelPts);
    const pMat = new THREE.LineBasicMaterial({ color: 0xd98a3c });
    const groundGeo = new THREE.PlaneGeometry(5.8, 4.6);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x1c1e24,
      roughness: 0.85,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    this.disposableGeos.push(pGeo, groundGeo);
    this.disposableMats.push(pMat, groundMat);

    this.group.add(new THREE.LineLoop(pGeo, pMat));
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    this.group.add(ground);

    // 2. Selectable Volumetric Property Units (one per floor)
    const unitGeo = new THREE.BoxGeometry(1.3, 0.56, 1.15);
    this.disposableGeos.push(unitGeo);
    for (let f = 0; f < 4; f++) {
      const uMat = new THREE.MeshStandardMaterial({
        color: f === 3 ? 0xd98a3c : 0x10b981,
        emissive: f === 3 ? 0x78350f : 0x064e3b,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.82,
      });
      this.disposableMats.push(uMat);
      const unit = new THREE.Mesh(unitGeo, uMat);
      unit.position.set(f % 2 === 0 ? -0.85 : 0.85, 0.42, 0.35);
      this.unitMeshes.push(unit);
      this.floorGroups[f].add(unit);
      this.buildingRoot.add(this.floorGroups[f]);
    }
    this.buildingRoot.add(this.roofGroup);
    this.group.add(this.buildingRoot);

    // 3. Load Blender-modeled Architectural Building
    const loader = new GLTFLoader();
    loader.load('./models/ulpin_building.glb', (gltf) => {
      // Blender Z-up -> Three.js Y-up handled by glTF exporter, inspect children by name
      const children = [...gltf.scene.children];
      for (const obj of children) {
        const n = obj.name;
        const match = n.match(/_(\d+)/);
        if (n.startsWith('Roof') || n.startsWith('Pergola')) {
          obj.position.y -= 3.8;
          this.roofGroup.add(obj);
        } else if (match) {
          const idx = Math.min(3, Math.max(0, parseInt(match[1], 10)));
          // Re-center each floor locally to its own group
          obj.position.y -= idx * 0.95;
          this.floorGroups[idx].add(obj);
        } else {
          this.floorGroups[0].add(obj);
        }
      }
    });

    // 4. Subsurface Utility Conduits
    const pipeGeo = new THREE.CylinderGeometry(0.065, 0.065, 5.2, 12);
    pipeGeo.rotateZ(Math.PI / 2);
    const wMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x1d4ed8, emissiveIntensity: 0.55 });
    const eMat = new THREE.MeshStandardMaterial({ color: 0xd98a3c, emissive: 0x92400e, emissiveIntensity: 0.55 });
    const fMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x047857, emissiveIntensity: 0.55 });
    this.disposableGeos.push(pipeGeo);
    this.disposableMats.push(wMat, eMat, fMat);

    const p1 = new THREE.Mesh(pipeGeo, wMat); p1.position.set(0, -0.45, -0.8);
    const p2 = new THREE.Mesh(pipeGeo, eMat); p2.position.set(0, -0.7, 0);
    const p3 = new THREE.Mesh(pipeGeo, fMat); p3.position.set(0, -0.95, 0.8);
    this.undergroundGroup.add(p1, p2, p3);
    this.group.add(this.undergroundGroup);
  }

  public setExplode(v: number): void { this.targetExplode = Math.max(0, Math.min(1, v)); }
  public set2DMode(enabled: boolean): void { this.is2D = enabled; }
  public setSelectedFloor(idx: number | null): void { this.selectedFloor = idx; }
  public setShowUnderground(show: boolean): void { this.undergroundGroup.visible = show; }
  public rotateBy(delta: number): void { this.userYaw += delta; }

  public reset(): void {
    this.targetExplode = 0.2;
    this.is2D = false;
    this.selectedFloor = null;
    this.undergroundGroup.visible = true;
    this.userYaw = 0.45;
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.15 : 1.0;
    this.explode += (this.targetExplode - this.explode) * Math.min(1, dt * 6);

    const targetScaleY = this.is2D ? 0.02 : 1.0;
    this.buildingRoot.scale.y += (targetScaleY - this.buildingRoot.scale.y) * Math.min(1, dt * 6);
    this.group.rotation.y = this.userYaw + Math.sin(elapsed * 0.2 * m) * 0.16;

    for (let i = 0; i < 4; i++) {
      this.floorGroups[i].position.y = 0.08 + i * (0.95 + this.explode * 0.65);
      const uMat = this.unitMeshes[i].material as THREE.MeshStandardMaterial;
      const isSel = this.selectedFloor === i;
      uMat.emissiveIntensity = isSel ? 1.25 : 0.35;
      uMat.opacity = this.selectedFloor === null || isSel ? 0.88 : 0.25;
    }

    this.roofGroup.position.y = 0.08 + 4 * (0.95 + this.explode * 0.65) - 0.1;
    this.undergroundGroup.position.y = -this.explode * 0.45;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
