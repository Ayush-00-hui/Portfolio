import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { IntroController, type IntroSnapshot } from '../../core/IntroController';
import { ResourceTracker } from '../core/ResourceTracker';
import type { SectionViewportScene, StageId, ViewportContext } from '../core/types';

interface VoxelParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface SmokeParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  maxScale: number;
  life: number;
  maxLife: number;
}

export interface CreeperHeroOptions {
  reducedMotion?: boolean;
  introController?: IntroController;
  onBubble?: (msg: string | null) => void;
  onIntroComplete?: (skipped: boolean) => void;
}

/**
 * Fullscreen Minecraft-inspired Creeper opening cinematic ("OH NO.", 0.0-3.5s).
 * Choreography:
 * - 0.0-0.6s World reveal: Creeper standing at distance on voxel diorama
 * - 0.6-1.2s Encounter: Creeper turns head toward camera with subtle tilt
 * - 1.2-2.0s Approach: 4-legged walk cycle toward camera until Creeper dominates viewport
 * - 2.0-2.5s Charging: Pauses, swells, controlled brightening + subtle shake, "uh oh." cue
 * - 2.5-3.0s Blast: GPU-instanced voxel fragments, pixelated smoke, fullscreen block-dissolve, camera impulse
 * - 3.0-3.5s Reveal: Particles clear to reveal clean editorial hero; brief drifting fragments fade & dispose
 */
export class CreeperHero implements SectionViewportScene {
  public readonly id: StageId = 'hero';
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly clearColor = 0x0c1118;
  public clearAlpha = 1;
  public readonly group = new THREE.Group();
  public readonly intro: IntroController;

  private readonly tracker = new ResourceTracker();
  private readonly dioramaGroup = new THREE.Group();
  private readonly creeperRoot = new THREE.Group();
  private bodyPivot: THREE.Object3D | null = null;
  private torsoPivot: THREE.Object3D | null = null;
  private headPivot: THREE.Object3D | null = null;
  private legFL: THREE.Object3D | null = null;
  private legFR: THREE.Object3D | null = null;
  private legBL: THREE.Object3D | null = null;
  private legBR: THREE.Object3D | null = null;
  private readonly creeperMats: THREE.MeshStandardMaterial[] = [];

  private readonly contactShadow: THREE.Mesh;
  private readonly voxelInstanced: THREE.InstancedMesh;
  private readonly smokeInstanced: THREE.InstancedMesh;
  private readonly voxelParticles: VoxelParticle[] = [];
  private readonly smokeParticles: SmokeParticle[] = [];

  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private readonly baseCamPos = new THREE.Vector3(0, 1.38, 4.4);
  private readonly baseLookAt = new THREE.Vector3(0, 0.72, 0);

  private reducedMotion: boolean;
  private isMobile = false;
  private elapsed = 0;
  private blastFired = false;
  private postCompleteDrift = 0;
  private hasCleanedUpCinematic = false;

  constructor(options: CreeperHeroOptions = {}) {
    this.reducedMotion =
      options.reducedMotion ??
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 80);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseLookAt);

    this.intro =
      options.introController ??
      new IntroController({
        reducedMotion: this.reducedMotion,
        waitForReady: true,
        onComplete: options.onIntroComplete,
      });

    this.scene.add(this.group);
    this.setupLighting();
    this.buildDiorama();

    // Soft natural ground contact shadow under Creeper
    const shadowTex = this.createContactShadowTexture();
    const shadowGeo = this.tracker.trackGeometry(new THREE.PlaneGeometry(1.15, 1.15));
    const shadowMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.54,
        depthWrite: false,
      })
    );
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.set(0, 0.012, -1.6);
    this.dioramaGroup.add(this.contactShadow);

    // GPU-instanced voxel fragments (140 max)
    const fragGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.15, 0.15, 0.15));
    const fragMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.75,
        metalness: 0.05,
      })
    );
    this.voxelInstanced = new THREE.InstancedMesh(fragGeo, fragMat, 140);
    this.voxelInstanced.count = 0;
    this.voxelInstanced.frustumCulled = false;
    this.group.add(this.voxelInstanced);

    // GPU-instanced stylized pixelated smoke (48 max)
    const smokeGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.34, 0.34, 0.34));
    const smokeMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xd1fae5,
        roughness: 0.95,
        transparent: true,
        opacity: 0.55,
      })
    );
    this.smokeInstanced = new THREE.InstancedMesh(smokeGeo, smokeMat, 48);
    this.smokeInstanced.count = 0;
    this.smokeInstanced.frustumCulled = false;
    this.group.add(this.smokeInstanced);

    // Load Blender-generated Creeper GLB
    this.creeperRoot.position.set(0, 0, -1.6);
    this.dioramaGroup.add(this.creeperRoot);
    this.group.add(this.dioramaGroup);
    this.loadCreeperModel();

    if (this.intro.isComplete()) {
      this.hasCleanedUpCinematic = true;
      this.clearAlpha = 0;
      this.dioramaGroup.visible = false;
    }
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xf0fdf4, 0x1e293b, 0.95);
    const sun = new THREE.DirectionalLight(0xfff5dc, 1.55);
    sun.position.set(4.5, 7.5, 5.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 20;
    sun.shadow.camera.left = -4;
    sun.shadow.camera.right = 4;
    sun.shadow.camera.top = 4;
    sun.shadow.camera.bottom = -4;
    sun.shadow.bias = -0.0008;

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.45);
    rim.position.set(-4, 3.5, -4);

    this.scene.add(hemi, sun, rim);
  }

  private buildDiorama(): void {
    const blockSize = 0.48;
    const blockGeo = this.tracker.trackGeometry(
      new THREE.BoxGeometry(blockSize, blockSize, blockSize)
    );
    const blockMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 })
    );

    const blocks: { x: number; y: number; z: number; color: number }[] = [];

    // 9x9 composed Minecraft-inspired landscape
    for (let gx = -4; gx <= 4; gx++) {
      for (let gz = -4; gz <= 4; gz++) {
        const edgeDist = Math.max(Math.abs(gx), Math.abs(gz));
        if (edgeDist <= 3 || (gx + gz) % 2 === 0) {
          blocks.push({
            x: gx * blockSize,
            y: -blockSize * 2.5,
            z: gz * blockSize,
            color: (gx + gz) % 2 === 0 ? 0x57534e : 0x44403c,
          });
        }
        blocks.push({
          x: gx * blockSize,
          y: -blockSize * 1.5,
          z: gz * blockSize,
          color: (gx * 3 + gz) % 2 === 0 ? 0x6d4c3d : 0x5d4032,
        });
        const grassPalette = [0x4ea340, 0x3f8f3d, 0x5bb849, 0x469939];
        const grassCol = grassPalette[Math.abs(gx * 7 + gz * 13) % grassPalette.length];
        blocks.push({
          x: gx * blockSize,
          y: -blockSize * 0.5,
          z: gz * blockSize,
          color: grassCol,
        });
      }
    }

    // Small rock cluster & voxel foliage
    blocks.push(
      { x: 2.5 * blockSize, y: blockSize * 0.5, z: -2.2 * blockSize, color: 0x78716c },
      { x: 3.0 * blockSize, y: blockSize * 0.25, z: -1.7 * blockSize, color: 0x57534e },
      { x: -2.4 * blockSize, y: blockSize * 0.5, z: -1.8 * blockSize, color: 0x2f7d32 },
      { x: -2.8 * blockSize, y: blockSize * 0.5, z: -2.2 * blockSize, color: 0x388e3c },
      { x: -2.5 * blockSize, y: blockSize * 0.95, z: -2.0 * blockSize, color: 0x43a047 }
    );

    const terrainMesh = new THREE.InstancedMesh(blockGeo, blockMat, blocks.length);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = true;
    blocks.forEach((b, i) => {
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      terrainMesh.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(b.color);
      terrainMesh.setColorAt(i, this.tmpColor);
    });
    terrainMesh.instanceMatrix.needsUpdate = true;
    if (terrainMesh.instanceColor) terrainMesh.instanceColor.needsUpdate = true;
    this.dioramaGroup.add(terrainMesh);

    // Voxel flowers
    const flowerSpots: { x: number; z: number; petal: number }[] = [
      { x: -1.25, z: 0.72, petal: 0xef4444 },
      { x: 1.15, z: 0.85, petal: 0xfacc15 },
      { x: -0.95, z: -0.95, petal: 0x93c5fd },
      { x: 1.35, z: -0.55, petal: 0xfacc15 },
    ];
    const stemGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.06, 0.22, 0.06));
    const petalGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.14, 0.1, 0.14));
    const stemMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x3f8f3d, roughness: 0.85 })
    );

    for (const fl of flowerSpots) {
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.set(fl.x, 0.11, fl.z);
      stem.castShadow = true;
      const petalMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({ color: fl.petal, roughness: 0.65 })
      );
      const petal = new THREE.Mesh(petalGeo, petalMat);
      petal.position.set(fl.x, 0.24, fl.z);
      petal.castShadow = true;
      this.dioramaGroup.add(stem, petal);
    }
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(6, 10, 8, 0.75)');
    grad.addColorStop(0.55, 'rgba(6, 10, 8, 0.35)');
    grad.addColorStop(1, 'rgba(6, 10, 8, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return this.tracker.trackTexture(new THREE.CanvasTexture(c));
  }

  private loadCreeperModel(): void {
    const loader = new GLTFLoader();
    loader.load(
      './models/creeper.glb',
      (gltf) => {
        if (this.hasCleanedUpCinematic) return;
        gltf.scene.traverse((obj) => {
          if (obj.name === 'BodyPivot') this.bodyPivot = obj;
          if (obj.name === 'TorsoPivot') this.torsoPivot = obj;
          if (obj.name === 'HeadPivot') this.headPivot = obj;
          if (obj.name === 'LegFLPivot') this.legFL = obj;
          if (obj.name === 'LegFRPivot') this.legFR = obj;
          if (obj.name === 'LegBLPivot') this.legBL = obj;
          if (obj.name === 'LegBRPivot') this.legBR = obj;

          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial) {
                if (m.map) {
                  m.map.magFilter = THREE.NearestFilter;
                  m.map.minFilter = THREE.NearestFilter;
                  m.map.generateMipmaps = false;
                  m.map.needsUpdate = true;
                }
                this.creeperMats.push(m);
              }
            }
          }
        });
        this.tracker.trackObject(gltf.scene);
        this.creeperRoot.add(gltf.scene);
        this.intro.notifyModelReady();
      },
      undefined,
      () => {
        this.intro.notifyModelReady();
      }
    );
  }

  public init(ctx: ViewportContext): void {
    this.reducedMotion = ctx.reducedMotion;
    this.isMobile = ctx.isMobile;
    if (ctx.envTexture) {
      this.scene.environment = ctx.envTexture;
      this.scene.environmentIntensity = 0.55;
    }
  }

  public setActive(active: boolean): void {
    if (!active && !this.intro.isComplete()) {
      this.intro.skip();
    }
  }

  public isFullscreenActive(): boolean {
    if (this.hasCleanedUpCinematic) return false;
    if (!this.intro.isComplete()) return true;
    // Allow brief drifting voxel fragments to fade out cleanly right after REVEAL -> COMPLETE
    return this.postCompleteDrift > 0;
  }

  public resize(width: number, height: number, _dpr: number, aspect: number): void {
    this.isMobile = width < 768;
    const safeAspect = aspect > 0 ? aspect : Math.max(width, 1) / Math.max(height, 1);
    this.camera.fov = this.isMobile ? 48 : 40;
    this.camera.aspect = safeAspect;
    this.camera.updateProjectionMatrix();

    if (this.isMobile) {
      this.baseCamPos.set(0, 1.48, 5.1);
      this.baseLookAt.set(0, 0.72, 0);
    } else {
      this.baseCamPos.set(0, 1.38, 4.4);
      this.baseLookAt.set(0, 0.72, 0);
    }
  }

  public setPointer(_nx: number, _ny: number): void {
    // Fullscreen opening cinematic does not need post-intro pointer tracking
  }

  /** Retained as a safe no-op for backwards compatibility during integration. */
  public poke(): boolean {
    return false;
  }

  public skipIntro(): void {
    this.intro.skip();
    this.cleanupCinematic();
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion;
    if (this.hasCleanedUpCinematic) return;

    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    this.elapsed = elapsed > 0 ? elapsed : this.elapsed + clampedDt;

    const snap = this.intro.update(clampedDt);
    if (!this.intro.isComplete()) {
      this.updateIntroAnimation(snap);
      if (snap.state === 'REVEAL') {
        this.postCompleteDrift = 0.45;
      }
    } else {
      this.clearAlpha = 0;
      this.dioramaGroup.visible = false;
      this.postCompleteDrift = Math.max(0, this.postCompleteDrift - clampedDt);
      if (this.postCompleteDrift <= 0 || this.intro.getSnapshot().skipped) {
        this.cleanupCinematic();
        return;
      }
    }

    this.updateParticles(clampedDt);
    this.updateContactShadow();
  }

  private updateIntroAnimation(snap: IntroSnapshot): void {
    const p = snap.stateProgress;
    let chargeGlow = 0;

    if (snap.state === 'LOADING' || snap.state === 'ENCOUNTER') {
      this.clearAlpha = 1;
      this.dioramaGroup.visible = true;
      this.creeperRoot.visible = true;
      this.creeperRoot.position.set(0, 0, -1.6);
      this.creeperRoot.scale.setScalar(1);

      // 0.0-0.6s: standing at distance; 0.6-1.2s: turns head toward camera with subtle tilt
      const turnP = THREE.MathUtils.smoothstep(p, 0.45, 1.0);
      this.creeperRoot.rotation.y = THREE.MathUtils.lerp(Math.PI * 0.18, 0, turnP);
      if (this.headPivot) {
        this.headPivot.rotation.set(0, Math.sin(turnP * Math.PI) * 0.16, turnP * 0.12);
      }
      this.setLegWalkPose(0);
    } else if (snap.state === 'APPROACH') {
      // 1.2-2.0s: 4-legged walk cycle toward camera until Creeper dominates viewport
      this.clearAlpha = 1;
      this.dioramaGroup.visible = true;
      this.creeperRoot.visible = true;
      const z = THREE.MathUtils.lerp(-1.6, 2.15, p);
      this.creeperRoot.position.set(0, Math.abs(Math.sin(p * Math.PI * 7)) * 0.045, z);
      this.creeperRoot.rotation.y = 0;
      this.creeperRoot.scale.setScalar(1);
      this.setLegWalkPose(p * Math.PI * 7);
      if (this.torsoPivot) this.torsoPivot.rotation.x = 0.07;
      if (this.bodyPivot) this.bodyPivot.position.y = 0.375 + Math.sin(p * Math.PI * 14) * 0.015;
      if (this.headPivot) this.headPivot.rotation.set(-0.05, 0, Math.sin(p * Math.PI * 3.5) * 0.04);
    } else if (snap.state === 'CHARGING') {
      // 2.0-2.5s: pauses, swells, controlled brightening + subtle shake, tiny "uh oh." cue
      this.clearAlpha = 1;
      this.dioramaGroup.visible = true;
      this.creeperRoot.visible = true;
      const swell = 1 + THREE.MathUtils.smoothstep(p, 0, 1) * 0.28;
      const shake = (1 - p * 0.15) * 0.032;
      this.creeperRoot.position.set(
        Math.sin(this.elapsed * 58) * shake,
        0,
        2.15 + Math.cos(this.elapsed * 49) * shake * 0.5
      );
      this.creeperRoot.scale.set(swell * 1.05, swell * 0.95, swell * 1.05);
      this.setLegWalkPose(0);
      if (this.torsoPivot) this.torsoPivot.rotation.x = 0;
      chargeGlow = snap.chargeGlow;
    } else if (snap.state === 'BLAST') {
      // 2.5-3.0s: fullscreen voxel blast + pixelated smoke + camera impulse
      this.clearAlpha = THREE.MathUtils.lerp(1, 0, THREE.MathUtils.smoothstep(p, 0.35, 1));
      if (!this.blastFired) {
        this.blastFired = true;
        this.spawnVoxelBurst(new THREE.Vector3(0, 0.9, 2.15), 140, 7.2, 48);
      }
      this.dioramaGroup.visible = p < 0.4;
      this.creeperRoot.visible = false;
    } else if (snap.state === 'REVEAL') {
      // 3.0-3.5s: particles clear to reveal clean editorial hero behind transparent canvas
      this.clearAlpha = 0;
      this.dioramaGroup.visible = false;
      this.creeperRoot.visible = false;
    }

    this.applyChargeGlow(chargeGlow);

    const imp = snap.cameraImpulse;
    this.camera.position.set(
      this.baseCamPos.x + Math.sin(this.elapsed * 65) * 0.16 * imp,
      this.baseCamPos.y + Math.cos(this.elapsed * 52) * 0.12 * imp,
      this.baseCamPos.z - imp * 0.28
    );
    this.camera.lookAt(this.baseLookAt);
  }

  private setLegWalkPose(phase: number): void {
    const swing = phase === 0 ? 0 : Math.sin(phase) * 0.54;
    if (this.legFL) this.legFL.rotation.x = swing;
    if (this.legBR) this.legBR.rotation.x = swing;
    if (this.legFR) this.legFR.rotation.x = -swing;
    if (this.legBL) this.legBL.rotation.x = -swing;
  }

  private applyChargeGlow(intensity: number): void {
    for (const mat of this.creeperMats) {
      if (intensity > 0.01) {
        const isFace = mat.name === 'CreeperFaceMat';
        mat.emissive.setHex(0xbef264);
        mat.emissiveIntensity = intensity * (isFace ? 0.24 : 0.48);
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }
  }

  private spawnVoxelBurst(
    origin: THREE.Vector3,
    voxelCount: number,
    speed: number,
    smokeCount: number
  ): void {
    const palette = [0x4ca83d, 0x5cc44b, 0x357d29, 0x7be068, 0x1a2619, 0x6d4c3d];
    for (let i = 0; i < voxelCount && this.voxelParticles.length < 140; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.78;
      const spd = speed * (0.45 + Math.random() * 0.85);
      this.voxelParticles.push({
        pos: origin.clone().add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 0.45,
            (Math.random() - 0.5) * 0.75,
            (Math.random() - 0.5) * 0.45
          )
        ),
        vel: new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd * 0.85 + 1.5,
          Math.sin(phi) * Math.sin(theta) * spd
        ),
        rot: new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 11
        ),
        scale: 0.7 + Math.random() * 0.85,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.6,
        color: new THREE.Color(palette[i % palette.length]),
      });
    }

    for (let i = 0; i < smokeCount && this.smokeParticles.length < 48; i++) {
      const theta = Math.random() * Math.PI * 2;
      const spd = speed * 0.35 * (0.4 + Math.random() * 0.8);
      this.smokeParticles.push({
        pos: origin.clone(),
        vel: new THREE.Vector3(
          Math.cos(theta) * spd,
          0.9 + Math.random() * 1.4,
          Math.sin(theta) * spd
        ),
        scale: 0.4,
        maxScale: 1.25 + Math.random() * 0.95,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.55,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.voxelParticles.length - 1; i >= 0; i--) {
      const p = this.voxelParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.voxelParticles.splice(i, 1);
        continue;
      }
      p.vel.y -= 13.5 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;
    }

    this.voxelInstanced.count = this.voxelParticles.length;
    for (let i = 0; i < this.voxelParticles.length; i++) {
      const p = this.voxelParticles[i];
      const fade = 1 - Math.pow(p.life / p.maxLife, 2);
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.setScalar(p.scale * fade);
      this.dummy.updateMatrix();
      this.voxelInstanced.setMatrixAt(i, this.dummy.matrix);
      this.voxelInstanced.setColorAt(i, p.color);
    }
    this.voxelInstanced.instanceMatrix.needsUpdate = true;
    if (this.voxelInstanced.instanceColor) this.voxelInstanced.instanceColor.needsUpdate = true;

    for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
      const s = this.smokeParticles[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.smokeParticles.splice(i, 1);
        continue;
      }
      s.pos.addScaledVector(s.vel, dt);
      s.vel.multiplyScalar(0.95);
    }

    this.smokeInstanced.count = this.smokeParticles.length;
    for (let i = 0; i < this.smokeParticles.length; i++) {
      const s = this.smokeParticles[i];
      const t = s.life / s.maxLife;
      const sc = THREE.MathUtils.lerp(s.scale, s.maxScale, t) * (1 - t * 0.85);
      this.dummy.position.copy(s.pos);
      this.dummy.rotation.set(t * 0.8, t * 1.1, 0);
      this.dummy.scale.setScalar(Math.max(0.01, sc));
      this.dummy.updateMatrix();
      this.smokeInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.smokeInstanced.instanceMatrix.needsUpdate = true;
  }

  private updateContactShadow(): void {
    this.contactShadow.visible = this.creeperRoot.visible && this.dioramaGroup.visible;
    this.contactShadow.position.set(
      this.creeperRoot.position.x,
      0.012,
      this.creeperRoot.position.z
    );
    this.contactShadow.scale.setScalar(this.creeperRoot.scale.x);
  }

  private cleanupCinematic(): void {
    if (this.hasCleanedUpCinematic) return;
    this.hasCleanedUpCinematic = true;
    this.clearAlpha = 0;
    this.dioramaGroup.visible = false;
    this.voxelInstanced.count = 0;
    this.smokeInstanced.count = 0;
    this.voxelParticles.length = 0;
    this.smokeParticles.length = 0;
    this.tracker.disposeAll();
  }

  public dispose(): void {
    this.intro.dispose();
    this.cleanupCinematic();
  }
}
