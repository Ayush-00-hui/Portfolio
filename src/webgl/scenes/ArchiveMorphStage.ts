import * as THREE from 'three';

export type MorphMode = 'ulpin' | 'traffic' | 'territory' | 'k617' | 'pipeline';

export class ArchiveMorphStage {
  public readonly group = new THREE.Group();

  private readonly mesh: THREE.InstancedMesh;
  private readonly count = 36; // 6x6 modular architectural matrix
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  private readonly currentPos: Float32Array;
  private readonly currentScale: Float32Array;
  private mode: MorphMode = 'ulpin';

  private readonly geo: THREE.BoxGeometry;
  private readonly mat: THREE.MeshStandardMaterial;

  constructor() {
    this.geo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    this.mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.72,
      roughness: 0.28,
    });

    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, this.count);
    this.currentPos = new Float32Array(this.count * 3);
    this.currentScale = new Float32Array(this.count * 3);

    for (let i = 0; i < this.count; i++) {
      const gx = (i % 6) - 2.5;
      const gz = Math.floor(i / 6) - 2.5;
      this.currentPos[i * 3] = gx * 0.68;
      this.currentPos[i * 3 + 1] = 0;
      this.currentPos[i * 3 + 2] = gz * 0.68;
      this.currentScale[i * 3] = 1;
      this.currentScale[i * 3 + 1] = 1;
      this.currentScale[i * 3 + 2] = 1;
    }

    this.group.add(this.mesh);
  }

  public setMode(mode: MorphMode): void {
    this.mode = mode;
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const t = elapsed * (reducedMotion ? 0.2 : 1.0);
    const lerp = 1 - Math.exp(-5.5 * dt);

    this.group.rotation.y = Math.sin(t * 0.22) * 0.28 + 0.35;
    this.group.rotation.x = 0.28;

    for (let i = 0; i < this.count; i++) {
      const col = i % 6;
      const row = Math.floor(i / 6);
      const gx = col - 2.5;
      const gz = row - 2.5;

      let tx = gx * 0.66;
      let ty = 0;
      let tz = gz * 0.66;
      let sx = 1.0;
      let sy = 1.0;
      let sz = 1.0;

      if (this.mode === 'ulpin') {
        // Multi-storey cadastral strata towers
        const strata = ((col * 7 + row * 13) % 4) + 1;
        sy = 0.6 + strata * 0.85 + Math.sin(t * 1.4 + i * 0.4) * 0.12;
        ty = sy * 0.21 - 0.6;
        this.color.setHex(strata >= 3 ? 0xe8b86d : 0x2e3646);
      } else if (this.mode === 'traffic') {
        // 4-way intersection signal grid
        const isCross = col === 2 || col === 3 || row === 2 || row === 3;
        sy = isCross ? 0.25 : 1.5;
        ty = isCross ? -0.45 : 0.1;
        const greenNS = Math.sin(t * 1.6) > 0;
        if (isCross) {
          const isNS = col === 2 || col === 3;
          const active = isNS ? greenNS : !greenNS;
          this.color.setHex(active ? 0x38d9c0 : 0xff4d5a);
        } else {
          this.color.setHex(0x1e232e);
        }
      } else if (this.mode === 'territory') {
        // Territory capture flood wave
        const wave = Math.sin(gx * 0.8 - t * 2.2) + Math.cos(gz * 0.8 + t * 1.7);
        sy = 0.55 + Math.max(0, wave) * 0.65;
        ty = wave * 0.18;
        this.color.setHex(wave > 0.15 ? 0x38d9c0 : wave < -0.35 ? 0xe8b86d : 0x282f3d);
      } else if (this.mode === 'k617') {
        // 60% mechanical keycap matrix with traveling actuation wave
        sx = 1.15;
        sz = 1.15;
        const ripple = Math.sin(Math.hypot(gx, gz) * 1.6 - t * 3.4);
        sy = 0.55;
        ty = ripple * 0.18 - 0.15;
        this.color.setHex(ripple > 0.55 ? 0xe8b86d : 0x232834);
      } else {
        // Modular DAG pipeline nodes
        const layer = Math.floor(i / 6);
        tx = (col - 2.5) * 0.72;
        tz = (layer - 2.5) * 0.75;
        ty = Math.sin(t * 2.0 + layer * 0.9) * 0.25;
        sx = 0.85;
        sy = 0.85;
        sz = 0.85;
        this.color.setHex(col % 2 === 0 ? 0x38d9c0 : 0xe8b86d);
      }

      this.currentPos[i * 3] += (tx - this.currentPos[i * 3]) * lerp;
      this.currentPos[i * 3 + 1] += (ty - this.currentPos[i * 3 + 1]) * lerp;
      this.currentPos[i * 3 + 2] += (tz - this.currentPos[i * 3 + 2]) * lerp;

      this.currentScale[i * 3] += (sx - this.currentScale[i * 3]) * lerp;
      this.currentScale[i * 3 + 1] += (sy - this.currentScale[i * 3 + 1]) * lerp;
      this.currentScale[i * 3 + 2] += (sz - this.currentScale[i * 3 + 2]) * lerp;

      this.dummy.position.set(
        this.currentPos[i * 3],
        this.currentPos[i * 3 + 1],
        this.currentPos[i * 3 + 2]
      );
      this.dummy.scale.set(
        this.currentScale[i * 3],
        this.currentScale[i * 3 + 1],
        this.currentScale[i * 3 + 2]
      );
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.color);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
