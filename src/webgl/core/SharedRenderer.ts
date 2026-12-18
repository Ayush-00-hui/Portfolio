import * as THREE from 'three';
import { SceneManager, isWorkChapterId } from './SceneManager';
import { ViewportRegistry } from './ViewportRegistry';
import type { SectionViewportScene, StageId } from './types';

export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high' | 'ultra';

export interface FrameStats {
  renderedStages: StageId[];
  skippedStages: StageId[];
  drawCalls: number;
  triangles: number;
  dpr: number;
  renderMs: number;
}

export interface RendererDiagnostics extends FrameStats {
  quality: GraphicsQuality;
  effectiveTier: Exclude<GraphicsQuality, 'auto'>;
  adaptiveScale: number;
  fps: number;
  memoryGeometries: number;
  memoryTextures: number;
}

/**
 * Single shared WebGL2 renderer that renders each visible SectionViewportScene
 * strictly inside its section-owned DOM container via gl.viewport + gl.scissor.
 * Offscreen, inactive-sticky, or hidden scenes are skipped completely;
 * Plain View or hidden tabs pause rendering.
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
  private graphicsQuality: GraphicsQuality = 'auto';
  private adaptiveScale = 1.0;
  private emaRenderMs = 4.0;
  private emaFrameDtMs = 16.67;
  private lastQualityShiftAt = 0;
  private slowFrameCount = 0;
  private fastFrameCount = 0;
  private contextLost = false;
  private lastStats: FrameStats = {
    renderedStages: [],
    skippedStages: [],
    drawCalls: 0,
    triangles: 0,
    dpr: 1,
    renderMs: 0,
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
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    this.renderer.autoClear = false;
    document.body.dataset.gfxTier = this.getEffectiveTier();

    this.syncRendererSize();

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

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

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.setPaused(true);
    document.body.classList.add('webgl-fallback');
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    document.body.classList.remove('webgl-fallback');
    this.setPaused(false);
    this.syncRendererSize();
  };

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    if (quality === 'ultra' || quality === 'high') {
      this.adaptiveScale = 1.0;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMappingExposure = quality === 'ultra' ? 1.11 : 1.06;
    } else if (quality === 'medium') {
      this.adaptiveScale = 0.9;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.BasicShadowMap;
      this.renderer.toneMappingExposure = 1.04;
    } else if (quality === 'low') {
      this.adaptiveScale = 1.0;
      this.renderer.shadowMap.enabled = false;
      this.renderer.toneMappingExposure = 1.02;
    } else {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMappingExposure = 1.06;
    }
    document.body.dataset.gfxTier = this.getEffectiveTier();
    this.syncRendererSize();
  }

  public getGraphicsQuality(): GraphicsQuality {
    return this.graphicsQuality;
  }

  public getEffectiveTier(): Exclude<GraphicsQuality, 'auto'> {
    if (this.graphicsQuality !== 'auto') return this.graphicsQuality;
    if (this.adaptiveScale >= 0.96) return 'high';
    if (this.adaptiveScale >= 0.8) return 'medium';
    return 'low';
  }

  public syncRendererSize(): void {
    this.isMobile = window.innerWidth < 768;
    const baseMaxDpr =
      this.graphicsQuality === 'low'
        ? 1.0
        : this.graphicsQuality === 'medium'
          ? 1.25
          : this.graphicsQuality === 'ultra'
            ? (this.isMobile ? 1.65 : 2.0)
            : this.isMobile
              ? 1.25
              : 1.5;
    const scaledMax = Math.max(0.75, baseMaxDpr * this.adaptiveScale);
    this.viewportRegistry.setMaxDpr(scaledMax);
    const dpr = this.viewportRegistry.getDpr();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.viewportRegistry.checkAllResizes();
  }

  public getLastFrameStats(): FrameStats {
    return this.lastStats;
  }

  public getDiagnostics(): RendererDiagnostics {
    const fps = this.emaFrameDtMs > 0 ? Math.min(240, Math.max(1, Math.round(1000 / this.emaFrameDtMs))) : 0;
    return {
      ...this.lastStats,
      quality: this.graphicsQuality,
      effectiveTier: this.getEffectiveTier(),
      adaptiveScale: Number(this.adaptiveScale.toFixed(2)),
      fps,
      memoryGeometries: this.renderer.info.memory.geometries,
      memoryTextures: this.renderer.info.memory.textures,
    };
  }

  public getViewportScissorFrames(): Array<{
    id: StageId;
    left: number;
    top: number;
    width: number;
    height: number;
    visible: boolean;
  }> {
    const out: Array<{
      id: StageId;
      left: number;
      top: number;
      width: number;
      height: number;
      visible: boolean;
    }> = [];
    for (const id of this.viewportRegistry.getStageIds()) {
      const rect = this.viewportRegistry.measure(id);
      if (!rect || rect.width < 2 || rect.height < 2) continue;
      out.push({
        id,
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        visible: rect.visible,
      });
    }
    return out;
  }

  /**
   * Explicit render-and-capture pipeline for Photo Mode.
   * Crops cleanly around `stageId`'s active viewport without permanently leaving
   * `preserveDrawingBuffer: true` enabled.
   */
  public captureStageSnapshotPng(stageId: StageId): string | null {
    if (this.contextLost) return null;
    const targetScene = this.sceneManager.get(stageId);
    const rect = this.viewportRegistry.measure(stageId);
    if (!targetScene || !rect || !rect.visible || rect.width < 4 || rect.height < 4) {
      return null;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const dpr = this.viewportRegistry.getDpr();

    // Perform an explicit fresh render right before reading the canvas
    this.renderFrame(this.elapsed, 0.016);

    const sx = Math.max(0, Math.round(rect.left * dpr));
    const sy = Math.max(0, Math.round(rect.top * dpr));
    const sw = Math.min(this.canvas.width - sx, Math.round(rect.width * dpr));
    const sh = Math.min(this.canvas.height - sy, Math.round(rect.height * dpr));
    if (sw < 4 || sh < 4 || vw < 4 || vh < 4) return null;

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#08090B';
    ctx.fillRect(0, 0, sw, sh);
    ctx.drawImage(this.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return out.toDataURL('image/png');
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
      if (this.isPaused || this.isPlainView || this.contextLost) return;

      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const clampedMs = Math.min(120, Math.max(4, rawDt * 1000));
      this.emaFrameDtMs = this.emaFrameDtMs * 0.88 + clampedMs * 0.12;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.elapsed += dt;

      const t0 = performance.now();
      this.renderFrame(this.elapsed, dt);
      const renderMs = performance.now() - t0;
      this.updateAdaptiveQuality(renderMs, now);
      this.onFrameCallback?.(this.elapsed, dt);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private updateAdaptiveQuality(renderMs: number, now: number): void {
    this.emaRenderMs = this.emaRenderMs * 0.9 + Math.min(60, renderMs) * 0.1;
    if (this.graphicsQuality !== 'auto') return;

    const cooldownReady = now - this.lastQualityShiftAt >= 750;
    if (renderMs > 18) {
      this.slowFrameCount++;
      this.fastFrameCount = 0;
      if (cooldownReady && this.slowFrameCount >= 8 && this.adaptiveScale > 0.65) {
        this.adaptiveScale = Math.max(0.65, Number((this.adaptiveScale - 0.15).toFixed(2)));
        this.slowFrameCount = 0;
        this.lastQualityShiftAt = now;
        document.body.dataset.gfxTier = this.getEffectiveTier();
        this.syncRendererSize();
      }
    } else if (renderMs < 8.5) {
      this.fastFrameCount++;
      this.slowFrameCount = 0;
      if (cooldownReady && this.fastFrameCount >= 180 && this.adaptiveScale < 1.0) {
        this.adaptiveScale = Math.min(1.0, Number((this.adaptiveScale + 0.15).toFixed(2)));
        this.fastFrameCount = 0;
        this.lastQualityShiftAt = now;
        document.body.dataset.gfxTier = this.getEffectiveTier();
        this.syncRendererSize();
      }
    } else {
      this.slowFrameCount = Math.max(0, this.slowFrameCount - 1);
    }
  }

  private renderSceneInViewport(
    scene: SectionViewportScene,
    elapsed: number,
    dt: number,
    vw: number,
    vh: number,
    preserveColorBuffer: boolean
  ): boolean {
    const rect = this.viewportRegistry.measure(scene.id);
    if (!rect || !rect.visible) {
      return false;
    }

    const left = Math.max(0, Math.floor(rect.left));
    const right = Math.min(vw, Math.ceil(rect.right));
    const top = Math.max(0, Math.floor(rect.top));
    const bottom = Math.min(vh, Math.ceil(rect.bottom));
    const clippedW = right - left;
    const clippedH = bottom - top;

    if (clippedW < 2 || clippedH < 2) {
      return false;
    }

    if (Math.abs(scene.camera.aspect - rect.aspect) > 0.005) {
      scene.resize(rect.width, rect.height, rect.dpr, rect.aspect);
    }

    scene.update(elapsed, dt, this.reducedMotion);

    const fullH = rect.height;
    const fullW = rect.width;
    const glViewportX = rect.left;
    const glViewportY = vh - rect.bottom;
    const glScissorX = left;
    const glScissorY = vh - bottom;

    this.renderer.setScissorTest(true);
    this.renderer.setViewport(glViewportX, glViewportY, fullW, fullH);
    this.renderer.setScissor(glScissorX, glScissorY, clippedW, clippedH);

    const alpha = scene.clearAlpha ?? 1;
    if (!preserveColorBuffer && scene.clearColor !== undefined && alpha > 0) {
      this.tmpColor.set(scene.clearColor);
      this.renderer.setClearColor(this.tmpColor, alpha);
      this.renderer.clear(true, true, true);
    } else {
      this.renderer.clearDepth();
    }

    this.renderer.render(scene.scene, scene.camera);
    return true;
  }

  private renderFrame(elapsed: number, dt: number): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    this.clearFullCanvas();
    this.renderer.info.reset();

    const renderedStages: StageId[] = [];
    const skippedStages: StageId[] = [];
    const allScenes = this.sceneManager.getAll();

    const fullscreenScenes = allScenes.filter((s) => s.isFullscreenActive?.() ?? false);
    const hasOpaqueFullscreen = fullscreenScenes.some((s) => (s.clearAlpha ?? 1) >= 0.99);

    if (!hasOpaqueFullscreen) {
      const layoutMode = this.sceneManager.getExhibitionLayoutMode();
      const renderChapters = this.sceneManager.getExhibitionRenderChapters();
      let stickyExhibitionDrawn = false;

      // Render non-exhibition viewport scenes and stacked exhibition chapters in registration order
      for (const scene of allScenes) {
        if (scene.isFullscreenActive?.()) continue;
        if (scene.id === 'intro') {
          skippedStages.push(scene.id);
          continue;
        }

        if (isWorkChapterId(scene.id) && layoutMode === 'sticky') {
          // Sticky exhibition chapters render in explicit exhibition order below
          continue;
        }

        if (this.renderSceneInViewport(scene, elapsed, dt, vw, vh, false)) {
          renderedStages.push(scene.id);
        } else {
          skippedStages.push(scene.id);
        }
      }

      // Render active sticky exhibition scene(s) inside #work-stage-viewport in explicit order
      if (layoutMode === 'sticky') {
        const renderSet = new Set<StageId>(renderChapters);
        for (const chId of renderChapters) {
          const chScene = this.sceneManager.get(chId);
          if (!chScene) continue;
          const drawn = this.renderSceneInViewport(
            chScene,
            elapsed,
            dt,
            vw,
            vh,
            stickyExhibitionDrawn
          );
          if (drawn) {
            stickyExhibitionDrawn = true;
            renderedStages.push(chScene.id);
          } else {
            skippedStages.push(chScene.id);
          }
        }
        for (const scene of allScenes) {
          if (isWorkChapterId(scene.id) && !renderSet.has(scene.id)) {
            skippedStages.push(scene.id);
          }
        }
      }
    } else {
      for (const scene of allScenes) {
        if (!scene.isFullscreenActive?.()) {
          skippedStages.push(scene.id);
        }
      }
    }

    // Fullscreen cinematic scenes (e.g., CreeperHero intro) render last so REVEAL composites over HeroArtwork
    for (const fs of fullscreenScenes) {
      const aspect = vh > 0 ? vw / vh : 1;
      if (Math.abs(fs.camera.aspect - aspect) > 0.005) {
        fs.resize(vw, vh, this.viewportRegistry.getDpr(), aspect);
      }
      fs.update(elapsed, dt, this.reducedMotion);

      this.renderer.setScissorTest(true);
      this.renderer.setViewport(0, 0, vw, vh);
      this.renderer.setScissor(0, 0, vw, vh);

      const alpha = fs.clearAlpha ?? 1;
      if (fs.clearColor !== undefined && alpha > 0) {
        this.tmpColor.set(fs.clearColor);
        this.renderer.setClearColor(this.tmpColor, alpha);
        this.renderer.clear(true, true, true);
      } else {
        this.renderer.clearDepth();
      }
      this.renderer.render(fs.scene, fs.camera);
      renderedStages.push(fs.id);
    }

    this.renderer.setScissorTest(false);

    this.lastStats = {
      renderedStages,
      skippedStages,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      dpr: this.viewportRegistry.getDpr(),
      renderMs: Number(this.emaRenderMs.toFixed(2)),
    };
  }

  public dispose(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.renderer.dispose();
  }
}
