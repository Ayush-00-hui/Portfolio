import * as THREE from 'three';
import { createProceduralEnvironment } from './env';
import {
  SceneManager,
  SharedRenderer,
  ViewportRegistry,
  type FrameStats,
  type GraphicsQuality,
  type SectionViewportScene,
  type StageId,
  type WorkChapterId,
  type WorkExhibitionLayoutMode,
  type WorkExhibitionRenderTarget,
} from './core';
import { CreeperHero } from './scenes/CreeperHero';
import { BuildersDeskScene } from './scenes/BuildersDeskScene';
import type {
  TerritoryDemoInfo,
  TerritoryRunnerScene,
  TerritoryViewMode,
} from './scenes/TerritoryRunnerScene';
import type { TerritorySimulationState } from './scenes/TerritorySimulation';
import type { UlpinArchitecturalModel, UlpinState } from './scenes/UlpinArchitecturalModel';
import type { CompanionRobot, RobotExpression } from './scenes/CompanionRobot';
import type { VoxelDisplayCase } from './scenes/VoxelDisplayCase';
import type { IntroController } from '../core/IntroController';

export type ActiveStageId = StageId;
export type { GraphicsQuality };

export interface NexusEngineCallbacks {
  onIntroComplete?: (skipped: boolean) => void;
  onCreeperBubble?: (msg: string | null) => void;
  onRobotBubble?: (msg: string | null) => void;
  onRobotBubblePosition?: (pos: { xPct: number; yPct: number; visible: boolean }) => void;
  onRobotExpressionChange?: (exp: RobotExpression) => void;
  onRobotWarning?: () => void;
  onDeskSelectProject?: (chapter: WorkChapterId) => void;
  onUnlockSandbox?: () => void;
  onSceneHydrated?: (stage: StageId) => void;
}

class VoxelSandboxViewportAdapter implements SectionViewportScene {
  public readonly id: StageId = 'sandbox';
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(42, 1.5, 0.1, 80);
  public readonly clearColor = 0x11151d;
  public readonly clearAlpha = 1;
  private readonly sandbox: VoxelDisplayCase;

  constructor(sandbox: VoxelDisplayCase) {
    this.sandbox = sandbox;
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.85);
    const fill = new THREE.DirectionalLight(0xcbd5e1, 0.65);
    fill.position.set(-5, 4, 4);
    this.scene.add(hemi, fill, this.sandbox.group);
    this.camera.position.set(0, 1.6, 6.5);
    this.camera.lookAt(0, 0.2, 0);
  }

  public resize(_width: number, _height: number, _dpr: number, aspect: number): void {
    this.camera.aspect = Math.max(0.1, aspect);
    this.camera.updateProjectionMatrix();
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    this.sandbox.update(elapsed, dt, reducedMotion);
  }

  public dispose(): void {
    this.sandbox.dispose();
  }
}

/**
 * Centralized WebGL2 Orchestrator using section-owned bounded viewports,
 * prioritized Intro + Builder's Desk startup, lazy dynamic scene imports,
 * adaptive DPR scaling, and near-viewport prefetching.
 */
export class NexusEngine {
  private readonly viewportRegistry = new ViewportRegistry();
  private readonly sceneManager = new SceneManager();
  private readonly sharedRenderer: SharedRenderer;
  private readonly envTexture: THREE.Texture;
  private readonly callbacks: NexusEngineCallbacks;
  private readonly isMobile: boolean;
  private readonly reducedMotion: boolean;
  private disposed = false;

  public readonly creeper: CreeperHero;
  public readonly buildersDesk: BuildersDeskScene;

  private territoryScene: TerritoryRunnerScene | null = null;
  private ulpinScene: UlpinArchitecturalModel | null = null;
  private robotScene: CompanionRobot | null = null;
  private sandboxCase: VoxelDisplayCase | null = null;

  public get territory(): TerritoryRunnerScene | null {
    return this.territoryScene;
  }
  public get ulpin(): UlpinArchitecturalModel | null {
    return this.ulpinScene;
  }
  public get robot(): CompanionRobot | null {
    return this.robotScene;
  }

  private territoryPromise: Promise<TerritoryRunnerScene> | null = null;
  private ulpinPromise: Promise<UlpinArchitecturalModel> | null = null;
  private robotPromise: Promise<CompanionRobot> | null = null;
  private sandboxPromise: Promise<VoxelDisplayCase> | null = null;

  private readonly territorySubs = new Set<(state: TerritorySimulationState) => void>();
  private readonly ulpinSubs = new Set<(state: UlpinState) => void>();
  private readonly sceneUnsubscribers: Array<() => void> = [];
  private prefetchObserver: IntersectionObserver | null = null;
  private idlePrefetchTimer: number | null = null;

  private pendingRobotExpression: RobotExpression | null = null;

  constructor(canvas: HTMLCanvasElement, callbacks: NexusEngineCallbacks = {}) {
    this.callbacks = callbacks;
    this.sharedRenderer = new SharedRenderer(
      canvas,
      this.sceneManager,
      this.viewportRegistry
    );

    this.envTexture = createProceduralEnvironment(this.sharedRenderer.renderer);
    this.isMobile = window.innerWidth < 768;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.sceneManager.setContext({
      renderer: this.sharedRenderer.renderer,
      envTexture: this.envTexture,
      reducedMotion: this.reducedMotion,
      isMobile: this.isMobile,
    });

    // Prioritize Intro + Hero Builder's Desk on initial bundle evaluation
    this.creeper = new CreeperHero({
      reducedMotion: this.reducedMotion,
      onBubble: callbacks.onCreeperBubble,
      onIntroComplete: callbacks.onIntroComplete,
    });

    this.buildersDesk = new BuildersDeskScene({
      reducedMotion: this.reducedMotion,
      onSelectProject: callbacks.onDeskSelectProject,
      onUnlockSandbox: callbacks.onUnlockSandbox,
    });

    this.sceneManager.register(this.buildersDesk);
    if (this.creeper.id === 'intro' || !this.creeper.intro.isComplete()) {
      this.sceneManager.register(this.creeper);
    }

    this.creeper.intro.subscribe((snap) => {
      if (snap.state === 'REVEAL') {
        this.buildersDesk.setRevealProgress(snap.revealProgress ?? snap.stateProgress);
      } else if (snap.state === 'COMPLETE') {
        this.buildersDesk.setRevealProgress(1);
        this.sceneManager.syncSceneActiveStates();
      }
    });

    this.registerDomViewports();
    this.bindEvents();
    this.setupNearViewportPrefetch();
    this.sharedRenderer.start();

    // Hydrate immediately if landing directly on a project hash
    const hash = window.location.hash.replace('#', '');
    if (hash === 'territory' || hash === 'selected-work') {
      void this.ensureTerritory();
    } else if (hash === 'ulpin') {
      void this.ensureUlpin();
    } else if (hash === 'robot') {
      void this.ensureRobot();
    }
  }

  private setupNearViewportPrefetch(): void {
    if (typeof IntersectionObserver === 'undefined') return;
    const targets = [
      document.getElementById('selected-work'),
      document.getElementById('after-hours'),
    ].filter((el): el is HTMLElement => el !== null);

    if (targets.length === 0) return;

    this.prefetchObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.id;
          if (id === 'selected-work') {
            void this.ensureTerritory();
            void this.ensureUlpin();
          } else if (id === 'after-hours') {
            void this.ensureRobot();
          }
          this.prefetchObserver?.unobserve(entry.target);
        }
      },
      { rootMargin: '160px 0px' }
    );

    targets.forEach((el) => this.prefetchObserver?.observe(el));
  }

  private setViewportPending(stage: StageId, pending: boolean): void {
    const mode = this.sceneManager.getExhibitionLayoutMode();
    if (mode === 'sticky' && (stage === 'territory' || stage === 'ulpin' || stage === 'robot')) {
      const el = document.getElementById('work-stage-viewport');
      if (el) el.toggleAttribute('data-scene-loading', pending);
      return;
    }
    const idMap: Partial<Record<StageId, string>> = {
      territory: 'territory-mobile-viewport',
      ulpin: 'ulpin-mobile-viewport',
      robot: 'robot-mobile-viewport',
      sandbox: 'sandbox-viewport',
    };
    const domId = idMap[stage];
    if (domId) {
      document.getElementById(domId)?.toggleAttribute('data-scene-loading', pending);
    }
  }

  public ensureTerritory(): Promise<TerritoryRunnerScene> {
    if (this.territoryScene) return Promise.resolve(this.territoryScene);
    if (this.territoryPromise) return this.territoryPromise;

    this.setViewportPending('territory', true);
    this.territoryPromise = import('./scenes/TerritoryRunnerScene').then(
      ({ TerritoryRunnerScene }) => {
        const scene = new TerritoryRunnerScene(this.isMobile);
        if (this.disposed) {
          scene.dispose();
          return scene;
        }
        this.territoryScene = scene;
        this.sceneManager.register(scene);
        this.sharedRenderer.syncRendererSize();
        this.setViewportPending('territory', false);

        for (const cb of this.territorySubs) {
          this.sceneUnsubscribers.push(scene.subscribe(cb));
        }
        this.callbacks.onSceneHydrated?.('territory');
        return scene;
      }
    );
    return this.territoryPromise;
  }

  public ensureUlpin(): Promise<UlpinArchitecturalModel> {
    if (this.ulpinScene) return Promise.resolve(this.ulpinScene);
    if (this.ulpinPromise) return this.ulpinPromise;

    this.setViewportPending('ulpin', true);
    this.ulpinPromise = import('./scenes/UlpinArchitecturalModel').then(
      ({ UlpinArchitecturalModel }) => {
        const scene = new UlpinArchitecturalModel();
        if (this.disposed) {
          scene.dispose();
          return scene;
        }
        this.ulpinScene = scene;
        this.sceneManager.register(scene);
        this.sharedRenderer.syncRendererSize();
        this.setViewportPending('ulpin', false);

        for (const cb of this.ulpinSubs) {
          this.sceneUnsubscribers.push(scene.onStateChange(cb));
        }
        this.callbacks.onSceneHydrated?.('ulpin');
        return scene;
      }
    );
    return this.ulpinPromise;
  }

  public ensureRobot(): Promise<CompanionRobot> {
    if (this.robotScene) return Promise.resolve(this.robotScene);
    if (this.robotPromise) return this.robotPromise;

    this.setViewportPending('robot', true);
    this.robotPromise = import('./scenes/CompanionRobot').then(({ CompanionRobot }) => {
      const scene = new CompanionRobot({
        onBubble: this.callbacks.onRobotBubble,
        onBubblePosition: this.callbacks.onRobotBubblePosition,
        onExpressionChange: this.callbacks.onRobotExpressionChange,
        onWarning: this.callbacks.onRobotWarning,
      });
      if (this.disposed) {
        scene.dispose();
        return scene;
      }
      this.robotScene = scene;
      this.sceneManager.register(scene);
      this.sharedRenderer.syncRendererSize();
      this.setViewportPending('robot', false);

      if (this.pendingRobotExpression) {
        scene.setExpression(this.pendingRobotExpression);
        this.pendingRobotExpression = null;
      }
      this.callbacks.onSceneHydrated?.('robot');
      return scene;
    });
    return this.robotPromise;
  }

  public ensureSandbox(): Promise<VoxelDisplayCase> {
    if (this.sandboxCase) return Promise.resolve(this.sandboxCase);
    if (this.sandboxPromise) return this.sandboxPromise;

    this.setViewportPending('sandbox', true);
    this.sandboxPromise = import('./scenes/VoxelDisplayCase').then(({ VoxelDisplayCase }) => {
      const box = new VoxelDisplayCase();
      if (this.disposed) {
        box.dispose();
        return box;
      }
      this.sandboxCase = box;
      const adapter = new VoxelSandboxViewportAdapter(box);
      this.sceneManager.register(adapter);
      this.sharedRenderer.syncRendererSize();
      this.setViewportPending('sandbox', false);
      return box;
    });
    return this.sandboxPromise;
  }

  private registerDomViewports(): void {
    const heroVp = document.getElementById('hero-artwork-viewport');
    if (heroVp) {
      this.viewportRegistry.register('hero', heroVp);
    }
    const sandboxVp = document.getElementById('sandbox-viewport');
    if (sandboxVp) {
      this.viewportRegistry.register('sandbox', sandboxVp);
    }

    const isStacked = window.innerWidth <= 900 || this.reducedMotion;
    this.setExhibitionLayoutMode(isStacked ? 'stacked' : 'sticky');
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    document
      .getElementById('hero-artwork-viewport')
      ?.addEventListener('click', this.handleHeroDeskClick);
    document
      .getElementById('work-stage-viewport')
      ?.addEventListener('click', this.handleWorkViewportClick);
    document
      .getElementById('ulpin-mobile-viewport')
      ?.addEventListener('click', this.handleUlpinMobileClick);
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  private handleWorkViewportClick = (e: MouseEvent): void => {
    if (this.sceneManager.getExhibitionInteractiveChapter() !== 'ulpin' || !this.ulpinScene) return;
    const rect = this.viewportRegistry.measure('ulpin');
    if (!rect || !rect.visible || rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    this.ulpinScene.handleClick(nx, ny);
  };

  private handleUlpinMobileClick = (e: MouseEvent): void => {
    if (!this.ulpinScene) return;
    const rect = this.viewportRegistry.measure('ulpin');
    if (!rect || !rect.visible || rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    this.ulpinScene.handleClick(nx, ny);
  };

  private handleHeroDeskClick = (e: MouseEvent): void => {
    const rect = this.viewportRegistry.measure('hero');
    if (!rect || !rect.visible || rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    this.buildersDesk.handleClick(nx, ny);
  };

  private handleResize = (): void => {
    this.sharedRenderer.syncRendererSize();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    for (const scene of this.sceneManager.getAll()) {
      if (!scene.setPointer || !this.sceneManager.isSceneInteractive(scene.id)) continue;
      const rect = this.viewportRegistry.measure(scene.id);
      if (!rect || !rect.visible || rect.width <= 0 || rect.height <= 0) continue;

      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      if (nx >= -1.2 && nx <= 1.2 && ny >= -1.2 && ny <= 1.2) {
        scene.setPointer(Math.max(-1, Math.min(1, nx)), Math.max(-1, Math.min(1, ny)));
        if (scene.id === 'hero') {
          const heroVp = document.getElementById('hero-artwork-viewport');
          if (heroVp) {
            heroVp.style.cursor = this.buildersDesk.checkHover(nx, ny) ? 'pointer' : 'default';
          }
        }
      }
    }
  };

  private handleVisibility = (): void => {
    this.sharedRenderer.setPaused(document.hidden);
  };

  public setActiveStage(stage: ActiveStageId): void {
    this.sceneManager.setActiveStage(stage);
    if (stage === 'territory' || stage === 'selected-work') {
      void this.ensureTerritory();
      void this.ensureUlpin();
    } else if (stage === 'ulpin') {
      void this.ensureUlpin();
      void this.ensureRobot();
    } else if (stage === 'robot') {
      void this.ensureRobot();
    } else if (stage === 'sandbox') {
      void this.ensureSandbox();
    }
  }

  public setExhibitionLayoutMode(mode: WorkExhibitionLayoutMode): void {
    this.sceneManager.setExhibitionLayoutMode(mode);
    if (mode === 'sticky') {
      const stageEl = document.getElementById('work-stage-viewport');
      if (stageEl) {
        this.viewportRegistry.register('territory', stageEl);
        this.viewportRegistry.register('ulpin', stageEl);
        this.viewportRegistry.register('robot', stageEl);
      }
    } else {
      const mobileMap: [WorkChapterId, string][] = [
        ['territory', 'territory-mobile-viewport'],
        ['ulpin', 'ulpin-mobile-viewport'],
        ['robot', 'robot-mobile-viewport'],
      ];
      for (const [id, domId] of mobileMap) {
        const el = document.getElementById(domId);
        if (el) this.viewportRegistry.register(id, el);
      }
      // On stacked mobile, prefetch all 3 chapter scenes once user scrolls toward Selected Work
    }
    this.sharedRenderer.syncRendererSize();
  }

  public setExhibitionRenderTarget(target: WorkExhibitionRenderTarget): void {
    this.sceneManager.setExhibitionRenderTarget(target);
    for (const ch of target.renderChapters) {
      if (ch === 'territory') void this.ensureTerritory();
      else if (ch === 'ulpin') void this.ensureUlpin();
      else if (ch === 'robot') void this.ensureRobot();
    }
    // Prefetch next neighbor cleanly
    if (target.interactiveChapter === 'territory') void this.ensureUlpin();
    if (target.interactiveChapter === 'ulpin') void this.ensureRobot();
  }

  public getExhibitionViewportRect(): ReturnType<ViewportRegistry['measure']> {
    const active = this.sceneManager.getExhibitionInteractiveChapter() ?? 'territory';
    return this.viewportRegistry.measure(active);
  }

  public setPlainView(enabled: boolean): void {
    this.sharedRenderer.setPlainView(enabled);
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.sharedRenderer.setGraphicsQuality(quality);
  }

  public getGraphicsQuality(): GraphicsQuality {
    return this.sharedRenderer.getGraphicsQuality();
  }

  public getFrameStats(): FrameStats {
    return this.sharedRenderer.getLastFrameStats();
  }

  // Hero / Creeper Intro & Builder's Desk API
  public getIntroController(): IntroController {
    return this.creeper.intro;
  }
  public skipIntro(): void {
    this.creeper.skipIntro();
  }
  public setHeroScrollTransition(t: number): void {
    this.buildersDesk.setScrollTransitionProgress(t);
  }

  // Territory Runner API (safe async hydration)
  public startTerritoryDemo(): void {
    void this.ensureTerritory().then((s) => s.startDemo());
  }
  public startTerritoryManualDemo(): void {
    void this.ensureTerritory().then((s) => s.startManualDemo());
  }
  public stopTerritoryManualDemo(): void {
    this.territoryScene?.stopManualDemo();
  }
  public setTerritoryManualInput(ix: number, iz: number): void {
    this.territoryScene?.setManualInput(ix, iz);
  }
  public isTerritoryManualActive(): boolean {
    return this.territoryScene?.isManualDemoActive() ?? false;
  }
  public resetTerritory(): void {
    this.territoryScene?.reset();
  }
  public extrudeCustomPolygon(coords: [number, number][]): number {
    if (this.territoryScene) {
      return this.territoryScene.extrudeLoopPolygon(coords);
    }
    void this.ensureTerritory().then((s) => s.extrudeLoopPolygon(coords));
    return 0;
  }
  public setPhoneScreen(m: 'map' | 'live' | 'home'): void {
    void this.ensureTerritory().then((s) => s.setPhoneScreen(m));
  }
  public setTerritoryView(v: TerritoryViewMode): void {
    void this.ensureTerritory().then((s) => s.setViewMode(v));
  }
  public getTerritoryInfo(): TerritoryDemoInfo | null {
    return this.territoryScene ? this.territoryScene.getDemoInfo() : null;
  }
  public subscribeTerritory(cb: (state: TerritorySimulationState) => void): () => void {
    this.territorySubs.add(cb);
    let innerUnsub: (() => void) | null = null;
    if (this.territoryScene) {
      innerUnsub = this.territoryScene.subscribe(cb);
    }
    return () => {
      this.territorySubs.delete(cb);
      innerUnsub?.();
    };
  }

  // 3D ULPIN API
  public setUlpinExplode(v: number): void {
    void this.ensureUlpin().then((s) => s.setExplode(v));
  }
  public setUlpin2D(e: boolean): void {
    void this.ensureUlpin().then((s) => s.set2DMode(e));
  }
  public selectUlpinFloor(idx: number | null): void {
    void this.ensureUlpin().then((s) => s.setSelectedFloor(idx));
  }
  public setUlpinUnderground(s: boolean): void {
    void this.ensureUlpin().then((sc) => sc.setShowUnderground(s));
  }
  public setUlpinXRay(enabled: boolean): void {
    void this.ensureUlpin().then((s) => s.setXRay(enabled));
  }
  public rotateUlpin(d: number): void {
    void this.ensureUlpin().then((s) => s.rotateBy(d));
  }
  public resetUlpin(): void {
    this.ulpinScene?.reset();
  }
  public getUlpinState(): UlpinState | null {
    return this.ulpinScene ? this.ulpinScene.getState() : null;
  }
  public subscribeUlpin(cb: (state: UlpinState) => void): () => void {
    this.ulpinSubs.add(cb);
    let innerUnsub: (() => void) | null = null;
    if (this.ulpinScene) {
      innerUnsub = this.ulpinScene.onStateChange(cb);
    }
    return () => {
      this.ulpinSubs.delete(cb);
      innerUnsub?.();
    };
  }

  // Companion Robot API
  public setRobotExpression(exp: RobotExpression): void {
    if (this.robotScene) {
      this.robotScene.setExpression(exp);
    } else {
      this.pendingRobotExpression = exp;
      void this.ensureRobot();
    }
  }
  public pokeRobot(): RobotExpression {
    if (this.robotScene) {
      return this.robotScene.poke();
    }
    void this.ensureRobot().then((s) => s.poke());
    return 'curious';
  }

  // Voxel Display Case API
  public sandboxAdd(): void {
    void this.ensureSandbox().then((s) => s.addBlock());
  }
  public sandboxRemove(): void {
    this.sandboxCase?.removeBlock();
  }
  public sandboxDayNight(): boolean {
    if (!this.sandboxCase) {
      void this.ensureSandbox();
      return false;
    }
    return this.sandboxCase.toggleDayNight();
  }
  public sandboxRotate(): void {
    void this.ensureSandbox().then((s) => s.rotateBy(Math.PI / 4));
  }
  public sandboxReset(): void {
    this.sandboxCase?.reset();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.idlePrefetchTimer !== null) {
      window.clearTimeout(this.idlePrefetchTimer);
      this.idlePrefetchTimer = null;
    }
    this.prefetchObserver?.disconnect();
    this.prefetchObserver = null;
    for (const unsub of this.sceneUnsubscribers) {
      unsub();
    }
    this.sceneUnsubscribers.length = 0;

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    document
      .getElementById('hero-artwork-viewport')
      ?.removeEventListener('click', this.handleHeroDeskClick);
    document
      .getElementById('work-stage-viewport')
      ?.removeEventListener('click', this.handleWorkViewportClick);
    document
      .getElementById('ulpin-mobile-viewport')
      ?.removeEventListener('click', this.handleUlpinMobileClick);
    document.removeEventListener('visibilitychange', this.handleVisibility);

    this.sceneManager.disposeAll();
    this.viewportRegistry.dispose();
    this.envTexture.dispose();
    this.sharedRenderer.dispose();
  }
}
