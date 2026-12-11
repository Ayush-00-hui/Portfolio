import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * AFTER HOURS — Desi Hip-Hop Vinyl Studio
 * Loads Blender-modeled turntable.glb (walnut plinth, brushed chrome platter,
 * vinyl record, crimson label, S-tonearm) + circular spectral wave ring.
 * Drives reactive motion only when an authorized local audio source is loaded,
 * or enters a calm resting state / subtle decorative groove spin when active.
 */
export class DesiHipHopStudio {
  public readonly group = new THREE.Group();

  private vinylDisc: THREE.Object3D | null = null;
  private vinylLabel: THREE.Object3D | null = null;
  private tonearm: THREE.Object3D | null = null;

  private readonly waveRing: THREE.LineLoop;
  private readonly wavePositions: Float32Array;
  private readonly ringPts = 72;
  private readonly crimsonLight: THREE.PointLight;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor() {
    // 1. Load Blender-modeled Turntable
    const loader = new GLTFLoader();
    loader.load('./models/turntable.glb', (gltf) => {
      gltf.scene.scale.setScalar(1.35);
      gltf.scene.traverse((obj) => {
        if (obj.name === 'VinylDisc') this.vinylDisc = obj;
        if (obj.name === 'VinylLabel') this.vinylLabel = obj;
        if (obj.name === 'Tonearm') this.tonearm = obj;
      });
      this.group.add(gltf.scene);
    });

    // 2. Circular Spectral Wave Ring around the Platter
    this.wavePositions = new Float32Array(this.ringPts * 3);
    const waveGeo = new THREE.BufferGeometry();
    waveGeo.setAttribute('position', new THREE.BufferAttribute(this.wavePositions, 3));
    const waveMat = new THREE.LineBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0.78,
    });
    this.disposableGeos.push(waveGeo);
    this.disposableMats.push(waveMat);
    this.waveRing = new THREE.LineLoop(waveGeo, waveMat);
    this.waveRing.position.set(-0.27, 0.48, 0);
    this.group.add(this.waveRing);

    // 3. Warm Studio & Deep Crimson Mood Light
    this.crimsonLight = new THREE.PointLight(0xe11d48, 2.4, 10);
    this.crimsonLight.position.set(-0.8, 2.2, 1.8);
    const warmKey = new THREE.PointLight(0xffd79e, 2.2, 12);
    warmKey.position.set(2.2, 2.8, 2.0);
    this.group.add(this.crimsonLight, warmKey);
  }

  public setAccentHex(hex: string): void {
    const c = new THREE.Color(hex);
    (this.waveRing.material as THREE.LineBasicMaterial).color.copy(c);
    this.crimsonLight.color.copy(c);
  }

  public update(
    elapsed: number,
    dt: number,
    bands: { bass: number; mids: number; treble: number },
    hasAudio: boolean,
    decorativeSpin: boolean,
    reducedMotion: boolean
  ): void {
    const m = reducedMotion ? 0.2 : 1.0;
    const spinning = hasAudio || decorativeSpin;

    if (spinning) {
      if (this.vinylDisc) this.vinylDisc.rotation.y -= dt * 1.9 * m;
      if (this.vinylLabel) this.vinylLabel.rotation.y -= dt * 1.9 * m;
      if (this.tonearm) this.tonearm.rotation.z = THREE.MathUtils.lerp(this.tonearm.rotation.z, 0.14, dt * 4);
    } else {
      if (this.tonearm) this.tonearm.rotation.z = THREE.MathUtils.lerp(this.tonearm.rotation.z, -0.08, dt * 4);
    }

    const bass = hasAudio ? bands.bass : decorativeSpin ? 0.18 + Math.sin(elapsed * 2.4) * 0.08 : 0.02;
    const mids = hasAudio ? bands.mids : decorativeSpin ? 0.14 + Math.cos(elapsed * 3.1) * 0.06 : 0.02;

    for (let i = 0; i < this.ringPts; i++) {
      const a = (i / this.ringPts) * Math.PI * 2;
      const harmonic = Math.sin(a * 6 + elapsed * 3.5 * m) * mids + Math.cos(a * 3 - elapsed * 2.2 * m) * bass;
      const r = 1.28 + harmonic * 0.24;
      this.wavePositions[i * 3] = Math.cos(a) * r;
      this.wavePositions[i * 3 + 1] = harmonic * 0.12;
      this.wavePositions[i * 3 + 2] = Math.sin(a) * r;
    }
    (this.waveRing.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.crimsonLight.intensity = 2.0 + bass * 4.0;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
