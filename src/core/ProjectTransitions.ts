import {
  TransitionOverlay,
  type ProjectTransitionKind,
} from '../webgl/core/TransitionOverlay';
import type { StageId } from '../webgl/core/types';

export interface ProjectTransitionState {
  active: boolean;
  kind: ProjectTransitionKind | null;
  progress: number;
  direction: 1 | -1;
  fromStage: StageId | null;
  toStage: StageId | null;
  suppressed: boolean;
  reducedMotion: boolean;
}

export interface ProjectTransitionsOptions {
  /** DOM parent to mount the non-interactive TransitionOverlay into (defaults to document.body). */
  mountTarget?: HTMLElement;
  /** Called whenever transition state changes. */
  onTransitionChange?: (state: ProjectTransitionState) => void;
  /**
   * Called when a project section becomes active or inactive so raycasting,
   * pointer events, and idle updates can pause cleanly.
   */
  onSectionActivityChange?: (stage: StageId, active: boolean) => void;
  /** Scroll velocity threshold (px/ms) above which overlay auto-releases (default: 2.8). */
  fastScrollVelocityPxPerMs?: number;
  /** Single-frame scroll jump ratio relative to viewport height (default: 0.45). */
  jumpThresholdRatio?: number;
}

interface SeamPair {
  kind: ProjectTransitionKind;
  fromStage: StageId;
  toStage: StageId;
  fromSelector: string;
  toSelector: string;
}

const PROJECT_SEAMS: SeamPair[] = [
  {
    kind: 'territory-to-ulpin',
    fromStage: 'territory',
    toStage: 'ulpin',
    fromSelector: '#territory',
    toSelector: '#ulpin',
  },
  {
    kind: 'ulpin-to-robot',
    fromStage: 'ulpin',
    toStage: 'robot',
    fromSelector: '#ulpin',
    toSelector: '#robot',
  },
];

const MANAGED_STAGES: StageId[] = ['territory', 'ulpin', 'robot'];

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Scroll-driven, reversible cinematic transition coordinator between
 * Territory Runner -> 3D ULPIN -> Companion Robot.
 *
 * - Never pins or hijacks scroll.
 * - Auto-hides and releases during fast scroll, direct navigation, or Plain View.
 * - Tracks active project section so inactive sections pause pointer/raycast/updates cleanly.
 */
export class ProjectTransitions {
  private readonly overlay = new TransitionOverlay();
  private readonly listeners = new Set<(state: ProjectTransitionState) => void>();
  private readonly onSectionActivityChange?: (stage: StageId, active: boolean) => void;
  private readonly fastScrollVelocityPxPerMs: number;
  private readonly jumpThresholdRatio: number;

  private readonly motionQuery: MediaQueryList | null;
  private reducedMotion: boolean;

  private activeStage: StageId = 'hero';
  private enabled = true;
  private plainView = false;
  private suppressedUntil = 0;
  private suppressTimer: number | null = null;
  private rafPending = false;
  private disposed = false;

  private lastScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
  private lastScrollTime = typeof performance !== 'undefined' ? performance.now() : 0;
  private lastDirection: 1 | -1 = 1;

  private state: ProjectTransitionState = {
    active: false,
    kind: null,
    progress: 0,
    direction: 1,
    fromStage: null,
    toStage: null,
    suppressed: false,
    reducedMotion: false,
  };

  constructor(options: ProjectTransitionsOptions = {}) {
    this.onSectionActivityChange = options.onSectionActivityChange;
    this.fastScrollVelocityPxPerMs = options.fastScrollVelocityPxPerMs ?? 2.8;
    this.jumpThresholdRatio = options.jumpThresholdRatio ?? 0.45;

    if (options.onTransitionChange) {
      this.listeners.add(options.onTransitionChange);
    }

    this.motionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.reducedMotion = this.motionQuery?.matches ?? false;
    this.state.reducedMotion = this.reducedMotion;

    this.overlay.mount(options.mountTarget ?? document.body);
    this.bindEvents();
    this.recompute();
  }

  private bindEvents(): void {
    window.addEventListener('scroll', this.handleScroll, { passive: true });
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('hashchange', this.handleHashChange, { passive: true });
    this.motionQuery?.addEventListener('change', this.handleMotionChange);
  }

  private handleMotionChange = (e: MediaQueryListEvent): void => {
    this.reducedMotion = e.matches;
    this.recompute();
  };

  private handleHashChange = (): void => {
    this.notifyDirectNavigation();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    this.overlay.resize();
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
      this.lastDirection = dy > 0 ? 1 : -1;
    }

    const velocity = Math.abs(dy) / dt;
    const isLargeJump = Math.abs(dy) > vh * this.jumpThresholdRatio;
    const isFastScroll = velocity > this.fastScrollVelocityPxPerMs;

    this.lastScrollY = scrollY;
    this.lastScrollTime = now;

    if (isLargeJump || isFastScroll) {
      this.suppressTemporarily(260);
      return;
    }

    this.scheduleRecompute();
  };

  private scheduleRecompute(): void {
    if (this.disposed || this.rafPending) return;
    this.rafPending = true;
    requestAnimationFrame(() => {
      this.rafPending = false;
      if (!this.disposed) this.recompute();
    });
  }

  private suppressTemporarily(durationMs: number): void {
    const until = performance.now() + durationMs;
    if (until > this.suppressedUntil) {
      this.suppressedUntil = until;
    }
    this.overlay.hide();
    this.updateState({
      active: false,
      kind: null,
      progress: 0,
      direction: this.lastDirection,
      fromStage: null,
      toStage: null,
      suppressed: true,
      reducedMotion: this.reducedMotion,
    });

    if (this.suppressTimer !== null) {
      window.clearTimeout(this.suppressTimer);
    }
    this.suppressTimer = window.setTimeout(() => {
      this.suppressTimer = null;
      if (!this.disposed) {
        this.lastScrollY = window.scrollY;
        this.lastScrollTime = performance.now();
        this.recompute();
      }
    }, durationMs + 16);
  }

  /**
   * Call when the user triggers direct navigation (nav link, anchor jump, modal)
   * so the overlay immediately releases and never flashes over the destination.
   */
  public notifyDirectNavigation(durationMs = 650): void {
    if (this.disposed) return;
    this.suppressTemporarily(durationMs);
  }

  /**
   * Syncs active section stage from SectionLifecycle / NavigationController.
   * Notifies listeners when a project section transitions between active & paused.
   */
  public setActiveStage(stage: StageId): void {
    if (this.disposed || this.activeStage === stage) return;
    const prev = this.activeStage;
    this.activeStage = stage;

    if (MANAGED_STAGES.includes(prev)) {
      this.onSectionActivityChange?.(prev, false);
    }
    if (MANAGED_STAGES.includes(stage)) {
      this.onSectionActivityChange?.(stage, true);
    }
    this.scheduleRecompute();
  }

  public isStageInteractive(stage: StageId): boolean {
    if (!this.enabled || this.plainView) return false;
    return this.activeStage === stage;
  }

  public setPlainView(enabled: boolean): void {
    if (this.plainView === enabled) return;
    this.plainView = enabled;
    if (enabled) {
      this.overlay.hide();
      this.setInactiveState(false);
    } else {
      this.recompute();
    }
  }

  public setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) {
      this.overlay.hide();
      this.setInactiveState(false);
    } else {
      this.recompute();
    }
  }

  public getState(): Readonly<ProjectTransitionState> {
    return this.state;
  }

  public subscribe(listener: (state: ProjectTransitionState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  public recompute(): void {
    if (this.disposed) return;

    const now = performance.now();
    const isSuppressed = now < this.suppressedUntil;

    if (!this.enabled || this.plainView || isSuppressed) {
      this.overlay.hide();
      this.setInactiveState(isSuppressed);
      return;
    }

    const vh = Math.max(1, window.innerHeight || 900);
    const vw = Math.max(1, window.innerWidth || 1280);
    const bandBottom = vh * 0.88;
    const bandTop = vh * 0.16;
    const bandSpan = Math.max(1, bandBottom - bandTop);

    for (const seam of PROJECT_SEAMS) {
      const elA = document.querySelector<HTMLElement>(seam.fromSelector);
      const elB = document.querySelector<HTMLElement>(seam.toSelector);
      if (!elA || !elB) continue;

      const rA = elA.getBoundingClientRect();
      const rB = elB.getBoundingClientRect();
      if (rA.height <= 0 || rB.height <= 0) continue;

      // Seam Y is the midpoint between section A's bottom and section B's top
      const seamY = (rA.bottom + rB.top) * 0.5;
      if (seamY >= bandTop && seamY <= bandBottom) {
        const progress = clamp01((bandBottom - seamY) / bandSpan);
        if (progress > 0.02 && progress < 0.98) {
          const anchorX = this.resolveAnchorX(elB, vw);
          const anchorY = Math.max(vh * 0.28, Math.min(vh * 0.72, seamY));

          this.overlay.render({
            kind: seam.kind,
            progress,
            direction: this.lastDirection,
            anchorX,
            anchorY,
            reducedMotion: this.reducedMotion,
            now,
          });

          this.updateState({
            active: true,
            kind: seam.kind,
            progress,
            direction: this.lastDirection,
            fromStage: seam.fromStage,
            toStage: seam.toStage,
            suppressed: false,
            reducedMotion: this.reducedMotion,
          });
          return;
        }
      }
    }

    this.overlay.hide();
    this.setInactiveState(false);
  }

  private resolveAnchorX(targetSection: HTMLElement, vw: number): number {
    const vp = targetSection.querySelector<HTMLElement>('.stage-viewport');
    if (vp) {
      const rect = vp.getBoundingClientRect();
      if (rect.width > 10) {
        const cx = rect.left + rect.width * 0.5;
        return Math.max(vw * 0.2, Math.min(vw * 0.8, cx));
      }
    }
    return vw * 0.5;
  }

  private setInactiveState(suppressed: boolean): void {
    if (
      !this.state.active &&
      this.state.suppressed === suppressed &&
      this.state.reducedMotion === this.reducedMotion
    ) {
      return;
    }
    this.updateState({
      active: false,
      kind: null,
      progress: 0,
      direction: this.lastDirection,
      fromStage: null,
      toStage: null,
      suppressed,
      reducedMotion: this.reducedMotion,
    });
  }

  private updateState(next: ProjectTransitionState): void {
    this.state = next;
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.suppressTimer !== null) {
      window.clearTimeout(this.suppressTimer);
      this.suppressTimer = null;
    }
    window.removeEventListener('scroll', this.handleScroll);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('hashchange', this.handleHashChange);
    this.motionQuery?.removeEventListener('change', this.handleMotionChange);
    this.listeners.clear();
    this.overlay.dispose();
  }
}
