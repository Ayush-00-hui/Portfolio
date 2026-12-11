import * as THREE from 'three';

/**
 * 3D-ULPIN Architectural Transformation:
 * 2D Cadastral Parcel Outline -> Volumetric Multi-Storey Strata -> Subsurface Utilities.
 * Supports interactive exploded view & floor separation control.
 */
export class UlpinWorld {
  public readonly group = new THREE.Group();

  private readonly strataFloors: THREE.Mesh[] = [];
  private readonly floorEdges: THREE.LineSegments[] = [];
  private readonly utilityPipes: THREE.Mesh[] = [];
  private explodeAmount = 0.45;
  private targetExplode = 0.45;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor() {
    // 1. 2D Cadastral Parcel Boundary Frame
    const parcelPts = [
      new THREE.Vector3(-2.6, 0.02, -2.2),
      new THREE.Vector3(2.6, 0.02, -2.2),
      new THREE.Vector3(2.6, 0.02, 2.2),
      new THREE.Vector3(-2.6, 0.02, 2.2),
    ];
    const parcelGeo = new THREE.BufferGeometry().setFromPoints(parcelPts);
    const parcelMat = new THREE.LineBasicMaterial({ color: 0xeab308, transparent: true, opacity: 0.85 });
    this.disposableGeos.push(parcelGeo);
    this.disposableMats.push(parcelMat);
    this.group.add(new THREE.LineLoop(parcelGeo, parcelMat));

    // Ground Datum Plane
    const groundGeo = new THREE.PlaneGeometry(5.6, 4.8);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0f141e,
      roughness: 0.85,
      metalness: 0.2,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    this.disposableGeos.push(groundGeo);
    this.disposableMats.push(groundMat);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    this.group.add(ground);

    // 2. 4 Volumetric Strata Floors
    const floorColors = [0x1e293b, 0x283548, 0x334155, 0x475569];
    const floorGeo = new THREE.BoxGeometry(3.2, 0.44, 2.6);
    const edgeGeo = new THREE.EdgesGeometry(floorGeo);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0xeab308, transparent: true, opacity: 0.6 });
    this.disposableGeos.push(floorGeo, edgeGeo);
    this.disposableMats.push(edgeMat);

    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: floorColors[i],
        metalness: 0.6,
        roughness: 0.35,
        transparent: true,
        opacity: 0.9,
      });
      this.disposableMats.push(mat);

      const floor = new THREE.Mesh(floorGeo, mat);
      const edges = new THREE.LineSegments(edgeGeo, edgeMat);
      floor.add(edges);
      this.strataFloors.push(floor);
      this.floorEdges.push(edges);
      this.group.add(floor);
    }

    // 3. Subsurface Utility Conduits (Cyan & Amber)
    const pipeGeo = new THREE.CylinderGeometry(0.06, 0.06, 4.8, 10);
    pipeGeo.rotateZ(Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.65,
    });
    const powerMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      emissive: 0xa16207,
      emissiveIntensity: 0.55,
    });
    this.disposableGeos.push(pipeGeo);
    this.disposableMats.push(waterMat, powerMat);

    const pipe1 = new THREE.Mesh(pipeGeo, waterMat);
    pipe1.position.set(0, -0.55, -0.6);
    const pipe2 = new THREE.Mesh(pipeGeo, powerMat);
    pipe2.position.set(0, -0.85, 0.6);
    this.utilityPipes.push(pipe1, pipe2);
    this.group.add(pipe1, pipe2);
  }

  public setExplode(value: number): void {
    this.targetExplode = Math.max(0, Math.min(1, value));
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.15 : 1.0;
    this.explodeAmount += (this.targetExplode - this.explodeAmount) * Math.min(1, dt * 6);

    this.group.rotation.y = Math.sin(elapsed * 0.25 * m) * 0.35 + 0.5;

    for (let i = 0; i < this.strataFloors.length; i++) {
      const baseH = 0.28 + i * 0.48;
      const explodeGap = i * this.explodeAmount * 0.55;
      this.strataFloors[i].position.y = baseH + explodeGap;
    }

    this.utilityPipes[0].position.y = -0.35 - this.explodeAmount * 0.5;
    this.utilityPipes[1].position.y = -0.55 - this.explodeAmount * 0.85;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
