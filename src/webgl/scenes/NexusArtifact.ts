import * as THREE from 'three';
import { CRYSTAL_CORE_FRAG, CRYSTAL_CORE_VERT } from '../shaders/portalShaders';

interface FragmentSeed {
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  rotAxis: THREE.Vector3;
  scale: number;
}

/**
 * Hero Mechanical Intelligence Artifact & AA Monogram Portal.
 * Runs a 2.5s cinematic assembly sequence (skippable & reduced-motion aware),
 * then settles into interactive equilibrium and opens radially on scroll.
 */
export class NexusArtifact {
  public readonly group = new THREE.Group();

  private readonly coreMat: THREE.ShaderMaterial;
  private readonly coreMesh: THREE.Mesh;
  private readonly aaGroup = new THREE.Group();
  private readonly ringGroup = new THREE.Group();
  private readonly rings: THREE.Mesh[] = [];
  private readonly fragmentMesh: THREE.InstancedMesh;
  private readonly fragmentSeeds: FragmentSeed[] = [];
  private readonly beamMesh: THREE.Mesh;

  private readonly dummy = new THREE.Object3D();
  private readonly pointerTarget = new THREE.Vector2(0, 0);
  private readonly pointerCurrent = new THREE.Vector2(0, 0);

  private introTime = 0;
  private introDuration = 2.5;
  private introDone = false;
  private pulse = 0;
  private portalOpen = 0;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor(isMobile: boolean, reducedMotion: boolean) {
    if (reducedMotion) {
      this.introTime = this.introDuration;
      this.introDone = true;
    }

    // 1. Translucent Fresnel Crystal Core
    const coreGeo = new THREE.IcosahedronGeometry(0.92, isMobile ? 16 : 28);
    this.coreMat = new THREE.ShaderMaterial({
      vertexShader: CRYSTAL_CORE_VERT,
      fragmentShader: CRYSTAL_CORE_FRAG,
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uPulse: { value: 0 },
        uBaseColor: { value: new THREE.Color(0x070b14) },
        uElectricBlue: { value: new THREE.Color(0x38bdf8) },
        uTitaniumGold: { value: new THREE.Color(0xe8b86d) },
      },
    });
    this.disposableGeos.push(coreGeo);
    this.disposableMats.push(this.coreMat);
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.group.add(this.coreMesh);

    // 2. Custom 3D Extruded "AA" Monogram
    this.buildAAMonogram();
    this.group.add(this.aaGroup);

    // 3. Interlocking Brushed Titanium & Electric-Blue Gimbal Rings
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x222836,
      metalness: 0.92,
      roughness: 0.2,
    });
    const blueRimMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.85,
      metalness: 0.8,
      roughness: 0.22,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe8b86d,
      metalness: 0.9,
      roughness: 0.24,
    });
    this.disposableMats.push(titaniumMat, blueRimMat, goldMat);

    const ringDefs = [
      { r: 1.55, tube: 0.026, mat: titaniumMat, rot: [0.35, 0.25, 0] },
      { r: 1.82, tube: 0.018, mat: blueRimMat, rot: [-0.55, 0.4, 0.2] },
      { r: 2.12, tube: 0.02, mat: goldMat, rot: [0.15, -0.35, 0.8] },
    ];
    for (const def of ringDefs) {
      const geo = new THREE.TorusGeometry(def.r, def.tube, 14, isMobile ? 64 : 110);
      this.disposableGeos.push(geo);
      const mesh = new THREE.Mesh(geo, def.mat);
      mesh.rotation.set(def.rot[0], def.rot[1], def.rot[2]);
      this.rings.push(mesh);
      this.ringGroup.add(mesh);
    }
    this.group.add(this.ringGroup);

    // 4. Sweeping Volumetric Light Beam (Sequence 1)
    const beamGeo = new THREE.PlaneGeometry(0.18, 9.5);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposableGeos.push(beamGeo);
    this.disposableMats.push(beamMat);
    this.beamMesh = new THREE.Mesh(beamGeo, beamMat);
    this.beamMesh.rotation.z = -0.35;
    this.group.add(this.beamMesh);

    // 5. Converging Mechanical Fragments (InstancedMesh)
    const fragCount = isMobile ? 36 : 64;
    const fragGeo = new THREE.BoxGeometry(0.11, 0.045, 0.22);
    this.disposableGeos.push(fragGeo);
    this.fragmentMesh = new THREE.InstancedMesh(fragGeo, titaniumMat, fragCount);

    for (let i = 0; i < fragCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / fragCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.sin(phi) * Math.sin(theta),
        Math.cos(phi)
      );
      this.fragmentSeeds.push({
        startPos: dir.clone().multiplyScalar(6.5 + (i % 5) * 0.7),
        targetPos: dir.clone().multiplyScalar(1.38 + (i % 3) * 0.14),
        rotAxis: new THREE.Vector3(Math.sin(i), Math.cos(i), 0.5).normalize(),
        scale: 0.75 + (i % 4) * 0.22,
      });
    }
    this.group.add(this.fragmentMesh);
  }

  private buildAAMonogram(): void {
    const makeChevronA = (offsetX: number): THREE.BufferGeometry => {
      const shape = new THREE.Shape();
      shape.moveTo(-0.28 + offsetX, -0.36);
      shape.lineTo(0 + offsetX, 0.38);
      shape.lineTo(0.28 + offsetX, -0.36);
      shape.lineTo(0.16 + offsetX, -0.36);
      shape.lineTo(0 + offsetX, 0.1);
      shape.lineTo(-0.16 + offsetX, -0.36);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 2,
      });
      geo.translate(0, 0, -0.04);
      return geo;
    };

    const aaMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.94,
      roughness: 0.14,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.35,
    });
    this.disposableMats.push(aaMat);

    const leftA = makeChevronA(-0.16);
    const rightA = makeChevronA(0.16);
    this.disposableGeos.push(leftA, rightA);

    const meshL = new THREE.Mesh(leftA, aaMat);
    const meshR = new THREE.Mesh(rightA, aaMat);
    this.aaGroup.add(meshL, meshR);
  }

  public skipIntro(): void {
    this.introTime = this.introDuration;
    this.introDone = true;
    this.pulse = 1.0;
  }

  public isIntroComplete(): boolean {
    return this.introDone;
  }

  public setPointer(x: number, y: number): void {
    this.pointerTarget.set(x, y);
  }

  public triggerPulse(strength = 1.0): void {
    this.pulse = Math.min(1.6, Math.max(this.pulse, strength));
  }

  public setPortalOpen(amount: number): void {
    this.portalOpen = Math.max(0, Math.min(1, amount));
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.15 : 1.0;

    if (!this.introDone) {
      this.introTime = Math.min(this.introDuration, this.introTime + dt);
      if (this.introTime >= this.introDuration) {
        this.introDone = true;
        this.pulse = 1.1;
      }
    }

    const p = this.introTime / this.introDuration; // 0..1
    const seq1 = Math.min(1, p / 0.4); // 0..1s: beam + fragment convergence
    const seq2 = Math.max(0, Math.min(1, (p - 0.32) / 0.45)); // 0.8..1.9s: materialization
    const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

    // Sweeping light beam during arrival
    const beamMat = this.beamMesh.material as THREE.MeshBasicMaterial;
    if (p < 0.48) {
      const bp = p / 0.48;
      this.beamMesh.position.x = THREE.MathUtils.lerp(-4.2, 4.2, bp);
      beamMat.opacity = Math.sin(bp * Math.PI) * 0.42;
    } else {
      beamMat.opacity = 0;
    }

    // Core & AA Monogram materialization
    const coreScale = 0.25 + 0.75 * easeOut(seq2);
    this.coreMesh.scale.setScalar(coreScale * (1 + this.portalOpen * 0.35));
    this.aaGroup.scale.setScalar(easeOut(seq2));
    this.ringGroup.scale.setScalar((0.4 + 0.6 * easeOut(seq2)) * (1 + this.portalOpen * 0.95));

    // Pointer inertia
    const lerp = 1 - Math.exp(-6.0 * dt);
    this.pointerCurrent.lerp(this.pointerTarget, lerp);
    this.pulse = Math.max(0, this.pulse - dt * 1.15);

    this.coreMat.uniforms.uTime.value = elapsed * m;
    this.coreMat.uniforms.uPulse.value = this.pulse;

    this.group.rotation.y += (this.pointerCurrent.x * 0.32 - this.group.rotation.y) * lerp;
    this.group.rotation.x += (-this.pointerCurrent.y * 0.22 - this.group.rotation.x) * lerp;

    this.aaGroup.rotation.y = Math.sin(elapsed * 0.6 * m) * 0.18;
    this.rings[0].rotation.z += dt * 0.26 * m;
    this.rings[1].rotation.y -= dt * 0.21 * m;
    this.rings[2].rotation.x += dt * 0.17 * m;

    // Update converging / portal-opening fragments
    const assembleT = easeOut(Math.min(1, seq1 * 0.65 + seq2 * 0.35));
    const openSpread = 1 + this.portalOpen * 2.4;

    for (let i = 0; i < this.fragmentSeeds.length; i++) {
      const seed = this.fragmentSeeds[i];
      this.dummy.position.lerpVectors(seed.startPos, seed.targetPos, assembleT);
      this.dummy.position.multiplyScalar(openSpread);
      this.dummy.lookAt(0, 0, 0);
      this.dummy.rotateOnAxis(seed.rotAxis, elapsed * 0.3 * m * (1 - assembleT * 0.7));
      this.dummy.scale.setScalar(seed.scale * (0.3 + 0.7 * assembleT));
      this.dummy.updateMatrix();
      this.fragmentMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.fragmentMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
