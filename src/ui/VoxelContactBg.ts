/**
 * Lightweight offscreen-paused 2D canvas background for #contact:
 * Drifting voxel pixels gradually assemble into a minimalist mail-envelope & node
 * constellation on the right margin, keeping Contact buttons dominant and uncluttered.
 */
export class VoxelContactBg {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly reducedMotion: boolean;
  private rafId: number | null = null;
  private observer: IntersectionObserver | null = null;
  private isVisible = false;
  private phase = 0;

  private readonly nodes: {
    homeX: number;
    homeY: number;
    startX: number;
    startY: number;
    size: number;
    color: string;
    delay: number;
  }[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.buildEnvelopeVoxels();
    this.draw(this.reducedMotion ? 1 : 0);

    if (!this.reducedMotion && 'IntersectionObserver' in window) {
      this.observer = new IntersectionObserver(
        (entries) => {
          this.isVisible = entries.some((e) => e.isIntersecting);
          if (this.isVisible) this.start();
          else this.stop();
        },
        { threshold: 0.05 }
      );
      this.observer.observe(canvas);
    } else if (!this.reducedMotion) {
      this.isVisible = true;
      this.start();
    }
  }

  private buildEnvelopeVoxels(): void {
    // Minimal architectural studio closing detail (tucked on far right margin, clear of copy):
    // restrained hanging desk lamp silhouette + subtle settling ember & warm glow fade
    const addSeg = (x0: number, y0: number, x1: number, y1: number, steps: number, col: string) => {
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const hx = x0 + (x1 - x0) * t;
        const hy = y0 + (y1 - y0) * t;
        const seed = Math.sin((hx * 73 + hy * 139) * 19.7) * 0.5 + 0.5;
        this.nodes.push({
          homeX: hx,
          homeY: hy,
          startX: hx - 0.08 - seed * 0.06,
          startY: hy + (seed - 0.5) * 0.08,
          size: i % 3 === 0 ? 4 : 3,
          color: col,
          delay: (1 - hx) * 0.22,
        });
      }
    };

    const bronze = 'rgba(181, 155, 117, 0.42)';
    const slate = 'rgba(164, 166, 170, 0.22)';
    const ember = 'rgba(181, 155, 117, 0.18)';

    // Right-margin minimalist architect lamp & desk edge
    addSeg(0.76, 0.72, 0.94, 0.72, 8, slate);
    addSeg(0.87, 0.72, 0.90, 0.40, 7, slate);
    addSeg(0.90, 0.40, 0.80, 0.28, 6, slate);
    // Lamp shade + warm dimming beam
    addSeg(0.75, 0.28, 0.83, 0.28, 5, bronze);
    addSeg(0.76, 0.34, 0.73, 0.54, 4, ember);
    addSeg(0.82, 0.34, 0.85, 0.54, 4, ember);
  }

  private start(): void {
    if (this.rafId !== null || document.hidden) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.phase += dt;
      const assemble = Math.min(1, this.phase / 1.8);
      this.draw(assemble);
      if (this.isVisible && !document.hidden) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private draw(assemble: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      const local = Math.min(1, Math.max(0, (assemble - n.delay) / Math.max(0.1, 1 - n.delay)));
      const eased = 1 - Math.pow(1 - local, 3);
      const bob = this.reducedMotion ? 0 : Math.sin(this.phase * 1.4 + i * 0.4) * 2.5 * eased;

      const x = (n.startX + (n.homeX - n.startX) * eased) * w;
      const y = (n.startY + (n.homeY - n.startY) * eased) * h + bob;

      ctx.fillStyle = n.color;
      ctx.globalAlpha = 0.2 + 0.8 * eased;
      ctx.fillRect(Math.round(x), Math.round(y), n.size, n.size);
    }
    ctx.globalAlpha = 1;
  }

  public dispose(): void {
    this.stop();
    this.observer?.disconnect();
  }
}
