/**
 * Architectural signal schematic & communication bus backdrop for `#contact` ("THE FINAL TRANSMISSION").
 * Traces sparse orthogonal circuit routes and calibration arcs across the full-width layout toward
 * the 3D communication terminal, illuminating subtly under the torch tip and halting rAF on settle.
 */
export class VoxelContactBg {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly host: HTMLElement | null;
  private readonly motionQuery: MediaQueryList | null;
  private readonly pointerQuery: MediaQueryList | null;

  private reducedMotion: boolean;
  private finePointer: boolean;
  private width = 960;
  private dpr = 1;

  private observer: IntersectionObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private isVisible = false;
  private pointerActive = false;
  private targetX = -9999;
  private targetY = -9999;
  private smoothX = -9999;
  private smoothY = -9999;
  private glowStrength = 0;

  private rafId: number | null = null;
  private disposed = false;

  // Offscreen cached layers so hover/idle draws are cheap bit-blits + radial mask
  private baseBuffer: HTMLCanvasElement | null = null;
  private litBuffer: HTMLCanvasElement | null = null;
  private maskBuffer: HTMLCanvasElement | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.host = canvas.closest<HTMLElement>('.transmission-stage, .footer-stage, #contact');
    this.motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.pointerQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: hover) and (pointer: fine)')
        : null;

    this.reducedMotion = this.motionQuery?.matches ?? false;
    this.finePointer = this.pointerQuery?.matches ?? true;

    this.measureAndBuildBuffers();
    this.draw();

    this.motionQuery?.addEventListener?.('change', this.onEnvChange);
    this.pointerQuery?.addEventListener?.('change', this.onEnvChange);
    window.addEventListener('resize', this.onResize, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    if ('ResizeObserver' in window && this.host) {
      this.resizeObserver = new ResizeObserver(() => {
        this.onResize();
      });
      this.resizeObserver.observe(this.host);
    }

    if (this.host) {
      this.host.addEventListener('pointermove', this.onPointerMove, { passive: true });
      this.host.addEventListener('pointerleave', this.onPointerLeave, { passive: true });
    }

    if ('IntersectionObserver' in window) {
      this.observer = new IntersectionObserver(
        (entries) => {
          this.isVisible = entries.some((e) => e.isIntersecting);
          if (!this.isVisible) {
            this.pointerActive = false;
            this.glowStrength = 0;
            this.stopLoop();
            this.draw();
          }
        },
        { threshold: 0.05 }
      );
      this.observer.observe(canvas);
    } else {
      this.isVisible = true;
    }
  }

  private onEnvChange = (): void => {
    this.reducedMotion = this.motionQuery?.matches ?? false;
    this.finePointer = this.pointerQuery?.matches ?? true;
    if (this.reducedMotion || !this.finePointer) {
      this.pointerActive = false;
      this.glowStrength = 0;
      this.stopLoop();
    }
    this.draw();
  };

  private onResize = (): void => {
    if (this.disposed) return;
    this.measureAndBuildBuffers();
    this.draw();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.pointerActive = false;
      this.glowStrength = 0;
      this.stopLoop();
    } else if (this.isVisible) {
      this.draw();
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.disposed || this.reducedMotion || !this.finePointer || e.pointerType === 'touch') {
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (!this.pointerActive) {
      this.smoothX = x;
      this.smoothY = y;
    }
    this.targetX = x;
    this.targetY = y;
    this.pointerActive = true;
    this.startLoop();
  };

  private onPointerLeave = (): void => {
    this.pointerActive = false;
    if (this.glowStrength > 0.01 && !this.reducedMotion) {
      this.startLoop();
    }
  };

  private measureAndBuildBuffers(): void {
    const rect = this.host?.getBoundingClientRect() ?? this.canvas.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width || 960));
    const h = Math.max(220, Math.round(rect.height || 420));
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.width = w;
    this.dpr = dpr;

    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);

    this.baseBuffer = this.createPatternLayer(w, h, dpr, false);
    this.litBuffer = this.createPatternLayer(w, h, dpr, true);

    if (!this.maskBuffer) {
      this.maskBuffer = document.createElement('canvas');
    }
    this.maskBuffer.width = Math.round(w * dpr);
    this.maskBuffer.height = Math.round(h * dpr);
  }

  private createPatternLayer(
    w: number,
    h: number,
    dpr: number,
    lit: boolean
  ): HTMLCanvasElement {
    const buf = document.createElement('canvas');
    buf.width = Math.round(w * dpr);
    buf.height = Math.round(h * dpr);
    const ctx = buf.getContext('2d');
    if (!ctx) return buf;

    ctx.scale(dpr, dpr);

    const mobile = w < 720;
    const lineMain = lit ? 'rgba(196, 154, 98, 0.48)' : 'rgba(164, 166, 170, 0.085)';
    const lineSub = lit ? 'rgba(181, 155, 117, 0.30)' : 'rgba(164, 166, 170, 0.05)';
    const nodeFill = lit ? 'rgba(222, 182, 124, 0.78)' : 'rgba(181, 155, 117, 0.16)';

    // Focal origin aligned behind the 3D communication terminal station on the right
    const cx = mobile ? w * 0.84 : w * 0.74;
    const cy = mobile ? h * 0.24 : h * 0.44;
    const scale = mobile ? Math.min(w, h) * 0.56 : Math.min(w * 0.34, h * 0.88);

    // 1. Concentric dashed orbital calibration arcs framing the terminal dock
    const arcRadii = mobile ? [0.46, 0.78] : [0.42, 0.72, 1.04];
    for (let i = 0; i < arcRadii.length; i++) {
      const r = scale * arcRadii[i];
      ctx.save();
      ctx.strokeStyle = i === 1 ? lineMain : lineSub;
      ctx.lineWidth = lit ? 1.2 : 0.9;
      ctx.setLineDash(i % 2 === 0 ? [2, 7] : [4, 9]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI * 0.38, Math.PI * 1.62);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Orthogonal signal buses linking left editorial station -> right 3D terminal
    const routes: Array<Array<[number, number]>> = mobile
      ? [
          [
            [w * 0.54, h * 0.14],
            [w * 0.82, h * 0.14],
            [w * 0.90, h * 0.22],
          ],
          [
            [w * 0.12, h * 0.88],
            [w * 0.88, h * 0.88],
          ],
        ]
      : [
          [
            [w * 0.18, h * 0.14],
            [w * 0.52, h * 0.14],
            [w * 0.60, h * 0.22],
            [w * 0.84, h * 0.22],
            [w * 0.90, h * 0.28],
          ],
          [
            [w * 0.34, h * 0.34],
            [cx - scale * 0.72, h * 0.34],
            [cx - scale * 0.42, cy],
          ],
          [
            [w * 0.24, h * 0.74],
            [w * 0.56, h * 0.74],
            [w * 0.64, h * 0.66],
            [w * 0.88, h * 0.66],
          ],
          [
            [w * 0.74, h * 0.14],
            [w * 0.74, h * 0.26],
            [w * 0.86, h * 0.36],
            [w * 0.86, h * 0.52],
          ],
        ];

    ctx.strokeStyle = lineMain;
    ctx.lineWidth = lit ? 1.25 : 0.85;
    for (const pts of routes) {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const [px, py] = pts[i];
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Clean geometric node pads at start, corners, and terminal arrival
      ctx.fillStyle = nodeFill;
      for (let i = 0; i < pts.length; i++) {
        if (i !== 0 && i !== pts.length - 1 && !lit) continue;
        const [nx, ny] = pts[i];
        ctx.beginPath();
        ctx.arc(nx, ny, lit ? 2.6 : 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Calibrated crosshairs along upper-right signal coordinates
    const nodes: Array<[number, number]> = mobile
      ? [[cx - scale * 0.46, cy]]
      : [
          [cx, cy],
          [w * 0.82, h * 0.28],
          [cx - scale * 0.72 * Math.cos(Math.PI * 0.22), cy - scale * 0.72 * Math.sin(Math.PI * 0.22)],
          [cx - scale * 1.04 * Math.cos(Math.PI * 0.14), cy + scale * 1.04 * Math.sin(Math.PI * 0.14)],
        ];

    ctx.strokeStyle = lit ? 'rgba(220, 178, 120, 0.56)' : 'rgba(181, 155, 117, 0.14)';
    ctx.lineWidth = 1;
    for (const [nx, ny] of nodes) {
      const arm = lit ? 5 : 3.5;
      ctx.beginPath();
      ctx.moveTo(nx - arm, ny);
      ctx.lineTo(nx + arm, ny);
      ctx.moveTo(nx, ny - arm);
      ctx.lineTo(nx, ny + arm);
      ctx.stroke();
    }

    return buf;
  }

  private startLoop(): void {
    if (this.disposed || this.rafId !== null || document.hidden || this.reducedMotion) return;
    const tick = () => {
      this.rafId = null;
      if (this.disposed || document.hidden) return;
      const needsMore = this.stepAndDraw();
      if (needsMore) {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private stepAndDraw(): boolean {
    const targetGlow = this.pointerActive && this.isVisible ? 1 : 0;
    this.glowStrength += (targetGlow - this.glowStrength) * 0.14;
    if (this.pointerActive) {
      this.smoothX += (this.targetX - this.smoothX) * 0.24;
      this.smoothY += (this.targetY - this.smoothY) * 0.24;
    }

    if (Math.abs(targetGlow - this.glowStrength) < 0.008) {
      this.glowStrength = targetGlow;
    }

    this.draw();

    const posDelta =
      Math.abs(this.targetX - this.smoothX) + Math.abs(this.targetY - this.smoothY);
    return this.glowStrength !== targetGlow || (this.pointerActive && posDelta > 0.5);
  }

  private draw(): void {
    const ctx = this.ctx;
    if (!ctx || !this.baseBuffer) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.baseBuffer, 0, 0);

    if (
      this.glowStrength > 0.01 &&
      !this.reducedMotion &&
      this.finePointer &&
      this.litBuffer &&
      this.maskBuffer
    ) {
      const mCtx = this.maskBuffer.getContext('2d');
      if (mCtx) {
        mCtx.setTransform(1, 0, 0, 1, 0, 0);
        mCtx.clearRect(0, 0, this.maskBuffer.width, this.maskBuffer.height);
        mCtx.drawImage(this.litBuffer, 0, 0);

        mCtx.save();
        mCtx.scale(this.dpr, this.dpr);
        mCtx.globalCompositeOperation = 'destination-in';
        const radius = Math.min(185, Math.max(135, this.width * 0.19));
        const grad = mCtx.createRadialGradient(
          this.smoothX,
          this.smoothY,
          0,
          this.smoothX,
          this.smoothY,
          radius
        );
        grad.addColorStop(0, `rgba(0, 0, 0, ${(0.95 * this.glowStrength).toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(0, 0, 0, ${(0.48 * this.glowStrength).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        mCtx.fillStyle = grad;
        mCtx.fillRect(this.smoothX - radius, this.smoothY - radius, radius * 2, radius * 2);
        mCtx.restore();

        ctx.drawImage(this.maskBuffer, 0, 0);
      }
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    this.observer?.disconnect();
    this.resizeObserver?.disconnect();
    this.motionQuery?.removeEventListener?.('change', this.onEnvChange);
    this.pointerQuery?.removeEventListener?.('change', this.onEnvChange);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.host) {
      this.host.removeEventListener('pointermove', this.onPointerMove);
      this.host.removeEventListener('pointerleave', this.onPointerLeave);
    }
  }
}
