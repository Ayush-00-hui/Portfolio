import * as THREE from 'three';
import { SceneManager } from './SceneManager';
import { ViewportRegistry } from './ViewportRegistry';
import type { StageId } from './types';

export interface FrameStats {
  renderedStages: StageId[];
  skippedStages: StageId[];
  drawCalls: number;
  triangles: number;
}

/**
 * Single shared WebGL2 renderer that renders each visible SectionViewportScene
 * strictly inside its section-owned DOM container via gl.viewport + gl.scissor.
 * Offscreen scenes are skipped completely; Plain View or hidden tabs pause rendering.
 */
export class SharedRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly canvas: HTMLCanvasElement;
  public readonly sceneManager: SceneManager;
  public readonly viewportRegistry: ViewportRegistry;

  private readonly tmpColor = new THREE.Color();
  private isPaused = false;
  private isPlainView = false;
  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private reducedMotion: boolean;
  private isMobile: boolean;
  private lastStats: FrameStats = {
    renderedStages: [],
    skippedStages: [],
    drawCalls: 0,
    triangles: 0,
  };
  private onFrameCallback?: (elapsed: number, dt: number) => void;

  constructor(
    canvas: HTMLCanvasElement,
    sceneManager: SceneManager,
    viewportRegistry: ViewportRegistry
  ) {
    this.canvas = canvas;
    this.sceneManager = sceneManager;
    this.viewportRegistry = viewportRegistry;
    this.isMobile = window.innerWidth < 768;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isMobile,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;

    this.syncRendererSize();

    this.viewportRegistry.onResize((id, rect) => {
      const scene = this.sceneManager.get(id);
      if (scene) {
        scene.resize(rect.width, rect.height, rect.dpr, rect.aspect);
      }
    });
  }

  public setOnFrame(cb: (elapsed: number, dt: number) => void): void {
    this.onFrameCallback = cb;
  }

  public setPlainView(enabled: boolean): void {
    this.isPlainView = enabled;
    if (enabled) {
      this.clearFullCanvas();
    } else {
      this.lastTime = performance.now();
    }
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (!paused) {
      this.lastTime = performance.now();
    }
  }

  public syncRendererSize(): void {
    this.isMobile = window.innerWidth < 768;
    const maxDpr = this.isMobile ? 1.5 : 2.0;
    this.viewportRegistry.setMaxDpr(maxDpr);
    const dpr = this.viewportRegistry.getDpr();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.viewportRegistry.checkAllResizes();
  }

  public getLastFrameStats(): FrameStats {
    return this.lastStats;
  }

  private clearFullCanvas(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, w, h);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, true, true);
  }

  public start(): void {
    if (this.rafId) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      if (this.isPaused || this.isPlainView) return;

      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.elapsed += dt;

      this.renderFrame(this.elapsed, dt);
      this.onFrameCallback?.(this.elapsed, dt);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private renderFrame(elapsed: number, dt: number): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    this.clearFullCanvas();
    this.renderer.info.reset();

    const renderedStages: StageId[] = [];
    const skippedStages: StageId[] = [];

    for (const scene of this.sceneManager.getAll()) {
      const fullscreen = scene.isFullscreenActive?.() ?? false;
      if (fullscreen) {
        const aspect = vh > 0 ? vw / vh : 1;
        if (Math.abs(scene.camera.aspect - aspect) > 0.005) {
          scene.resize(vw, vh, this.viewportRegistry.getDpr(), aspect);
        }
        scene.update(elapsed, dt, this.reducedMotion);

        this.renderer.setScissorTest(true);
        this.renderer.setViewport(0, 0, vw, vh);
        this.renderer.setScissor(0, 0, vw, vh);
        if (scene.clearColor !== undefined) {
          this.tmpColor.set(scene.clearColor);
          this.renderer.setClearColor(this.tmpColor, scene.clearAlpha ?? 1);
          this.renderer.clear(true, true, true);
        } else {
          this.renderer.clearDepth();
        }
        this.renderer.render(scene.scene, scene.camera);
        renderedStages.push(scene.id);
        continue;
      }

      const rect = this.viewportRegistry.measure(scene.id);
      if (!rect || !rect.visible) {
        skippedStages.push(scene.id);
        continue;
      }

      // Clip scissor rect to canvas bounds
      const left = Math.max(0, Math.floor(rect.left));
      const right = Math.min(vw, Math.ceil(rect.right));
      const top = Math.max(0, Math.floor(rect.top));
      const bottom = Math.min(vh, Math.ceil(rect.bottom));
      const clippedW = right - left;
      const clippedH = bottom - top;

      if (clippedW < 2 || clippedH < 2) {
        skippedStages.push(scene.id);
        continue;
      }

      // Keep scene camera aligned to container's full aspect ratio
      if (Math.abs(scene.camera.aspect - rect.aspect) > 0.005) {
        scene.resize(rect.width, rect.height, rect.dpr, rect.aspect);
      }

      scene.update(elapsed, dt, this.reducedMotion);

      // WebGL viewport/scissor origin is bottom-left in CSS pixels (scaled internally by pixelRatio)
      const fullH = rect.height;
      const fullW = rect.width;
      const glViewportX = rect.left;
      const glViewportY = vh - rect.bottom;

      const glScissorX = left;
      const glScissorY = vh - bottom;

      this.renderer.setScissorTest(true);
      this.renderer.setViewport(glViewportX, glViewportY, fullW, fullH);
      this.renderer.setScissor(glScissorX, glScissorY, clippedW, clippedH);

      if (scene.clearColor !== undefined) {
        this.tmpColor.set(scene.clearColor);
        this.renderer.setClearColor(this.tmpColor, scene.clearAlpha ?? 1);
        this.renderer.clear(true, true, true);
      } else {
        this.renderer.clearDepth();
      }

      this.renderer.render(scene.scene, scene.camera);
      renderedStages.push(scene.id);
    }

    this.renderer.setScissorTest(false);

    this.lastStats = {
      renderedStages,
      skippedStages,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  public dispose(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.renderer.dispose();
  }
}
