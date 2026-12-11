import * as THREE from 'three';
import { createProceduralEnvironment } from './env';
import { ArrivalPortal } from './scenes/ArrivalPortal';
import { TerritoryCityDiorama } from './scenes/TerritoryCityDiorama';
import { UlpinArchitecture } from './scenes/UlpinArchitecture';
import { RoboticsWorkshop } from './scenes/RoboticsWorkshop';
import { AfterHoursStudio } from './scenes/AfterHoursStudio';
import { VoxelSandbox } from './scenes/VoxelSandbox';
import type { AfterHoursAudio } from '../audio/AfterHoursAudio';

export interface DevPerfStats {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
}

export class NexusEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly envTexture: THREE.Texture;

  private readonly arrival: ArrivalPortal;
  private readonly territory: TerritoryCityDiorama;
  private readonly ulpin: UlpinArchitecture;
  private readonly workshop: RoboticsWorkshop;
  private readonly afterHours: AfterHoursStudio;
  private readonly sandbox: VoxelSandbox;

  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.PointsMaterial;

  private readonly targetCamPos = new THREE.Vector3();
  private readonly targetLookAt = new THREE.Vector3();
  private readonly currentLookAt = new THREE.Vector3(0, 0.4, -2);
  private readonly bgColor = new THREE.Color(0x070709);

  private worldStage = 0; // 0..6 synced to DOM section anchors
  private territoryTopDown = false;
  private sandboxActive = false;

  private isMobile = window.innerWidth < 768;
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private isPaused = false;
  private rafId = 0;

  private lastTime = performance.now();
  private elapsed = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private currentFrameMs = 16.6;
  private slowFrames = 0;
  private adaptiveApplied = false;

  private audio?: AfterHoursAudio;
  private onState?: (introDone: boolean, devPerf?: DevPerfStats) => void;
  private stateTimer = 0;

  constructor(
    canvas: HTMLCanvasElement,
    audio?: AfterHoursAudio,
    onState?: (introDone: boolean, devPerf?: DevPerfStats) => void
  ) {
    this.audio = audio;
    this.onState = onState;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isMobile,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.35 : 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;
    this.scene.fog = new THREE.FogExp2(0x070709, 0.022);

    this.envTexture = createProceduralEnvironment(this.renderer);
    this.scene.environment = this.envTexture;

    this.camera = new THREE.PerspectiveCamera(
      this.isMobile ? 54 : 44,
      window.innerWidth / window.innerHeight,
      0.1,
      190
    );
    this.camera.position.set(0, 0.7, 7.6);

    const hemi = new THREE.HemisphereLight(0xf3efe6, 0x121110, 0.68);
    const keyLight = new THREE.DirectionalLight(0xf6d399, 1.75);
    keyLight.position.set(6, 10, 6);
    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.75);
    fillLight.position.set(-6, 4, -6);
    this.scene.add(hemi, keyLight, fillLight);

    // Build Environments
    this.arrival = new ArrivalPortal(this.isMobile, this.reducedMotion);
    this.arrival.group.position.set(0, 0, 0);

    this.territory = new TerritoryCityDiorama(this.isMobile);
    this.territory.group.position.set(0, -1.3, -42);

    this.ulpin = new UlpinArchitecture();
    this.ulpin.group.position.set(this.isMobile ? 0 : 1.8, -1.2, -68);

    this.workshop = new RoboticsWorkshop();
    this.workshop.group.position.set(this.isMobile ? 0 : 1.5, -0.9, -94);

    this.afterHours = new AfterHoursStudio();
    this.afterHours.group.position.set(this.isMobile ? 0 : 1.7, -0.7, -120);

    this.sandbox = new VoxelSandbox();
    this.sandbox.group.position.set(0, -0.4, -160);
    this.sandbox.group.visible = false;

    this.scene.add(
      this.arrival.group,
      this.territory.group,
      this.ulpin.group,
      this.workshop.group,
      this.afterHours.group,
      this.sandbox.group
    );

    // Subtle atmospheric dust
    const dustCount = this.isMobile ? 120 : 240;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 24;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 12;
      dustPos[i * 3 + 2] = 6 - Math.random() * 165;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: 0xf3efe6,
      size: 0.042,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.scene.add(new THREE.Points(this.dustGeo, this.dustMat));

    this.bindEvents();
    this.start();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  private handleResize = (): void => {
    this.isMobile = window.innerWidth < 768;
    this.camera.fov = this.isMobile ? 54 : 44;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.35 : 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.ulpin.group.position.set(this.isMobile ? 0 : 1.8, -1.2, -68);
    this.workshop.group.position.set(this.isMobile ? 0 : 1.5, -0.9, -94);
    this.afterHours.group.position.set(this.isMobile ? 0 : 1.7, -0.7, -120);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    this.arrival.setPointer(nx, ny);
  };

  private handleVisibility = (): void => {
    this.isPaused = document.hidden;
    if (!this.isPaused) this.lastTime = performance.now();
  };

  public setWorldStage(stage: number): void {
    this.worldStage = Math.max(0, Math.min(6, stage));
  }

  public skipIntro(): void { this.arrival.skipIntro(); }

  // Territory Runner controls
  public triggerTerritoryCapture(): number {
    this.territory.triggerCapture();
    return this.territory.getCaptureCount();
  }
  public resetTerritory(): void { this.territory.resetDemo(); }
  public toggleTerritoryTopDown(): boolean {
    this.territoryTopDown = !this.territoryTopDown;
    return this.territoryTopDown;
  }

  // 3D ULPIN controls
  public setUlpinExplode(v: number): void { this.ulpin.setExplode(v); }
  public setUlpin2D(enabled: boolean): void { this.ulpin.set2DMode(enabled); }
  public selectUlpinFloor(idx: number | null): void { this.ulpin.setSelectedFloor(idx); }
  public setUlpinUnderground(show: boolean): void { this.ulpin.setShowUnderground(show); }
  public rotateUlpin(delta: number): void { this.ulpin.rotateBy(delta); }
  public resetUlpin(): void { this.ulpin.reset(); }

  // Robotics Workshop controls
  public setWorkshopExploded(enabled: boolean): void { this.workshop.setExploded(enabled); }

  // Voxel Sandbox Easter Egg
  public setSandboxActive(active: boolean): void { this.sandboxActive = active; }
  public sandboxAddBlock(): void { this.sandbox.addRandomBlock(); }
  public sandboxRemoveBlock(): void { this.sandbox.removeLastBlock(); }
  public sandboxToggleLighting(): boolean { return this.sandbox.toggleLighting(); }
  public sandboxReset(): void { this.sandbox.reset(); }

  private getCameraKeyframe(stage: number): { pos: THREE.Vector3; look: THREE.Vector3; bg: number } {
    if (this.sandboxActive) {
      return {
        pos: new THREE.Vector3(0, 2.2, -153.5),
        look: new THREE.Vector3(0, -0.2, -160),
        bg: 0x0b1018,
      };
    }

    const m = this.isMobile;
    const terrPos: [number, number, number] = this.territoryTopDown
      ? [0, 11.2, -41.5]
      : m ? [2.8, 5.4, -31.5] : [4.2, 4.6, -32.2];
    const terrLook: [number, number, number] = this.territoryTopDown
      ? [0, -1.2, -42]
      : m ? [0, -1.0, -42] : [-1.2, -0.9, -42];

    const frames: { at: number; pos: [number, number, number]; look: [number, number, number]; bg: number }[] = [
      // 0: Arrival Portal
      { at: 0.0, pos: m ? [0, 0.7, 8.8] : [0, 0.65, 7.6], look: [0, 0.45, -2.0], bg: 0x070709 },
      // Portal transit through architectural doorway
      { at: 0.55, pos: [0, 0.5, -3.5], look: [0, 0.2, -18], bg: 0x0d0c0b },
      // 1: Who I Am (calm architectural space)
      { at: 1.0, pos: [0, 0.4, -16], look: [0, 0.1, -30], bg: 0x0c0b0a },
      // 2: Territory Runner City Diorama
      { at: 2.0, pos: terrPos, look: terrLook, bg: 0x070a0d },
      // 3: 3D ULPIN Architectural Twin
      { at: 3.0, pos: m ? [0, 2.5, -59.5] : [-2.2, 2.3, -60.2], look: m ? [0, 0.2, -68] : [0.5, 0.2, -68], bg: 0x0b0c10 },
      // 4: Robotics Workshop
      { at: 4.0, pos: m ? [0, 1.8, -87.5] : [-1.8, 1.5, -87.8], look: m ? [0, -0.5, -94] : [0.4, -0.4, -94], bg: 0x090a0d },
      // 5: AFTER HOURS (Warm Amber Listening Studio)
      { at: 5.0, pos: m ? [0, 1.5, -113.8] : [-1.6, 1.25, -114.2], look: m ? [0, -0.3, -120] : [0.6, -0.3, -120], bg: 0x110c07 },
      // 6: Experience & Contact
      { at: 6.0, pos: [0, 0.8, -135], look: [0, 0.2, -148], bg: 0x070709 },
    ];

    for (let i = 0; i < frames.length - 1; i++) {
      const a = frames[i];
      const b = frames[i + 1];
      if (stage >= a.at && stage <= b.at) {
        const t = (stage - a.at) / Math.max(0.0001, b.at - a.at);
        const s = t * t * (3 - 2 * t);
        const cA = new THREE.Color(a.bg);
        const cB = new THREE.Color(b.bg);
        cA.lerp(cB, s);
        return {
          pos: new THREE.Vector3(
            THREE.MathUtils.lerp(a.pos[0], b.pos[0], s),
            THREE.MathUtils.lerp(a.pos[1], b.pos[1], s),
            THREE.MathUtils.lerp(a.pos[2], b.pos[2], s)
          ),
          look: new THREE.Vector3(
            THREE.MathUtils.lerp(a.look[0], b.look[0], s),
            THREE.MathUtils.lerp(a.look[1], b.look[1], s),
            THREE.MathUtils.lerp(a.look[2], b.look[2], s)
          ),
          bg: cA.getHex(),
        };
      }
    }
    const last = frames[frames.length - 1];
    return { pos: new THREE.Vector3(...last.pos), look: new THREE.Vector3(...last.look), bg: last.bg };
  }

  private start(): void {
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      if (this.isPaused) return;

      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.elapsed += dt;

      this.fpsAccum += rawDt;
      this.fpsFrames++;
      this.stateTimer += dt;
      if (this.fpsAccum >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.currentFrameMs = Number(((this.fpsAccum / this.fpsFrames) * 1000).toFixed(1));
        if (this.currentFrameMs > 46 && !this.adaptiveApplied) {
          this.slowFrames++;
          if (this.slowFrames > 4) {
            this.adaptiveApplied = true;
            this.renderer.setPixelRatio(1);
          }
        }
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      const kf = this.getCameraKeyframe(this.worldStage);
      this.targetCamPos.copy(kf.pos);
      this.targetLookAt.copy(kf.look);
      this.bgColor.setHex(kf.bg);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(this.bgColor);
      }

      const camLerp = 1 - Math.exp(-5.2 * dt);
      this.camera.position.lerp(this.targetCamPos, camLerp);
      this.currentLookAt.lerp(this.targetLookAt, camLerp);
      this.camera.lookAt(this.currentLookAt);

      if (this.sandboxActive) {
        this.arrival.group.visible = false;
        this.territory.group.visible = false;
        this.ulpin.group.visible = false;
        this.workshop.group.visible = false;
        this.afterHours.group.visible = false;
        this.sandbox.group.visible = true;
        this.sandbox.update(this.elapsed, dt, this.reducedMotion);
      } else {
        this.sandbox.group.visible = false;
        const s = this.worldStage;
        this.arrival.group.visible = s < 1.1;
        if (this.arrival.group.visible) this.arrival.update(this.elapsed, dt, this.reducedMotion);

        this.territory.group.visible = s > 1.25 && s < 2.85;
        if (this.territory.group.visible) this.territory.update(this.elapsed, dt, this.reducedMotion);

        this.ulpin.group.visible = s > 2.25 && s < 3.85;
        if (this.ulpin.group.visible) this.ulpin.update(this.elapsed, dt, this.reducedMotion);

        this.workshop.group.visible = s > 3.25 && s < 4.85;
        if (this.workshop.group.visible) this.workshop.update(this.elapsed, dt, this.reducedMotion);

        this.afterHours.group.visible = s > 4.25 && s < 5.85;
        if (this.afterHours.group.visible) {
          const bands = this.audio ? this.audio.getBands() : { bass: 0, mids: 0, treble: 0 };
          const playing = this.audio ? this.audio.isPlaying() : false;
          this.afterHours.update(this.elapsed, dt, bands, playing, this.reducedMotion);
        }
      }

      this.renderer.render(this.scene, this.camera);

      if (this.onState && this.stateTimer >= 0.25) {
        this.stateTimer = 0;
        const devPerf = import.meta.env.DEV
          ? { fps: this.currentFps, frameTimeMs: this.currentFrameMs, drawCalls: this.renderer.info.render.calls }
          : undefined;
        this.onState(this.arrival.isIntroComplete(), devPerf);
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    document.removeEventListener('visibilitychange', this.handleVisibility);

    this.arrival.dispose();
    this.territory.dispose();
    this.ulpin.dispose();
    this.workshop.dispose();
    this.afterHours.dispose();
    this.sandbox.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.envTexture.dispose();
    this.renderer.dispose();
  }
}
