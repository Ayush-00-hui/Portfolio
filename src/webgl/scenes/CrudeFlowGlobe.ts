import * as THREE from 'three';
import { GLOBE_ATMOSPHERE_FRAG, GLOBE_ATMOSPHERE_VERT } from '../shaders/portalShaders';

interface Chokepoint {
  name: string;
  lat: number;
  lon: number;
  risk: string;
}

const CHOKEPOINTS: Chokepoint[] = [
  { name: 'Strait of Hormuz', lat: 26.5, lon: 56.3, risk: 'CRITICAL' },
  { name: 'Strait of Malacca', lat: 2.5, lon: 101.2, risk: 'HIGH' },
  { name: 'Suez Canal', lat: 30.0, lon: 32.5, risk: 'ELEVATED' },
  { name: 'Bab-el-Mandeb', lat: 12.6, lon: 43.3, risk: 'HIGH' },
  { name: 'Panama Canal', lat: 9.1, lon: -79.7, risk: 'MODERATE' },
];

function latLonToVec3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

/**
 * CrudeFlow Planetary Maritime Intelligence Globe.
 * Illustrative tanker routes, 5 critical chokepoints, and Fresnel atmosphere.
 */
export class CrudeFlowGlobe {
  public readonly group = new THREE.Group();

  private readonly globeGroup = new THREE.Group();
  private readonly tankers: THREE.InstancedMesh;
  private readonly routeCurves: THREE.QuadraticBezierCurve3[] = [];
  private readonly dummy = new THREE.Object3D();

  private targetRotY = -0.8;
  private crisisMode = false;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor(isMobile: boolean) {
    const radius = 2.05;

    // 1. Dark Maritime Earth Sphere + Lat/Lon Wireframe Grid
    const earthGeo = new THREE.SphereGeometry(radius, isMobile ? 28 : 44, isMobile ? 20 : 32);
    const earthMat = new THREE.MeshStandardMaterial({
      color: 0x091322,
      roughness: 0.6,
      metalness: 0.45,
    });
    const gridGeo = new THREE.WireframeGeometry(new THREE.SphereGeometry(radius * 1.004, 18, 12));
    const gridMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
    });
    this.disposableGeos.push(earthGeo, gridGeo);
    this.disposableMats.push(earthMat, gridMat);

    this.globeGroup.add(new THREE.Mesh(earthGeo, earthMat));
    this.globeGroup.add(new THREE.LineSegments(gridGeo, gridMat));

    // 2. Fresnel Atmospheric Rim Shell
    const atmoGeo = new THREE.SphereGeometry(radius * 1.02, 32, 24);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: GLOBE_ATMOSPHERE_VERT,
      fragmentShader: GLOBE_ATMOSPHERE_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      depthWrite: false,
      uniforms: {
        uGlowColor: { value: new THREE.Color(0x38bdf8) },
      },
    });
    this.disposableGeos.push(atmoGeo);
    this.disposableMats.push(atmoMat);
    this.globeGroup.add(new THREE.Mesh(atmoGeo, atmoMat));

    // 3. 5 Chokepoint Beacons
    const cpGeo = new THREE.SphereGeometry(0.065, 10, 10);
    const cpMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    this.disposableGeos.push(cpGeo);
    this.disposableMats.push(cpMat);

    for (const cp of CHOKEPOINTS) {
      const pos = latLonToVec3(cp.lat, cp.lon, radius * 1.02);
      const marker = new THREE.Mesh(cpGeo, cpMat);
      marker.position.copy(pos);
      this.globeGroup.add(marker);
    }

    // 4. Illustrative Maritime Shipping Route Arcs
    const pairs: [number, number][] = [
      [0, 1], // Hormuz -> Malacca
      [0, 3], // Hormuz -> Bab-el-Mandeb
      [3, 2], // Bab-el-Mandeb -> Suez
      [2, 4], // Suez -> Panama
      [1, 4], // Malacca -> Panama
    ];

    const arcMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
    });
    this.disposableMats.push(arcMat);

    for (const [aIdx, bIdx] of pairs) {
      const start = latLonToVec3(CHOKEPOINTS[aIdx].lat, CHOKEPOINTS[aIdx].lon, radius * 1.01);
      const end = latLonToVec3(CHOKEPOINTS[bIdx].lat, CHOKEPOINTS[bIdx].lon, radius * 1.01);
      const mid = start.clone().add(end).multiplyScalar(0.5).normalize().multiplyScalar(radius * 1.32);
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      this.routeCurves.push(curve);

      const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(28));
      this.disposableGeos.push(lineGeo);
      this.globeGroup.add(new THREE.Line(lineGeo, arcMat));
    }

    // 5. Animated Tanker Markers along Arcs
    const tankerGeo = new THREE.OctahedronGeometry(0.05, 0);
    const tankerMat = new THREE.MeshBasicMaterial({ color: 0xe8b86d });
    this.disposableGeos.push(tankerGeo);
    this.disposableMats.push(tankerMat);
    this.tankers = new THREE.InstancedMesh(tankerGeo, tankerMat, this.routeCurves.length * 2);
    this.globeGroup.add(this.tankers);

    this.group.add(this.globeGroup);
  }

  public focusChokepoint(index: number): void {
    const cp = CHOKEPOINTS[index % CHOKEPOINTS.length];
    this.targetRotY = -(cp.lon * Math.PI) / 180 - Math.PI * 0.5;
  }

  public setCrisisMode(enabled: boolean): void {
    this.crisisMode = enabled;
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.15 : 1.0;
    this.targetRotY += dt * 0.12 * m;
    this.globeGroup.rotation.y += (this.targetRotY - this.globeGroup.rotation.y) * Math.min(1, dt * 3.5);
    this.globeGroup.rotation.x = 0.22;

    const speed = this.crisisMode ? 0.1 : 0.24;
    let idx = 0;
    for (let r = 0; r < this.routeCurves.length; r++) {
      const curve = this.routeCurves[r];
      for (let k = 0; k < 2; k++) {
        const t = (elapsed * speed * m + r * 0.23 + k * 0.5) % 1;
        const pos = curve.getPoint(t);
        this.dummy.position.copy(pos);
        this.dummy.scale.setScalar(this.crisisMode ? 1.35 : 1.0);
        this.dummy.updateMatrix();
        this.tankers.setMatrixAt(idx++, this.dummy.matrix);
      }
    }
    this.tankers.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
