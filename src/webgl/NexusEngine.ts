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
import type {
  UlpinArchitecturalModel,
  UlpinState,
  UlpinUnitHoverInfo,
} from './scenes/UlpinArchitecturalModel';
import type {
  CompanionRobot,
  RobotExpression,
  RobotTelemetryInfo,
} from './scenes/CompanionRobot';
import type {
  AchievementVaultScene,
  VaultHoverInfo,
  VaultShaderMode,
} from './scenes/AchievementVaultScene';
import type {
  FinalTransmissionScene,
  TerminalHoverInfo,
  TerminalPhysicalAction,
  TransmissionMode,
} from './scenes/FinalTransmissionScene';
import type { IntroController } from '../core/IntroController';

export type ActiveStageId = StageId;
export type {
  DeskInspectTarget,
  GraphicsQuality,
  InspectObjectSpec,
  RendererDiagnostics,
  RobotTelemetryInfo,
  TerminalHoverInfo,
  TerminalPhysicalAction,
  TransmissionMode,
  UlpinUnitHoverInfo,
  VaultHoverInfo,
  VaultShaderMode,
};

export interface NexusEngineCallbacks {
  onIntroComplete?: (skipped: boolean) => void;
  onCreeperBubble?: (msg: string | null) => void;
  onRobotBubble?: (msg: string | null) => void;
  onRobotBubblePosition?: (pos: { xPct: number; yPct: number; visible: boolean }) => void;
  onRobotExpressionChange?: (exp: RobotExpression) => void;
  onRobotWarning?: () => void;
  onRobotTelemetry?: (t: RobotTelemetryInfo) => void;
  onDeskSelectProject?: (chapter: WorkChapterId) => void;
  onDeskPromptGithub?: (url: string) => void;
  onOpenResume?: () => void;
  onJumpToSection?: (sectionId: string) => void;
  onVaultSelectionChange?: (credId: string | null) => void;
  onVaultHoverChange?: (hover: VaultHoverInfo | null) => void;
  onUlpinUnitHover?: (hover: UlpinUnitHoverInfo | null) => void;
  onTransmissionModeChange?: (mode: TransmissionMode) => void;
  onTransmissionAction?: (action: TerminalPhysicalAction) => void;
  onTransmissionHover?: (hover: TerminalHoverInfo | null) => void;
  onSceneHydrated?: (stage: StageId) => void;
  onDeskThemePrompt?: (prompt: string) => string | null;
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
  private vaultScene: AchievementVaultScene | null = null;
  private transmissionScene: FinalTransmissionScene | null = null;

  public get territory(): TerritoryRunnerScene | null {
    return this.territoryScene;
  }
  public get ulpin(): UlpinArchitecturalModel | null {
    return this.ulpinScene;
  }
  public get robot(): CompanionRobot | null {
    return this.robotScene;
  }
  public get vault(): AchievementVaultScene | null {
    return this.vaultScene;
  }
  public get transmission(): FinalTransmissionScene | null {
    return this.transmissionScene;
  }

  private territoryPromise: Promise<TerritoryRunnerScene> | null = null;
  private ulpinPromise: Promise<UlpinArchitecturalModel> | null = null;
  private robotPromise: Promise<CompanionRobot> | null = null;
  private vaultPromise: Promise<AchievementVaultScene> | null = null;
  private transmissionPromise: Promise<FinalTransmissionScene> | null = null;

  private readonly territorySubs = new Set<(state: TerritorySimulationState) => void>();
  private readonly ulpinSubs = new Set<(state: UlpinState) => void>();
  private readonly sceneUnsubscribers: Array<() => void> = [];
  private prefetchObserver: IntersectionObserver | null = null;
  private idlePrefetchTimer: number | null = null;

  private pendingRobotExpression: RobotExpression | null = null;
  private modalPaused = false;
  private heroDragging = false;
  private heroDragMoved = false;
  private heroLastX = 0;
  private heroLastY = 0;
  private vaultDragging = false;
  private vaultDragMoved = false;
  private vaultLastX = 0;
  private vaultLastY = 0;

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

    const introCompleted = this.creeper.intro.isComplete();
    this.buildersDesk = new BuildersDeskScene({
      reducedMotion: this.reducedMotion,
      deferAssets: !introCompleted,
      onSelectProject: callbacks.onDeskSelectProject,
      onPromptExternalLink: callbacks.onDeskPromptGithub,
      onOpenResume: callbacks.onOpenResume,
      onJumpToSection: callbacks.onJumpToSection,
      onThemePrompt: callbacks.onDeskThemePrompt,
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
      if (snap.subPhase === 'encounter' || snap.state === 'BLAST' || snap.state === 'REVEAL' || snap.state === 'COMPLETE') {
        this.buildersDesk.ensureAssetsLoaded();
      }
      if (snap.state === 'REVEAL') {
        delete document.body.dataset.cursor;
        this.buildersDesk.setRevealProgress(snap.revealProgress ?? snap.stateProgress);
      } else if (snap.state === 'COMPLETE') {
        delete document.body.dataset.cursor;
        this.buildersDesk.setRevealProgress(1);
        this.sceneManager.syncSceneActiveStates();
        if (!this.prefetchObserver) {
          this.setupNearViewportPrefetch();
        }
      }
    });

    this.registerDomViewports();
    this.bindEvents();
    if (introCompleted) {
      this.setupNearViewportPrefetch();
    }
    this.sharedRenderer.start();

    // Hydrate immediately if landing directly on a project or vault hash
    const hash = window.location.hash.replace('#', '');
    if (hash === 'territory' || hash === 'selected-work') {
      void this.ensureTerritory();
    } else if (hash === 'ulpin') {
      void this.ensureUlpin();
    } else if (hash === 'robot') {
      void this.ensureRobot();
    } else if (hash === 'credentials' && window.innerWidth > 900 && !this.reducedMotion) {
      void this.ensureVault();
    } else if (hash === 'contact' && window.innerWidth > 900 && !this.reducedMotion) {
      void this.ensureTransmission();
    }
  }

  private setupNearViewportPrefetch(): void {
    if (typeof IntersectionObserver === 'undefined') return;
    const targets = [
      document.getElementById('selected-work'),
      document.getElementById('after-hours'),
      document.getElementById('experience'),
      document.getElementById('credentials'),
      document.getElementById('contact'),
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
          } else if (
            (id === 'experience' || id === 'credentials') &&
            window.innerWidth > 900 &&
            !this.reducedMotion
          ) {
            void this.ensureVault();
            if (id === 'credentials') void this.ensureTransmission();
          } else if (id === 'contact' && window.innerWidth > 900 && !this.reducedMotion) {
            void this.ensureTransmission();
          }
          this.prefetchObserver?.unobserve(entry.target);
        }
      },
      { rootMargin: '-10px 0px' }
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
      credentials: 'vault-viewport',
      contact: 'transmission-viewport',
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
        if (this.callbacks.onUlpinUnitHover) {
          scene.setOnUnitHover(this.callbacks.onUlpinUnitHover);
        }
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
        onTelemetry: this.callbacks.onRobotTelemetry,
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

  public ensureVault(): Promise<AchievementVaultScene> {
    if (this.vaultScene) return Promise.resolve(this.vaultScene);
    if (this.vaultPromise) return this.vaultPromise;

    this.setViewportPending('credentials', true);
    this.vaultPromise = import('./scenes/AchievementVaultScene').then(
      ({ AchievementVaultScene }) => {
        const scene = new AchievementVaultScene({
          onSelectionChange: this.callbacks.onVaultSelectionChange,
          onHoverChange: this.callbacks.onVaultHoverChange,
        });
        if (this.disposed) {
          scene.dispose();
          return scene;
        }
        this.vaultScene = scene;
        this.sceneManager.register(scene);
        scene.applyQuality(this.sharedRenderer.getEffectiveTier());
        this.sharedRenderer.syncRendererSize();
        this.setViewportPending('credentials', false);
        this.callbacks.onSceneHydrated?.('credentials');
        return scene;
      }
    );
    return this.vaultPromise;
  }

  private syncVaultViewportRegistration(): void {
    const vaultVp = document.getElementById('vault-viewport');
    const transVp = document.getElementById('transmission-viewport');
    const isDesktop = window.innerWidth > 900 && !this.reducedMotion;
    if (vaultVp && isDesktop) {
      this.viewportRegistry.register('credentials', vaultVp);
    } else {
      this.viewportRegistry.unregister('credentials');
    }
    if (transVp && isDesktop) {
      this.viewportRegistry.register('contact', transVp);
    } else {
      this.viewportRegistry.unregister('contact');
    }
  }

  public ensureTransmission(): Promise<FinalTransmissionScene> {
    if (this.transmissionScene) return Promise.resolve(this.transmissionScene);
    if (this.transmissionPromise) return this.transmissionPromise;

    this.setViewportPending('contact', true);
    this.transmissionPromise = import('./scenes/FinalTransmissionScene').then(
      ({ FinalTransmissionScene }) => {
        const scene = new FinalTransmissionScene({
          onModeChange: this.callbacks.onTransmissionModeChange,
          onPhysicalAction: this.callbacks.onTransmissionAction,
          onHoverChange: this.callbacks.onTransmissionHover,
        });
        if (this.disposed) {
          scene.dispose();
          return scene;
        }
        this.transmissionScene = scene;
        this.sceneManager.register(scene);
        scene.applyQuality(this.sharedRenderer.getEffectiveTier());
        this.sharedRenderer.syncRendererSize();
        this.setViewportPending('contact', false);
        this.callbacks.onSceneHydrated?.('contact');
        return scene;
      }
    );
    return this.transmissionPromise;
  }

  private registerDomViewports(): void {
    const heroVp = document.getElementById('hero-artwork-viewport');
    if (heroVp) {
      this.viewportRegistry.register('hero', heroVp);
    }
    this.syncVaultViewportRegistration();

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
    const vaultVpEl = document.getElementById('vault-viewport');
    vaultVpEl?.addEventListener('click', this.handleVaultViewportClick);
    vaultVpEl?.addEventListener('pointerdown', this.handleVaultPointerDown);
    document
      .getElementById('transmission-viewport')
      ?.addEventListener('click', this.handleTransmissionViewportClick);
    document.addEventListener('visibilitychange', this.handleVisibility);
    window.addEventListener('studio:modal', this.handleModalToggle as EventListener);
  }

  private handleTransmissionViewportClick = (e: MouseEvent): void => {
    if (!this.transmissionScene) return;
    const rect = this.viewportRegistry.measure('contact');
    if (!rect || !rect.visible || rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    this.transmissionScene.handleClick(nx, ny);
  };

  private handleVaultPointerDown = (e: PointerEvent): void => {
    if (!this.vaultScene) return;
    this.vaultDragging = true;
    this.vaultDragMoved = false;
    this.vaultLastX = e.clientX;
    this.vaultLastY = e.clientY;
    this.vaultScene.setDragging(true);
  };

  private handleVaultViewportClick = (e: MouseEvent): void => {
    if (this.vaultDragMoved) {
      this.vaultDragMoved = false;
      return;
    }
    if (!this.vaultScene) return;
    const rect = this.viewportRegistry.measure('credentials');
    if (!rect || !rect.visible || rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    this.vaultScene.handleClick(nx, ny);
  };

  private handleWorkViewportClick = (e: MouseEvent): void => {
    const chapter = this.sceneManager.getExhibitionInteractiveChapter();
    if (chapter === 'ulpin' && this.ulpinScene) {
      const rect = this.viewportRegistry.measure('ulpin');
      if (!rect || !rect.visible || rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      this.ulpinScene.handleClick(nx, ny);
    } else if (chapter === 'robot' && this.robotScene) {
      const rect = this.viewportRegistry.measure('robot');
      if (!rect || !rect.visible || rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      this.robotScene.handleClick(nx, ny);
    }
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
    if (this.vaultDragging) {
      this.vaultDragging = false;
      this.vaultScene?.setDragging(false);
    }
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
    this.syncVaultViewportRegistration();
    if (window.innerWidth > 900 && !this.reducedMotion && this.viewportRegistry.measure('credentials')?.visible) {
      void this.ensureVault();
    }
    if (window.innerWidth > 900 && !this.reducedMotion && this.viewportRegistry.measure('contact')?.visible) {
      void this.ensureTransmission();
    }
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
    if (this.vaultDragging && this.vaultScene) {
      const dx = e.clientX - this.vaultLastX;
      const dy = e.clientY - this.vaultLastY;
      this.vaultLastX = e.clientX;
      this.vaultLastY = e.clientY;
      if (Math.hypot(dx, dy) > 2.5) this.vaultDragMoved = true;
      this.vaultScene.orbit(dx, dy);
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
    let updatedVaultCursor = false;
    let updatedTransCursor = false;

    for (const scene of this.sceneManager.getAll()) {
      const vaultVisible =
        scene.id === 'credentials' &&
        Boolean(this.viewportRegistry.measure('credentials')?.visible);
      const contactVisible =
        scene.id === 'contact' &&
        Boolean(this.viewportRegistry.measure('contact')?.visible);
      if (
        !scene.setPointer ||
        (!this.sceneManager.isSceneInteractive(scene.id) && !vaultVisible && !contactVisible)
      ) {
        continue;
      }
      const rect = this.viewportRegistry.measure(scene.id);
      if (!rect || !rect.visible || rect.width <= 0 || rect.height <= 0) continue;

      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      if (nx >= -1.2 && nx <= 1.2 && ny >= -1.2 && ny <= 1.2) {
        scene.setPointer(Math.max(-1, Math.min(1, nx)), Math.max(-1, Math.min(1, ny)));
        const insideViewport = nx >= -1 && nx <= 1 && ny >= -1 && ny <= 1;
        if (scene.id === 'contact' && insideViewport) {
          const transVp = document.getElementById('transmission-viewport');
          if (transVp) {
            updatedTransCursor = true;
            const hover = this.transmissionScene?.checkHover(nx, ny);
            if (hover) {
              transVp.dataset.cursor = 'interactive';
            } else {
              delete transVp.dataset.cursor;
            }
          }
        } else if (scene.id === 'credentials' && insideViewport) {
          const vaultVp = document.getElementById('vault-viewport');
          if (vaultVp) {
            updatedVaultCursor = true;
            const hover = this.vaultScene?.checkHover(nx, ny);
            if (hover) {
              vaultVp.dataset.cursor = 'interactive';
            } else {
              delete vaultVp.dataset.cursor;
            }
          }
        } else if (scene.id === 'hero' && insideViewport) {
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
      this.callbacks.onUlpinUnitHover?.(null);
    }

    if (!updatedVaultCursor) {
      const vaultVp = document.getElementById('vault-viewport');
      if (vaultVp?.dataset.cursor) {
        delete vaultVp.dataset.cursor;
      }
      this.callbacks.onVaultHoverChange?.(null);
    }

    if (!updatedTransCursor) {
      const transVp = document.getElementById('transmission-viewport');
      if (transVp?.dataset.cursor) {
        delete transVp.dataset.cursor;
      }
      this.callbacks.onTransmissionHover?.(null);
    }
  };

  private handleVisibility = (): void => {
    this.sharedRenderer.setPaused(document.hidden || this.modalPaused);
  };

  private handleModalToggle = (e: CustomEvent<{ open?: boolean }>): void => {
    this.modalPaused = Boolean(e.detail?.open);
    this.sharedRenderer.setPaused(document.hidden || this.modalPaused);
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
    } else if (
      (stage === 'experience' || stage === 'credentials') &&
      window.innerWidth > 900 &&
      !this.reducedMotion
    ) {
      void this.ensureVault();
      if (stage === 'credentials') void this.ensureTransmission();
    } else if (stage === 'contact' && window.innerWidth > 900 && !this.reducedMotion) {
      void this.ensureTransmission();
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
    const tier = this.sharedRenderer.getEffectiveTier();
    this.vaultScene?.applyQuality(tier);
    this.transmissionScene?.applyQuality(tier);
  }

  public setTransmissionMode(mode: TransmissionMode): void {
    if (this.transmissionScene) {
      this.transmissionScene.setMode(mode);
    } else if (window.innerWidth > 900 && !this.reducedMotion) {
      void this.ensureTransmission().then((s) => s.setMode(mode));
    }
  }

  public triggerTransmissionDraft(): void {
    this.transmissionScene?.triggerDraftSequence();
  }

  public triggerTransmissionCopy(): void {
    this.transmissionScene?.triggerCopyConfirm();
  }

  public triggerTransmissionVCard(): void {
    this.transmissionScene?.triggerVCardConfirm();
  }

  public setTransmissionStandby(enabled: boolean): void {
    this.transmissionScene?.setFarewellStandby(enabled);
  }

  public transmitMorseSymbol(symbol: '.' | '-' | 'demo'): void {
    if (this.transmissionScene) {
      this.transmissionScene.transmitMorse(symbol);
    } else if (window.innerWidth > 900 && !this.reducedMotion) {
      void this.ensureTransmission().then((s) => s.transmitMorse(symbol));
    }
  }

  public setTransmissionDraftEcho(name: string, subject: string): void {
    this.transmissionScene?.setDraftEcho(name, subject);
  }

  public pulseTransmissionMorse(text: string): void {
    if (this.transmissionScene) {
      this.transmissionScene.pulseDraftMorse(text);
    } else if (window.innerWidth > 900 && !this.reducedMotion) {
      void this.ensureTransmission().then((s) => s.pulseDraftMorse(text));
    }
  }

  public selectVaultAchievement(credId: string | null): void {
    if (this.vaultScene) {
      this.vaultScene.selectAchievement(credId);
    } else if (credId && window.innerWidth > 900 && !this.reducedMotion) {
      void this.ensureVault().then((s) => s.selectAchievement(credId));
    }
  }
  public setVaultAutoSpin(enabled: boolean): void {
    void this.ensureVault().then((s) => s.setAutoSpin(enabled));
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

  public getViewportScissorFrames(): ReturnType<SharedRenderer['getViewportScissorFrames']> {
    return this.sharedRenderer.getViewportScissorFrames();
  }

  public setDeskTelemetry(info: {
    fps: number;
    secrets: number;
    totalSecrets: number;
    activeStage: string;
  }): void {
    this.buildersDesk.setStudioTelemetry(info);
  }

  public setVaultShaderMode(mode: VaultShaderMode): void {
    void this.ensureVault().then((s) => s.setShaderMode(mode));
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
  public triggerDeskKeystroke(rawKey: string): boolean {
    return this.buildersDesk.handlePhysicalKeystroke(rawKey);
  }
  public syncDeskProject(project: WorkChapterId): void {
    this.buildersDesk.syncProjectSlide(project);
  }
  public triggerDeskCelebration(): void {
    this.buildersDesk.triggerHappyCelebration();
  }
  public toggleDeskSynthMode(enabled?: boolean): boolean {
    return this.buildersDesk.toggleSynthMode(enabled);
  }
  public isDeskSynthMode(): boolean {
    return this.buildersDesk.isSynthModeEnabled();
  }
  public setMusicBeatPlaying(playing: boolean): void {
    this.buildersDesk.setMusicBeatPlaying(playing);
  }
  public triggerDeskMasterKey(): void {
    this.buildersDesk.triggerGoldConfetti();
    this.buildersDesk.setGoldMode(true);
  }
  public toggleDeskZeroG(force?: boolean): boolean {
    return this.buildersDesk.toggleZeroG(force);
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
  public setTerritorySpoofTest(enabled: boolean): void {
    void this.ensureTerritory().then((s) => s.setSpoofTest(enabled));
  }
  public isTerritorySpoofActive(): boolean {
    return this.territoryScene?.isSpoofTestActive() ?? false;
  }
  public extrudeCustomPolygon(coords: [number, number][]): number {
    if (this.territoryScene) {
      return this.territoryScene.extrudeLoopPolygon(coords);
    }
    void this.ensureTerritory().then((s) => s.extrudeLoopPolygon(coords));
    return 0;
  }
  public scrubTerritoryStory(p: number): ReturnType<TerritoryRunnerScene['scrubStory']> | null {
    if (this.territoryScene) {
      return this.territoryScene.scrubStory(p);
    }
    void this.ensureTerritory().then((s) => s.scrubStory(p));
    return null;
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
  public setUlpinSunHour(hour: number): void {
    void this.ensureUlpin().then((s) => s.setSunHour(hour));
  }
  public cycleUlpinMeasureEdge(): void {
    void this.ensureUlpin().then((s) => s.cycleMeasuredEdge());
  }
  public setUlpinCustomParcel(coords: readonly [number, number][], floors: number): void {
    void this.ensureUlpin().then((s) => s.setCustomParcel(coords, floors));
  }
  public clearUlpinCustomParcel(): void {
    this.ulpinScene?.clearCustomParcel();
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
  public setRobotTargetTracking(enabled: boolean): void {
    void this.ensureRobot().then((s) => s.setTargetTracking(enabled));
  }
  public setRobotSensorSchematics(enabled: boolean): void {
    void this.ensureRobot().then((s) => s.setSensorSchematics(enabled));
  }
  public setRobotMicLevel(energy: number): void {
    this.robotScene?.setMicLevel(energy);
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
    const vaultVpEl = document.getElementById('vault-viewport');
    vaultVpEl?.removeEventListener('click', this.handleVaultViewportClick);
    vaultVpEl?.removeEventListener('pointerdown', this.handleVaultPointerDown);
    document
      .getElementById('transmission-viewport')
      ?.removeEventListener('click', this.handleTransmissionViewportClick);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    window.removeEventListener('studio:modal', this.handleModalToggle as EventListener);

    this.sceneManager.disposeAll();
    this.viewportRegistry.dispose();
    this.envTexture.dispose();
    this.sharedRenderer.dispose();
  }
}
