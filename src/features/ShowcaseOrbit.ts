import { StudioAudio } from '../audio/StudioAudio';

const SHOWCASE_STOPS = ['hero', 'territory', 'ulpin', 'robot', 'credentials', 'contact'] as const;

/**
 * Cinematic Ambient Showcase / Screensaver Mode:
 * Cycles cleanly through Midnight Studio 3D stages on an automatic timer,
 * dimming non-essential distraction HUD and stopping immediately on any user input.
 */
export class ShowcaseOrbitController {
  private active = false;
  private idx = 0;
  private timerId: number | null = null;
  private readonly navigateTo: (id: string) => void;
  private readonly onStateChange?: (active: boolean) => void;

  constructor(opts: {
    navigateTo: (id: string) => void;
    onStateChange?: (active: boolean) => void;
  }) {
    this.navigateTo = opts.navigateTo;
    this.onStateChange = opts.onStateChange;
  }

  public isActive(): boolean {
    return this.active;
  }

  public start(): void {
    if (this.active) return;
    this.active = true;
    this.idx = 0;
    document.body.classList.add('showcase-orbit-active');
    this.onStateChange?.(true);
    StudioAudio.playToggleClick();

    this.navigateTo(SHOWCASE_STOPS[this.idx]);
    this.timerId = window.setInterval(() => {
      if (!this.active) return;
      this.idx = (this.idx + 1) % SHOWCASE_STOPS.length;
      this.navigateTo(SHOWCASE_STOPS[this.idx]);
    }, 3400);

    window.addEventListener('wheel', this.cancelOnInput, { passive: true, once: true });
    window.addEventListener('pointerdown', this.cancelOnUserTap, { passive: true });
    window.addEventListener('keydown', this.cancelOnKey);
  }

  public stop(): void {
    if (!this.active) return;
    this.active = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    window.removeEventListener('wheel', this.cancelOnInput);
    window.removeEventListener('pointerdown', this.cancelOnUserTap);
    window.removeEventListener('keydown', this.cancelOnKey);
    document.body.classList.remove('showcase-orbit-active');
    this.onStateChange?.(false);
  }

  public toggle(force?: boolean): boolean {
    const next = force !== undefined ? force : !this.active;
    if (next) this.start();
    else this.stop();
    return this.active;
  }

  private cancelOnInput = (): void => {
    this.stop();
  };

  private cancelOnUserTap = (e: Event): void => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('#cs-showcase-btn, #showcase-stop-pill')) return;
    this.stop();
  };

  private cancelOnKey = (e: KeyboardEvent): void => {
    if (e.key === 'Shift') return;
    this.stop();
  };

  public dispose(): void {
    this.stop();
  }
}
