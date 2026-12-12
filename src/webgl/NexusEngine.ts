import * as THREE from 'three';
import { createProceduralEnvironment } from './env';
import {
  SceneManager,
  SharedRenderer,
  ViewportRegistry,
  type FrameStats,
  type GraphicsQuality,
  type RendererDiagnostics,
  type StageId,
  type WorkChapterId,
  type WorkExhibitionLayoutMode,
  type WorkExhibitionRenderTarget,
} from './core';
import { CreeperHero } from './scenes/CreeperHero';
import {
  BuildersDeskScene,
  type DeskInspectTarget,
  type InspectObjectSpec,
} from './scenes/BuildersDeskScene';
import type {
  TerritoryDemoInfo,
  TerritoryRunnerScene,
  TerritoryViewMode,
} from './scenes/TerritoryRunnerScene';
import type { TerritorySimulationState } from './scenes/TerritorySimulation';
import type { UlpinArchitecturalModel, UlpinState } from './scenes/UlpinArchitecturalModel';
import type { CompanionRobot, RobotExpression } from './scenes/CompanionRobot';
import type { IntroController } from '../core/IntroController';

export type ActiveStageId = StageId;
export type {
  DeskInspectTarget,
  GraphicsQuality,
  InspectObjectSpec,
  RendererDiagnostics,
};

export interface NexusEngineCallbacks {
  onIntroComplete?: (skipped: boolean) => void;
  onCreeperBubble?: (msg: string | null) => void;
  onRobotBubble?: (msg: string | null) => void;
  onRobotBubblePosition?: (pos: { xPct: number; yPct: number; visible: boolean }) => void;
  onRobotExpressionChange?: (exp: RobotExpression) => void;
  onRobotWarning?: () => void;
  onDeskSelectProject?: (chapter: WorkChapterId) => void;
  onOpenResume?: () => void;
  onJumpToSection?: (sectionId: string) => void;
  onSceneHydrated?: (stage: StageId) => void;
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

  private readonly territorySubs = new Set<(state: TerritorySimulationState) => void>();
  private readonly ulpinSubs = new Set<(state: UlpinState) => void>();
  private readonly sceneUnsubscribers: Array<() => void> = [];
  private prefetchObserver: IntersectionObserver | null = null;
  private idlePrefetchTimer: number | null = null;

  private pendingRobotExpression: RobotExpression | null = null;
  private heroDragging = false;
  private heroDragMoved = false;
  private heroLastX = 0;
  private heroLastY = 0;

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
      onOpenResume: callbacks.onOpenResume,
      onJumpToSection: callbacks.onJumpToSection,
      onReadDiagnostics: () => {
        const d = this.sharedRenderer.getDiagnostics();
        return [
          `Quality: ${d.quality.toUpperCase()} (effective: ${d.effectiveTier.toUpperCase()}, DPR: ${d.dpr.toFixed(2)})`,
          `Measured: ${d.fps} FPS · Render: ${d.renderMs}ms · Draws: ${d.drawCalls} · Tris: ${d.triangles.toLocaleString()}`,
          `Memory: ${d.memoryGeometries} geometries · ${d.memoryTextures} textures`,
        ];
      },
    });

    this.sceneManager.register(this.buildersDesk);
    if (this.creeper.id === 'intro' || !this.creeper.intro.isComplete()) {
      this.sceneManager.register(this.creeper);
    }

    this.creeper.intro.subscribe((snap) => {
      if (snap.state === 'REVEAL') {
        delete document.body.dataset.cursor;
        this.buildersDesk.setRevealProgress(snap.revealProgress ?? snap.stateProgress);
      } else if (snap.state === 'COMPLETE') {
        delete document.body.dataset.cursor;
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

  private registerDomViewports(): void {
    const heroVp = document.getElementById('hero-artwork-viewport');
    if (heroVp) {
      this.viewportRegistry.register('hero', heroVp);
    }

    const isStacked = window.innerWidth <= 900 || this.reducedMotion;
    this.setExhibitionLayoutMode(isStacked ? 'stacked' : 'sticky');
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    const heroVpEl = document.getElementById('hero-artwork-viewport');
    heroVpEl?.addEventListener('click', this.handleHeroDeskClick);
    heroVpEl?.addEventListener('pointerdown', this.handleHeroPointerDown);
    window.addEventListener('pointerup', this.handleHeroPointerUp);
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

  private handleHeroPointerDown = (e: PointerEvent): void => {
    if (!this.buildersDesk.getInspectedObject()) return;
    this.heroDragging = true;
    this.heroDragMoved = false;
    this.heroLastX = e.clientX;
    this.heroLastY = e.clientY;
  };

  private handleHeroPointerUp = (): void => {
    this.heroDragging = false;
  };

  private handleHeroDeskClick = (e: MouseEvent): void => {
    if (this.heroDragMoved) {
      this.heroDragMoved = false;
      return;
    }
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
    if (this.heroDragging && this.buildersDesk.getInspectedObject()) {
      const dx = e.clientX - this.heroLastX;
      const dy = e.clientY - this.heroLastY;
      this.heroLastX = e.clientX;
      this.heroLastY = e.clientY;
      if (Math.hypot(dx, dy) > 1.5) this.heroDragMoved = true;
      this.buildersDesk.orbitInspection(dx, dy);
    }
    if (!this.creeper.intro.isComplete()) {
      const ix = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const iy = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
      if (this.creeper.checkHover(ix, iy)) {
        document.body.dataset.cursor = 'creeper';
      } else {
        delete document.body.dataset.cursor;
      }
    }

    let updatedHeroCursor = false;
    let updatedWorkCursor = false;

    for (const scene of this.sceneManager.getAll()) {
      if (!scene.setPointer || !this.sceneManager.isSceneInteractive(scene.id)) continue;
      const rect = this.viewportRegistry.measure(scene.id);
      if (!rect || !rect.visible || rect.width <= 0 || rect.height <= 0) continue;

      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      if (nx >= -1.2 && nx <= 1.2 && ny >= -1.2 && ny <= 1.2) {
        scene.setPointer(Math.max(-1, Math.min(1, nx)), Math.max(-1, Math.min(1, ny)));
        const insideViewport = nx >= -1 && nx <= 1 && ny >= -1 && ny <= 1;
        if (scene.id === 'hero' && insideViewport) {
          const heroVp = document.getElementById('hero-artwork-viewport');
          if (heroVp) {
            updatedHeroCursor = true;
            const target = this.buildersDesk.getHoverTarget(nx, ny);
            if (target) {
              heroVp.dataset.cursor = target;
            } else {
              delete heroVp.dataset.cursor;
            }
          }
        } else if (scene.id === 'robot' || scene.id === 'ulpin') {
          const isSticky = this.sceneManager.getExhibitionLayoutMode() === 'sticky';
          const vp = isSticky
            ? document.getElementById('work-stage-viewport')
            : document.getElementById(
                scene.id === 'robot' ? 'robot-mobile-viewport' : 'ulpin-mobile-viewport'
              );
          if (vp && insideViewport) {
            if (isSticky) updatedWorkCursor = true;
            if (scene.id === 'robot' && this.robotScene?.checkHover(nx, ny)) {
              vp.dataset.cursor = 'robot';
            } else if (scene.id === 'ulpin' && this.ulpinScene?.checkHover(nx, ny)) {
              vp.dataset.cursor = 'interactive';
            } else {
              delete vp.dataset.cursor;
            }
          }
        }
      }
    }

    if (!updatedHeroCursor) {
      const heroVp = document.getElementById('hero-artwork-viewport');
      if (heroVp?.dataset.cursor) {
        delete heroVp.dataset.cursor;
      }
      this.buildersDesk.setCreeperHovered(false);
      this.buildersDesk.setPointer(0, 0);
    }

    if (!updatedWorkCursor) {
      const stageVp = document.getElementById('work-stage-viewport');
      if (stageVp?.dataset.cursor) {
        delete stageVp.dataset.cursor;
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

  public getDiagnostics(): RendererDiagnostics {
    return this.sharedRenderer.getDiagnostics();
  }

  public captureStageSnapshotPng(stageId: StageId): string | null {
    return this.sharedRenderer.captureStageSnapshotPng(stageId);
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
  public setStudioTerminal(enabled: boolean): void {
    this.buildersDesk.setTerminalMode(enabled);
  }
  public runTerminalCommand(cmd: string): { outputLines: string[]; action?: 'clear' | 'exit' } {
    return this.buildersDesk.runTerminalCommand(cmd);
  }
  public getTerminalBuffer(): readonly { text: string; tone: string }[] {
    return this.buildersDesk.getTerminalBuffer();
  }
  public inspectDeskObject(target: DeskInspectTarget | null): InspectObjectSpec | null {
    return this.buildersDesk.inspectObject(target);
  }
  public getInspectedDeskObject(): InspectObjectSpec | null {
    return this.buildersDesk.getInspectedObject();
  }
  public subscribeDeskInspect(cb: (spec: InspectObjectSpec | null) => void): () => void {
    return this.buildersDesk.subscribeInspect(cb);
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
  public setUlpinSectionCut(ratio: number | null): void {
    void this.ensureUlpin().then((s) => s.setSectionCut(ratio));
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

  public dispose(): void {
    this.disposed = true;
    delete document.body.dataset.cursor;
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
    window.removeEventListener('orientationchange', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    const heroVpEl = document.getElementById('hero-artwork-viewport');
    heroVpEl?.removeEventListener('click', this.handleHeroDeskClick);
    heroVpEl?.removeEventListener('pointerdown', this.handleHeroPointerDown);
    window.removeEventListener('pointerup', this.handleHeroPointerUp);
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
