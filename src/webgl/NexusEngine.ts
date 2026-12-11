import * as THREE from 'three';
import { createProceduralEnvironment } from './env';
import { IntelligenceCore } from './scenes/IntelligenceCore';
import { IndraDiorama, type IndraTelemetry } from './scenes/IndraDiorama';
import { ArchiveMorphStage, type MorphMode } from './scenes/ArchiveMorphStage';

export interface PerfStats {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  dpr: number;
}

interface CameraKeyframe {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

export class NexusEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly envTexture: THREE.Texture;

  private readonly core: IntelligenceCore;
  private readonly indra: IndraDiorama;
  private readonly archiveStage: ArchiveMorphStage;
  private readonly dustPoints: THREE.Points;
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.PointsMaterial;

  private readonly targetCamPos = new THREE.Vector3();
  private readonly targetLookAt = new THREE.Vector3();
  private readonly currentLookAt = new THREE.Vector3(0, 0, 0);

  private scrollProgress = 0;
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

  private onTelemetry?: (indra: IndraTelemetry, perf: PerfStats) => void;
  private telemetryTimer = 0;

  constructor(
    canvas: HTMLCanvasElement,
    onTelemetry?: (indra: IndraTelemetry, perf: PerfStats) => void
  ) {
    this.onTelemetry = onTelemetry;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isMobile,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07080b);
    this.scene.fog = new THREE.FogExp2(0x07080b, 0.032);

    this.envTexture = createProceduralEnvironment(this.renderer);
    this.scene.environment = this.envTexture;

    this.camera = new THREE.PerspectiveCamera(
      this.isMobile ? 54 : 44,
      window.innerWidth / window.innerHeight,
      0.1,
      140
    );
    this.camera.position.set(this.isMobile ? 0 : 1.6, 0.4, this.isMobile ? 8.8 : 7.2);

    // Lighting rig: warm key, cool LiDAR fill, subtle hemisphere
    const hemi = new THREE.HemisphereLight(0xdce6f7, 0x161210, 0.65);
    const keyLight = new THREE.DirectionalLight(0xffcf87, 1.85);
    keyLight.position.set(6, 9, 5);
    const rimLight = new THREE.DirectionalLight(0x38d9c0, 1.15);
    rimLight.position.set(-7, 4, -8);
    this.scene.add(hemi, keyLight, rimLight);

    // 1. Central Intelligence Core (Hero)
    this.core = new IntelligenceCore(this.isMobile);
    this.core.group.position.set(this.isMobile ? 0 : 2.1, this.isMobile ? 1.1 : 0.1, 0);
    this.scene.add(this.core.group);

    // 2. Project INDRA 3D Corridor Diorama
    this.indra = new IndraDiorama(this.isMobile);
    this.indra.group.position.set(0, -1.6, -22);
    this.scene.add(this.indra.group);

    // 3. Archive Morph Stage
    this.archiveStage = new ArchiveMorphStage();
    this.archiveStage.group.position.set(this.isMobile ? 0 : 2.35, this.isMobile ? 2.1 : 2.35, -44);
    this.scene.add(this.archiveStage.group);

    // 4. Spatial Depth Dust Corridor
    const dustCount = this.isMobile ? 160 : 340;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 26;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 14;
      dustPos[i * 3 + 2] = 6 - Math.random() * 76;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: 0xe8b86d,
      size: 0.055,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.scene.add(this.dustPoints);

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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.core.group.position.set(this.isMobile ? 0 : 2.1, this.isMobile ? 1.1 : 0.1, 0);
    this.archiveStage.group.position.set(this.isMobile ? 0 : 2.35, this.isMobile ? 2.1 : 2.35, -44);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    this.core.setPointer(nx, ny);
  };

  private handleVisibility = (): void => {
    this.isPaused = document.hidden;
    if (!this.isPaused) {
      this.lastTime = performance.now();
    }
  };

  public setScrollProgress(p: number): void {
    this.scrollProgress = Math.max(0, Math.min(1, p));
  }

  public pulseCore(strength = 1.0): void {
    this.core.triggerPulse(strength);
  }

  public setIndraMindView(enabled: boolean): void {
    this.indra.setMindView(enabled);
  }

  public setIndraMonsoon(enabled: boolean): void {
    this.indra.setMonsoon(enabled);
  }

  public triggerIndraRecovery(): void {
    this.indra.triggerWatchdogRecovery();
  }

  public setArchiveMode(mode: MorphMode): void {
    this.archiveStage.setMode(mode);
  }

  private getCameraKeyframe(p: number): CameraKeyframe {
    const m = this.isMobile;
    const keyframes: { at: number; pos: [number, number, number]; look: [number, number, number] }[] = [
      // 01: Hero Intelligence Core
      {
        at: 0.0,
        pos: m ? [0, 0.5, 8.8] : [0.2, 0.25, 7.2],
        look: m ? [0, 0.2, 0] : [1.0, 0.05, 0],
      },
      // 02: Project INDRA Corridor (Isometric-low pursuit angle)
      {
        at: 0.28,
        pos: m ? [2.6, 3.6, -13.6] : [3.8, 2.75, -14.8],
        look: m ? [0, -1.4, -22.2] : [-1.1, -0.9, -22.2],
      },
      // 03: Systems Archive Morph Stage
      {
        at: 0.56,
        pos: m ? [0, 2.2, -36.5] : [0.2, 1.8, -36.5],
        look: m ? [0, 0.8, -44] : [0.6, 1.35, -44],
      },
      // 04: Experience & Telemetry Corridor
      {
        at: 0.80,
        pos: m ? [-1.5, 1.4, -55] : [-2.2, 1.1, -55],
        look: [0.4, 0.2, -65],
      },
      // 05: Uplink Finale
      {
        at: 1.0,
        pos: [0, 0.9, -62],
        look: [0, 0.2, -74],
      },
    ];

    for (let i = 0; i < keyframes.length - 1; i++) {
      const a = keyframes[i];
      const b = keyframes[i + 1];
      if (p >= a.at && p <= b.at) {
        const localT = (p - a.at) / Math.max(0.0001, b.at - a.at);
        // Smoothstep easing for cinematic spatial continuity
        const s = localT * localT * (3 - 2 * localT);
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
        };
      }
    }

    const last = keyframes[keyframes.length - 1];
    return {
      pos: new THREE.Vector3(...last.pos),
      look: new THREE.Vector3(...last.look),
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

      // Telemetry FPS tracking
      this.fpsAccum += rawDt;
      this.fpsFrames++;
      this.telemetryTimer += dt;
      if (this.fpsAccum >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.currentFrameMs = Number(((this.fpsAccum / this.fpsFrames) * 1000).toFixed(1));
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      // Camera Choreography (critically-damped spring feel)
      const kf = this.getCameraKeyframe(this.scrollProgress);
      this.targetCamPos.copy(kf.pos);
      this.targetLookAt.copy(kf.look);

      const camLerp = 1 - Math.exp(-5.0 * dt);
      this.camera.position.lerp(this.targetCamPos, camLerp);
      this.currentLookAt.lerp(this.targetLookAt, camLerp);
      this.camera.lookAt(this.currentLookAt);

      // Update only nearby/active 3D stages for optimal GPU efficiency
      if (this.scrollProgress < 0.38) {
        this.core.group.visible = true;
        this.core.update(this.elapsed, dt, this.reducedMotion);
      } else {
        this.core.group.visible = false;
      }

      if (this.scrollProgress > 0.08 && this.scrollProgress < 0.55) {
        this.indra.group.visible = true;
        this.indra.update(this.elapsed, dt, this.reducedMotion);
      } else {
        this.indra.group.visible = false;
      }

      if (this.scrollProgress > 0.35 && this.scrollProgress < 0.85) {
        this.archiveStage.group.visible = true;
        this.archiveStage.update(this.elapsed, dt, this.reducedMotion);
      } else {
        this.archiveStage.group.visible = false;
      }

      this.renderer.render(this.scene, this.camera);

      if (this.onTelemetry && this.telemetryTimer >= 0.25) {
        this.telemetryTimer = 0;
        this.onTelemetry(this.indra.getTelemetry(), {
          fps: this.currentFps,
          frameTimeMs: this.currentFrameMs,
          drawCalls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
          dpr: this.renderer.getPixelRatio(),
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

    this.core.dispose();
    this.indra.dispose();
    this.archiveStage.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.envTexture.dispose();
    this.renderer.dispose();
  }
}
