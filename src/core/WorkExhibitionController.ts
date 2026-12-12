import type { EmotionKnob } from '../ui/EmotionKnob';
import type { NexusEngine } from '../webgl/NexusEngine';
import {
  WORK_CHAPTER_IDS,
  WORK_STAGE_CHAPTERS,
  type RobotExhibitionScene,
  type TerritoryExhibitionScene,
  type UlpinExhibitionScene,
  type ViewportRect,
  type WorkChapterId,
  type WorkExhibitionLayoutMode,
  type WorkExhibitionRenderTarget,
  type WorkExhibitionState,
  type WorkInteractionMode,
  type WorkTransitionKind,
} from '../webgl/core/types';

export type WorkExhibitionListener = (state: Readonly<WorkExhibitionState>) => void;

export interface WorkExhibitionControllerOptions {
  engine?: NexusEngine | null;
  emotionKnob?: EmotionKnob | null;
  onStateChange?: WorkExhibitionListener;
  onActiveProjectChange?: (project: WorkChapterId) => void;
}

interface PendingNavigation {
  chapter: WorkChapterId;
  targetY: number;
  startedAt: number;
  instant: boolean;
}

interface ComputedScrollResult {
  activeProject: WorkChapterId;
  previousProject: WorkChapterId | null;
  targetProject: WorkChapterId | null;
  chapterProgress: number;
  transitionProgress: number;
  transitionKind: WorkTransitionKind | null;
  terrTransition: number;
  terrStory: number;
  ulpinEntrance: number;
  ulpinExit: number;
  ulpinStory: number;
  robotEntrance: number;
  renderChapters: WorkChapterId[];
}

const CHAPTER_CAPTIONS: Record<WorkChapterId, string> = {
  territory: 'STAGE 01 // TERRITORY RUNNER',
  ulpin: 'STAGE 02 // 3D ULPIN',
  robot: 'STAGE 03 // COMPANION ROBOTICS CONCEPT',
};

const TRANSITION_CAPTIONS: Record<WorkTransitionKind, string> = {
  'territory-to-ulpin': 'MORPHING // GPS TURF -> PARCEL BOUNDARY',
  'ulpin-to-robot': 'MORPHING // ARCHITECTURAL WIREFRAME -> ROBOTICS',
};

const MOBILE_STACKED_BREAKPOINT = 900;
const PLATEAU_DEADBAND = 0.06;
const TERRITORY_PLATEAU_END = 0.62;
const TERRITORY_TRANSITION_END = 0.94;
const ULPIN_PLATEAU_END = 0.56;
const ULPIN_TRANSITION_END = 0.94;
const FAST_SCROLL_VELOCITY_PX_PER_MS = 2.8;
const FAST_SCROLL_JUMP_RATIO = 0.4;
const NAV_SETTLE_TOLERANCE_PX = 8;
const NAV_LOCK_TIMEOUT_MS = 1100;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function toggleChapterPanelControls(panel: HTMLElement, disabled: boolean): void {
  const formControls = panel.querySelectorAll<
    HTMLButtonElement | HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >('button, input, select, textarea');
  formControls.forEach((el) => {
    el.disabled = disabled;
    if (disabled) {
      el.setAttribute('tabindex', '-1');
    } else {
      el.removeAttribute('tabindex');
    }
  });

  panel.querySelectorAll<HTMLAnchorElement>('a').forEach((anchor) => {
    if (disabled) {
      anchor.setAttribute('tabindex', '-1');
      anchor.style.pointerEvents = 'none';
    } else {
      anchor.removeAttribute('tabindex');
      anchor.style.pointerEvents = '';
    }
  });

  const controlsWrap = panel.querySelector<HTMLElement>('[data-chapter-controls]');
  if (controlsWrap) {
    controlsWrap.hidden = disabled;
    controlsWrap.style.pointerEvents = disabled ? 'none' : 'auto';
    if (disabled) {
      controlsWrap.setAttribute('inert', '');
      controlsWrap.setAttribute('aria-hidden', 'true');
    } else {
      controlsWrap.removeAttribute('inert');
      controlsWrap.removeAttribute('aria-hidden');
    }
  }
}

function renderTargetEquals(
  a: WorkExhibitionRenderTarget,
  b: WorkExhibitionRenderTarget
): boolean {
  if (a.interactiveChapter !== b.interactiveChapter) return false;
  if (a.renderChapters.length !== b.renderChapters.length) return false;
  for (let i = 0; i < a.renderChapters.length; i++) {
    if (a.renderChapters[i] !== b.renderChapters[i]) return false;
  }
  return true;
}

function viewportRectEquals(a: ViewportRect | null, b: ViewportRect | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5 &&
    a.visible === b.visible
  );
}

/**
 * Deterministic scroll & layout coordinator for the unified `#selected-work`
 * sticky exhibition stage (`01 Territory Runner` -> `02 3D ULPIN` -> `03 Companion Robot`).
 *
 * - Uses rAF-throttled bounding-rect geometry with zero IntersectionObserver races
 *   and zero ScrollTrigger DOM pin wrappers.
 * - Drives in-viewport 3D morph hooks strictly inside `#work-stage-viewport`.
 * - Guarantees only ONE chapter's metadata & controls are visible/enabled on desktop,
 *   while degrading cleanly to a stacked layout on mobile (`<=900px`), reduced-motion,
 *   and Plain View.
 */
export class WorkExhibitionController {
  private readonly sectionEl: HTMLElement | null;
  private readonly stickyFrameEl: HTMLElement | null;
  private readonly stageViewportEl: HTMLElement | null;
  private readonly progressTextEl: HTMLElement | null;
  private readonly progressFillEl: HTMLElement | null;
  private readonly stageCaptionEl: HTMLElement | null;
  private readonly tabEls: NodeListOf<HTMLButtonElement>;
  private readonly stepEls = new Map<WorkChapterId, HTMLElement>();
  private readonly panelEls = new Map<WorkChapterId, HTMLElement>();
  private readonly mobileViewportEls = new Map<WorkChapterId, HTMLElement>();

  private readonly motionQuery: MediaQueryList | null;
  private readonly resizeObserver: ResizeObserver | null;
  private readonly listeners = new Set<WorkExhibitionListener>();
  private readonly onActiveProjectChange?: (project: WorkChapterId) => void;
  private readonly manualChapters = new Set<WorkChapterId>();
  private readonly activeAnimations = new Map<WorkChapterId, Animation>();

  private engine: NexusEngine | null;
  private emotionKnob: EmotionKnob | null;

  private plainView = false;
  private reducedMotion: boolean;
  private rafPending = false;
  private disposed = false;

  private lastScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
  private lastScrollTime = typeof performance !== 'undefined' ? performance.now() : 0;
  private scrollDirection: 1 | -1 = 1;
  private isFastScrolling = false;
  private pendingNav: PendingNavigation | null = null;

  private lastSettledProject: WorkChapterId = 'territory';
  private lastPreviousProject: WorkChapterId | null = null;
  private lastLayoutModeApplied: WorkExhibitionLayoutMode | null = null;
  private lastDomActiveProject: WorkChapterId | null = null;
  private lastCaptionText = '';
  private lastProgressFillPct = '';
  private lastRenderTarget: WorkExhibitionRenderTarget | null = null;

  // Cached scene hook values to avoid redundant writes on idle frames
  private lastTerrTransition = -1;
  private lastTerrStory = -1;
  private lastUlpinEntrance = -1;
  private lastUlpinExit = -1;
  private lastUlpinStory = -1;
  private lastRobotEntrance = -1;

  private state: WorkExhibitionState;

  constructor(options: WorkExhibitionControllerOptions = {}) {
    this.engine = options.engine ?? null;
    this.emotionKnob = options.emotionKnob ?? null;
    this.onActiveProjectChange = options.onActiveProjectChange;
    if (options.onStateChange) {
      this.listeners.add(options.onStateChange);
    }

    this.sectionEl = document.getElementById('selected-work');
    this.stickyFrameEl =
      this.sectionEl?.querySelector<HTMLElement>('.work-sticky-frame') ?? null;
    this.stageViewportEl = document.getElementById('work-stage-viewport');
    this.progressTextEl = document.getElementById('work-progress-text');
    this.progressFillEl = document.getElementById('work-progress-fill');
    this.stageCaptionEl = document.getElementById('work-stage-caption');
    this.tabEls = document.querySelectorAll<HTMLButtonElement>('.work-tab[data-chapter-target]');

    for (const chapter of WORK_STAGE_CHAPTERS) {
      const step = document.querySelector<HTMLElement>(chapter.stepSelector);
      if (step) this.stepEls.set(chapter.id, step);

      const panel = document.getElementById(chapter.panelId);
      if (panel) this.panelEls.set(chapter.id, panel);

      const mobileVp = document.getElementById(chapter.mobileViewportId);
      if (mobileVp) this.mobileViewportEls.set(chapter.id, mobileVp);
    }

    this.motionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.reducedMotion = this.motionQuery?.matches ?? false;
    this.plainView = document.body.classList.contains('plain-view');

    const initialLayout = this.computeLayoutMode();
    this.state = {
      activeProject: 'territory',
      previousProject: null,
      targetProject: null,
      chapterProgress: 0,
      transitionProgress: 0,
      transitionKind: null,
      interactionMode: 'story',
      scrollDirection: 1,
      layoutMode: initialLayout,
      viewportBounds: this.measureViewportBounds(initialLayout, 'territory'),
    };

    this.resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => this.scheduleRecompute())
        : null;
    if (this.sectionEl) this.resizeObserver?.observe(this.sectionEl);
    if (this.stageViewportEl) this.resizeObserver?.observe(this.stageViewportEl);

    this.bindEvents();
    this.recompute(true);
  }

  private bindEvents(): void {
    window.addEventListener('scroll', this.handleScroll, { passive: true });
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('wheel', this.handleManualScrollIntent, { passive: true });
    window.addEventListener('touchstart', this.handleManualScrollIntent, { passive: true });
    window.addEventListener('keydown', this.handleKeyScrollIntent, { passive: true });
    this.motionQuery?.addEventListener('change', this.handleMotionChange);

    for (const chapterId of WORK_CHAPTER_IDS) {
      const panel = this.panelEls.get(chapterId);
      const controls = panel?.querySelector<HTMLElement>('[data-chapter-controls]');
      if (!controls) continue;

      controls.addEventListener('pointerdown', (e) => this.handleControlInteraction(chapterId, e), {
        capture: true,
        passive: true,
      });
      controls.addEventListener('click', (e) => this.handleControlInteraction(chapterId, e), {
        capture: true,
      });
      controls.addEventListener('input', (e) => this.handleControlInteraction(chapterId, e), {
        capture: true,
      });
      controls.addEventListener('change', (e) => this.handleControlInteraction(chapterId, e), {
        capture: true,
      });
      controls.addEventListener('keydown', (e) => this.handleControlKeyInteraction(chapterId, e), {
        capture: true,
      });
    }
  }

  private handleControlInteraction(chapter: WorkChapterId, event: Event): void {
    if (this.disposed) return;
    const target = event.target as HTMLElement | null;
    if (!target) return;
    // Opening Case Study modal or external GitHub link should not lock story progression
    if (target.closest('[data-open-study]') || target.closest('a.ext-link')) {
      return;
    }
    this.markManualChapter(chapter);
  }

  private handleControlKeyInteraction(chapter: WorkChapterId, event: KeyboardEvent): void {
    if (
      event.key === 'Enter' ||
      event.key === ' ' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown'
    ) {
      this.handleControlInteraction(chapter, event);
    }
  }

  private markManualChapter(chapter: WorkChapterId): void {
    if (this.manualChapters.has(chapter)) return;
    this.manualChapters.add(chapter);
    if (this.state.activeProject === chapter && this.state.interactionMode !== 'manual') {
      this.state = { ...this.state, interactionMode: 'manual' };
      this.sectionEl?.setAttribute('data-interaction-mode', 'manual');
      this.emitState();
    }
  }

  private handleManualScrollIntent = (): void => {
    if (this.pendingNav && !this.pendingNav.instant) {
      this.pendingNav = null;
      this.scheduleRecompute();
    }
  };

  private handleKeyScrollIntent = (e: KeyboardEvent): void => {
    if (
      this.pendingNav &&
      !this.pendingNav.instant &&
      (e.key === 'ArrowDown' ||
        e.key === 'ArrowUp' ||
        e.key === 'PageDown' ||
        e.key === 'PageUp' ||
        e.key === 'Home' ||
        e.key === 'End' ||
        e.key === ' ')
    ) {
      this.pendingNav = null;
      this.scheduleRecompute();
    }
  };

  private handleMotionChange = (e: MediaQueryListEvent): void => {
    this.reducedMotion = e.matches;
    this.recompute(true);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    this.scheduleRecompute();
  };

  private handleScroll = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const scrollY = window.scrollY;
    const dy = scrollY - this.lastScrollY;
    const dt = Math.max(1, now - this.lastScrollTime);
    const vh = Math.max(1, window.innerHeight || 900);

    if (Math.abs(dy) > 0.5) {
      this.scrollDirection = dy > 0 ? 1 : -1;
    }

    const velocity = Math.abs(dy) / dt;
    this.isFastScrolling =
      velocity > FAST_SCROLL_VELOCITY_PX_PER_MS ||
      Math.abs(dy) > vh * FAST_SCROLL_JUMP_RATIO;

    this.lastScrollY = scrollY;
    this.lastScrollTime = now;
    this.scheduleRecompute();
  };

  private scheduleRecompute(): void {
    if (this.disposed || this.rafPending) return;
    this.rafPending = true;
    requestAnimationFrame(() => {
      this.rafPending = false;
      if (!this.disposed) {
        this.recompute();
      }
    });
  }

  private computeLayoutMode(): WorkExhibitionLayoutMode {
    if (
      this.plainView ||
      this.reducedMotion ||
      (typeof window !== 'undefined' && window.innerWidth <= MOBILE_STACKED_BREAKPOINT)
    ) {
      return 'stacked';
    }
    return 'sticky';
  }

  private measureViewportBounds(
    layoutMode: WorkExhibitionLayoutMode,
    activeProject: WorkChapterId
  ): ViewportRect | null {
    const engineRect = this.engine?.getExhibitionViewportRect();
    if (engineRect) return engineRect;

    const el =
      layoutMode === 'sticky'
        ? this.stageViewportEl
        : (this.mobileViewportEls.get(activeProject) ?? null);
    if (!el) return null;

    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return null;
    }

    const r = el.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 900;
    const dpr = Math.min(window.devicePixelRatio || 1, vw < 768 ? 1.5 : 2);
    const visible =
      r.width >= 2 &&
      r.height >= 2 &&
      r.bottom > 0 &&
      r.top < vh &&
      r.right > 0 &&
      r.left < vw;

    return {
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      bottom: r.bottom,
      right: r.right,
      dpr,
      aspect: r.height > 0 ? r.width / r.height : 1,
      visible,
    };
  }

  public setEngine(engine: NexusEngine | null): void {
    this.engine = engine;
    this.lastLayoutModeApplied = null;
    this.lastRenderTarget = null;
    this.resetHookCaches();
    this.recompute(true);
  }

  public setEmotionKnob(knob: EmotionKnob | null): void {
    this.emotionKnob = knob;
    this.emotionKnob?.setEnabled(
      this.state.layoutMode === 'stacked' || this.state.activeProject === 'robot'
    );
  }

  public setPlainView(enabled: boolean): void {
    if (this.plainView === enabled) return;
    this.plainView = enabled;
    this.recompute(true);
  }

  public setInteractionMode(mode: WorkInteractionMode, chapter?: WorkChapterId): void {
    const targets = chapter ? [chapter] : [...WORK_CHAPTER_IDS];
    for (const id of targets) {
      if (mode === 'manual') {
        this.manualChapters.add(id);
      } else {
        this.manualChapters.delete(id);
      }
    }
    this.recompute(true);
  }

  /**
   * Called by NavigationController before/during anchor jumps (`#territory`,
   * `#ulpin`, `#robot`, chapter tabs, or Back/Forward) so intermediate chapters
   * never flash during programmatic smooth scrolling.
   */
  public notifyChapterNavigate(
    chapter: WorkChapterId,
    behavior: ScrollBehavior = 'smooth'
  ): void {
    if (this.disposed) return;

    const layoutMode = this.computeLayoutMode();
    if (layoutMode === 'sticky') {
      const stepEl = this.stepEls.get(chapter);
      const rawTop = stepEl
        ? stepEl.getBoundingClientRect().top + window.scrollY
        : (this.sectionEl?.getBoundingClientRect().top ?? 0) + window.scrollY;
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - (window.innerHeight || 900)
      );
      const targetY = Math.max(0, Math.min(maxScroll, rawTop));
      this.pendingNav = {
        chapter,
        targetY,
        startedAt: performance.now(),
        instant: behavior === 'auto' || this.reducedMotion,
      };
    } else {
      this.pendingNav = null;
    }

    this.recompute(true);
  }

  public getState(): Readonly<WorkExhibitionState> {
    return this.state;
  }

  public subscribe(listener: WorkExhibitionListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private resetHookCaches(): void {
    this.lastTerrTransition = -1;
    this.lastTerrStory = -1;
    this.lastUlpinEntrance = -1;
    this.lastUlpinExit = -1;
    this.lastUlpinStory = -1;
    this.lastRobotEntrance = -1;
  }

  public recompute(forceNotify = false): WorkExhibitionState {
    if (this.disposed) return this.state;

    const layoutMode = this.computeLayoutMode();
    const layoutChanged = this.lastLayoutModeApplied !== layoutMode;
    if (this.engine && layoutChanged) {
      this.engine.setExhibitionLayoutMode(layoutMode);
      this.resetHookCaches();
    }

    // Check if programmatic anchor navigation has settled
    if (this.pendingNav) {
      const elapsed = performance.now() - this.pendingNav.startedAt;
      const dist = Math.abs(window.scrollY - this.pendingNav.targetY);
      if (dist <= NAV_SETTLE_TOLERANCE_PX || elapsed >= NAV_LOCK_TIMEOUT_MS) {
        this.pendingNav = null;
      }
    }

    const computed =
      layoutMode === 'stacked'
        ? this.computeStackedState()
        : this.pendingNav
          ? this.computeSettledChapterState(this.pendingNav.chapter)
          : this.computeStickyState();

    const skipEnterAnim =
      this.isFastScrolling || this.pendingNav !== null || this.reducedMotion || layoutMode === 'stacked';
    this.isFastScrolling = false;

    const interactionMode: WorkInteractionMode = this.manualChapters.has(computed.activeProject)
      ? 'manual'
      : 'story';

    this.syncDom(computed, layoutMode, layoutChanged, interactionMode, skipEnterAnim);
    this.syncWebGLScenes(computed, layoutMode);
    this.lastLayoutModeApplied = layoutMode;

    const viewportBounds = this.measureViewportBounds(layoutMode, computed.activeProject);
    const nextState: WorkExhibitionState = {
      activeProject: computed.activeProject,
      previousProject: computed.previousProject,
      targetProject: computed.targetProject,
      chapterProgress: computed.chapterProgress,
      transitionProgress: computed.transitionProgress,
      transitionKind: computed.transitionKind,
      interactionMode,
      scrollDirection: this.scrollDirection,
      layoutMode,
      viewportBounds,
    };

    const changed =
      forceNotify ||
      nextState.activeProject !== this.state.activeProject ||
      nextState.previousProject !== this.state.previousProject ||
      nextState.targetProject !== this.state.targetProject ||
      nextState.transitionKind !== this.state.transitionKind ||
      nextState.interactionMode !== this.state.interactionMode ||
      nextState.scrollDirection !== this.state.scrollDirection ||
      nextState.layoutMode !== this.state.layoutMode ||
      Math.abs(nextState.chapterProgress - this.state.chapterProgress) > 0.0005 ||
      Math.abs(nextState.transitionProgress - this.state.transitionProgress) > 0.0005 ||
      !viewportRectEquals(nextState.viewportBounds, this.state.viewportBounds);

    const activeChanged = nextState.activeProject !== this.state.activeProject;
    this.state = nextState;

    if (activeChanged) {
      this.onActiveProjectChange?.(nextState.activeProject);
    }
    if (changed) {
      this.emitState();
    }

    return this.state;
  }

  private computeSettledChapterState(chapter: WorkChapterId): ComputedScrollResult {
    if (chapter !== this.lastSettledProject) {
      this.lastPreviousProject = this.lastSettledProject;
      this.lastSettledProject = chapter;
    }

    if (chapter === 'territory') {
      return {
        activeProject: 'territory',
        previousProject: this.lastPreviousProject,
        targetProject: null,
        chapterProgress: 0,
        transitionProgress: 0,
        transitionKind: null,
        terrTransition: 0,
        terrStory: 0,
        ulpinEntrance: 0,
        ulpinExit: 0,
        ulpinStory: 0,
        robotEntrance: 0,
        renderChapters: ['territory'],
      };
    }

    if (chapter === 'ulpin') {
      return {
        activeProject: 'ulpin',
        previousProject: this.lastPreviousProject,
        targetProject: null,
        chapterProgress: 0,
        transitionProgress: 0,
        transitionKind: null,
        terrTransition: 1,
        terrStory: 1,
        ulpinEntrance: 1,
        ulpinExit: 0,
        ulpinStory: 0,
        robotEntrance: 0,
        renderChapters: ['ulpin'],
      };
    }

    return {
      activeProject: 'robot',
      previousProject: this.lastPreviousProject,
      targetProject: null,
      chapterProgress: 0,
      transitionProgress: 0,
      transitionKind: null,
      terrTransition: 1,
      terrStory: 1,
      ulpinEntrance: 1,
      ulpinExit: 1,
      ulpinStory: 1,
      robotEntrance: 1,
      renderChapters: ['robot'],
    };
  }

  private computeStackedState(): ComputedScrollResult {
    const vh = window.innerHeight || 900;
    const headerEl = document.querySelector<HTMLElement>('.top-bar');
    const headerH = headerEl ? headerEl.getBoundingClientRect().height : 64;
    const anchorY = headerH + (vh - headerH) * 0.35;

    let active: WorkChapterId = 'territory';
    let bestDist = Infinity;
    let activeFrac = 0;

    for (const id of WORK_CHAPTER_IDS) {
      const panel = this.panelEls.get(id);
      if (!panel) continue;
      const r = panel.getBoundingClientRect();
      if (r.height <= 0) continue;

      if (r.top <= anchorY && r.bottom >= anchorY) {
        active = id;
        activeFrac = clamp01((anchorY - r.top) / Math.max(1, r.height));
        bestDist = 0;
        break;
      }

      const center = (r.top + r.bottom) * 0.5;
      const dist = Math.abs(center - anchorY);
      if (dist < bestDist) {
        bestDist = dist;
        active = id;
        activeFrac = r.top > anchorY ? 0 : 1;
      }
    }

    if (active !== this.lastSettledProject) {
      this.lastPreviousProject = this.lastSettledProject;
      this.lastSettledProject = active;
    }

    return {
      activeProject: active,
      previousProject: this.lastPreviousProject,
      targetProject: null,
      chapterProgress: activeFrac,
      transitionProgress: 0,
      transitionKind: null,
      terrTransition: 0,
      terrStory: 0,
      ulpinEntrance: 1,
      ulpinExit: 0,
      ulpinStory: 0,
      robotEntrance: 1,
      renderChapters: [...WORK_CHAPTER_IDS],
    };
  }

  private computeStickyState(): ComputedScrollResult {
    if (!this.sectionEl) {
      return this.computeSettledChapterState('territory');
    }

    const sectionRect = this.sectionEl.getBoundingClientRect();
    const stickyH = this.stickyFrameEl
      ? this.stickyFrameEl.getBoundingClientRect().height
      : window.innerHeight || 900;

    const step0 = this.stepEls.get('territory');
    const step1 = this.stepEls.get('ulpin');
    const step2 = this.stepEls.get('robot');

    const step0Top = step0 ? step0.getBoundingClientRect().top - sectionRect.top : 0;
    const step1Top = step1
      ? step1.getBoundingClientRect().top - sectionRect.top
      : sectionRect.height * 0.34;
    const step2Top = step2
      ? step2.getBoundingClientRect().top - sectionRect.top
      : sectionRect.height * 0.63;

    const step0Span = Math.max(1, step1Top - step0Top);
    const step1Span = Math.max(1, step2Top - step1Top);
    const stickyTravelMax = Math.max(step2Top + 1, sectionRect.height - stickyH);

    // Distance scrolled into #selected-work while sticky frame pins at top: 0
    const localScroll = -sectionRect.top;

    // 1. Before or at Territory start
    if (localScroll <= step0Top) {
      if (this.lastSettledProject !== 'territory') {
        this.lastPreviousProject = this.lastSettledProject;
        this.lastSettledProject = 'territory';
      }
      return {
        activeProject: 'territory',
        previousProject: this.lastPreviousProject,
        targetProject: null,
        chapterProgress: 0,
        transitionProgress: 0,
        transitionKind: null,
        terrTransition: 0,
        terrStory: 0,
        ulpinEntrance: 0,
        ulpinExit: 0,
        ulpinStory: 0,
        robotEntrance: 0,
        renderChapters: ['territory'],
      };
    }

    // 2. Territory chapter & Territory -> ULPIN transition
    if (localScroll < step1Top) {
      const u0 = clamp01((localScroll - step0Top) / step0Span);

      if (u0 <= TERRITORY_PLATEAU_END) {
        const story =
          u0 <= PLATEAU_DEADBAND
            ? 0
            : clamp01((u0 - PLATEAU_DEADBAND) / (TERRITORY_PLATEAU_END - PLATEAU_DEADBAND));
        if (this.lastSettledProject !== 'territory') {
          this.lastPreviousProject = this.lastSettledProject;
          this.lastSettledProject = 'territory';
        }
        return {
          activeProject: 'territory',
          previousProject: this.lastPreviousProject,
          targetProject: null,
          chapterProgress: story,
          transitionProgress: 0,
          transitionKind: null,
          terrTransition: 0,
          terrStory: story,
          ulpinEntrance: 0,
          ulpinExit: 0,
          ulpinStory: 0,
          robotEntrance: 0,
          renderChapters: ['territory'],
        };
      }

      if (u0 < TERRITORY_TRANSITION_END) {
        const t = clamp01(
          (u0 - TERRITORY_PLATEAU_END) / (TERRITORY_TRANSITION_END - TERRITORY_PLATEAU_END)
        );
        const active: WorkChapterId = t < 0.5 ? 'territory' : 'ulpin';
        const prev: WorkChapterId = this.scrollDirection === 1 ? 'territory' : 'ulpin';
        const target: WorkChapterId = this.scrollDirection === 1 ? 'ulpin' : 'territory';
        this.lastSettledProject = active;
        this.lastPreviousProject = prev;

        return {
          activeProject: active,
          previousProject: prev,
          targetProject: target,
          chapterProgress: t < 0.5 ? 1 : 0,
          transitionProgress: t,
          transitionKind: 'territory-to-ulpin',
          terrTransition: t,
          terrStory: 1,
          ulpinEntrance: t,
          ulpinExit: 0,
          ulpinStory: 0,
          robotEntrance: 0,
          renderChapters: ['territory', 'ulpin'],
        };
      }

      // Post-transition ULPIN settle buffer right before step1Top
      if (this.lastSettledProject !== 'ulpin') {
        this.lastPreviousProject = 'territory';
        this.lastSettledProject = 'ulpin';
      }
      return {
        activeProject: 'ulpin',
        previousProject: this.lastPreviousProject,
        targetProject: null,
        chapterProgress: 0,
        transitionProgress: 0,
        transitionKind: null,
        terrTransition: 1,
        terrStory: 1,
        ulpinEntrance: 1,
        ulpinExit: 0,
        ulpinStory: 0,
        robotEntrance: 0,
        renderChapters: ['ulpin'],
      };
    }

    // 3. ULPIN chapter & ULPIN -> Robot transition
    if (localScroll < step2Top) {
      const u1 = clamp01((localScroll - step1Top) / step1Span);

      if (u1 <= ULPIN_PLATEAU_END) {
        const story =
          u1 <= PLATEAU_DEADBAND
            ? 0
            : clamp01((u1 - PLATEAU_DEADBAND) / (ULPIN_PLATEAU_END - PLATEAU_DEADBAND));
        if (this.lastSettledProject !== 'ulpin') {
          this.lastPreviousProject = this.lastSettledProject;
          this.lastSettledProject = 'ulpin';
        }
        return {
          activeProject: 'ulpin',
          previousProject: this.lastPreviousProject,
          targetProject: null,
          chapterProgress: story,
          transitionProgress: 0,
          transitionKind: null,
          terrTransition: 1,
          terrStory: 1,
          ulpinEntrance: 1,
          ulpinExit: 0,
          ulpinStory: story,
          robotEntrance: 0,
          renderChapters: ['ulpin'],
        };
      }

      if (u1 < ULPIN_TRANSITION_END) {
        const t = clamp01(
          (u1 - ULPIN_PLATEAU_END) / (ULPIN_TRANSITION_END - ULPIN_PLATEAU_END)
        );
        const active: WorkChapterId = t < 0.5 ? 'ulpin' : 'robot';
        const prev: WorkChapterId = this.scrollDirection === 1 ? 'ulpin' : 'robot';
        const target: WorkChapterId = this.scrollDirection === 1 ? 'robot' : 'ulpin';
        this.lastSettledProject = active;
        this.lastPreviousProject = prev;

        return {
          activeProject: active,
          previousProject: prev,
          targetProject: target,
          chapterProgress: t < 0.5 ? 1 : 0,
          transitionProgress: t,
          transitionKind: 'ulpin-to-robot',
          terrTransition: 1,
          terrStory: 1,
          ulpinEntrance: 1,
          ulpinExit: t,
          ulpinStory: 1,
          robotEntrance: t,
          renderChapters: ['ulpin', 'robot'],
        };
      }

      // Post-transition Robot settle buffer right before step2Top
      if (this.lastSettledProject !== 'robot') {
        this.lastPreviousProject = 'ulpin';
        this.lastSettledProject = 'robot';
      }
      return {
        activeProject: 'robot',
        previousProject: this.lastPreviousProject,
        targetProject: null,
        chapterProgress: 0,
        transitionProgress: 0,
        transitionKind: null,
        terrTransition: 1,
        terrStory: 1,
        ulpinEntrance: 1,
        ulpinExit: 1,
        ulpinStory: 1,
        robotEntrance: 1,
        renderChapters: ['robot'],
      };
    }

    // 4. Robot chapter & sticky exit
    const robotSpan = Math.max(1, stickyTravelMax - step2Top);
    const robotProgress = clamp01((localScroll - step2Top) / robotSpan);
    if (this.lastSettledProject !== 'robot') {
      this.lastPreviousProject = 'ulpin';
      this.lastSettledProject = 'robot';
    }
    return {
      activeProject: 'robot',
      previousProject: this.lastPreviousProject,
      targetProject: null,
      chapterProgress: robotProgress,
      transitionProgress: 0,
      transitionKind: null,
      terrTransition: 1,
      terrStory: 1,
      ulpinEntrance: 1,
      ulpinExit: 1,
      ulpinStory: 1,
      robotEntrance: 1,
      renderChapters: ['robot'],
    };
  }

  private computeProgressBarWidth(
    computed: ComputedScrollResult,
    layoutMode: WorkExhibitionLayoutMode
  ): string {
    const idx = WORK_CHAPTER_IDS.indexOf(computed.activeProject);
    if (layoutMode === 'stacked') {
      return `${(((idx + 1) / 3) * 100).toFixed(2)}%`;
    }

    let pct = 33.33;
    if (computed.transitionKind === 'territory-to-ulpin') {
      pct = 33.33 + computed.transitionProgress * 33.34;
    } else if (computed.transitionKind === 'ulpin-to-robot') {
      pct = 66.67 + computed.transitionProgress * 33.33;
    } else if (computed.activeProject === 'territory') {
      pct = 33.33 + computed.chapterProgress * 6.0;
    } else if (computed.activeProject === 'ulpin') {
      pct = 66.67 + computed.chapterProgress * 6.0;
    } else {
      pct = 100;
    }
    return `${Math.min(100, pct).toFixed(2)}%`;
  }

  private syncDom(
    computed: ComputedScrollResult,
    layoutMode: WorkExhibitionLayoutMode,
    layoutChanged: boolean,
    interactionMode: WorkInteractionMode,
    skipEnterAnim: boolean
  ): void {
    const stacked = layoutMode === 'stacked';
    const active = computed.activeProject;
    const idx = WORK_CHAPTER_IDS.indexOf(active);
    const numStr = `0${idx + 1}`;

    this.sectionEl?.setAttribute('data-active-project', active);
    this.sectionEl?.setAttribute('data-interaction-mode', interactionMode);
    if (computed.transitionKind) {
      this.sectionEl?.setAttribute('data-exhibition-transition', computed.transitionKind);
    } else {
      this.sectionEl?.removeAttribute('data-exhibition-transition');
    }

    if (this.progressTextEl && this.progressTextEl.textContent !== `${numStr} / 03`) {
      this.progressTextEl.textContent = `${numStr} / 03`;
    }

    const fillPct = this.computeProgressBarWidth(computed, layoutMode);
    if (this.progressFillEl && this.lastProgressFillPct !== fillPct) {
      this.lastProgressFillPct = fillPct;
      this.progressFillEl.style.width = fillPct;
    }

    const caption = computed.transitionKind
      ? TRANSITION_CAPTIONS[computed.transitionKind]
      : CHAPTER_CAPTIONS[active];
    if (this.stageCaptionEl && this.lastCaptionText !== caption) {
      this.lastCaptionText = caption;
      const span = this.stageCaptionEl.querySelector('span');
      if (span) {
        span.textContent = caption;
      } else {
        this.stageCaptionEl.textContent = caption;
      }
    }

    const chapterChanged = this.lastDomActiveProject !== active;
    if (chapterChanged || layoutChanged) {
      this.tabEls.forEach((tab) => {
        const target = tab.getAttribute('data-chapter-target');
        const isCurrent = target === active;
        tab.classList.toggle('active', isCurrent);
        if (isCurrent) {
          tab.setAttribute('aria-current', 'step');
        } else {
          tab.removeAttribute('aria-current');
        }
      });
    }

    for (const id of WORK_CHAPTER_IDS) {
      const panel = this.panelEls.get(id);
      if (!panel) continue;

      const isCurrent = id === active;
      const show = stacked || isCurrent;
      const wasHidden = panel.hidden;

      panel.hidden = !show;
      panel.classList.toggle('is-active', isCurrent);

      if (show) {
        panel.removeAttribute('inert');
        panel.removeAttribute('aria-hidden');
        panel.style.pointerEvents = 'auto';
        toggleChapterPanelControls(panel, false);

        if (!stacked && isCurrent && wasHidden && !skipEnterAnim && typeof panel.animate === 'function') {
          this.activeAnimations.get(id)?.cancel();
          const anim = panel.animate(
            [
              { opacity: 0.18, transform: `translateY(${this.scrollDirection * 10}px)` },
              { opacity: 1, transform: 'translateY(0px)' },
            ],
            {
              duration: 220,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'none',
            }
          );
          this.activeAnimations.set(id, anim);
          anim.onfinish = () => {
            if (this.activeAnimations.get(id) === anim) {
              this.activeAnimations.delete(id);
            }
          };
        } else if (!show || stacked || skipEnterAnim) {
          this.activeAnimations.get(id)?.cancel();
          this.activeAnimations.delete(id);
        }
      } else {
        this.activeAnimations.get(id)?.cancel();
        this.activeAnimations.delete(id);
        panel.setAttribute('inert', '');
        panel.setAttribute('aria-hidden', 'true');
        panel.style.pointerEvents = 'none';
        toggleChapterPanelControls(panel, true);
      }
    }

    this.emotionKnob?.setEnabled(stacked || active === 'robot');

    // Keep #robot-bubble anchored directly above the robot viewport (stage on desktop, inline above robot canvas on mobile)
    const bubbleEl = document.getElementById('robot-bubble');
    const stageBubbleSlot = document.getElementById('robot-stage-bubble-slot');
    const mobileBubbleSlot = document.getElementById('robot-mobile-bubble-slot');
    if (bubbleEl && stageBubbleSlot && mobileBubbleSlot) {
      const targetHost = stacked ? mobileBubbleSlot : stageBubbleSlot;
      if (bubbleEl.parentElement !== targetHost) {
        targetHost.appendChild(bubbleEl);
      }
      stageBubbleSlot.hidden = stacked || active !== 'robot';
    }

    this.lastDomActiveProject = active;
  }

  private syncWebGLScenes(
    computed: ComputedScrollResult,
    layoutMode: WorkExhibitionLayoutMode
  ): void {
    const engine = this.engine;
    if (!engine) return;

    const target: WorkExhibitionRenderTarget = {
      interactiveChapter: computed.activeProject,
      renderChapters: layoutMode === 'sticky' ? computed.renderChapters : [...WORK_CHAPTER_IDS],
    };

    if (!this.lastRenderTarget || !renderTargetEquals(this.lastRenderTarget, target)) {
      this.lastRenderTarget = {
        interactiveChapter: target.interactiveChapter,
        renderChapters: [...target.renderChapters],
      };
      engine.setExhibitionRenderTarget(target);
    }

    const territory = engine.territory as unknown as
      | (Partial<TerritoryExhibitionScene> & {
          setExitTransition?: (t: number, next?: WorkChapterId) => void;
        })
      | null;
    const ulpin = engine.ulpin as unknown as
      | (Partial<UlpinExhibitionScene> & {
          setExitTransition?: (t: number, next?: WorkChapterId) => void;
        })
      | null;
    const robot = engine.robot as unknown as Partial<RobotExhibitionScene> | null;

    if (territory && Math.abs(computed.terrTransition - this.lastTerrTransition) > 0.0005) {
      this.lastTerrTransition = computed.terrTransition;
      if (typeof territory.setTransitionToUlpin === 'function') {
        territory.setTransitionToUlpin(computed.terrTransition);
      } else {
        territory.setExitTransition?.(computed.terrTransition, 'ulpin');
      }
    }

    if (
      territory &&
      layoutMode === 'sticky' &&
      (computed.activeProject === 'territory' ||
        computed.transitionKind === 'territory-to-ulpin') &&
      !this.manualChapters.has('territory') &&
      Math.abs(computed.terrStory - this.lastTerrStory) > 0.0005
    ) {
      this.lastTerrStory = computed.terrStory;
      territory.setScrollStoryProgress?.(computed.terrStory);
    }

    if (ulpin && Math.abs(computed.ulpinEntrance - this.lastUlpinEntrance) > 0.0005) {
      this.lastUlpinEntrance = computed.ulpinEntrance;
      ulpin.setEntranceTransition?.(computed.ulpinEntrance);
    }

    if (ulpin && Math.abs(computed.ulpinExit - this.lastUlpinExit) > 0.0005) {
      this.lastUlpinExit = computed.ulpinExit;
      if (typeof ulpin.setExitToRobotTransition === 'function') {
        ulpin.setExitToRobotTransition(computed.ulpinExit);
      } else {
        ulpin.setExitTransition?.(computed.ulpinExit, 'robot');
      }
    }

    if (
      ulpin &&
      layoutMode === 'sticky' &&
      (computed.activeProject === 'ulpin' || computed.transitionKind === 'ulpin-to-robot') &&
      !this.manualChapters.has('ulpin') &&
      Math.abs(computed.ulpinStory - this.lastUlpinStory) > 0.0005
    ) {
      this.lastUlpinStory = computed.ulpinStory;
      ulpin.setScrollStoryProgress?.(computed.ulpinStory);
    }

    if (robot && Math.abs(computed.robotEntrance - this.lastRobotEntrance) > 0.0005) {
      this.lastRobotEntrance = computed.robotEntrance;
      robot.setEntranceTransition?.(computed.robotEntrance);
    }
  }

  public syncLazySceneHydration(): void {
    this.resetHookCaches();
    this.recompute(false);
  }

  private emitState(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('scroll', this.handleScroll);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('wheel', this.handleManualScrollIntent);
    window.removeEventListener('touchstart', this.handleManualScrollIntent);
    window.removeEventListener('keydown', this.handleKeyScrollIntent);
    this.motionQuery?.removeEventListener('change', this.handleMotionChange);
    this.resizeObserver?.disconnect();
    for (const anim of this.activeAnimations.values()) {
      anim.cancel();
    }
    this.activeAnimations.clear();
    this.listeners.clear();
  }
}
