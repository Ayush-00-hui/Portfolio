import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { createProceduralEnvironment } from './env';
import { RealityHero } from './scenes/RealityHero';
import { TerritoryShowcase } from './scenes/TerritoryShowcase';
import { UlpinArchitecturalModel } from './scenes/UlpinArchitecturalModel';
import { CompanionRobot, type RobotExpression } from './scenes/CompanionRobot';
import { DesiHipHopStudio } from './scenes/DesiHipHopStudio';
import { VoxelDisplayCase } from './scenes/VoxelDisplayCase';

export class NexusEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly envTexture: THREE.Texture;

  private readonly hero: RealityHero;
  private readonly territory: TerritoryShowcase;
  private readonly ulpin: UlpinArchitecturalModel;
  private readonly robot: CompanionRobot;
  private readonly studio: DesiHipHopStudio;
  private readonly sandbox: VoxelDisplayCase;

  private readonly targetCamPos = new THREE.Vector3();
  private readonly targetLookAt = new THREE.Vector3();
  private readonly currentLookAt = new THREE.Vector3(0, 0, 0);
  private readonly bgColor = new THREE.Color(0x0b0c10);

  private worldStage = 0; // 0..6 synced to DOM anchors
  private territoryTopDown = false;
  private sandboxActive = false;

  // Optional local audio analyser for After Hours
  private audioCtx: AudioContext | null = null;
  private audioAnalyser: AnalyserNode | null = null;
  private audioFreq: Uint8Array<ArrayBuffer> | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private decorativeSpin = false;

  private isMobile = window.innerWidth < 768;
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private isPaused = false;
  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private frameAccum = 0;
  private frameCount = 0;
  private slowFrames = 0;
  private onIntroDone?: () => void;
  private introNotified = false;

  constructor(
    canvas: HTMLCanvasElement,
    onIntroDone?: () => void,
    onRobotBubble?: (msg: string | null) => void
  ) {
    this.onIntroDone = onIntroDone;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isMobile,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.35 : 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;
    this.scene.fog = new THREE.FogExp2(0x0b0c10, 0.014);

    this.envTexture = createProceduralEnvironment(this.renderer);
    this.scene.environment = this.envTexture;

    this.camera = new THREE.PerspectiveCamera(
      this.isMobile ? 52 : 42,
      window.innerWidth / window.innerHeight,
      0.1,
      200
    );
    this.camera.position.set(0, 0.2, 6.2);

    // Rich Studio Key / Fill / Rim Lighting
    const hemi = new THREE.HemisphereLight(0xfff7eb, 0x1c1e24, 1.05);
    const key = new THREE.DirectionalLight(0xfff1dc, 2.4);
    key.position.set(6, 10, 7);
    const fill = new THREE.DirectionalLight(0xc7e0ff, 1.15);
    fill.position.set(-7, 5, 4);
    this.scene.add(hemi, key, fill);

    // Controlled Postprocessing Bloom
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.26,
      0.35,
      0.92
    );
    this.composer.addPass(this.bloomPass);

    // Scenes
    this.hero = new RealityHero(this.isMobile, this.reducedMotion);
    this.hero.group.position.set(this.isMobile ? 0 : 1.65, this.isMobile ? 1.55 : 0.05, 0);

    this.territory = new TerritoryShowcase(this.isMobile);
    this.territory.group.position.set(0, -1.0, -40);

    this.ulpin = new UlpinArchitecturalModel();
    this.ulpin.group.position.set(this.isMobile ? 0 : 2.15, -1.35, -68);

    this.robot = new CompanionRobot(onRobotBubble);
    this.robot.group.position.set(this.isMobile ? 0 : 1.3, -0.8, -96);

    this.studio = new DesiHipHopStudio();
    this.studio.group.position.set(this.isMobile ? 0 : 1.5, -0.5, -124);

    this.sandbox = new VoxelDisplayCase();
    this.sandbox.group.position.set(0, -0.6, -158);
    this.sandbox.group.visible = false;

    this.scene.add(
      this.hero.group,
      this.territory.group,
      this.ulpin.group,
      this.robot.group,
      this.studio.group,
      this.sandbox.group
    );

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
    this.camera.fov = this.isMobile ? 52 : 42;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.35 : 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);

    this.hero.group.position.set(this.isMobile ? 0 : 1.65, this.isMobile ? 1.55 : 0.05, 0);
    this.ulpin.group.position.set(this.isMobile ? 0 : 2.15, -1.35, -68);
    this.robot.group.position.set(this.isMobile ? 0 : 1.3, -0.8, -96);
    this.studio.group.position.set(this.isMobile ? 0 : 1.5, -0.5, -124);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    this.hero.setPointer(nx, ny);
    this.robot.setPointer(nx, ny);
  };

  private handleVisibility = (): void => {
    this.isPaused = document.hidden;
    if (!this.isPaused) this.lastTime = performance.now();
  };

  public setWorldStage(stage: number): void {
    this.worldStage = Math.max(0, Math.min(6, stage));
  }

  public skipIntro(): void { this.hero.skipIntro(); }

  // Territory Runner API
  public startTerritoryRun(): void { this.territory.startSimulatedRun(); }
  public resetTerritory(): void { this.territory.reset(); }
  public extrudeCustomPolygon(coords: [number, number][]): number {
    return this.territory.extrudePlayerPolygon(coords);
  }
  public setPhoneScreen(mode: 'map' | 'live' | 'home'): void { this.territory.setPhoneScreen(mode); }
  public toggleTerritoryTopDown(): boolean {
    this.territoryTopDown = !this.territoryTopDown;
    return this.territoryTopDown;
  }
  public getTerritoryState() { return this.territory.getState(); }

  // 3D ULPIN API
  public setUlpinExplode(v: number): void { this.ulpin.setExplode(v); }
  public setUlpin2D(enabled: boolean): void { this.ulpin.set2DMode(enabled); }
  public selectUlpinFloor(idx: number | null): void { this.ulpin.setSelectedFloor(idx); }
  public setUlpinUnderground(show: boolean): void { this.ulpin.setShowUnderground(show); }
  public rotateUlpin(d: number): void { this.ulpin.rotateBy(d); }
  public resetUlpin(): void { this.ulpin.reset(); }

  // Companion Robot API
  public setRobotExpression(exp: RobotExpression): void { this.robot.setExpression(exp); }
  public pokeRobot(): RobotExpression { return this.robot.poke(); }

  // After Hours API
  public setStudioAccent(hex: string): void { this.studio.setAccentHex(hex); }
  public setDecorativeSpin(on: boolean): void { this.decorativeSpin = on; }
  public loadLocalAudio(file: File): void {
    const url = URL.createObjectURL(file);
    if (!this.audioEl) {
      this.audioEl = new Audio();
    }
    this.audioEl.src = url;
    if (!this.audioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AC();
      const src = this.audioCtx.createMediaElementSource(this.audioEl);
      this.audioAnalyser = this.audioCtx.createAnalyser();
      this.audioAnalyser.fftSize = 128;
      src.connect(this.audioAnalyser);
      this.audioAnalyser.connect(this.audioCtx.destination);
      this.audioFreq = new Uint8Array(this.audioAnalyser.frequencyBinCount);
    }
    void this.audioCtx.resume();
    void this.audioEl.play();
  }
  public stopLocalAudio(): void {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }
  }

  // Voxel Display Case API
  public setSandboxActive(active: boolean): void { this.sandboxActive = active; }
  public sandboxAdd(): void { this.sandbox.addBlock(); }
  public sandboxRemove(): void { this.sandbox.removeBlock(); }
  public sandboxDayNight(): boolean { return this.sandbox.toggleDayNight(); }
  public sandboxRotate(): void { this.sandbox.rotateBy(Math.PI / 4); }
  public sandboxReset(): void { this.sandbox.reset(); }

  private getAudioBands(): { bass: number; mids: number; treble: number; active: boolean } {
    if (!this.audioAnalyser || !this.audioFreq || !this.audioEl || this.audioEl.paused) {
      return { bass: 0, mids: 0, treble: 0, active: false };
    }
    this.audioAnalyser.getByteFrequencyData(this.audioFreq);
    let b = 0, m = 0, t = 0;
    const n = this.audioFreq.length;
    const bEnd = Math.floor(n * 0.2);
    const mEnd = Math.floor(n * 0.6);
    for (let i = 0; i < n; i++) {
      const v = this.audioFreq[i] / 255;
      if (i < bEnd) b += v;
      else if (i < mEnd) m += v;
      else t += v;
    }
    return { bass: b / bEnd, mids: m / (mEnd - bEnd), treble: t / (n - mEnd), active: true };
  }

  private getCameraKeyframe(stage: number): { pos: THREE.Vector3; look: THREE.Vector3; bg: number } {
    if (this.sandboxActive) {
      return {
        pos: new THREE.Vector3(0, 1.8, -151.5),
        look: new THREE.Vector3(0, 0.2, -158),
        bg: 0x131720,
      };
    }

    const m = this.isMobile;
    const terrPos: [number, number, number] = this.territoryTopDown
      ? [0, 11.0, -39.5]
      : m ? [2.6, 4.8, -30.5] : [3.8, 3.9, -31.2];
    const terrLook: [number, number, number] = this.territoryTopDown
      ? [0, -1.0, -40]
      : m ? [0, -0.6, -40] : [-0.4, -0.5, -40];

    const frames: { at: number; pos: [number, number, number]; look: [number, number, number]; bg: number }[] = [
      // 0: Reality Hero
      { at: 0.0, pos: m ? [0, 0.35, 7.6] : [0, 0.15, 6.2], look: m ? [0, 0.25, 0] : [0.85, 0.05, 0], bg: 0x0b0c10 },
      // 1: Who I Am (compact warm charcoal)
      { at: 1.0, pos: [0, 0.2, -16], look: [0, 0, -28], bg: 0x111114 },
      // 2: Territory Runner Product Showcase
      { at: 2.0, pos: terrPos, look: terrLook, bg: 0x0e1218 },
      // 3: 3D ULPIN Architectural Stage (lighter slate-stone contrast!)
      { at: 3.0, pos: m ? [0, 2.4, -59.5] : [-2.4, 2.2, -60.0], look: m ? [0, 0.4, -68] : [0.5, 0.4, -68], bg: 0x1a1c22 },
      // 4: Companion Robot Concept
      { at: 4.0, pos: m ? [0, 0.8, -90.5] : [-1.2, 0.5, -90.8], look: m ? [0, -0.1, -96] : [0.4, -0.1, -96], bg: 0x121318 },
      // 5: AFTER HOURS (Deep Crimson / Obsidian Studio)
      { at: 5.0, pos: m ? [0, 1.4, -118.5] : [-1.5, 1.15, -118.8], look: m ? [0, -0.2, -124] : [0.4, -0.2, -124], bg: 0x14080d },
      // 6: Experience & Contact
      { at: 6.0, pos: [0, 0.6, -138], look: [0, 0, -150], bg: 0x0b0c10 },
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

      // Adaptive quality monitoring
      this.frameAccum += rawDt;
      this.frameCount++;
      if (this.frameAccum >= 0.6) {
        const avgMs = (this.frameAccum / this.frameCount) * 1000;
        if (avgMs > 46) {
          this.slowFrames++;
          if (this.slowFrames > 3) {
            this.renderer.setPixelRatio(1);
            this.bloomPass.enabled = false;
          }
        }
        this.frameAccum = 0;
        this.frameCount = 0;
      }

      const kf = this.getCameraKeyframe(this.worldStage);
      this.targetCamPos.copy(kf.pos);
      this.targetLookAt.copy(kf.look);
      this.bgColor.setHex(kf.bg);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(this.bgColor);
      }

      const camLerp = 1 - Math.exp(-5.4 * dt);
      this.camera.position.lerp(this.targetCamPos, camLerp);
      this.currentLookAt.lerp(this.targetLookAt, camLerp);
      this.camera.lookAt(this.currentLookAt);

      if (this.sandboxActive) {
        this.hero.group.visible = false;
        this.territory.group.visible = false;
        this.ulpin.group.visible = false;
        this.robot.group.visible = false;
        this.studio.group.visible = false;
        this.sandbox.group.visible = true;
        this.sandbox.update(this.elapsed, dt, this.reducedMotion);
      } else {
        this.sandbox.group.visible = false;
        const s = this.worldStage;
        this.hero.group.visible = s < 1.1;
        if (this.hero.group.visible) {
          this.hero.update(this.elapsed, dt, this.reducedMotion);
          if (!this.introNotified && this.hero.isIntroComplete()) {
            this.introNotified = true;
            this.onIntroDone?.();
          }
        }

        this.territory.group.visible = s > 1.25 && s < 2.85;
        if (this.territory.group.visible) this.territory.update(this.elapsed, dt, this.reducedMotion);

        this.ulpin.group.visible = s > 2.25 && s < 3.85;
        if (this.ulpin.group.visible) this.ulpin.update(this.elapsed, dt, this.reducedMotion);

        this.robot.group.visible = s > 3.25 && s < 4.85;
        if (this.robot.group.visible) this.robot.update(this.elapsed, dt, this.reducedMotion);

        this.studio.group.visible = s > 4.25 && s < 5.85;
        if (this.studio.group.visible) {
          const bands = this.getAudioBands();
          this.studio.update(this.elapsed, dt, bands, bands.active, this.decorativeSpin, this.reducedMotion);
        }
      }

      this.composer.render();
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.stopLocalAudio();
    if (this.audioCtx) void this.audioCtx.close();

    this.hero.dispose();
    this.territory.dispose();
    this.ulpin.dispose();
    this.robot.dispose();
    this.studio.dispose();
    this.sandbox.dispose();
    this.envTexture.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
