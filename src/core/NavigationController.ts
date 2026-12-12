import {
  WORK_CHAPTER_IDS,
  type StageId,
  type WorkChapterId,
} from '../webgl/core/types';
import type { SectionLifecycle } from './SectionLifecycle';

export type CaseStudyId = 'territory-runner' | '3d-ulpin';

export interface NavigationCallbacks {
  onStageSync: (stage: StageId) => void;
  onChapterNavigate?: (chapter: WorkChapterId, behavior: ScrollBehavior) => void;
  onOpenCaseStudy: (id: CaseStudyId) => void;
  onCloseCaseStudy: () => void;
  onPlainViewChange: (enabled: boolean) => void;
  onDirectHashLoad?: (hash: string) => void;
}

const VALID_SECTION_HASHES = new Set([
  '#hero',
  '#who-i-am',
  '#selected-work',
  '#territory',
  '#ulpin',
  '#robot',
  '#after-hours',
  '#experience',
  '#credentials',
  '#contact',
]);

const WORK_CHAPTER_SET = new Set<string>(WORK_CHAPTER_IDS);

function isWorkChapter(id: string): id is WorkChapterId {
  return WORK_CHAPTER_SET.has(id);
}

/**
 * Coordinates hash navigation, sticky exhibition chapter anchor jumps
 * (`#territory`, `#ulpin`, `#robot`), reload-at-hash, browser history,
 * case study modal hash restoration, and Plain View mode.
 */
export class NavigationController {
  private readonly lifecycle: SectionLifecycle;
  private readonly callbacks: NavigationCallbacks;
  private readonly navLinks: NodeListOf<HTMLAnchorElement>;
  private restoreStudyHash: string | null = null;
  private currentWorkChapter: WorkChapterId = 'territory';
  private initialAnchorTimers: number[] = [];
  private disposed = false;

  constructor(lifecycle: SectionLifecycle, callbacks: NavigationCallbacks) {
    this.lifecycle = lifecycle;
    this.callbacks = callbacks;
    this.navLinks = document.querySelectorAll<HTMLAnchorElement>('.nav-link');

    this.lifecycle.onStageChange((stage) => {
      this.updateNavHighlight(stage);
      this.callbacks.onStageSync(stage);
    });

    document.addEventListener('click', this.handleAnchorClick);
    window.addEventListener('hashchange', this.handleHashChange);
    window.addEventListener('popstate', this.handleHashChange);

    this.handleInitialHash();
  }

  public setCurrentWorkChapter(chapter: WorkChapterId): void {
    this.currentWorkChapter = chapter;
  }

  private updateNavHighlight(stage: StageId): void {
    const inWork =
      stage === 'selected-work' ||
      stage === 'territory' ||
      stage === 'ulpin' ||
      stage === 'robot';
    this.navLinks.forEach((link) => {
      const sec = link.getAttribute('data-sec');
      const isActive =
        sec === stage ||
        (inWork && (sec === 'selected-work' || sec === 'territory'));
      link.classList.toggle('active', isActive);
    });
  }

  private handleAnchorClick = (e: MouseEvent): void => {
    if (this.disposed || e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;

    const anchor = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!anchor) return;

    const hash = anchor.getAttribute('href') || '';
    if (!VALID_SECTION_HASHES.has(hash)) return;

    e.preventDefault();
    const id = hash.slice(1);
    if (window.location.hash !== hash) {
      history.pushState(null, '', hash);
    }
    this.scrollToSection(id, 'smooth');
  };

  private anchorInitialTarget(hash: string, id: string): void {
    const apply = () => {
      if (this.disposed || window.location.hash !== hash) return;
      this.scrollToSection(id, 'auto');
      this.lifecycle.recompute(true);
    };

    apply();
    requestAnimationFrame(apply);
    const t = window.setTimeout(apply, 75);
    this.initialAnchorTimers.push(t);
    if (document.readyState !== 'complete') {
      window.addEventListener('load', apply, { once: true });
    }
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
      this.anchorInitialTarget(hash, 'territory');
      this.callbacks.onOpenCaseStudy('territory-runner');
      return;
    }

    if (hash === '#case-study=3d-ulpin') {
      this.restoreStudyHash = '#ulpin';
      this.anchorInitialTarget(hash, 'ulpin');
      this.callbacks.onOpenCaseStudy('3d-ulpin');
      return;
    }

    if (VALID_SECTION_HASHES.has(hash)) {
      const id = hash.slice(1);
      this.anchorInitialTarget(hash, id);
    }
  }

  private handleHashChange = (): void => {
    if (this.disposed) return;
    const hash = window.location.hash;

    if (hash === '#case-study=territory-runner') {
      this.restoreStudyHash = '#territory';
      this.callbacks.onOpenCaseStudy('territory-runner');
      return;
    }
    if (hash === '#case-study=3d-ulpin') {
      this.restoreStudyHash = '#ulpin';
      this.callbacks.onOpenCaseStudy('3d-ulpin');
      return;
    }

    this.callbacks.onCloseCaseStudy();
    if (VALID_SECTION_HASHES.has(hash)) {
      const id = hash.slice(1);
      const syncHashScroll = () => {
        if (!this.disposed && window.location.hash === hash) {
          this.scrollToSection(id, 'auto');
          this.lifecycle.recompute(true);
        }
      };
      syncHashScroll();
      requestAnimationFrame(syncHashScroll);
      this.initialAnchorTimers.push(window.setTimeout(syncHashScroll, 50));
    }
    this.lifecycle.recompute(true);
  };

  public scrollToSection(id: string, behavior: ScrollBehavior = 'smooth'): void {
    // 'instant' overrides CSS `html { scroll-behavior: smooth }` whereas 'auto' does not.
    const domBehavior: ScrollBehavior =
      behavior === 'auto' ? ('instant' as ScrollBehavior) : behavior;

    if (isWorkChapter(id)) {
      this.currentWorkChapter = id;
      this.callbacks.onChapterNavigate?.(id, behavior);
      const stepEl = document.querySelector<HTMLElement>(`[data-chapter-step="${id}"]`);
      if (stepEl && stepEl.getBoundingClientRect().height > 2) {
        const targetY = stepEl.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: Math.max(0, targetY), behavior: domBehavior });
        return;
      }
    }

    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: domBehavior, block: 'start' });
  }

  public openCaseStudy(id: CaseStudyId): void {
    if (id === '3d-ulpin') {
      this.restoreStudyHash = '#ulpin';
    } else if (id === 'territory-runner') {
      this.restoreStudyHash = '#territory';
    } else {
      const currentHash = window.location.hash;
      this.restoreStudyHash = VALID_SECTION_HASHES.has(currentHash)
        ? currentHash
        : `#${this.currentWorkChapter}`;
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
    for (const t of this.initialAnchorTimers) {
      window.clearTimeout(t);
    }
    this.initialAnchorTimers = [];
    document.removeEventListener('click', this.handleAnchorClick);
    window.removeEventListener('hashchange', this.handleHashChange);
    window.removeEventListener('popstate', this.handleHashChange);
  }
}
