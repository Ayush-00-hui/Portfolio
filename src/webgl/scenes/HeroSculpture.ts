import * as THREE from 'three';

/**
 * Clean, architectural kinetic 3D sculpture for the landing hero:
 * faceted obsidian-metallic core + brushed gold & cyan orbital ribbons
 * + subtle ambient starlight particles with silky pointer parallax.
 */
export class HeroSculpture {
  public readonly group = new THREE.Group();

  private readonly coreMesh: THREE.Mesh;
  private readonly wireMesh: THREE.LineSegments;
  private readonly rings: THREE.Mesh[] = [];
  private readonly particles: THREE.Points;
  private readonly particleGeo: THREE.BufferGeometry;

  private readonly pointerTarget = new THREE.Vector2(0, 0);
  private readonly pointerCurrent = new THREE.Vector2(0, 0);
  private boost = 0;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor(isMobile: boolean) {
    // 1. Sculpted Faceted Metallic Core
    const coreGeo = new THREE.OctahedronGeometry(1.18, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x161a24,
      metalness: 0.92,
      roughness: 0.18,
      flatShading: true,
    });
    this.disposableGeos.push(coreGeo);
    this.disposableMats.push(coreMat);

    this.coreMesh = new THREE.Mesh(coreGeo, coreMat);
    this.group.add(this.coreMesh);

    // 2. Crisp Edge Wireframe
    const wireGeo = new THREE.WireframeGeometry(coreGeo);
    const wireMat = new THREE.LineBasicMaterial({
      color: 0xe8b86d,
      transparent: true,
      opacity: 0.45,
    });
    this.disposableGeos.push(wireGeo);
    this.disposableMats.push(wireMat);

    this.wireMesh = new THREE.LineSegments(wireGeo, wireMat);
    this.wireMesh.scale.setScalar(1.01);
    this.group.add(this.wireMesh);

    // 3. Sleek Kinetic Orbital Rings
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe8b86d,
      metalness: 0.88,
      roughness: 0.22,
    });
    const cyanMat = new THREE.MeshStandardMaterial({
      color: 0x38d9c0,
      emissive: 0x104c44,
      emissiveIntensity: 0.55,
      metalness: 0.75,
      roughness: 0.25,
    });
    const slateMat = new THREE.MeshStandardMaterial({
      color: 0x2c3342,
      metalness: 0.9,
      roughness: 0.25,
    });
    this.disposableMats.push(goldMat, cyanMat, slateMat);

    const ringSpecs = [
      { r: 1.72, tube: 0.022, mat: goldMat, rot: [0.45, 0.2, 0] },
      { r: 2.08, tube: 0.015, mat: cyanMat, rot: [-0.62, 0.48, 0.25] },
      { r: 2.42, tube: 0.014, mat: slateMat, rot: [0.22, -0.45, 0.78] },
    ];

    for (const spec of ringSpecs) {
      const geo = new THREE.TorusGeometry(spec.r, spec.tube, 14, isMobile ? 72 : 120);
      this.disposableGeos.push(geo);
      const mesh = new THREE.Mesh(geo, spec.mat);
      mesh.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
      this.rings.push(mesh);
      this.group.add(mesh);
    }

    // 4. Subtle Ambient Starfield Halo
    const pCount = isMobile ? 80 : 150;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const radius = 2.1 + Math.random() * 2.2;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pPos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      pPos[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      pPos[i * 3 + 2] = radius * Math.cos(phi);
    }
    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xe8b86d,
      size: 0.04,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposableGeos.push(this.particleGeo);
    this.disposableMats.push(pMat);

    this.particles = new THREE.Points(this.particleGeo, pMat);
    this.group.add(this.particles);
  }

  public setPointer(x: number, y: number): void {
    this.pointerTarget.set(x, y);
  }

  public triggerBoost(): void {
    this.boost = 1.2;
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.15 : 1.0;
    const lerp = 1 - Math.exp(-6.0 * dt);
    this.pointerCurrent.lerp(this.pointerTarget, lerp);
    this.boost = Math.max(0, this.boost - dt * 1.4);

    // Smooth pointer parallax & gentle levitation
    this.group.rotation.y += (this.pointerCurrent.x * 0.38 - this.group.rotation.y) * lerp;
    this.group.rotation.x += (-this.pointerCurrent.y * 0.25 - this.group.rotation.x) * lerp;

    const floatY = Math.sin(elapsed * 1.2 * m) * 0.12;
    this.coreMesh.position.y = floatY;
    this.wireMesh.position.y = floatY;

    const spin = (0.32 + this.boost * 1.4) * m;
    this.coreMesh.rotation.y += dt * spin;
    this.coreMesh.rotation.x += dt * spin * 0.45;
    this.wireMesh.rotation.copy(this.coreMesh.rotation);

    this.rings[0].rotation.z += dt * (0.28 + this.boost * 0.8) * m;
    this.rings[1].rotation.y -= dt * (0.22 + this.boost * 0.6) * m;
    this.rings[2].rotation.x += dt * (0.16 + this.boost * 0.5) * m;

    this.particles.rotation.y -= dt * 0.06 * m;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
