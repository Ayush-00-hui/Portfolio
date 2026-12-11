import * as THREE from 'three';

/**
 * 06 — AFTER HOURS: Late-night warm-amber vinyl & studio monitor listening space.
 * Driven by real Web Audio API frequency bands (bass / mids / treble) when active.
 */
export class AfterHoursStudio {
  public readonly group = new THREE.Group();

  private readonly platter: THREE.Mesh;
  private readonly tonearm: THREE.Group;
  private readonly woofers: THREE.Mesh[] = [];
  private readonly eqBars: THREE.Mesh[] = [];
  private readonly amberLight: THREE.PointLight;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor() {
    // 1. Warm Console Desk
    const deskGeo = new THREE.BoxGeometry(7.6, 0.22, 4.0);
    const deskMat = new THREE.MeshStandardMaterial({ color: 0x1c1713, roughness: 0.72, metalness: 0.18 });
    this.disposableGeos.push(deskGeo);
    this.disposableMats.push(deskMat);
    const desk = new THREE.Mesh(deskGeo, deskMat);
    desk.position.y = -0.11;
    this.group.add(desk);

    // 2. Vinyl Turntable
    const plinthGeo = new THREE.BoxGeometry(2.3, 0.18, 1.85);
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x26211c, roughness: 0.5, metalness: 0.25 });
    const vinylGeo = new THREE.CylinderGeometry(0.76, 0.76, 0.03, 36);
    const vinylMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.22, metalness: 0.6 });
    const labelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.035, 24);
    const labelMat = new THREE.MeshStandardMaterial({ color: 0xd98a3c, roughness: 0.45 });
    const armGeo = new THREE.BoxGeometry(0.04, 0.04, 1.05);
    const armMat = new THREE.MeshStandardMaterial({ color: 0xb0b5bd, metalness: 0.9, roughness: 0.2 });

    this.disposableGeos.push(plinthGeo, vinylGeo, labelGeo, armGeo);
    this.disposableMats.push(plinthMat, vinylMat, labelMat, armMat);

    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.set(0, 0.09, 0.15);
    this.platter = new THREE.Mesh(vinylGeo, vinylMat);
    this.platter.position.set(-0.18, 0.2, 0.15);
    const label = new THREE.Mesh(labelGeo, labelMat);
    this.platter.add(label);

    this.tonearm = new THREE.Group();
    this.tonearm.position.set(0.78, 0.24, -0.42);
    const arm = new THREE.Mesh(armGeo, armMat);
    arm.position.set(-0.15, 0, 0.45);
    arm.rotation.y = 0.25;
    this.tonearm.add(arm);

    this.group.add(plinth, this.platter, this.tonearm);

    // 3. Twin Studio Monitor Speakers with Bass Woofer Cones
    const cabGeo = new THREE.BoxGeometry(1.1, 1.65, 1.0);
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.65, metalness: 0.25 });
    const wooferGeo = new THREE.CylinderGeometry(0.34, 0.2, 0.12, 24);
    wooferGeo.rotateX(Math.PI / 2);
    const wooferMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.4, metalness: 0.55 });
    this.disposableGeos.push(cabGeo, wooferGeo);
    this.disposableMats.push(cabMat, wooferMat);

    for (const sx of [-2.2, 2.2]) {
      const cab = new THREE.Mesh(cabGeo, cabMat);
      cab.position.set(sx, 0.82, -0.15);
      cab.rotation.y = sx < 0 ? 0.22 : -0.22;
      const woofer = new THREE.Mesh(wooferGeo, wooferMat);
      woofer.position.set(0, -0.18, 0.48);
      cab.add(woofer);
      this.woofers.push(woofer);
      this.group.add(cab);
    }

    // 4. 16 Reactive Frequency Bars
    const barGeo = new THREE.BoxGeometry(0.14, 1.0, 0.14);
    this.disposableGeos.push(barGeo);
    for (let i = 0; i < 16; i++) {
      const bMat = new THREE.MeshStandardMaterial({
        color: 0xd98a3c,
        emissive: 0x92400e,
        emissiveIntensity: 0.6,
        roughness: 0.35,
      });
      this.disposableMats.push(bMat);
      const bar = new THREE.Mesh(barGeo, bMat);
      bar.position.set((i - 7.5) * 0.26, 0.5, -1.25);
      bar.scale.y = 0.2;
      this.eqBars.push(bar);
      this.group.add(bar);
    }

    // 5. Soft Warm Amber Mood Light
    this.amberLight = new THREE.PointLight(0xf59e0b, 3.2, 12);
    this.amberLight.position.set(0, 2.6, 1.2);
    this.group.add(this.amberLight);
  }

  public update(
    elapsed: number,
    dt: number,
    bands: { bass: number; mids: number; treble: number },
    isPlaying: boolean,
    reducedMotion: boolean
  ): void {
    const m = reducedMotion ? 0.2 : 1.0;

    if (isPlaying) {
      this.platter.rotation.y -= dt * 1.8 * m;
      this.tonearm.rotation.y = THREE.MathUtils.lerp(this.tonearm.rotation.y, 0.14, dt * 4);
    } else {
      this.tonearm.rotation.y = THREE.MathUtils.lerp(this.tonearm.rotation.y, -0.12, dt * 4);
    }

    const bassPulse = isPlaying ? bands.bass : 0.12 + Math.sin(elapsed * 1.4 * m) * 0.06;
    const midPulse = isPlaying ? bands.mids : 0.15 + Math.cos(elapsed * 1.9 * m) * 0.05;
    const trebPulse = isPlaying ? bands.treble : 0.1;

    for (const w of this.woofers) {
      const excursion = bassPulse * 0.11;
      w.position.z = 0.48 + excursion;
      w.scale.setScalar(1 + bassPulse * 0.08);
    }

    for (let i = 0; i < this.eqBars.length; i++) {
      const bandVal = i < 5 ? bassPulse : i < 11 ? midPulse : trebPulse;
      const h = 0.18 + bandVal * (1.4 + Math.sin(elapsed * 5 + i) * 0.25);
      this.eqBars[i].scale.y += (h - this.eqBars[i].scale.y) * Math.min(1, dt * 12);
      this.eqBars[i].position.y = this.eqBars[i].scale.y * 0.5;
    }

    this.amberLight.intensity = 2.6 + bassPulse * 3.5;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
