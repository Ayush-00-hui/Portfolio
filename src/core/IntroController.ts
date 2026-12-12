export type IntroState =
  | 'LOADING'
  | 'PLAYING'
  | 'BLAST'
  | 'REVEAL'
  | 'COMPLETE';

export type IntroSubPhase =
  | 'loading'
  | 'arrival'
  | 'encounter'
  | 'suspense'
  | 'blast'
  | 'reveal'
  | 'complete';

export interface IntroSnapshot {
  state: IntroState;
  subPhase: IntroSubPhase;
  /** Total elapsed intro time in seconds (0..TOTAL_DURATION). */
  elapsed: number;
  /** Normalized progress within the current top-level state (0..1). */
  stateProgress: number;
  /** Normalized progress within the current choreography sub-phase (0..1). */
  phaseProgress: number;
  /** Overall normalized progress (0..1). */
  totalProgress: number;
  /** Whether the intro was skipped or bypassed (reduced motion / deep-link hash). */
  skipped: boolean;
  /** Bold humorous comic cue text during suspense ("OH NO."). */
  cueText: string | null;
  /** Controlled camera shake/impulse intensity (0..1), zero when reduced motion. */
  cameraImpulse: number;
  /** Controlled brightening factor (0..1) during suspense (no harsh strobe). */
  chargeGlow: number;
  /** Expanding radial pressure wave progress (0..1) during BLAST. */
  blastWave: number;
  /** Fullscreen block-dissolve shader mask progress (0..1) across BLAST -> REVEAL. */
  dissolveProgress: number;
  /** Identity reveal progress (0..1) during REVEAL -> COMPLETE. */
  revealProgress: number;
}

export interface IntroControllerOptions {
  reducedMotion?: boolean;
  initialHash?: string;
  /** Wait for creeper.glb ready before starting PLAYING (with safety timeout). */
  waitForReady?: boolean;
  readyTimeoutMs?: number;
  /** Use real wall-clock timing (default true) independent of render frame rate or scroll. */
  wallClock?: boolean;
  onStateChange?: (snapshot: IntroSnapshot, prevState: IntroState) => void;
  onComplete?: (skipped: boolean) => void;
}

export const INTRO_TIMINGS = {
  ARRIVAL_END: 0.68,
  ENCOUNTER_END: 1.48,
  PLAYING_END: 2.22,
  BLAST_END: 3.05,
  REVEAL_END: 3.85,
  TOTAL_DURATION: 3.85,
} as const;

/**
 * Wall-clock timed explicit state machine for "THE UNEXPECTED ENCOUNTER" opening cinematic.
 * States: LOADING -> PLAYING -> BLAST -> REVEAL -> COMPLETE (0.0-3.5s).
 *
 * Guarantees:
 * - Independent of scroll position or active section state.
 * - Plays at most once per fresh homepage load/reload.
 * - Bypasses cleanly for direct section #hash links and prefers-reduced-motion.
 * - Zero audio autoplay; full DOM/timer cleanup on complete, skip, or dispose.
 */
export class IntroController {
  private state: IntroState = 'LOADING';
  private elapsed = 0;
  private skipped = false;
  private hasPlayed = false;
  private disposed = false;

  private readonly reducedMotion: boolean;
  private readonly wallClock: boolean;
  private readonly onStateChange?: (snapshot: IntroSnapshot, prevState: IntroState) => void;
  private readonly onComplete?: (skipped: boolean) => void;
  private readonly listeners = new Set<(snapshot: IntroSnapshot) => void>();

  private readyTimer: number | null = null;
  private stalledFallbackTimer: number | null = null;
  private startWallMs: number | null = null;
  private visitedSuspense = false;
  private visitedBlastDissolve = false;
  private visitedReveal = false;

  private overlayRoot: HTMLDivElement | null = null;
  private veilEl: HTMLDivElement | null = null;
  private cueEl: HTMLDivElement | null = null;
  private titleBugEl: HTMLDivElement | null = null;
  private progressBarEl: HTMLDivElement | null = null;

  constructor(options: IntroControllerOptions = {}) {
    this.reducedMotion =
      options.reducedMotion ??
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    this.wallClock = options.wallClock ?? true;
    this.onStateChange = options.onStateChange;
    this.onComplete = options.onComplete;

    const hash = (
      options.initialHash ?? (typeof window !== 'undefined' ? window.location.hash : '')
    ).trim();
    const isDirectSectionHash = hash.length > 1 && hash !== '#hero';

    if (this.reducedMotion || isDirectSectionHash) {
      this.completeImmediately(true);
      return;
    }

    if (options.waitForReady) {
      const timeoutMs = options.readyTimeoutMs ?? 750;
      this.readyTimer = window.setTimeout(() => {
        this.readyTimer = null;
        this.start();
      }, timeoutMs);
    } else {
      this.start();
    }
  }

  /** Called when the 3D Creeper GLB finishes loading (or fails safely). */
  public notifyModelReady(): void {
    if (this.disposed || this.state !== 'LOADING') return;
    if (this.readyTimer !== null) {
      window.clearTimeout(this.readyTimer);
      this.readyTimer = null;
    }
    this.start();
  }

  /** Transitions from LOADING -> PLAYING once per fresh homepage navigation. */
  public start(): void {
    if (this.disposed || this.hasPlayed || this.state !== 'LOADING') return;
    this.hasPlayed = true;
    this.elapsed = 0;
    this.startWallMs = null;
    this.visitedSuspense = false;
    this.visitedBlastDissolve = false;
    this.visitedReveal = false;
    this.transitionTo('PLAYING');
    this.armStalledFallback();
  }

  /**
   * Advance the intro state machine using true 1:1 wall-clock time (0.0-3.5s),
   * while guaranteeing key visual milestones (suspense "OH NO.", blast dissolve, reveal)
   * each render at least one frame even under slow software WebGL.
   */
  public update(dt = 0): IntroSnapshot {
    if (this.disposed || this.state === 'COMPLETE' || this.state === 'LOADING') {
      return this.getSnapshot();
    }

    this.armStalledFallback();

    if (this.wallClock) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (this.startWallMs === null) {
        this.startWallMs = now;
        this.elapsed = 0;
      } else {
        let target = Math.max(0, (now - this.startWallMs) / 1000);
        if (!this.reducedMotion) {
          if (!this.visitedSuspense && target >= INTRO_TIMINGS.PLAYING_END) {
            target = 1.9;
          } else if (!this.visitedBlastDissolve && target >= INTRO_TIMINGS.BLAST_END) {
            target = 2.66;
          } else if (!this.visitedReveal && target >= INTRO_TIMINGS.REVEAL_END) {
            target = 3.18;
          }
        }
        this.elapsed = Math.min(target, INTRO_TIMINGS.TOTAL_DURATION);
      }
    } else {
      const clampedDt = Math.min(Math.max(dt, 0), 0.1);
      this.elapsed = Math.min(this.elapsed + clampedDt, INTRO_TIMINGS.TOTAL_DURATION);
    }

    if (this.elapsed >= INTRO_TIMINGS.ENCOUNTER_END && this.elapsed < INTRO_TIMINGS.PLAYING_END) {
      this.visitedSuspense = true;
    } else if (this.elapsed >= 2.42 && this.elapsed < INTRO_TIMINGS.BLAST_END) {
      this.visitedBlastDissolve = true;
    } else if (this.elapsed >= INTRO_TIMINGS.BLAST_END && this.elapsed < INTRO_TIMINGS.REVEAL_END) {
      this.visitedReveal = true;
    }

    const nextState = this.resolveStateForTime(this.elapsed);
    if (nextState !== this.state) {
      this.transitionTo(nextState);
      if (nextState === 'COMPLETE') {
        return this.getSnapshot();
      }
    }

    const snap = this.getSnapshot();
    this.syncOverlay(snap);
    this.emit(snap);
    return snap;
  }

  /** Immediately skips the intro and settles cleanly in COMPLETE. */
  public skip(): void {
    if (this.disposed || this.state === 'COMPLETE') return;
    this.completeImmediately(true);
  }

  /** Alias for skip() matching external controller API expectations. */
  public skipIntro(): void {
    this.skip();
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
   * Mounts the lightweight cinema HUD ("00 // THE UNEXPECTED ENCOUNTER" micro-kicker
   * and bold "OH NO." suspense cue). Zero interactive controls, pointer-events: none.
   */
  public mountOverlay(host: HTMLElement = document.body): void {
    if (this.disposed || this.state === 'COMPLETE' || this.overlayRoot) return;

    const root = document.createElement('div');
    root.className = 'intro-hud-overlay';
    root.setAttribute('data-intro-overlay', 'true');
    root.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:45',
      'pointer-events:none',
      'overflow:hidden',
    ].join(';');

    const veil = document.createElement('div');
    veil.className = 'intro-blast-veil';
    veil.setAttribute('aria-hidden', 'true');
    veil.style.cssText = [
      'position:fixed',
      'inset:0',
      'background:radial-gradient(circle at 50% 48%, rgba(254, 243, 199, 0.52) 0%, rgba(110, 231, 183, 0.16) 42%, rgba(11, 12, 16, 0) 78%)',
      'opacity:0',
      'pointer-events:none',
      'will-change:opacity, transform',
      'transform:scale(0.92)',
      'transition:none',
    ].join(';');

    const cue = document.createElement('div');
    cue.className = 'intro-comic-cue';
    cue.textContent = 'OH NO.';
    cue.style.cssText = [
      'position:fixed',
      'left:50%',
      'top:clamp(76px, 12vh, 118px)',
      'transform:translate(-50%, -8px) scale(0.76) rotate(-2deg)',
      'padding:0.5rem 1.25rem',
      'border-radius:2px',
      'background:rgba(11, 12, 16, 0.94)',
      'border:1px solid rgba(243, 241, 235, 0.42)',
      'box-shadow:0 16px 38px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(74, 222, 128, 0.35)',
      'color:#f3f1eb',
      'font-family:"Syne", -apple-system, BlinkMacSystemFont, sans-serif',
      'font-size:clamp(1.45rem, 3vw, 2.25rem)',
      'font-weight:800',
      'line-height:1',
      'letter-spacing:-0.025em',
      'white-space:nowrap',
      'opacity:0',
      'pointer-events:none',
      'transition:opacity 65ms ease-out, transform 130ms cubic-bezier(0.16, 1, 0.3, 1)',
    ].join(';');

    const titleBug = document.createElement('div');
    titleBug.className = 'intro-title-bug';
    titleBug.setAttribute('aria-hidden', 'true');
    titleBug.style.cssText = [
      'position:fixed',
      'left:clamp(20px, 4.5vw, 68px)',
      'bottom:clamp(20px, 3.6vh, 36px)',
      'display:flex',
      'flex-direction:column',
      'gap:7px',
      'padding:8px 12px',
      'background:rgba(11, 12, 16, 0.56)',
      'border:1px solid rgba(243, 241, 235, 0.14)',
      'backdrop-filter:blur(4px)',
      'opacity:0',
      'pointer-events:none',
      'transition:opacity 200ms ease',
    ].join(';');

    const label = document.createElement('span');
    label.textContent = '00 // THE UNEXPECTED ENCOUNTER';
    label.style.cssText = [
      'font-family:"IBM Plex Mono", ui-monospace, monospace',
      'font-size:11px',
      'letter-spacing:0.14em',
      'color:rgba(243, 241, 235, 0.84)',
      'text-shadow:0 1px 8px rgba(11, 12, 16, 0.85)',
    ].join(';');

    const track = document.createElement('div');
    track.style.cssText = [
      'width:168px',
      'height:2px',
      'background:rgba(243, 241, 235, 0.18)',
      'overflow:hidden',
    ].join(';');

    const bar = document.createElement('div');
    bar.style.cssText = [
      'width:0%',
      'height:100%',
      'background:#4ade80',
      'transform-origin:left center',
    ].join(';');

    track.appendChild(bar);
    titleBug.append(label, track);
    root.append(veil, cue, titleBug);
    host.appendChild(root);

    this.overlayRoot = root;
    this.veilEl = veil;
    this.cueEl = cue;
    this.titleBugEl = titleBug;
    this.progressBarEl = bar;
    this.syncOverlay(this.getSnapshot());
  }

  public getSnapshot(): IntroSnapshot {
    const t = this.elapsed;
    const {
      ARRIVAL_END,
      ENCOUNTER_END,
      PLAYING_END,
      BLAST_END,
      REVEAL_END,
      TOTAL_DURATION,
    } = INTRO_TIMINGS;

    let subPhase: IntroSubPhase = 'loading';
    let stateProgress = 0;
    let phaseProgress = 0;

    if (this.state === 'LOADING') {
      subPhase = 'loading';
      stateProgress = 0;
      phaseProgress = 0;
    } else if (this.state === 'PLAYING') {
      stateProgress = clamp01(t / PLAYING_END);
      if (t < ARRIVAL_END) {
        subPhase = 'arrival';
        phaseProgress = clamp01(t / ARRIVAL_END);
      } else if (t < ENCOUNTER_END) {
        subPhase = 'encounter';
        phaseProgress = clamp01((t - ARRIVAL_END) / (ENCOUNTER_END - ARRIVAL_END));
      } else {
        subPhase = 'suspense';
        phaseProgress = clamp01((t - ENCOUNTER_END) / (PLAYING_END - ENCOUNTER_END));
      }
    } else if (this.state === 'BLAST') {
      subPhase = 'blast';
      stateProgress = clamp01((t - PLAYING_END) / (BLAST_END - PLAYING_END));
      phaseProgress = stateProgress;
    } else if (this.state === 'REVEAL') {
      subPhase = 'reveal';
      stateProgress = clamp01((t - BLAST_END) / (REVEAL_END - BLAST_END));
      phaseProgress = stateProgress;
    } else {
      subPhase = 'complete';
      stateProgress = 1;
      phaseProgress = 1;
    }

    const cueText = subPhase === 'suspense' ? 'OH NO.' : null;

    // Smooth controlled brightness build during suspense (zero harsh strobe)
    const chargeGlow =
      subPhase === 'suspense'
        ? Math.min(
            0.88,
            Math.pow(Math.sin(phaseProgress * Math.PI * 0.5), 1.15) * 0.78 +
              Math.max(0, Math.sin(phaseProgress * Math.PI * 3)) * 0.08
          )
        : 0;

    // Damped impact wave easing smoothly on BLAST
    const cameraImpulse =
      !this.reducedMotion && this.state === 'BLAST'
        ? Math.exp(-stateProgress * 4.8) * Math.sin((1 - stateProgress * 0.75) * Math.PI * 0.5)
        : 0;

    // Expanding pressure wave across BLAST -> REVEAL
    const blastWave =
      !this.reducedMotion && this.state === 'BLAST'
        ? clamp01(1 - Math.pow(1 - stateProgress, 2.2))
        : this.state === 'REVEAL'
          ? 1
          : 0;

    // Continuous smooth radial dissolve across BLAST (0..0.78) -> REVEAL (0.78..1.0)
    let dissolveProgress = 0;
    if (!this.reducedMotion) {
      if (this.state === 'BLAST') {
        const s = clamp01((stateProgress - 0.1) / 0.9);
        dissolveProgress = s * s * (3 - 2 * s) * 0.78;
      } else if (this.state === 'REVEAL') {
        const s = clamp01(stateProgress / 0.58);
        const eased = 1 - Math.pow(1 - s, 2.4);
        dissolveProgress = 0.78 + eased * 0.22;
      } else if (this.state === 'COMPLETE') {
        dissolveProgress = 1;
      }
    }

    const revealProgress =
      this.state === 'REVEAL' ? stateProgress : this.state === 'COMPLETE' ? 1 : 0;

    return {
      state: this.state,
      subPhase,
      elapsed: t,
      stateProgress,
      phaseProgress,
      totalProgress: clamp01(t / TOTAL_DURATION),
      skipped: this.skipped,
      cueText,
      cameraImpulse: Math.max(0, cameraImpulse),
      chargeGlow,
      blastWave,
      dissolveProgress,
      revealProgress,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelTimers();
    this.removeOverlay();
    this.listeners.clear();
  }

  private armStalledFallback(): void {
    if (!this.wallClock || typeof window === 'undefined' || this.disposed || this.state === 'COMPLETE') {
      return;
    }
    if (this.stalledFallbackTimer !== null) {
      window.clearTimeout(this.stalledFallbackTimer);
    }
    // Only fires if external update() stops completely (e.g. WebGL paused/unavailable) for >3.5s.
    this.stalledFallbackTimer = window.setTimeout(() => {
      this.stalledFallbackTimer = null;
      if (!this.disposed && this.state !== 'COMPLETE') {
        this.completeImmediately(false);
      }
    }, 3500);
  }

  private cancelTimers(): void {
    if (this.readyTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.readyTimer);
      this.readyTimer = null;
    }
    if (this.stalledFallbackTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.stalledFallbackTimer);
      this.stalledFallbackTimer = null;
    }
  }

  private resolveStateForTime(t: number): IntroState {
    if (t < INTRO_TIMINGS.PLAYING_END) return 'PLAYING';
    if (t < INTRO_TIMINGS.BLAST_END) return 'BLAST';
    if (t < INTRO_TIMINGS.REVEAL_END) return 'REVEAL';
    return 'COMPLETE';
  }

  private completeImmediately(skipped: boolean): void {
    this.cancelTimers();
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
      this.cancelTimers();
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
      if (showCue) {
        this.cueEl.textContent = snap.cueText;
        this.cueEl.style.transition =
          'opacity 65ms ease-out, transform 130ms cubic-bezier(0.16, 1, 0.3, 1)';
      } else {
        this.cueEl.style.transition = 'none';
      }
      this.cueEl.style.opacity = showCue ? '1' : '0';
      this.cueEl.style.transform = showCue
        ? 'translate(-50%, 0) scale(1) rotate(-1.5deg)'
        : 'translate(-50%, -8px) scale(0.76) rotate(-2deg)';
    }

    if (this.veilEl) {
      let veilOpacity = 0;
      let veilScale = 1;
      if (!this.reducedMotion && this.state === 'BLAST') {
        const p = snap.stateProgress;
        veilOpacity = Math.sin(Math.min(1, p / 0.55) * Math.PI * 0.5) * 0.48 * (1 - p * 0.45);
        veilScale = 0.92 + p * 0.28;
      } else if (!this.reducedMotion && this.state === 'REVEAL') {
        const fade = Math.max(0, 1 - snap.stateProgress / 0.6);
        veilOpacity = 0.26 * fade * fade;
        veilScale = 1.2 + snap.stateProgress * 0.15;
      }
      this.veilEl.style.opacity = veilOpacity.toFixed(3);
      this.veilEl.style.transform = `scale(${veilScale.toFixed(3)})`;
    }

    if (this.titleBugEl && this.progressBarEl) {
      const showBug =
        !this.reducedMotion && (snap.state === 'LOADING' || snap.state === 'PLAYING');
      this.titleBugEl.style.transition = showBug ? 'opacity 140ms ease' : 'none';
      this.titleBugEl.style.opacity = showBug ? '1' : '0';
      this.progressBarEl.style.width = `${(snap.totalProgress * 100).toFixed(1)}%`;
    }
  }

  private removeOverlay(): void {
    this.overlayRoot?.remove();
    this.overlayRoot = null;
    this.veilEl = null;
    this.cueEl = null;
    this.titleBugEl = null;
    this.progressBarEl = null;
  }
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
