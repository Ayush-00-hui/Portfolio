import * as THREE from 'three';
import { createProceduralEnvironment } from './env';
import { MinecraftSteveHero } from './scenes/MinecraftSteveHero';
import { TerritoryRunnerScene, type TerritoryViewMode } from './scenes/TerritoryRunnerScene';
import { UlpinArchitecturalModel } from './scenes/UlpinArchitecturalModel';
import { CompanionRobot, type RobotExpression } from './scenes/CompanionRobot';
import { VoxelDisplayCase } from './scenes/VoxelDisplayCase';

export type ActiveStageId = 'hero' | 'who-i-am' | 'territory' | 'ulpin' | 'robot' | 'after-hours' | 'experience' | 'contact' | 'sandbox';

/**
 * Centralized WebGL Engine with strict single-scene activation,
 * neutral architectural lighting (no overexposed bloom), and responsive framing.
 */
export class NexusEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly envTexture: THREE.Texture;

  private readonly steveHero: MinecraftSteveHero;
  private readonly territory: TerritoryRunnerScene;
  private readonly ulpin: UlpinArchitecturalModel;
  private readonly robot: CompanionRobot;
  private readonly sandbox: VoxelDisplayCase;

  private readonly targetCamPos = new THREE.Vector3();
  private readonly targetLookAt = new THREE.Vector3();
  private readonly currentLookAt = new THREE.Vector3(0, 0, 0);
  private readonly bgColor = new THREE.Color(0x0e1015);

  private activeStage: ActiveStageId = 'hero';
  private isMobile = window.innerWidth < 768;
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private isPaused = false;
  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;

  private onIntroDone?: () => void;
  private introNotified = false;

  constructor(
    canvas: HTMLCanvasElement,
    onIntroDone?: () => void,
    onSteveBubble?: (msg: string | null) => void,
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
    this.renderer.toneMappingExposure = 1.0; // Neutral exposure — zero overexposure!
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;

    this.envTexture = createProceduralEnvironment(this.renderer);
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.65;

    this.camera = new THREE.PerspectiveCamera(
      this.isMobile ? 52 : 42,
      window.innerWidth / window.innerHeight,
      0.1,
      200
    );
    this.camera.position.set(0, 0.7, 7.0);

    // Balanced Neutral Architectural Lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.85);
    const key = new THREE.DirectionalLight(0xfffaf0, 1.35);
    key.position.set(6, 10, 7);
    const fill = new THREE.DirectionalLight(0xcbd5e1, 0.65);
    fill.position.set(-7, 5, 4);
    this.scene.add(hemi, key, fill);

    // 1. Minecraft Steve Hero
    this.steveHero = new MinecraftSteveHero(this.reducedMotion, onSteveBubble);
    this.steveHero.group.position.set(this.isMobile ? 0 : 1.85, this.isMobile ? 2.15 : 0.2, 0);

    // 2. Territory Runner (Park + Human Runner + Smartphone)
    this.territory = new TerritoryRunnerScene(this.isMobile);
    this.territory.group.position.set(0, -1.0, -40);

    // 3. 3D ULPIN Architectural Twin (Framed cleanly for max exploded height!)
    this.ulpin = new UlpinArchitecturalModel();
    this.ulpin.group.position.set(this.isMobile ? 0 : 1.9, -1.8, -72);

    // 4. Companion Robot Concept (Large, centered-right, clearly visible!)
    this.robot = new CompanionRobot(onRobotBubble);
    this.robot.group.position.set(this.isMobile ? 0 : 1.5, this.isMobile ? 0.55 : -1.0, -104);

    // 5. Hidden Glass-Case Voxel Display
    this.sandbox = new VoxelDisplayCase();
    this.sandbox.group.position.set(0, -0.5, -140);

    this.scene.add(
      this.steveHero.group,
      this.territory.group,
      this.ulpin.group,
      this.robot.group,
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

    this.steveHero.group.position.set(this.isMobile ? 0 : 1.85, this.isMobile ? 2.15 : 0.2, 0);
    this.ulpin.group.position.set(this.isMobile ? 0 : 1.9, -1.8, -72);
    this.robot.group.position.set(this.isMobile ? 0 : 1.5, this.isMobile ? 0.55 : -1.0, -104);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    this.steveHero.setPointer(nx, ny);
    this.robot.setPointer(nx, ny);
  };

  private handleVisibility = (): void => {
    this.isPaused = document.hidden;
    if (!this.isPaused) this.lastTime = performance.now();
  };

  public setActiveStage(stage: ActiveStageId): void {
    if (this.activeStage === 'hero' && stage !== 'hero') {
      this.steveHero.onScrollStart();
    }
    this.activeStage = stage;
  }

  public skipIntro(): void { this.steveHero.skipIntro(); }
  public pokeSteve() { return this.steveHero.poke(); }

  // Territory Runner API
  public startTerritoryDemo(): void { this.territory.startDemo(); }
  public resetTerritory(): void { this.territory.reset(); }
  public extrudeCustomPolygon(coords: [number, number][]): number { return this.territory.extrudeLoopPolygon(coords); }
  public setPhoneScreen(m: 'map' | 'live' | 'home'): void { this.territory.setPhoneScreen(m); }
  public setTerritoryView(v: TerritoryViewMode): void { this.territory.setViewMode(v); }
  public getTerritoryInfo() { return this.territory.getDemoInfo(); }

  // 3D ULPIN API
  public setUlpinExplode(v: number): void { this.ulpin.setExplode(v); }
  public setUlpin2D(e: boolean): void { this.ulpin.set2DMode(e); }
  public selectUlpinFloor(idx: number | null): void { this.ulpin.setSelectedFloor(idx); }
  public setUlpinUnderground(s: boolean): void { this.ulpin.setShowUnderground(s); }
  public rotateUlpin(d: number): void { this.ulpin.rotateBy(d); }
  public resetUlpin(): void { this.ulpin.reset(); }

  // Companion Robot API
  public setRobotExpression(exp: RobotExpression): void { this.robot.setExpression(exp); }
  public pokeRobot(): RobotExpression { return this.robot.poke(); }

  // Voxel Display Case API
  public sandboxAdd(): void { this.sandbox.addBlock(); }
  public sandboxRemove(): void { this.sandbox.removeBlock(); }
  public sandboxDayNight(): boolean { return this.sandbox.toggleDayNight(); }
  public sandboxRotate(): void { this.sandbox.rotateBy(Math.PI / 4); }
  public sandboxReset(): void { this.sandbox.reset(); }

  private getStageCamera(): { pos: THREE.Vector3; look: THREE.Vector3; bg: number } {
    const m = this.isMobile;
    const s = this.activeStage;

    if (s === 'hero') {
      return {
        pos: new THREE.Vector3(0, m ? 1.1 : 0.7, m ? 8.2 : 6.8),
        look: new THREE.Vector3(m ? 0 : 0.85, m ? 0.4 : -0.1, 0),
        bg: 0x0f1218,
      };
    }
    if (s === 'territory') {
      const vm = this.territory.getViewMode();
      if (vm === 'topdown') {
        return { pos: new THREE.Vector3(0, 12.2, -39.5), look: new THREE.Vector3(0, -1.0, -40), bg: 0x161c24 };
      }
      if (vm === 'phone') {
        return { pos: new THREE.Vector3(3.8, 1.3, -32.8), look: new THREE.Vector3(4.2, 0.7, -39.2), bg: 0x161c24 };
      }
      if (vm === 'runner') {
        const rp = this.territory.getDemoInfo().runnerPos;
        return {
          pos: new THREE.Vector3(rp.x - 2.2, 1.8, -40 + rp.z + 4.2),
          look: new THREE.Vector3(rp.x, -0.4, -40 + rp.z),
          bg: 0x161c24,
        };
      }
      return {
        pos: new THREE.Vector3(m ? 2.6 : 4.0, m ? 5.2 : 4.2, m ? -29.5 : -30.5),
        look: new THREE.Vector3(m ? 0 : 0.4, -0.8, -40),
        bg: 0x161c24,
      };
    }
    if (s === 'ulpin') {
      return {
        pos: new THREE.Vector3(m ? 0 : -3.2, m ? 3.2 : 2.8, m ? -57.5 : -57.5),
        look: new THREE.Vector3(m ? 0 : 0.6, 0.6, -72),
        bg: 0x1e222b,
      };
    }
    if (s === 'robot') {
      return {
        pos: new THREE.Vector3(m ? 0 : -1.4, m ? 1.0 : 0.85, m ? -96.5 : -97.2),
        look: new THREE.Vector3(m ? 0 : 0.45, 0.35, -104),
        bg: 0x13151b,
      };
    }
    if (s === 'sandbox') {
      return {
        pos: new THREE.Vector3(0, 1.6, -133.5),
        look: new THREE.Vector3(0, 0.2, -140),
        bg: 0x11151d,
      };
    }

    // Who I Am / After Hours / Experience / Contact (calm backdrop)
    return {
      pos: new THREE.Vector3(0, 0.5, -20),
      look: new THREE.Vector3(0, 0, -30),
      bg: 0x101116,
    };
  }

  private start(): void {
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      if (this.isPaused) return;

      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.elapsed += dt;

      const kf = this.getStageCamera();
      this.targetCamPos.copy(kf.pos);
      this.targetLookAt.copy(kf.look);
      this.bgColor.setHex(kf.bg);

      const camLerp = 1 - Math.exp(-6.0 * dt);
      this.camera.position.lerp(this.targetCamPos, camLerp);
      this.currentLookAt.lerp(this.targetLookAt, camLerp);
      this.camera.lookAt(this.currentLookAt);

      // Strict Single-Stage Visibility (Zero overlapping scenes!)
      const s = this.activeStage;
      this.steveHero.group.visible = s === 'hero';
      if (this.steveHero.group.visible) {
        this.steveHero.update(this.elapsed, dt, this.reducedMotion);
        if (!this.introNotified && this.steveHero.isIntroComplete()) {
          this.introNotified = true;
          this.onIntroDone?.();
        }
      }

      this.territory.group.visible = s === 'territory';
      if (this.territory.group.visible) this.territory.update(this.elapsed, dt, this.reducedMotion);

      this.ulpin.group.visible = s === 'ulpin';
      if (this.ulpin.group.visible) this.ulpin.update(this.elapsed, dt, this.reducedMotion);

      this.robot.group.visible = s === 'robot';
      if (this.robot.group.visible) this.robot.update(this.elapsed, dt, this.reducedMotion);

      this.sandbox.group.visible = s === 'sandbox';
      if (this.sandbox.group.visible) this.sandbox.update(this.elapsed, dt, this.reducedMotion);

      this.renderer.render(this.scene, this.camera);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    document.removeEventListener('visibilitychange', this.handleVisibility);

    this.steveHero.dispose();
    this.territory.dispose();
    this.ulpin.dispose();
    this.robot.dispose();
    this.sandbox.dispose();
    this.envTexture.dispose();
    this.renderer.dispose();
  }
}
