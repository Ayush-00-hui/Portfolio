interface TorchPixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  color: string;
  age: number;
  maxAge: number;
}

const EMBER_COLORS = ['#fffbeb', '#fde047', '#f97316'] as const;
const SMOKE_COLORS = ['#71717a', '#52525b'] as const;

/**
 * Lightweight Minecraft torch ember & idle smoke particle controller.
 * - Clicks release 2–3 tiny pixel embers near the upper flame tip.
 * - Stationary mouse idleness occasionally drifts 1 tiny pixel smoke puff.
 * - Runs rAF strictly while particles are active; disabled on touchscreens & reduced-motion.
 */
export class CursorParticles {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private readonly particles: TorchPixelParticle[] = [];
  private rafId: number | null = null;
  private idleTimer: number | null = null;
  private lastTs = 0;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private hasMousePos = false;
  private dpr = 1;
  private reducedMotion = false;
  private finePointer = false;
  private disposed = false;
  private readonly motionQuery: MediaQueryList | null;
  private readonly pointerQuery: MediaQueryList | null;

  constructor() {
    this.motionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.pointerQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: hover) and (pointer: fine)')
        : null;

    this.reducedMotion = Boolean(this.motionQuery?.matches);
    this.finePointer = Boolean(this.pointerQuery?.matches);

    this.motionQuery?.addEventListener?.('change', this.onEnvChange);
    this.pointerQuery?.addEventListener?.('change', this.onEnvChange);
    window.addEventListener('pointerdown', this.onPointerDown, { passive: true });
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    document.addEventListener('mouseleave', this.clearIdleTimer);
    window.addEventListener('blur', this.clearIdleTimer);
    window.addEventListener('resize', this.syncSize, { passive: true });
  }

  private onEnvChange = (): void => {
    this.reducedMotion = Boolean(this.motionQuery?.matches);
    this.finePointer = Boolean(this.pointerQuery?.matches);
    if (this.reducedMotion || !this.finePointer) {
      this.clearParticles();
      this.clearIdleTimer();
    }
  };

  private ensureCanvas(): boolean {
    if (this.canvas && this.ctx) return true;
    if (typeof document === 'undefined' || !document.body) return false;
    const canvas = document.createElement('canvas');
    canvas.id = 'cursor-particles-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      zIndex: '9999',
    });
    document.body.appendChild(canvas);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.syncSize();
    return Boolean(this.ctx);
  }

  private syncSize = (): void => {
    if (!this.canvas) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(window.innerWidth * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(window.innerHeight * this.dpr));
    if (this.ctx) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
    }
  };

  private clearIdleTimer = (): void => {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  };

  private scheduleIdleSmoke(): void {
    this.clearIdleTimer();
    if (this.disposed || this.reducedMotion || !this.finePointer || !this.hasMousePos || document.hidden) {
      return;
    }
    this.idleTimer = window.setTimeout(() => {
      this.idleTimer = null;
      if (this.disposed || this.reducedMotion || !this.finePointer || document.hidden) return;
      this.spawnIdleSmoke();
      this.scheduleIdleSmoke();
    }, 1350);
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (this.disposed || this.reducedMotion || !this.finePointer) return;
    if (e.pointerType !== 'mouse') return;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.hasMousePos = true;
    this.scheduleIdleSmoke();
  };

  private spawnIdleSmoke(): void {
    if (!this.ensureCanvas() || this.particles.length >= 12) return;
    this.particles.push({
      x: this.lastMouseX + (Math.random() - 0.5) * 3,
      y: this.lastMouseY - 2,
      vx: (Math.random() - 0.5) * 10,
      vy: -24 - Math.random() * 10,
      gravity: -8,
      size: 3,
      color: SMOKE_COLORS[Math.floor(Math.random() * SMOKE_COLORS.length)],
      age: 0,
      maxAge: 0.48,
    });
    this.startLoop();
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.disposed || this.reducedMotion || !this.finePointer) return;
    if (e.pointerType !== 'mouse' || e.button > 1) return;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.hasMousePos = true;
    if (!this.ensureCanvas()) return;

    // 2 to 3 crisp Minecraft-style ember pixels released from upper flame tip
    const count = 2 + (Math.random() > 0.4 ? 1 : 0);
    if (this.particles.length > 14) {
      this.particles.splice(0, this.particles.length - 10);
    }

    for (let i = 0; i < count; i++) {
      const spreadAngle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.45;
      const speed = 26 + Math.random() * 28;
      this.particles.push({
        x: e.clientX + (Math.random() - 0.5) * 3,
        y: e.clientY,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed,
        gravity: 48,
        size: i === 0 ? 3 : 2,
        color: EMBER_COLORS[i % EMBER_COLORS.length],
        age: 0,
        maxAge: 0.24 + Math.random() * 0.08,
      });
    }

    this.startLoop();
    this.scheduleIdleSmoke();
  };

  private startLoop(): void {
    if (this.rafId === null) {
      this.lastTs = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (ts: number): void => {
    this.rafId = null;
    if (this.disposed || !this.ctx || !this.canvas) return;

    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.particles.splice(i, 1);
        continue;
      }

      const damping = Math.exp(-5.0 * dt);
      p.vx *= damping;
      p.vy = p.vy * damping + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const lifeT = 1 - p.age / p.maxAge;
      ctx.globalAlpha = lifeT * (p.gravity < 0 ? 0.55 : 0.92);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    if (this.particles.length > 0) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private clearParticles(): void {
    this.particles.length = 0;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.ctx) {
      this.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.clearIdleTimer();
    this.clearParticles();
    this.motionQuery?.removeEventListener?.('change', this.onEnvChange);
    this.pointerQuery?.removeEventListener?.('change', this.onEnvChange);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    document.removeEventListener('mouseleave', this.clearIdleTimer);
    window.removeEventListener('blur', this.clearIdleTimer);
    window.removeEventListener('resize', this.syncSize);
    this.canvas?.remove();
    this.canvas = null;
    this.ctx = null;
  }
}
