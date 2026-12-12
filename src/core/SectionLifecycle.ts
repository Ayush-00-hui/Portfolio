import type { StageId } from '../webgl/core/types';

export type StageChangeListener = (stage: StageId) => void;

/**
 * Deterministic scroll & resize-driven top-level section lifecycle manager.
 * Tracks top-level `[data-stage]` page sections (`hero`, `who-i-am`,
 * `selected-work`, `after-hours`, `experience`, `contact`) without colliding
 * with sticky sub-chapters inside `#selected-work`.
 */
export class SectionLifecycle {
  private readonly sections: HTMLElement[];
  private readonly listeners = new Set<StageChangeListener>();
  private activeStage: StageId = 'hero';
  private overrideStage: StageId | null = null;
  private rafPending = false;
  private disposed = false;

  constructor(selector = 'main > [data-stage]') {
    this.sections = Array.from(document.querySelectorAll<HTMLElement>(selector));
    this.bindEvents();
    this.recompute();
  }

  private bindEvents(): void {
    window.addEventListener('scroll', this.scheduleRecompute, { passive: true });
    window.addEventListener('resize', this.scheduleRecompute, { passive: true });
  }

  private scheduleRecompute = (): void => {
    if (this.disposed || this.rafPending) return;
    this.rafPending = true;
    requestAnimationFrame(() => {
      this.rafPending = false;
      if (!this.disposed) this.recompute();
    });
  };

  public onStageChange(listener: StageChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public getActiveStage(): StageId {
    return this.overrideStage ?? this.activeStage;
  }

  public setOverrideStage(stage: StageId | null): void {
    this.overrideStage = stage;
    if (stage) {
      this.notify(stage);
    } else {
      this.recompute(true);
    }
  }

  public recompute(forceNotify = false): StageId {
    if (this.overrideStage) {
      if (forceNotify) this.notify(this.overrideStage);
      return this.overrideStage;
    }
    if (this.sections.length === 0) return this.activeStage;

    const vh = window.innerHeight || 900;
    const scrollY = window.scrollY;
    const docH = document.documentElement.scrollHeight;

    let resolved: StageId = this.activeStage;

    if (scrollY <= 4) {
      resolved = (this.sections[0].getAttribute('data-stage') as StageId) || 'hero';
    } else if (vh + scrollY >= docH - 4) {
      const last = this.sections[this.sections.length - 1];
      resolved = (last.getAttribute('data-stage') as StageId) || 'contact';
    } else {
      const headerEl = document.querySelector<HTMLElement>('.top-bar');
      const headerH = headerEl ? headerEl.getBoundingClientRect().height : 64;
      const anchorY = headerH + (vh - headerH) * 0.35;

      let bestDist = Infinity;
      for (const el of this.sections) {
        const rect = el.getBoundingClientRect();
        if (rect.height <= 0) continue;

        if (rect.top <= anchorY && rect.bottom >= anchorY) {
          resolved = (el.getAttribute('data-stage') as StageId) || resolved;
          bestDist = 0;
          break;
        }

        const center = (rect.top + rect.bottom) * 0.5;
        const dist = Math.abs(center - anchorY);
        if (dist < bestDist) {
          bestDist = dist;
          resolved = (el.getAttribute('data-stage') as StageId) || resolved;
        }
      }
    }

    if (resolved !== this.activeStage || forceNotify) {
      this.activeStage = resolved;
      this.notify(resolved);
    }
    return this.activeStage;
  }

  private notify(stage: StageId): void {
    for (const listener of this.listeners) {
      listener(stage);
    }
  }

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('scroll', this.scheduleRecompute);
    window.removeEventListener('resize', this.scheduleRecompute);
    this.listeners.clear();
  }
}
