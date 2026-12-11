import type { StageId } from '../webgl/core/types';
import type { SectionLifecycle } from './SectionLifecycle';

export type CaseStudyId = 'territory-runner' | '3d-ulpin';

export interface NavigationCallbacks {
  onStageSync: (stage: StageId) => void;
  onOpenCaseStudy: (id: CaseStudyId) => void;
  onCloseCaseStudy: () => void;
  onPlainViewChange: (enabled: boolean) => void;
  onDirectHashLoad?: (hash: string) => void;
}

const VALID_SECTION_HASHES = new Set([
  '#hero',
  '#who-i-am',
  '#territory',
  '#ulpin',
  '#robot',
  '#after-hours',
  '#experience',
  '#contact',
]);

/**
 * Coordinates hash navigation, reload-at-hash, browser history (back/forward),
 * case study modal hash restoration, and Plain View mode.
 */
export class NavigationController {
  private readonly lifecycle: SectionLifecycle;
  private readonly callbacks: NavigationCallbacks;
  private readonly navLinks: NodeListOf<HTMLAnchorElement>;
  private restoreStudyHash: string | null = null;
  private disposed = false;

  constructor(lifecycle: SectionLifecycle, callbacks: NavigationCallbacks) {
    this.lifecycle = lifecycle;
    this.callbacks = callbacks;
    this.navLinks = document.querySelectorAll<HTMLAnchorElement>('.nav-link');

    this.lifecycle.onStageChange((stage) => {
      this.updateNavHighlight(stage);
      this.callbacks.onStageSync(stage);
    });

    window.addEventListener('hashchange', this.handleHashChange);
    window.addEventListener('popstate', this.handleHashChange);

    this.handleInitialHash();
  }

  private updateNavHighlight(stage: StageId): void {
    this.navLinks.forEach((link) => {
      const sec = link.getAttribute('data-sec');
      const isActive =
        sec === stage ||
        (sec === 'territory' && (stage === 'ulpin' || stage === 'robot'));
      link.classList.toggle('active', isActive);
    });
  }

  private handleInitialHash(): void {
    const hash = window.location.hash;
    if (!hash) {
      this.lifecycle.recompute(true);
      return;
    }

    this.callbacks.onDirectHashLoad?.(hash);

    if (hash === '#case-study=territory-runner') {
      this.restoreStudyHash = '#territory';
      this.scrollToSection('territory', 'auto');
      this.callbacks.onOpenCaseStudy('territory-runner');
      return;
    }

    if (hash === '#case-study=3d-ulpin') {
      this.restoreStudyHash = '#ulpin';
      this.scrollToSection('ulpin', 'auto');
      this.callbacks.onOpenCaseStudy('3d-ulpin');
      return;
    }

    if (VALID_SECTION_HASHES.has(hash)) {
      const id = hash.slice(1);
      requestAnimationFrame(() => {
        this.scrollToSection(id, 'auto');
        this.lifecycle.recompute(true);
      });
    }
  }

  private handleHashChange = (): void => {
    if (this.disposed) return;
    const hash = window.location.hash;

    if (hash === '#case-study=territory-runner') {
      this.restoreStudyHash = this.restoreStudyHash ?? '#territory';
      this.callbacks.onOpenCaseStudy('territory-runner');
      return;
    }
    if (hash === '#case-study=3d-ulpin') {
      this.restoreStudyHash = this.restoreStudyHash ?? '#ulpin';
      this.callbacks.onOpenCaseStudy('3d-ulpin');
      return;
    }

    this.callbacks.onCloseCaseStudy();
    if (VALID_SECTION_HASHES.has(hash)) {
      const id = hash.slice(1);
      this.scrollToSection(id, 'smooth');
    }
    this.lifecycle.recompute(true);
  };

  public scrollToSection(id: string, behavior: ScrollBehavior = 'smooth'): void {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior, block: 'start' });
  }

  public openCaseStudy(id: CaseStudyId): void {
    const currentHash = window.location.hash;
    if (VALID_SECTION_HASHES.has(currentHash)) {
      this.restoreStudyHash = currentHash;
    } else {
      this.restoreStudyHash = id === '3d-ulpin' ? '#ulpin' : '#territory';
    }

    const targetHash = `#case-study=${id}`;
    if (window.location.hash !== targetHash) {
      history.pushState(null, '', targetHash);
    }
    this.callbacks.onOpenCaseStudy(id);
  }

  public closeCaseStudy(defaultId?: CaseStudyId): void {
    this.callbacks.onCloseCaseStudy();
    const hash = window.location.hash;
    if (hash.startsWith('#case-study=')) {
      const fallback =
        hash === '#case-study=3d-ulpin' || defaultId === '3d-ulpin'
          ? '#ulpin'
          : '#territory';
      const restore = this.restoreStudyHash || fallback;
      this.restoreStudyHash = null;
      history.replaceState(null, '', restore);
    }
  }

  public setPlainView(enabled: boolean): void {
    document.body.classList.toggle('plain-view', enabled);
    this.callbacks.onPlainViewChange(enabled);
    requestAnimationFrame(() => {
      this.lifecycle.recompute(true);
    });
  }

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('hashchange', this.handleHashChange);
    window.removeEventListener('popstate', this.handleHashChange);
  }
}
