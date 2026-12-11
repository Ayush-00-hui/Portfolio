import * as THREE from 'three';
import { createProceduralEnvironment } from './env';
import { NexusArtifact } from './scenes/NexusArtifact';
import { IndraWorld, type IndraTelemetry, type IndraViewMode } from './scenes/IndraWorld';
import { TerritoryArena, type TerritoryTelemetry } from './scenes/TerritoryArena';
import { TrafficWorld, type TrafficTelemetry } from './scenes/TrafficWorld';
import { UlpinWorld } from './scenes/UlpinWorld';
import { CrudeFlowGlobe } from './scenes/CrudeFlowGlobe';

export interface PerfStats {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  dpr: number;
  qualityTier: 'HIGH' | 'ADAPTIVE';
}

export interface EngineTelemetry {
  perf: PerfStats;
  indra: IndraTelemetry;
  territory: TerritoryTelemetry;
  traffic: TrafficTelemetry;
  introDone: boolean;
}

export class NexusEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly envTexture: THREE.Texture;

  private readonly artifact: NexusArtifact;
  private readonly indra: IndraWorld;
  private readonly territory: TerritoryArena;
  private readonly traffic: TrafficWorld;
  private readonly ulpin: UlpinWorld;
  private readonly globe: CrudeFlowGlobe;
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.PointsMaterial;

  private readonly targetCamPos = new THREE.Vector3();
  private readonly targetLookAt = new THREE.Vector3();
  private readonly currentLookAt = new THREE.Vector3(0, 0, 0);
  private readonly bgColor = new THREE.Color(0x05060a);

  private worldStage = 0; // Continuous 0..7 stage synced to DOM section anchors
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
  private qualityTier: 'HIGH' | 'ADAPTIVE' = 'HIGH';
  private telemetryTimer = 0;

  private onTelemetry?: (data: EngineTelemetry) => void;

  constructor(canvas: HTMLCanvasElement, onTelemetry?: (data: EngineTelemetry) => void) {
    this.onTelemetry = onTelemetry;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isMobile,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.35 : 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;
    this.scene.fog = new THREE.FogExp2(0x05060a, 0.026);

    this.envTexture = createProceduralEnvironment(this.renderer);
    this.scene.environment = this.envTexture;

    this.camera = new THREE.PerspectiveCamera(
      this.isMobile ? 54 : 44,
      window.innerWidth / window.innerHeight,
      0.1,
      180
    );
    this.camera.position.set(this.isMobile ? 0 : 0.2, 0.25, this.isMobile ? 8.8 : 7.0);

    const hemi = new THREE.HemisphereLight(0xdce6f7, 0x11131a, 0.72);
    const keyLight = new THREE.DirectionalLight(0xffcf87, 1.85);
    keyLight.position.set(6, 10, 6);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.4);
    rimLight.position.set(-7, 5, -8);
    this.scene.add(hemi, keyLight, rimLight);

    // Portal & 5 Interactive Project Worlds spaced cleanly along Z
    this.artifact = new NexusArtifact(this.isMobile, this.reducedMotion);
    this.artifact.group.position.set(this.isMobile ? 0 : 2.25, this.isMobile ? 0.9 : 0.05, 0);

    this.indra = new IndraWorld();
    this.indra.group.position.set(0, -1.5, -24);

    this.territory = new TerritoryArena();
    this.territory.group.position.set(0, -1.2, -48);

    this.traffic = new TrafficWorld(this.isMobile);
    this.traffic.group.position.set(0, -1.2, -72);

    this.ulpin = new UlpinWorld();
    this.ulpin.group.position.set(this.isMobile ? 0 : 1.6, -0.5, -96);

    this.globe = new CrudeFlowGlobe(this.isMobile);
    this.globe.group.position.set(this.isMobile ? 0 : 1.6, 0, -120);

    this.scene.add(
      this.artifact.group,
      this.indra.group,
      this.territory.group,
      this.traffic.group,
      this.ulpin.group,
      this.globe.group
    );

    // Subtle spatial depth particles across the entire portal corridor
    const dustCount = this.isMobile ? 160 : 320;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 24;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 14;
      dustPos[i * 3 + 2] = 6 - Math.random() * 145;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: 0x38bdf8,
      size: 0.048,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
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

    this.artifact.group.position.set(this.isMobile ? 0 : 2.25, this.isMobile ? 0.9 : 0.05, 0);
    this.ulpin.group.position.set(this.isMobile ? 0 : 1.6, -0.5, -96);
    this.globe.group.position.set(this.isMobile ? 0 : 1.6, 0, -120);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    this.artifact.setPointer(nx, ny);
  };

  private handleVisibility = (): void => {
    this.isPaused = document.hidden;
    if (!this.isPaused) this.lastTime = performance.now();
  };

  public setWorldStage(stage: number): void {
    this.worldStage = Math.max(0, Math.min(7, stage));
  }

  public skipIntro(): void { this.artifact.skipIntro(); }
  public pulseArtifact(): void { this.artifact.triggerPulse(1.3); }

  public setIndraView(mode: IndraViewMode): void { this.indra.setViewMode(mode); }
  public setIndraMonsoon(enabled: boolean): void { this.indra.setMonsoon(enabled); }
  public triggerIndraWatchdog(): void { this.indra.triggerWatchdogRecovery(); }

  public triggerTerritorySnap(): void { this.territory.triggerSnapCapture(); }
  public triggerTerritoryRaid(): void { this.territory.triggerRivalRaid(); }
  public resetTerritory(): void { this.territory.resetArena(); }

  public setTrafficPpo(enabled: boolean): void { this.traffic.setPpoMode(enabled); }
  public setTrafficDensity(mult: number): void { this.traffic.setDensity(mult); }

  public setUlpinExplode(v: number): void { this.ulpin.setExplode(v); }

  public focusGlobeChokepoint(idx: number): void { this.globe.focusChokepoint(idx); }
  public setGlobeCrisis(enabled: boolean): void { this.globe.setCrisisMode(enabled); }

  private getCameraKeyframe(stage: number): { pos: THREE.Vector3; look: THREE.Vector3; bg: number } {
    const m = this.isMobile;
    const indraMode = this.indra.getViewMode();
    let indraPos: [number, number, number] = m ? [2.8, 3.6, -15.6] : [3.8, 2.75, -16.8];
    let indraLook: [number, number, number] = m ? [0, -1.2, -24] : [-1.2, -0.9, -24];

    if (indraMode === 'topdown') {
      indraPos = [0, 8.8, -23.5];
      indraLook = [0, -1.5, -24];
    } else if (indraMode === 'perception') {
      indraPos = [0, 1.4, -19.2];
      indraLook = [0, -0.6, -25.5];
    } else if (indraMode === 'trajectory') {
      indraPos = [-2.8, 3.2, -18.5];
      indraLook = [0.2, -1.1, -24.5];
    }

    const frames: { at: number; pos: [number, number, number]; look: [number, number, number]; bg: number }[] = [
      { at: 0.0, pos: m ? [0, 0.5, 8.8] : [0.1, 0.2, 7.0], look: m ? [0, 0.2, 0] : [1.15, 0.05, 0], bg: 0x05060a },
      // Portal transit through AA center
      { at: 0.45, pos: [m ? 0 : 2.25, 0.1, -3.5], look: [0, -0.8, -24], bg: 0x080706 },
      // 01. INDRA
      { at: 1.0, pos: indraPos, look: indraLook, bg: 0x0b0a08 },
      // 02. Territory Runner
      { at: 2.0, pos: m ? [3.4, 5.2, -39.2] : [4.4, 4.4, -39.8], look: m ? [0, -1.2, -48] : [-1.4, -1.1, -48], bg: 0x070a0d },
      // 03. Traffic Lights RL
      { at: 3.0, pos: m ? [-3.2, 5.0, -63.0] : [-4.2, 4.2, -63.5], look: m ? [0, -1.0, -72] : [1.3, -1.0, -72], bg: 0x070c0a },
      // 04. 3D-ULPIN
      { at: 4.0, pos: m ? [0, 2.4, -88.2] : [-1.8, 2.2, -88.5], look: m ? [0, 0.2, -96] : [0.4, 0.3, -96], bg: 0x0b0a0e },
      // 05. CrudeFlow Globe
      { at: 5.0, pos: m ? [0, 1.4, -112.5] : [-1.8, 0.9, -112.8], look: m ? [0, 0, -120] : [0.5, 0.0, -120], bg: 0x050a12 },
      // 06-09. AI Lab, Skills, Experience & Contact Finale
      { at: 6.0, pos: [0, 0.6, -135], look: [0, 0.1, -148], bg: 0x05060a },
      { at: 7.0, pos: [0, 0.6, -135], look: [0, 0.1, -148], bg: 0x05060a },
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

      // FPS & Adaptive Quality Check
      this.fpsAccum += rawDt;
      this.fpsFrames++;
      this.telemetryTimer += dt;
      if (this.fpsAccum >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.currentFrameMs = Number(((this.fpsAccum / this.fpsFrames) * 1000).toFixed(1));
        if (this.currentFrameMs > 45 && this.qualityTier === 'HIGH') {
          this.slowFrames++;
          if (this.slowFrames > 4) {
            this.qualityTier = 'ADAPTIVE';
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

      const camLerp = 1 - Math.exp(-5.5 * dt);
      this.camera.position.lerp(this.targetCamPos, camLerp);
      this.currentLookAt.lerp(this.targetLookAt, camLerp);
      this.camera.lookAt(this.currentLookAt);

      // Portal opening on initial scroll
      this.artifact.setPortalOpen(Math.min(1, this.worldStage / 0.65));

      // Off-screen world suspension synced to worldStage (0..7)
      const s = this.worldStage;
      this.artifact.group.visible = s < 0.85;
      if (this.artifact.group.visible) this.artifact.update(this.elapsed, dt, this.reducedMotion);

      this.indra.group.visible = s > 0.25 && s < 1.75;
      if (this.indra.group.visible) this.indra.update(this.elapsed, dt, this.reducedMotion);

      this.territory.group.visible = s > 1.25 && s < 2.75;
      if (this.territory.group.visible) this.territory.update(this.elapsed, dt, this.reducedMotion);

      this.traffic.group.visible = s > 2.25 && s < 3.75;
      if (this.traffic.group.visible) this.traffic.update(this.elapsed, dt, this.reducedMotion);

      this.ulpin.group.visible = s > 3.25 && s < 4.75;
      if (this.ulpin.group.visible) this.ulpin.update(this.elapsed, dt, this.reducedMotion);

      this.globe.group.visible = s > 4.25 && s < 5.85;
      if (this.globe.group.visible) this.globe.update(this.elapsed, dt, this.reducedMotion);

      this.renderer.render(this.scene, this.camera);

      if (this.onTelemetry && this.telemetryTimer >= 0.25) {
        this.telemetryTimer = 0;
        this.onTelemetry({
          perf: {
            fps: this.currentFps,
            frameTimeMs: this.currentFrameMs,
            drawCalls: this.renderer.info.render.calls,
            dpr: this.renderer.getPixelRatio(),
            qualityTier: this.qualityTier,
          },
          indra: this.indra.getTelemetry(),
          territory: this.territory.getTelemetry(),
          traffic: this.traffic.getTelemetry(),
          introDone: this.artifact.isIntroComplete(),
        });
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    document.removeEventListener('visibilitychange', this.handleVisibility);

    this.artifact.dispose();
    this.indra.dispose();
    this.territory.dispose();
    this.traffic.dispose();
    this.ulpin.dispose();
    this.globe.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.envTexture.dispose();
    this.renderer.dispose();
  }
}
