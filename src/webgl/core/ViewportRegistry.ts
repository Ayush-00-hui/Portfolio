import type { StageId, ViewportRect } from './types';

export type ViewportResizeListener = (id: StageId, rect: ViewportRect) => void;

/**
 * Tracks section-owned DOM viewport containers, measures their live screen rects,
 * determines offscreen visibility, and notifies scenes on container resize.
 */
export class ViewportRegistry {
  private readonly containers = new Map<StageId, HTMLElement>();
  private readonly lastSizes = new Map<StageId, { w: number; h: number; dpr: number }>();
  private readonly listeners = new Set<ViewportResizeListener>();
  private readonly resizeObserver: ResizeObserver | null;
  private maxDpr = 2;

  constructor(maxDpr = 2) {
    this.maxDpr = maxDpr;
    this.resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            for (const entry of entries) {
              const target = entry.target as HTMLElement;
              for (const [id, el] of this.containers.entries()) {
                if (el === target) {
                  this.checkAndNotifyResize(id);
                }
              }
            }
          })
        : null;
  }

  public setMaxDpr(maxDpr: number): void {
    this.maxDpr = maxDpr;
  }

  public register(id: StageId, element: HTMLElement): void {
    const existing = this.containers.get(id);
    if (existing && this.resizeObserver) {
      this.resizeObserver.unobserve(existing);
    }
    this.containers.set(id, element);
    this.resizeObserver?.observe(element);
    this.checkAndNotifyResize(id);
  }

  public unregister(id: StageId): void {
    const el = this.containers.get(id);
    if (el && this.resizeObserver) {
      this.resizeObserver.unobserve(el);
    }
    this.containers.delete(id);
    this.lastSizes.delete(id);
  }

  public getStageIds(): StageId[] {
    return Array.from(this.containers.keys());
  }

  public getContainer(id: StageId): HTMLElement | undefined {
    return this.containers.get(id);
  }

  public onResize(listener: ViewportResizeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public getDpr(): number {
    return Math.min(window.devicePixelRatio || 1, this.maxDpr);
  }

  public measure(id: StageId): ViewportRect | null {
    const el = this.containers.get(id);
    if (!el) return null;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return {
        left: 0,
        top: 0,
        width: 0,
        height: 0,
        bottom: 0,
        right: 0,
        dpr: this.getDpr(),
        aspect: 1,
        visible: false,
      };
    }

    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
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
      dpr: this.getDpr(),
      aspect: r.height > 0 ? r.width / r.height : 1,
      visible,
    };
  }

  public checkAllResizes(): void {
    for (const id of this.containers.keys()) {
      this.checkAndNotifyResize(id);
    }
  }

  private checkAndNotifyResize(id: StageId): void {
    const rect = this.measure(id);
    if (!rect || rect.width < 2 || rect.height < 2) return;
    const prev = this.lastSizes.get(id);
    const rw = Math.round(rect.width);
    const rh = Math.round(rect.height);
    if (!prev || prev.w !== rw || prev.h !== rh || prev.dpr !== rect.dpr) {
      this.lastSizes.set(id, { w: rw, h: rh, dpr: rect.dpr });
      for (const fn of this.listeners) {
        fn(id, rect);
      }
    }
  }

  public dispose(): void {
    this.resizeObserver?.disconnect();
    this.containers.clear();
    this.lastSizes.clear();
    this.listeners.clear();
  }
}
