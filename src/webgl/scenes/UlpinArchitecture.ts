import * as THREE from 'three';

/**
 * 04 — 3D ULPIN: Architectural Digital Twin.
 * Features 2D cadastral parcel boundary, concrete floor slabs, perimeter structural
 * columns, translucent glass curtain walls, interior property units, central stair core,
 * rooftop details, and subsurface utility infrastructure.
 */
export class UlpinArchitecture {
  public readonly group = new THREE.Group();

  private readonly buildingGroup = new THREE.Group();
  private readonly floorGroups: THREE.Group[] = [];
  private readonly unitMeshes: THREE.Mesh[] = [];
  private readonly undergroundGroup = new THREE.Group();
  private readonly parcelBorder: THREE.LineLoop;

  private explode = 0.25;
  private targetExplode = 0.25;
  private is2D = false;
  private selectedFloor: number | null = null; // -1 = underground, 0..3 = floors
  private userYaw = 0.45;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor() {
    // 1. 2D Cadastral Parcel Boundary & Survey Pins
    const parcelPts = [
      new THREE.Vector3(-2.8, 0.02, -2.3),
      new THREE.Vector3(2.8, 0.02, -2.3),
      new THREE.Vector3(2.8, 0.02, 2.3),
      new THREE.Vector3(-2.8, 0.02, 2.3),
    ];
    const pGeo = new THREE.BufferGeometry().setFromPoints(parcelPts);
    const pMat = new THREE.LineBasicMaterial({ color: 0xd98a3c, transparent: true, opacity: 0.9 });
    this.disposableGeos.push(pGeo);
    this.disposableMats.push(pMat);
    this.parcelBorder = new THREE.LineLoop(pGeo, pMat);
    this.group.add(this.parcelBorder);

    const groundGeo = new THREE.PlaneGeometry(6.0, 5.0);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x12141a,
      roughness: 0.88,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    this.disposableGeos.push(groundGeo);
    this.disposableMats.push(groundMat);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    this.group.add(ground);

    // 2. Shared Architectural Geometries & Materials
    const slabGeo = new THREE.BoxGeometry(3.8, 0.14, 2.9);
    const colGeo = new THREE.BoxGeometry(0.14, 0.78, 0.14);
    const glassGeo = new THREE.BoxGeometry(3.62, 0.72, 2.72);
    const stairGeo = new THREE.BoxGeometry(0.75, 0.74, 0.9);
    const unitGeo = new THREE.BoxGeometry(1.1, 0.56, 1.0);

    const slabMat = new THREE.MeshStandardMaterial({ color: 0x2c303a, roughness: 0.6, metalness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      roughness: 0.12,
      metalness: 0.85,
      transparent: true,
      opacity: 0.22,
    });
    const stairMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.4 });
    this.disposableGeos.push(slabGeo, colGeo, glassGeo, stairGeo, unitGeo);
    this.disposableMats.push(slabMat, glassMat, stairMat);

    // 4 Detailed Storeys
    for (let f = 0; f < 4; f++) {
      const fg = new THREE.Group();

      const slab = new THREE.Mesh(slabGeo, slabMat);
      fg.add(slab);

      // 4 Corner Structural Columns
      for (const [cx, cz] of [[-1.75, -1.3], [1.75, -1.3], [-1.75, 1.3], [1.75, 1.3]]) {
        const col = new THREE.Mesh(colGeo, slabMat);
        col.position.set(cx, 0.45, cz);
        fg.add(col);
      }

      // Glass Curtain Wall
      const glass = new THREE.Mesh(glassGeo, glassMat);
      glass.position.y = 0.44;
      fg.add(glass);

      // Central Staircase Core
      const stair = new THREE.Mesh(stairGeo, stairMat);
      stair.position.set(0, 0.44, -0.5);
      fg.add(stair);

      // Selectable Volumetric Property Unit
      const uMat = new THREE.MeshStandardMaterial({
        color: f === 3 ? 0xd98a3c : 0x10b981,
        emissive: f === 3 ? 0x78350f : 0x064e3b,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        transparent: true,
        opacity: 0.78,
      });
      this.disposableMats.push(uMat);
      const unit = new THREE.Mesh(unitGeo, uMat);
      unit.position.set(f % 2 === 0 ? -0.95 : 0.95, 0.38, 0.55);
      this.unitMeshes.push(unit);
      fg.add(unit);

      // Rooftop HVAC & Solar Details on Floor 3
      if (f === 3) {
        const roofSlab = new THREE.Mesh(slabGeo, slabMat);
        roofSlab.position.y = 0.88;
        const hvacGeo = new THREE.BoxGeometry(0.9, 0.28, 0.7);
        this.disposableGeos.push(hvacGeo);
        const hvac = new THREE.Mesh(hvacGeo, stairMat);
        hvac.position.set(-0.8, 1.08, -0.3);
        fg.add(roofSlab, hvac);
      }

      this.floorGroups.push(fg);
      this.buildingGroup.add(fg);
    }

    // 3. Subsurface Cross-Section (Water, Power, Fiber Conduits)
    const pipeGeo = new THREE.CylinderGeometry(0.07, 0.07, 5.2, 12);
    pipeGeo.rotateZ(Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x1d4ed8, emissiveIntensity: 0.6 });
    const powerMat = new THREE.MeshStandardMaterial({ color: 0xd98a3c, emissive: 0x92400e, emissiveIntensity: 0.6 });
    const fiberMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x047857, emissiveIntensity: 0.6 });
    this.disposableGeos.push(pipeGeo);
    this.disposableMats.push(waterMat, powerMat, fiberMat);

    const p1 = new THREE.Mesh(pipeGeo, waterMat);
    p1.position.set(0, -0.45, -0.8);
    const p2 = new THREE.Mesh(pipeGeo, powerMat);
    p2.position.set(0, -0.7, 0.0);
    const p3 = new THREE.Mesh(pipeGeo, fiberMat);
    p3.position.set(0, -0.95, 0.8);
    this.undergroundGroup.add(p1, p2, p3);

    this.group.add(this.buildingGroup, this.undergroundGroup);
  }

  public setExplode(v: number): void {
    this.targetExplode = Math.max(0, Math.min(1, v));
  }

  public set2DMode(enabled: boolean): void {
    this.is2D = enabled;
  }

  public setSelectedFloor(idx: number | null): void {
    this.selectedFloor = idx;
  }

  public setShowUnderground(show: boolean): void {
    this.undergroundGroup.visible = show;
  }

  public rotateBy(delta: number): void {
    this.userYaw += delta;
  }

  public reset(): void {
    this.targetExplode = 0.25;
    this.is2D = false;
    this.selectedFloor = null;
    this.undergroundGroup.visible = true;
    this.userYaw = 0.45;
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.15 : 1.0;
    this.explode += (this.targetExplode - this.explode) * Math.min(1, dt * 6);

    const targetScaleY = this.is2D ? 0.02 : 1.0;
    this.buildingGroup.scale.y += (targetScaleY - this.buildingGroup.scale.y) * Math.min(1, dt * 6);

    this.group.rotation.y = this.userYaw + Math.sin(elapsed * 0.2 * m) * 0.18;

    for (let i = 0; i < this.floorGroups.length; i++) {
      const fg = this.floorGroups[i];
      fg.position.y = 0.12 + i * (0.9 + this.explode * 0.65);

      const uMat = this.unitMeshes[i].material as THREE.MeshStandardMaterial;
      const isSelected = this.selectedFloor === i;
      uMat.emissiveIntensity = isSelected ? 1.2 : 0.3;
      uMat.opacity = this.selectedFloor === null || isSelected ? 0.88 : 0.3;
    }

    this.undergroundGroup.position.y = -this.explode * 0.45;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
