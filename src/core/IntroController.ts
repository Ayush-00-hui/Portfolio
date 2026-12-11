export type IntroState =
  | 'LOADING'
  | 'ENCOUNTER'
  | 'APPROACH'
  | 'CHARGING'
  | 'BLAST'
  | 'REVEAL'
  | 'COMPLETE';

export interface IntroSnapshot {
  state: IntroState;
  /** Total elapsed intro time in seconds (0..TOTAL_DURATION). */
  elapsed: number;
  /** Normalized progress within the current state (0..1). */
  stateProgress: number;
  /** Overall normalized progress (0..1). */
  totalProgress: number;
  /** Whether the intro was skipped or bypassed (reduced motion / deep-link hash). */
  skipped: boolean;
  /** Optional comic cue text during CHARGING ("Uh oh."). */
  cueText: string | null;
  /** Controlled camera shake/impulse intensity (0..1), zero when reduced motion. */
  cameraImpulse: number;
  /** Controlled brightening factor (0..1) during CHARGING (no harsh strobe). */
  chargeGlow: number;
  /** Fullscreen block-dissolve opacity/progress (0..1) during BLAST -> REVEAL. */
  dissolveProgress: number;
}

export interface IntroControllerOptions {
  reducedMotion?: boolean;
  initialHash?: string;
  /** Wait for creeper.glb ready before starting ARRIVAL (with safety timeout). */
  waitForReady?: boolean;
  readyTimeoutMs?: number;
  onStateChange?: (snapshot: IntroSnapshot, prevState: IntroState) => void;
  onComplete?: (skipped: boolean) => void;
}

export const INTRO_TIMINGS = {
  ENCOUNTER_END: 1.2,
  APPROACH_END: 2.0,
  CHARGING_END: 2.5,
  BLAST_END: 3.0,
  REVEAL_END: 3.5,
  TOTAL_DURATION: 3.5,
} as const;

/**
 * Independent explicit state machine for the "OH NO." Creeper intro cinematic.
 * States: LOADING -> ARRIVAL -> APPROACH -> CHARGING -> BLAST -> REVEAL -> COMPLETE.
 *
 * Guarantees:
 * - Does not depend on hero remaining the active section.
 * - Plays at most once per fresh homepage navigation.
 * - Preserves direct deep-link hashes by bypassing intro when hash targets another section.
 * - Supports reduced-motion fallback and instant Skip Intro.
 * - Zero audio autoplay.
 */
export class IntroController {
  private state: IntroState = 'LOADING';
  private elapsed = 0;
  private skipped = false;
  private hasPlayed = false;
  private disposed = false;

  private readonly reducedMotion: boolean;
  private readonly onStateChange?: (snapshot: IntroSnapshot, prevState: IntroState) => void;
  private readonly onComplete?: (skipped: boolean) => void;
  private readonly listeners = new Set<(snapshot: IntroSnapshot) => void>();

  private readyTimer: number | null = null;
  private overlayEl: HTMLDivElement | null = null;
  private cueEl: HTMLDivElement | null = null;
  private dissolveCells: HTMLDivElement[] = [];

  constructor(options: IntroControllerOptions = {}) {
    this.reducedMotion =
      options.reducedMotion ??
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    this.onStateChange = options.onStateChange;
    this.onComplete = options.onComplete;

    const hash = (options.initialHash ?? (typeof window !== 'undefined' ? window.location.hash : '')).trim();
    const isDirectSectionHash = hash.length > 1 && hash !== '#hero';

    if (this.reducedMotion || isDirectSectionHash) {
      this.completeImmediately(true);
      return;
    }

    if (options.waitForReady) {
      const timeoutMs = options.readyTimeoutMs ?? 900;
      this.readyTimer = window.setTimeout(() => {
        this.readyTimer = null;
        this.start();
      }, timeoutMs);
    } else {
      this.start();
    }
  }

  /** Called when the 3D Creeper model finishes loading. */
  public notifyModelReady(): void {
    if (this.disposed || this.state !== 'LOADING') return;
    if (this.readyTimer !== null) {
      window.clearTimeout(this.readyTimer);
      this.readyTimer = null;
    }
    this.start();
  }

  /** Transitions from LOADING -> ENCOUNTER once per fresh homepage navigation. */
  public start(): void {
    if (this.disposed || this.hasPlayed || this.state !== 'LOADING') return;
    this.hasPlayed = true;
    this.elapsed = 0;
    this.transitionTo('ENCOUNTER');
  }

  /** Advance the intro state machine by delta seconds. Safe to call even if user scrolled away. */
  public update(dt: number): IntroSnapshot {
    if (this.disposed || this.state === 'COMPLETE' || this.state === 'LOADING') {
      return this.getSnapshot();
    }

    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    this.elapsed = Math.min(this.elapsed + clampedDt, INTRO_TIMINGS.TOTAL_DURATION);

    const nextState = this.resolveStateForTime(this.elapsed);
    if (nextState !== this.state) {
      this.transitionTo(nextState);
    }

    const snap = this.getSnapshot();
    this.syncOverlay(snap);
    this.emit(snap);
    return snap;
  }

  /** Immediately skips the intro and settles in COMPLETE. */
  public skip(): void {
    if (this.disposed || this.state === 'COMPLETE') return;
    this.completeImmediately(true);
  }

  public isComplete(): boolean {
    return this.state === 'COMPLETE';
  }

  public getState(): IntroState {
    return this.state;
  }

  public subscribe(listener: (snapshot: IntroSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Optional DOM overlay for the "Uh oh." comic cue and fullscreen block-dissolve transition.
   * Safe to mount on document.body; automatically removed on COMPLETE or dispose().
   */
  public mountOverlay(host: HTMLElement = document.body): void {
    if (this.disposed || this.state === 'COMPLETE' || this.overlayEl) return;

    const overlay = document.createElement('div');
    overlay.className = 'intro-blast-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:45',
      'pointer-events:none',
      'display:grid',
      'grid-template-columns:repeat(10,1fr)',
      'grid-template-rows:repeat(6,1fr)',
      'overflow:hidden',
    ].join(';');

    this.dissolveCells = [];
    for (let i = 0; i < 60; i++) {
      const cell = document.createElement('div');
      const shade = i % 3 === 0 ? '#142615' : i % 3 === 1 ? '#1c331c' : '#0f1612';
      cell.style.cssText = [
        `background:${shade}`,
        'opacity:0',
        'transform:scale(0.65)',
        'transition:opacity 120ms linear, transform 180ms ease-out',
      ].join(';');
      overlay.appendChild(cell);
      this.dissolveCells.push(cell);
    }

    const cue = document.createElement('div');
    cue.className = 'intro-comic-cue';
    cue.style.cssText = [
      'position:fixed',
      'left:50%',
      'top:22%',
      'transform:translate(-50%,-50%) scale(0.9)',
      'padding:0.45rem 0.9rem',
      'border-radius:999px',
      'background:rgba(15,18,24,0.88)',
      'border:1px solid rgba(110,231,183,0.45)',
      'color:#ecfdf5',
      'font-family:"IBM Plex Mono",monospace',
      'font-size:0.9rem',
      'font-weight:600',
      'letter-spacing:0.04em',
      'opacity:0',
      'pointer-events:none',
      'z-index:46',
      'transition:opacity 140ms ease, transform 160ms ease',
    ].join(';');
    cue.textContent = 'uh oh.';

    host.appendChild(overlay);
    host.appendChild(cue);
    this.overlayEl = overlay;
    this.cueEl = cue;
    this.syncOverlay(this.getSnapshot());
  }

  public getSnapshot(): IntroSnapshot {
    const t = this.elapsed;
    const { ENCOUNTER_END, APPROACH_END, CHARGING_END, BLAST_END, REVEAL_END, TOTAL_DURATION } =
      INTRO_TIMINGS;

    let stateProgress = 1;
    if (this.state === 'LOADING') {
      stateProgress = 0;
    } else if (this.state === 'ENCOUNTER') {
      stateProgress = Math.min(1, t / ENCOUNTER_END);
    } else if (this.state === 'APPROACH') {
      stateProgress = Math.min(1, (t - ENCOUNTER_END) / (APPROACH_END - ENCOUNTER_END));
    } else if (this.state === 'CHARGING') {
      stateProgress = Math.min(1, (t - APPROACH_END) / (CHARGING_END - APPROACH_END));
    } else if (this.state === 'BLAST') {
      stateProgress = Math.min(1, (t - CHARGING_END) / (BLAST_END - CHARGING_END));
    } else if (this.state === 'REVEAL') {
      stateProgress = Math.min(1, (t - BLAST_END) / (REVEAL_END - BLAST_END));
    }

    const cueText = this.state === 'CHARGING' ? 'uh oh.' : null;

    // Controlled brightening (smooth ramp, no harsh strobe)
    const chargeGlow =
      this.state === 'CHARGING' ? Math.sin(stateProgress * Math.PI * 0.5) * 0.85 : 0;

    // Short controlled camera impulse on BLAST
    const cameraImpulse =
      !this.reducedMotion && this.state === 'BLAST'
        ? Math.max(0, 1 - stateProgress * 1.45)
        : 0;

    // Fullscreen block-dissolve transition across BLAST -> REVEAL
    let dissolveProgress = 0;
    if (!this.reducedMotion) {
      if (this.state === 'BLAST') {
        dissolveProgress = Math.min(1, stateProgress * 1.35);
      } else if (this.state === 'REVEAL') {
        dissolveProgress = Math.max(0, 1 - stateProgress * 1.25);
      }
    }

    return {
      state: this.state,
      elapsed: t,
      stateProgress,
      totalProgress: Math.min(1, t / TOTAL_DURATION),
      skipped: this.skipped,
      cueText,
      cameraImpulse,
      chargeGlow,
      dissolveProgress,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.readyTimer !== null) {
      window.clearTimeout(this.readyTimer);
      this.readyTimer = null;
    }
    this.removeOverlay();
    this.listeners.clear();
  }

  private resolveStateForTime(t: number): IntroState {
    if (t < INTRO_TIMINGS.ENCOUNTER_END) return 'ENCOUNTER';
    if (t < INTRO_TIMINGS.APPROACH_END) return 'APPROACH';
    if (t < INTRO_TIMINGS.CHARGING_END) return 'CHARGING';
    if (t < INTRO_TIMINGS.BLAST_END) return 'BLAST';
    if (t < INTRO_TIMINGS.REVEAL_END) return 'REVEAL';
    return 'COMPLETE';
  }

  private completeImmediately(skipped: boolean): void {
    if (this.readyTimer !== null) {
      window.clearTimeout(this.readyTimer);
      this.readyTimer = null;
    }
    this.hasPlayed = true;
    this.skipped = skipped;
    this.elapsed = INTRO_TIMINGS.TOTAL_DURATION;
    this.transitionTo('COMPLETE');
  }

  private transitionTo(next: IntroState): void {
    const prev = this.state;
    if (prev === next) return;
    this.state = next;
    const snap = this.getSnapshot();
    this.syncOverlay(snap);
    this.onStateChange?.(snap, prev);
    this.emit(snap);
    if (next === 'COMPLETE') {
      this.removeOverlay();
      this.onComplete?.(this.skipped);
    }
  }

  private emit(snap: IntroSnapshot): void {
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private syncOverlay(snap: IntroSnapshot): void {
    if (this.cueEl) {
      const showCue = snap.cueText !== null && !this.reducedMotion;
      this.cueEl.style.opacity = showCue ? '1' : '0';
      this.cueEl.style.transform = showCue
        ? 'translate(-50%,-50%) scale(1)'
        : 'translate(-50%,-50%) scale(0.9)';
    }

    if (this.overlayEl) {
      const p = snap.dissolveProgress;
      for (let i = 0; i < this.dissolveCells.length; i++) {
        const cell = this.dissolveCells[i];
        // Deterministic stagger per cell for voxel block-dissolve feel
        const stagger = ((i * 37) % 60) / 60;
        const active = p > stagger * 0.55;
        cell.style.opacity = active ? String(Math.min(0.92, p * 1.1)) : '0';
        cell.style.transform = active ? 'scale(1.02)' : 'scale(0.65)';
      }
    }
  }

  private removeOverlay(): void {
    this.overlayEl?.remove();
    this.cueEl?.remove();
    this.overlayEl = null;
    this.cueEl = null;
    this.dissolveCells = [];
  }
}
