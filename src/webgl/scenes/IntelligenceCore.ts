import * as THREE from 'three';
import { CORE_FRAGMENT_SHADER, CORE_VERTEX_SHADER } from '../shaders/coreShader';

interface OrbitNode {
  radius: number;
  speed: number;
  phase: number;
  inclination: number;
  ascNode: number;
  baseScale: number;
}

export class IntelligenceCore {
  public readonly group = new THREE.Group();

  private readonly coreMat: THREE.ShaderMaterial;
  private readonly cageMesh: THREE.LineSegments;
  private readonly gimbals: THREE.Mesh[] = [];
  private readonly tickMesh: THREE.InstancedMesh;
  private readonly nodeMesh: THREE.InstancedMesh;
  private readonly filamentGeo: THREE.BufferGeometry;
  private readonly filamentLines: THREE.LineSegments;

  private readonly nodes: OrbitNode[] = [];
  private readonly nodePositions: Float32Array;
  private readonly filamentPositions: Float32Array;
  private readonly maxFilaments = 240;

  private readonly dummy = new THREE.Object3D();
  private readonly pointerTarget = new THREE.Vector2(0, 0);
  private readonly pointerCurrent = new THREE.Vector2(0, 0);
  private pulse = 0;
  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor(isMobile: boolean) {
    const detail = isMobile ? 18 : 32;
    const nodeCount = isMobile ? 90 : 160;

    // 1. Displaced Neural Lattice Core
    const coreGeo = new THREE.IcosahedronGeometry(1.12, detail);
    this.disposableGeos.push(coreGeo);

    this.coreMat = new THREE.ShaderMaterial({
      vertexShader: CORE_VERTEX_SHADER,
      fragmentShader: CORE_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uPulse: { value: 0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uCoreDeep: { value: new THREE.Color(0x0c1118) },
        uCoreAmber: { value: new THREE.Color(0xe8b86d) },
        uCoreCyan: { value: new THREE.Color(0x38d9c0) },
      },
    });
    this.disposableMats.push(this.coreMat);

    const coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.group.add(coreMesh);

    // 2. Geodesic Precision Cage
    const cageBase = new THREE.IcosahedronGeometry(1.36, 2);
    const cageGeo = new THREE.WireframeGeometry(cageBase);
    cageBase.dispose();
    this.disposableGeos.push(cageGeo);

    const cageMat = new THREE.LineBasicMaterial({
      color: 0xe8b86d,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
    });
    this.disposableMats.push(cageMat);
    this.cageMesh = new THREE.LineSegments(cageGeo, cageMat);
    this.group.add(this.cageMesh);

    // 3. Machined Titanium & Brushed Gold Gyroscopic Gimbals
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x242833,
      metalness: 0.92,
      roughness: 0.24,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd9a456,
      metalness: 0.9,
      roughness: 0.22,
    });
    this.disposableMats.push(titaniumMat, goldMat);

    const ringConfigs = [
      { radius: 1.72, tube: 0.018, mat: goldMat, rot: [0.42, 0.2, 0] },
      { radius: 2.02, tube: 0.014, mat: titaniumMat, rot: [-0.65, 0.5, 0.3] },
      { radius: 2.34, tube: 0.012, mat: goldMat, rot: [0.18, -0.4, 0.85] },
    ];

    for (const cfg of ringConfigs) {
      const geo = new THREE.TorusGeometry(cfg.radius, cfg.tube, 14, isMobile ? 72 : 120);
      this.disposableGeos.push(geo);
      const ring = new THREE.Mesh(geo, cfg.mat);
      ring.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      this.gimbals.push(ring);
      this.group.add(ring);
    }

    // Calibration tick marks on outer gimbal
    const tickCount = 36;
    const tickGeo = new THREE.BoxGeometry(0.016, 0.065, 0.016);
    this.disposableGeos.push(tickGeo);
    this.tickMesh = new THREE.InstancedMesh(tickGeo, goldMat, tickCount);
    for (let i = 0; i < tickCount; i++) {
      const angle = (i / tickCount) * Math.PI * 2;
      const r = 2.34;
      this.dummy.position.set(Math.cos(angle) * r, Math.sin(angle) * r, 0);
      this.dummy.rotation.set(0, 0, angle + Math.PI * 0.5);
      this.dummy.scale.setScalar(i % 3 === 0 ? 1.35 : 0.75);
      this.dummy.updateMatrix();
      this.tickMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.tickMesh.instanceMatrix.needsUpdate = true;
    this.gimbals[2].add(this.tickMesh);

    // 4. Instanced Synaptic Constellation
    const nodeGeo = new THREE.OctahedronGeometry(0.028, 0);
    const nodeMat = new THREE.MeshBasicMaterial({
      color: 0x38d9c0,
      transparent: true,
      opacity: 0.85,
    });
    this.disposableGeos.push(nodeGeo);
    this.disposableMats.push(nodeMat);

    this.nodeMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    this.nodePositions = new Float32Array(nodeCount * 3);

    for (let i = 0; i < nodeCount; i++) {
      this.nodes.push({
        radius: 1.85 + Math.random() * 1.45,
        speed: (0.14 + Math.random() * 0.22) * (Math.random() > 0.5 ? 1 : -1),
        phase: Math.random() * Math.PI * 2,
        inclination: (Math.random() - 0.5) * Math.PI * 0.85,
        ascNode: Math.random() * Math.PI * 2,
        baseScale: 0.65 + Math.random() * 0.9,
      });
    }
    this.group.add(this.nodeMesh);

    // 5. Dynamic Synaptic Filaments (zero-allocation buffer)
    this.filamentPositions = new Float32Array(this.maxFilaments * 6);
    this.filamentGeo = new THREE.BufferGeometry();
    this.filamentGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.filamentPositions, 3)
    );
    this.filamentGeo.setDrawRange(0, 0);
    this.disposableGeos.push(this.filamentGeo);

    const filamentMat = new THREE.LineBasicMaterial({
      color: 0x38d9c0,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
    });
    this.disposableMats.push(filamentMat);
    this.filamentLines = new THREE.LineSegments(this.filamentGeo, filamentMat);
    this.group.add(this.filamentLines);
  }

  public setPointer(x: number, y: number): void {
    this.pointerTarget.set(x, y);
  }

  public triggerPulse(strength = 1.0): void {
    this.pulse = Math.min(1.5, Math.max(this.pulse, strength));
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const motionScale = reducedMotion ? 0.15 : 1.0;

    // Critically-damped pointer smoothing
    const lerpFactor = 1 - Math.exp(-6.5 * dt);
    this.pointerCurrent.lerp(this.pointerTarget, lerpFactor);
    this.pulse = Math.max(0, this.pulse - dt * 1.6);

    this.coreMat.uniforms.uTime.value = elapsed * motionScale;
    this.coreMat.uniforms.uPulse.value = this.pulse;
    this.coreMat.uniforms.uPointer.value.copy(this.pointerCurrent);

    // Smooth gimbal inertia
    this.group.rotation.y += (this.pointerCurrent.x * 0.35 - this.group.rotation.y) * lerpFactor;
    this.group.rotation.x += (-this.pointerCurrent.y * 0.24 - this.group.rotation.x) * lerpFactor;

    this.cageMesh.rotation.y = elapsed * 0.08 * motionScale;
    this.cageMesh.rotation.z = -elapsed * 0.05 * motionScale;

    this.gimbals[0].rotation.z += dt * 0.24 * motionScale;
    this.gimbals[0].rotation.x += dt * 0.09 * motionScale;

    this.gimbals[1].rotation.y -= dt * 0.19 * motionScale;
    this.gimbals[1].rotation.z += dt * 0.07 * motionScale;

    this.gimbals[2].rotation.x -= dt * 0.14 * motionScale;
    this.gimbals[2].rotation.y += dt * 0.11 * motionScale;

    // Update orbital nodes in-place
    const count = this.nodes.length;
    for (let i = 0; i < count; i++) {
      const n = this.nodes[i];
      const theta = n.phase + elapsed * n.speed * motionScale;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const cosI = Math.cos(n.inclination);
      const sinI = Math.sin(n.inclination);
      const cosA = Math.cos(n.ascNode);
      const sinA = Math.sin(n.ascNode);

      const x0 = n.radius * cosT;
      const y0 = n.radius * sinT * cosI;
      const z0 = n.radius * sinT * sinI;

      const x = x0 * cosA - z0 * sinA;
      const y = y0;
      const z = x0 * sinA + z0 * cosA;

      this.nodePositions[i * 3] = x;
      this.nodePositions[i * 3 + 1] = y;
      this.nodePositions[i * 3 + 2] = z;

      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(theta, theta * 0.5, 0);
      this.dummy.scale.setScalar(n.baseScale * (1 + this.pulse * 0.35));
      this.dummy.updateMatrix();
      this.nodeMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.nodeMesh.instanceMatrix.needsUpdate = true;

    // Build nearby synaptic filaments without allocations
    let segCount = 0;
    const maxDistSq = 0.82 * 0.82;
    const step = count > 100 ? 2 : 1;

    for (let i = 0; i < count && segCount < this.maxFilaments; i += step) {
      const ix = this.nodePositions[i * 3];
      const iy = this.nodePositions[i * 3 + 1];
      const iz = this.nodePositions[i * 3 + 2];

      for (let j = i + 1; j < count && segCount < this.maxFilaments; j += 2) {
        const dx = ix - this.nodePositions[j * 3];
        const dy = iy - this.nodePositions[j * 3 + 1];
        const dz = iz - this.nodePositions[j * 3 + 2];
        const d2 = dx * dx + dy * dy + dz * dz;

        if (d2 < maxDistSq) {
          const offset = segCount * 6;
          this.filamentPositions[offset] = ix;
          this.filamentPositions[offset + 1] = iy;
          this.filamentPositions[offset + 2] = iz;
          this.filamentPositions[offset + 3] = this.nodePositions[j * 3];
          this.filamentPositions[offset + 4] = this.nodePositions[j * 3 + 1];
          this.filamentPositions[offset + 5] = this.nodePositions[j * 3 + 2];
          segCount++;
        }
      }
    }

    const posAttr = this.filamentGeo.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    this.filamentGeo.setDrawRange(0, segCount * 2);
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
