import type { NavigationController } from './NavigationController';

export interface DirectorStep {
  stage: 'hero' | 'territory' | 'ulpin' | 'robot' | 'after-hours' | 'credentials' | 'contact';
  label: string;
  caption: string;
  durationMs: number;
}

const TOUR_STEPS: readonly DirectorStep[] = [
  {
    stage: 'hero',
    label: '01 / MIDNIGHT ROOM',
    caption: 'Interactive 3D developer desk with live monitor previews, studio terminal & atmosphere lighting.',
    durationMs: 4200,
  },
  {
    stage: 'territory',
    label: '02 / TERRITORY RUNNER',
    caption: 'GPS loop-closure conquest simulation paired with synthetic trajectory ML evaluation.',
    durationMs: 4500,
  },
  {
    stage: 'ulpin',
    label: '03 / 3D ULPIN',
    caption: 'Volumetric cadastral building twin with floor explosion, section-cut plane & subsurface utilities.',
    durationMs: 4500,
  },
  {
    stage: 'robot',
    label: '04 / COMPANION ROBOT',
    caption: 'Expressive ceramic companion concept with 10 OLED emotions & internal engineering assembly.',
    durationMs: 4500,
  },
  {
    stage: 'after-hours',
    label: '05 / MIDNIGHT RADIO',
    caption: 'Compact YouTube Music listening lounge with animated cats and hidden interactive moments.',
    durationMs: 3800,
  },
  {
    stage: 'credentials',
    label: '06 / ACHIEVEMENT VAULT',
    caption: 'Click-to-load verified credentials and competition honors.',
    durationMs: 3600,
  },
  {
    stage: 'contact',
    label: '07 / CLOSING CTA',
    caption: 'Built with curiosity and deliberate engineering — direct email, résumé & links.',
    durationMs: 4000,
  },
];

/**
 * Optional, user-initiated Guided Portfolio Tour ("Director Mode").
 * Never autoplays on load, never autoplays audio/music, and exits immediately
 * on Escape, manual Exit click, or Plain View toggle.
 */
export class DirectorController {
  private readonly nav: NavigationController;
  private readonly banner: HTMLElement | null;
  private readonly labelEl: HTMLElement | null;
  private readonly captionEl: HTMLElement | null;
  private readonly nextBtn: HTMLButtonElement | null;
  private readonly stopBtn: HTMLButtonElement | null;

  private active = false;
  private index = 0;
  private timerId: number | null = null;

  constructor(nav: NavigationController) {
    this.nav = nav;
    this.banner = document.getElementById('director-banner');
    this.labelEl = document.getElementById('director-step-label');
    this.captionEl = document.getElementById('director-caption');
    this.nextBtn = document.getElementById('director-next-btn') as HTMLButtonElement | null;
    this.stopBtn = document.getElementById('director-exit-btn') as HTMLButtonElement | null;

    this.nextBtn?.addEventListener('click', () => this.advance());
    this.stopBtn?.addEventListener('click', () => this.stop());
    window.addEventListener('keydown', this.handleKey);
  }

  private handleKey = (e: KeyboardEvent): void => {
    if (this.active && e.key === 'Escape') {
      e.preventDefault();
      this.stop();
    }
  };

  public isActive(): boolean {
    return this.active;
  }

  public start(): void {
    if (this.active) return;
    if (document.body.classList.contains('plain-view')) {
      this.nav.setPlainView(false);
    }
    this.active = true;
    this.index = 0;
    document.body.classList.add('director-active');
    if (this.banner) this.banner.hidden = false;
    this.applyCurrentStep();
  }

  public advance(): void {
    if (!this.active) return;
    if (this.index + 1 >= TOUR_STEPS.length) {
      this.stop();
      return;
    }
    this.index++;
    this.applyCurrentStep();
  }

  private applyCurrentStep(): void {
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    const step = TOUR_STEPS[this.index];
    if (!step) {
      this.stop();
      return;
    }

    if (this.labelEl) this.labelEl.textContent = step.label;
    if (this.captionEl) this.captionEl.textContent = step.caption;
    if (this.nextBtn) {
      this.nextBtn.textContent = this.index + 1 >= TOUR_STEPS.length ? 'Finish' : 'Next →';
    }

    this.nav.scrollToSection(step.stage, 'smooth');
    this.timerId = window.setTimeout(() => {
      if (this.active) this.advance();
    }, step.durationMs);
  }

  public stop(): void {
    this.active = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    document.body.classList.remove('director-active');
    if (this.banner) this.banner.hidden = true;
  }

  public dispose(): void {
    this.stop();
    window.removeEventListener('keydown', this.handleKey);
  }
}
