import * as THREE from 'three';

interface ArchBlock {
  start: THREE.Vector3;
  target: THREE.Vector3;
  scale: THREE.Vector3;
}

/**
 * 01 — ARRIVAL: Monumental Brutalist Architectural Threshold & AA Keystone.
 */
export class ArrivalPortal {
  public readonly group = new THREE.Group();

  private readonly fragments: THREE.InstancedMesh;
  private readonly blocks: ArchBlock[] = [];
  private readonly aaGroup = new THREE.Group();
  private readonly beamMesh: THREE.Mesh;
  private readonly portalGlowMat: THREE.MeshBasicMaterial;
  private readonly spotLight: THREE.SpotLight;

  private readonly dummy = new THREE.Object3D();
  private readonly pointerTarget = new THREE.Vector2(0, 0);
  private readonly pointerCurrent = new THREE.Vector2(0, 0);

  private introTime = 0;
  private readonly introDuration = 2.4;
  private introDone = false;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor(isMobile: boolean, reducedMotion: boolean) {
    if (reducedMotion) {
      this.introTime = this.introDuration;
      this.introDone = true;
    }

    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x1d1c19, roughness: 0.86, metalness: 0.14 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x3b3f47, roughness: 0.28, metalness: 0.88 });
    this.disposableMats.push(concreteMat, metalMat);

    const floorGeo = new THREE.BoxGeometry(16, 0.3, 14);
    const pillarGeo = new THREE.BoxGeometry(1.15, 5.4, 1.35);
    const lintelGeo = new THREE.BoxGeometry(5.2, 0.9, 1.45);
    this.disposableGeos.push(floorGeo, pillarGeo, lintelGeo);

    const floor = new THREE.Mesh(floorGeo, concreteMat);
    floor.position.set(0, -2.15, -1.5);

    const leftPillar = new THREE.Mesh(pillarGeo, concreteMat);
    leftPillar.position.set(-2.0, 0.65, -2.0);
    const rightPillar = new THREE.Mesh(pillarGeo, concreteMat);
    rightPillar.position.set(2.0, 0.65, -2.0);
    const lintel = new THREE.Mesh(lintelGeo, metalMat);
    lintel.position.set(0, 3.35, -2.0);

    this.group.add(floor, leftPillar, rightPillar, lintel);

    const portalGeo = new THREE.PlaneGeometry(2.85, 5.1);
    this.portalGlowMat = new THREE.MeshBasicMaterial({
      color: 0xd98a3c,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    });
    this.disposableGeos.push(portalGeo);
    this.disposableMats.push(this.portalGlowMat);
    const portalPlane = new THREE.Mesh(portalGeo, this.portalGlowMat);
    portalPlane.position.set(0, 0.55, -2.25);
    this.group.add(portalPlane);

    const ribGeo = new THREE.BoxGeometry(0.08, 5.0, 0.25);
    this.disposableGeos.push(ribGeo);
    for (let i = 0; i < 3; i++) {
      const z = -1.6 - i * 0.55;
      const rL = new THREE.Mesh(ribGeo, metalMat);
      rL.position.set(-1.38 + i * 0.08, 0.55, z);
      const rR = new THREE.Mesh(ribGeo, metalMat);
      rR.position.set(1.38 - i * 0.08, 0.55, z);
      this.group.add(rL, rR);
    }

    this.buildAAKeystone(metalMat);
    this.aaGroup.position.set(0, 3.35, -1.18);
    this.group.add(this.aaGroup);

    const beamGeo = new THREE.ConeGeometry(2.6, 9.5, 24, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xf3efe6,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposableGeos.push(beamGeo);
    this.disposableMats.push(beamMat);
    this.beamMesh = new THREE.Mesh(beamGeo, beamMat);
    this.beamMesh.position.set(0, 2.8, -1.2);
    this.beamMesh.rotation.z = 0.28;
    this.group.add(this.beamMesh);

    this.spotLight = new THREE.SpotLight(0xf6c37a, 4.5, 22, 0.45, 0.7);
    this.spotLight.position.set(-4, 6, 4);
    this.spotLight.target.position.set(0, 0.4, -2);
    this.group.add(this.spotLight, this.spotLight.target);

    const count = isMobile ? 64 : 110;
    const fragGeo = new THREE.BoxGeometry(0.42, 0.22, 0.58);
    this.disposableGeos.push(fragGeo);
    this.fragments = new THREE.InstancedMesh(fragGeo, concreteMat, count);

    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tier = i % 10;
      const col = Math.floor(i / 10);
      const tx = side * (3.1 + (col % 3) * 0.75);
      const ty = -1.8 + tier * 0.52;
      const tz = -1.2 - Math.floor(col / 3) * 1.15;

      this.blocks.push({
        start: new THREE.Vector3(tx * 2.2, ty + 4.5 + (i % 4), tz - 5),
        target: new THREE.Vector3(tx, ty, tz),
        scale: new THREE.Vector3(0.7 + (i % 3) * 0.35, 0.8 + (i % 4) * 0.25, 0.8 + (i % 2) * 0.4),
      });
    }
    this.group.add(this.fragments);
  }

  private buildAAKeystone(mat: THREE.Material): void {
    const makeA = (ox: number) => {
      const s = new THREE.Shape();
      s.moveTo(-0.24 + ox, -0.3);
      s.lineTo(ox, 0.34);
      s.lineTo(0.24 + ox, -0.3);
      s.lineTo(0.13 + ox, -0.3);
      s.lineTo(ox, 0.1);
      s.lineTo(-0.13 + ox, -0.3);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, {
        depth: 0.12,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.015,
        bevelSegments: 2,
      });
      g.translate(0, 0, -0.06);
      return g;
    };
    const gL = makeA(-0.15);
    const gR = makeA(0.15);
    this.disposableGeos.push(gL, gR);
    this.aaGroup.add(new THREE.Mesh(gL, mat), new THREE.Mesh(gR, mat));
  }

  public skipIntro(): void {
    this.introTime = this.introDuration;
    this.introDone = true;
  }

  public isIntroComplete(): boolean {
    return this.introDone;
  }

  public setPointer(x: number, y: number): void {
    this.pointerTarget.set(x, y);
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.15 : 1.0;

    if (!this.introDone) {
      this.introTime = Math.min(this.introDuration, this.introTime + dt);
      if (this.introTime >= this.introDuration) this.introDone = true;
    }

    const p = this.introTime / this.introDuration;
    const ease = 1 - Math.pow(1 - Math.min(1, p / 0.85), 3);

    const beamMat = this.beamMesh.material as THREE.MeshBasicMaterial;
    if (p < 0.55) {
      const bp = p / 0.55;
      this.beamMesh.position.x = THREE.MathUtils.lerp(-4.5, 3.8, bp);
      beamMat.opacity = Math.sin(bp * Math.PI) * 0.14;
    } else {
      beamMat.opacity = 0.04;
      this.beamMesh.position.x = 0;
    }

    this.portalGlowMat.opacity = 0.08 + 0.16 * ease + Math.sin(elapsed * 1.4 * m) * 0.03;

    const lerp = 1 - Math.exp(-5.0 * dt);
    this.pointerCurrent.lerp(this.pointerTarget, lerp);
    this.group.rotation.y += (this.pointerCurrent.x * 0.08 - this.group.rotation.y) * lerp;

    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i];
      const delay = (i % 12) * 0.025;
      const localT = Math.max(0, Math.min(1, (p - delay) / 0.72));
      const t = 1 - Math.pow(1 - localT, 3);

      this.dummy.position.lerpVectors(b.start, b.target, t);
      this.dummy.rotation.set(0, (1 - t) * 0.8, 0);
      this.dummy.scale.copy(b.scale).multiplyScalar(0.35 + 0.65 * t);
      this.dummy.updateMatrix();
      this.fragments.setMatrixAt(i, this.dummy.matrix);
    }
    this.fragments.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
