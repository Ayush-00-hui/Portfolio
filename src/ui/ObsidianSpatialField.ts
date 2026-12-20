export type ObsidianEnvironment =
  | 'hero'
  | 'who-i-am'
  | 'territory'
  | 'ulpin'
  | 'robot'
  | 'after-hours'
  | 'experience'
  | 'credentials'
  | 'contact';

interface ThemeLayerPair {
  inactive: HTMLCanvasElement;
  lit: HTMLCanvasElement;
}

interface ClickRipple {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

const INACTIVE_LINE = 'rgba(32, 34, 37, 0.72)';
const INACTIVE_SUB = 'rgba(32, 34, 37, 0.38)';
const INACTIVE_ACCENT = 'rgba(41, 43, 48, 0.85)';

const ENV_GLYPHS: Record<ObsidianEnvironment, readonly string[]> = {
  hero: ['SHARED WEBGL2', 'CYCLES AO · 1024px', 'BLENDER 5.3'],
  'who-i-am': ['PYTORCH // MLP', 'LIGHTGBM 0.004ms', 'SCHEMA GUARD'],
  territory: ['EPSG:4326', 'ST_MakeValid()', 'SNAP <= 30m'],
  ulpin: ['VOLUMETRIC TWIN', 'CLIPPER2 MANIFOLD', 'FASTAPI + Z'],
  robot: ['2-DOF SERVO', 'OLED 60HZ BUS', 'IMU NOMINAL'],
  'after-hours': ['STEREO FFT', 'RAIN SYNTH', 'YOUTUBE IFRAME'],
  experience: ['300+ REQ/DAY', '502 CIRCUIT', 'CI/CD PIPELINE'],
  credentials: ['BASALT PLINTHS', 'CYCLES WIREFRAME', 'LAZY ARCHIVE'],
  contact: ['CW MORSE MK-IV', 'VCARD 3.0', 'HTTPS://AYUSHARYA.ONLINE'],
};

/**
 * Obsidian Spatial Field — Midnight Studio Interactive Decorative Background.
 *
 * Pre-renders cached static architectural/spatial geometry pairs per section theme
 * (inactive #202225 vs torch-illuminated #997749 / #C49A62) and composites them in
 * real time using a soft destination-in radial torch mask synced to the Minecraft
 * torch tip. Stops rAF completely whenever pointer motion and transitions settle.
 */
export class ObsidianSpatialField {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly composeCanvas: HTMLCanvasElement;
  private readonly composeCtx: CanvasRenderingContext2D | null;
  private readonly cache = new Map<ObsidianEnvironment, ThemeLayerPair>();

  private readonly motionQuery: MediaQueryList | null;
  private readonly pointerQuery: MediaQueryList | null;

  private vw = 1280;
  private vh = 720;
  private bgDpr = 1;
  private isMobile = false;
  private reducedMotion = false;
  private finePointer = true;
  private isPlainView = false;
  private isIntroSuppressed = false;
  private lowPerfStatic = false;
  private slowFrames = 0;
  private disposed = false;
  private litRgb: [number, number, number] = [196, 154, 98];
  private lineRgb: [number, number, number] = [153, 119, 73];

  private currentEnv: ObsidianEnvironment = 'hero';
  private prevEnv: ObsidianEnvironment = 'hero';
  private envBlend = 1;

  private pointerInside = false;
  private targetX = 0;
  private targetY = 0;
  private smoothX = 0;
  private smoothY = 0;
  private torchAlpha = 0;
  private touchGlowTimer = 0;
  private readonly ripples: ClickRipple[] = [];

  private rafId: number | null = null;
  private lastNow = performance.now();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.composeCanvas = document.createElement('canvas');
    this.composeCtx = this.composeCanvas.getContext('2d', { alpha: true });

    this.motionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.pointerQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: hover) and (pointer: fine)')
        : null;

    this.reducedMotion = Boolean(this.motionQuery?.matches);
    this.finePointer = this.pointerQuery ? Boolean(this.pointerQuery.matches) : true;

    this.syncSize();
    this.bindEvents();
    this.drawFrame(0);
  }

  private bindEvents(): void {
    this.motionQuery?.addEventListener?.('change', this.onEnvChange);
    this.pointerQuery?.addEventListener?.('change', this.onEnvChange);
    window.addEventListener('resize', this.onResize, { passive: true });
    window.addEventListener('orientationchange', this.onResize, { passive: true });
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerdown', this.onPointerDown, { passive: true });
    document.addEventListener('mouseleave', this.onPointerLeave);
    window.addEventListener('blur', this.onPointerLeave);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onEnvChange = (): void => {
    this.reducedMotion = Boolean(this.motionQuery?.matches);
    this.finePointer = this.pointerQuery ? Boolean(this.pointerQuery.matches) : true;
    if (this.reducedMotion || !this.finePointer) {
      this.pointerInside = false;
      this.torchAlpha = 0;
      this.ripples.length = 0;
    }
    this.drawFrame(0);
    this.scheduleLoop();
  };

  private onResize = (): void => {
    if (this.disposed) return;
    this.syncSize();
    this.drawFrame(0);
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.stopLoop();
      this.pointerInside = false;
      this.torchAlpha = 0;
    } else {
      this.drawFrame(0);
      this.scheduleLoop();
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.disposed || this.reducedMotion || !this.finePointer || this.isPlainView || this.lowPerfStatic) {
      return;
    }
    if (e.pointerType !== 'mouse') return;

    this.targetX = e.clientX;
    this.targetY = e.clientY;
    if (!this.pointerInside) {
      this.smoothX = this.targetX;
      this.smoothY = this.targetY;
      this.pointerInside = true;
    }
    this.scheduleLoop();
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.disposed || this.reducedMotion || this.isPlainView || this.lowPerfStatic) return;
    if (e.pointerType === 'mouse' && e.button > 1) return;

    this.targetX = e.clientX;
    this.targetY = e.clientY;
    if (e.pointerType === 'touch') {
      // Brief non-blocking touch illumination feedback on mobile without continuous tracking
      this.smoothX = e.clientX;
      this.smoothY = e.clientY;
      this.touchGlowTimer = 0.55;
    } else if (this.finePointer) {
      this.pointerInside = true;
    }

    if (this.ripples.length < 3) {
      this.ripples.push({ x: e.clientX, y: e.clientY, age: 0, maxAge: 0.44 });
    }
    this.scheduleLoop();
  };

  private onPointerLeave = (): void => {
    if (!this.pointerInside && this.torchAlpha <= 0.005) return;
    this.pointerInside = false;
    this.scheduleLoop();
  };

  public setEnvironment(env: ObsidianEnvironment): void {
    if (this.disposed || env === this.currentEnv) return;
    this.prevEnv = this.currentEnv;
    this.currentEnv = env;
    this.envBlend = this.reducedMotion || this.isPlainView ? 1 : 0;
    this.ensureLayerPair(env);
    if (this.envBlend < 1) {
      this.scheduleLoop();
    } else {
      this.drawFrame(0);
    }
  }

  public setPlainView(enabled: boolean): void {
    this.isPlainView = enabled;
    if (enabled) {
      this.stopLoop();
      this.ctx?.clearRect(0, 0, this.vw, this.vh);
    } else {
      this.drawFrame(0);
      this.scheduleLoop();
    }
  }

  public setIntroSuppressed(suppressed: boolean): void {
    if (this.isIntroSuppressed === suppressed) return;
    this.isIntroSuppressed = suppressed;
    if (suppressed) {
      this.stopLoop();
      this.ctx?.clearRect(0, 0, this.vw, this.vh);
    } else {
      this.drawFrame(0);
      this.scheduleLoop();
    }
  }

  private syncSize(): void {
    this.vw = Math.max(320, window.innerWidth || 1280);
    this.vh = Math.max(320, window.innerHeight || 720);
    this.isMobile = this.vw < 768;
    this.bgDpr = Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.0 : 1.25);

    const pw = Math.max(1, Math.floor(this.vw * this.bgDpr));
    const ph = Math.max(1, Math.floor(this.vh * this.bgDpr));
    this.canvas.width = pw;
    this.canvas.height = ph;
    this.composeCanvas.width = pw;
    this.composeCanvas.height = ph;

    this.ctx?.setTransform(this.bgDpr, 0, 0, this.bgDpr, 0, 0);
    this.composeCtx?.setTransform(this.bgDpr, 0, 0, this.bgDpr, 0, 0);

    // Clear cached pattern canvases on viewport resize so proportions stay crisp
    this.cache.clear();
  }

  private ensureLayerPair(env: ObsidianEnvironment): ThemeLayerPair {
    const existing = this.cache.get(env);
    if (existing) return existing;

    const pw = Math.max(1, Math.floor(this.vw * this.bgDpr));
    const ph = Math.max(1, Math.floor(this.vh * this.bgDpr));

    const makeCanvas = (lit: boolean): HTMLCanvasElement => {
      const c = document.createElement('canvas');
      c.width = pw;
      c.height = ph;
      const g = c.getContext('2d');
      if (g) {
        g.setTransform(this.bgDpr, 0, 0, this.bgDpr, 0, 0);
        this.renderThemeGeometry(g, env, this.vw, this.vh, this.isMobile, lit);
      }
      return c;
    };

    const pair: ThemeLayerPair = {
      inactive: makeCanvas(false),
      lit: makeCanvas(true),
    };
    this.cache.set(env, pair);
    return pair;
  }

  private scheduleLoop(): void {
    if (
      this.disposed ||
      this.rafId !== null ||
      this.isPlainView ||
      this.isIntroSuppressed ||
      this.reducedMotion ||
      document.hidden
    ) {
      return;
    }
    this.lastNow = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private tick = (now: number): void => {
    this.rafId = null;
    if (this.disposed || this.isPlainView || this.isIntroSuppressed || document.hidden) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) * 0.001));
    this.lastNow = now;

    const t0 = performance.now();
    const stillActive = this.drawFrame(dt);
    const frameCost = performance.now() - t0;

    if (frameCost > 16) {
      this.slowFrames++;
      if (this.slowFrames >= 20) {
        this.lowPerfStatic = true;
        this.torchAlpha = 0;
        this.ripples.length = 0;
        this.drawFrame(0);
        return;
      }
    } else if (this.slowFrames > 0) {
      this.slowFrames = Math.max(0, this.slowFrames - 1);
    }

    if (stillActive && !this.reducedMotion) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private drawFrame(dt: number): boolean {
    if (!this.ctx || !this.composeCtx) return false;
    if (this.isPlainView || this.isIntroSuppressed) {
      this.ctx.clearRect(0, 0, this.vw, this.vh);
      return false;
    }

    let needsMore = false;

    if (this.envBlend < 1 && dt > 0) {
      this.envBlend = Math.min(1, this.envBlend + dt * 3.2);
      if (this.envBlend < 1) needsMore = true;
    }

    if (this.touchGlowTimer > 0 && dt > 0) {
      this.touchGlowTimer = Math.max(0, this.touchGlowTimer - dt);
      if (this.touchGlowTimer > 0) needsMore = true;
    }

    const wantTorch =
      !this.reducedMotion &&
      !this.lowPerfStatic &&
      ((this.finePointer && this.pointerInside) || this.touchGlowTimer > 0);
    const targetAlpha = wantTorch ? 1 : 0;

    if (dt > 0) {
      const aRate = wantTorch ? 14 : 5.5;
      this.torchAlpha += (targetAlpha - this.torchAlpha) * Math.min(1, dt * aRate);
      if (Math.abs(targetAlpha - this.torchAlpha) > 0.006) {
        needsMore = true;
      } else {
        this.torchAlpha = targetAlpha;
      }

      if (this.finePointer && this.pointerInside) {
        const pRate = Math.min(1, dt * 22);
        this.smoothX += (this.targetX - this.smoothX) * pRate;
        this.smoothY += (this.targetY - this.smoothY) * pRate;
        if (Math.hypot(this.targetX - this.smoothX, this.targetY - this.smoothY) > 0.35) {
          needsMore = true;
        }
      }

      for (let i = this.ripples.length - 1; i >= 0; i--) {
        this.ripples[i].age += dt;
        if (this.ripples[i].age >= this.ripples[i].maxAge) {
          this.ripples.splice(i, 1);
        }
      }
      if (this.ripples.length > 0) needsMore = true;
    }

    const currPair = this.ensureLayerPair(this.currentEnv);
    const prevPair = this.envBlend < 0.999 ? this.ensureLayerPair(this.prevEnv) : null;

    // Restrained decorative parallax (±3px desktop only)
    const parX =
      !this.reducedMotion && this.finePointer && !this.isMobile && this.torchAlpha > 0.01
        ? ((this.smoothX / this.vw) - 0.5) * -6 * this.torchAlpha
        : 0;
    const parY =
      !this.reducedMotion && this.finePointer && !this.isMobile && this.torchAlpha > 0.01
        ? ((this.smoothY / this.vh) - 0.5) * -4 * this.torchAlpha
        : 0;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.vw, this.vh);

    // 1. Base inactive obsidian engraving lines (always restrained & calm)
    ctx.save();
    if (prevPair && this.envBlend < 1) {
      ctx.globalAlpha = 1 - this.envBlend;
      ctx.drawImage(prevPair.inactive, parX, parY, this.vw, this.vh);
      ctx.globalAlpha = this.envBlend;
      ctx.drawImage(currPair.inactive, parX, parY, this.vw, this.vh);
    } else {
      ctx.drawImage(currPair.inactive, parX, parY, this.vw, this.vh);
    }
    ctx.restore();

    // 2. Torch radial line illumination (desktop 145-175px radius, only reveals nearby geometry)
    const activeGlow = Math.max(
      this.torchAlpha,
      this.touchGlowTimer > 0 ? Math.min(1, this.touchGlowTimer / 0.35) * 0.72 : 0
    );
    if (activeGlow > 0.01 || this.ripples.length > 0) {
      const mCtx = this.composeCtx;
      mCtx.clearRect(0, 0, this.vw, this.vh);

      mCtx.save();
      mCtx.globalCompositeOperation = 'source-over';
      if (prevPair && this.envBlend < 1) {
        mCtx.globalAlpha = 1 - this.envBlend;
        mCtx.drawImage(prevPair.lit, parX, parY, this.vw, this.vh);
        mCtx.globalAlpha = this.envBlend;
        mCtx.drawImage(currPair.lit, parX, parY, this.vw, this.vh);
      } else {
        mCtx.drawImage(currPair.lit, parX, parY, this.vw, this.vh);
      }
      mCtx.restore();

      // Mask lit layer strictly to soft torch illumination falloff + optional click ripple
      mCtx.save();
      mCtx.globalCompositeOperation = 'destination-in';
      const radius = this.isMobile ? 120 : Math.min(176, Math.max(132, Math.round(this.vw * 0.115)));

      if (activeGlow > 0.01) {
        const grad = mCtx.createRadialGradient(this.smoothX, this.smoothY, 0, this.smoothX, this.smoothY, radius);
        grad.addColorStop(0, `rgba(0, 0, 0, ${(0.95 * activeGlow).toFixed(3)})`);
        grad.addColorStop(0.38, `rgba(0, 0, 0, ${(0.56 * activeGlow).toFixed(3)})`);
        grad.addColorStop(0.75, `rgba(0, 0, 0, ${(0.16 * activeGlow).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        mCtx.fillStyle = grad;
        mCtx.fillRect(this.smoothX - radius, this.smoothY - radius, radius * 2, radius * 2);
      }

      if (this.ripples.length > 0) {
        mCtx.globalCompositeOperation = 'destination-over';
        // Leave existing mask; we draw ripple boost directly below on ctx
      }
      mCtx.restore();

      // Subtle warm atmospheric tint strictly under revealed lines (never a bright yellow disc)
      if (activeGlow > 0.01) {
        const ambRadius = radius * 0.88;
        const [lr, lg, lb] = this.litRgb;
        const [dr, dg, db] = this.lineRgb;
        const amb = ctx.createRadialGradient(this.smoothX, this.smoothY, 0, this.smoothX, this.smoothY, ambRadius);
        amb.addColorStop(0, `rgba(${lr}, ${lg}, ${lb}, ${(0.042 * activeGlow).toFixed(3)})`);
        amb.addColorStop(0.5, `rgba(${dr}, ${dg}, ${db}, ${(0.016 * activeGlow).toFixed(3)})`);
        amb.addColorStop(1, `rgba(${dr}, ${dg}, ${db}, 0)`);
        ctx.fillStyle = amb;
        ctx.fillRect(this.smoothX - ambRadius, this.smoothY - ambRadius, ambRadius * 2, ambRadius * 2);
      }

      ctx.drawImage(this.composeCanvas, 0, 0, this.vw, this.vh);

      // Reveal subtle section-reactive spatial vector glyphs inside the torch cone
      if (activeGlow > 0.08 && !this.isMobile && this.finePointer) {
        const glyphs = ENV_GLYPHS[this.currentEnv] || ENV_GLYPHS.hero;
        const [lr, lg, lb] = this.litRgb;
        ctx.save();
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.fillStyle = `rgba(${lr}, ${lg}, ${lb}, ${(0.42 * activeGlow).toFixed(3)})`;
        ctx.fillText(glyphs[0], this.smoothX + 34, this.smoothY - 26);
        ctx.fillStyle = `rgba(${lr}, ${lg}, ${lb}, ${(0.28 * activeGlow).toFixed(3)})`;
        ctx.fillText(glyphs[1], this.smoothX - 96, this.smoothY + 54);
        ctx.restore();
      }

      // Localized crisp ember ring pulse on click
      for (const r of this.ripples) {
        const p = r.age / r.maxAge;
        const rr = 10 + p * 92;
        const alpha = (1 - p) * (1 - p) * 0.24;
        const [lr, lg, lb] = this.litRgb;
        ctx.strokeStyle = `rgba(${lr}, ${lg}, ${lb}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(r.x, r.y, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    return needsMore;
  }

  public setThemePalette(litRgb: [number, number, number], lineRgb: [number, number, number]): void {
    this.litRgb = litRgb;
    this.lineRgb = lineRgb;
    this.cache.clear();
    this.drawFrame(0);
  }

  /** Draws cached geometric background pattern for a single theme in either inactive or lit ink. */
  private renderThemeGeometry(
    ctx: CanvasRenderingContext2D,
    env: ObsidianEnvironment,
    w: number,
    h: number,
    mobile: boolean,
    lit: boolean
  ): void {
    const [lr, lg, lb] = this.litRgb;
    const [dr, dg, db] = this.lineRgb;
    const main = lit ? `rgba(${dr}, ${dg}, ${db}, 0.84)` : INACTIVE_LINE;
    const sub = lit ? `rgba(${dr}, ${dg}, ${db}, 0.44)` : INACTIVE_SUB;
    const accent = lit ? `rgba(${lr}, ${lg}, ${lb}, 0.96)` : INACTIVE_ACCENT;

    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';

    if (env === 'hero') {
      this.drawHeroVoxelBlueprint(ctx, w, h, mobile, main, sub, accent, lit);
    } else if (env === 'who-i-am') {
      this.drawNeuralCircuit(ctx, w, h, mobile, main, sub, accent, lit);
    } else if (env === 'territory') {
      this.drawTerritoryParcelGrid(ctx, w, h, mobile, main, sub, accent, lit);
    } else if (env === 'ulpin') {
      this.drawUlpinBlueprint(ctx, w, h, mobile, main, sub, accent, lit);
    } else if (env === 'robot') {
      this.drawRobotSchematic(ctx, w, h, mobile, main, sub, accent, lit);
    } else if (env === 'after-hours') {
      this.drawAcousticWaves(ctx, w, h, mobile, main, sub, accent, lit);
    } else if (env === 'experience') {
      this.drawTimelineSpecGrid(ctx, w, h, mobile, main, sub, accent, lit);
    } else if (env === 'credentials') {
      this.drawArchiveFraming(ctx, w, h, mobile, main, sub, accent, lit);
    } else {
      this.drawContactObsidianFade(ctx, w, h, main, sub, lit);
    }
  }

  private drawCross(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x + r, y);
    ctx.moveTo(x, y - r);
    ctx.lineTo(x, y + r);
    ctx.stroke();
  }

  /** HERO: Extremely dark isometric voxel diamond lattice + sparse architectural sightlines */
  private drawHeroVoxelBlueprint(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    mobile: boolean,
    main: string,
    sub: string,
    accent: string,
    lit: boolean
  ): void {
    const rx = mobile ? 52 : 44;
    const ry = rx * 0.56;

    // Fine background isometric rhombic weave
    ctx.strokeStyle = sub;
    ctx.lineWidth = lit ? 0.95 : 0.75;
    const cols = Math.ceil(w / (rx * 2)) + 3;
    const rows = Math.ceil(h / ry) + 3;

    ctx.beginPath();
    for (let r = -1; r < rows; r++) {
      for (let c = -1; c < cols; c++) {
        const cx = c * rx * 2 + (r % 2 === 0 ? 0 : rx);
        const cy = r * ry;
        const hash = Math.abs((c * 73 + r * 37) % 11);
        if (hash < 4) continue;
        ctx.moveTo(cx, cy - ry);
        ctx.lineTo(cx + rx, cy);
        ctx.lineTo(cx, cy + ry);
        ctx.lineTo(cx - rx, cy);
        ctx.closePath();
      }
    }
    ctx.stroke();

    // Selective crisp isometric voxel blocks & architectural sightlines
    ctx.strokeStyle = main;
    ctx.lineWidth = lit ? 1.25 : 0.9;
    const cubeCenters = mobile
      ? [
          [w * 0.22, h * 0.56],
          [w * 0.76, h * 0.72],
        ]
      : [
          [w * 0.16, h * 0.28],
          [w * 0.56, h * 0.19],
          [w * 0.84, h * 0.76],
          [w * 0.36, h * 0.78],
          [w * 0.68, h * 0.48],
        ];

    for (const [bx, by] of cubeCenters) {
      const s = rx * 0.95;
      const sy = s * 0.56;
      const hz = s * 0.82;
      ctx.beginPath();
      // Top diamond + vertical drop edges
      ctx.moveTo(bx, by - sy);
      ctx.lineTo(bx + s, by);
      ctx.lineTo(bx, by + sy);
      ctx.lineTo(bx - s, by);
      ctx.closePath();
      ctx.moveTo(bx - s, by);
      ctx.lineTo(bx - s, by + hz);
      ctx.lineTo(bx, by + sy + hz);
      ctx.lineTo(bx + s, by + hz);
      ctx.lineTo(bx + s, by);
      ctx.moveTo(bx, by + sy);
      ctx.lineTo(bx, by + sy + hz);
      ctx.stroke();

      ctx.strokeStyle = accent;
      this.drawCross(ctx, bx, by, 4);
      ctx.strokeStyle = main;
    }

    // Minimal horizontal datum rules
    ctx.strokeStyle = sub;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(h * 0.22) + 0.5);
    ctx.lineTo(w, Math.round(h * 0.22) + 0.5);
    ctx.moveTo(0, Math.round(h * 0.86) + 0.5);
    ctx.lineTo(w, Math.round(h * 0.86) + 0.5);
    ctx.stroke();
  }

  /** ABOUT: Minimal orthogonal neural circuit pathways with chamfer bends & contact pads */
  private drawNeuralCircuit(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    mobile: boolean,
    main: string,
    sub: string,
    accent: string,
    lit: boolean
  ): void {
    ctx.strokeStyle = sub;
    ctx.lineWidth = 0.75;
    const step = mobile ? 96 : 72;
    ctx.beginPath();
    for (let x = step; x < w; x += step * 2) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    ctx.stroke();

    const lanes = mobile ? [0.22, 0.48, 0.76] : [0.18, 0.34, 0.52, 0.70, 0.85];
    ctx.strokeStyle = main;
    ctx.lineWidth = lit ? 1.25 : 0.9;

    const nodes: Array<[number, number]> = [];
    lanes.forEach((yr, idx) => {
      const y0 = Math.round(h * yr) + 0.5;
      const jog = (idx % 2 === 0 ? 1 : -1) * (mobile ? 26 : 38);
      const xA = Math.round(w * (0.14 + (idx % 3) * 0.14));
      const xB = Math.round(w * (0.58 + ((idx + 1) % 3) * 0.11));

      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.lineTo(xA, y0);
      ctx.lineTo(xA + Math.abs(jog), y0 + jog);
      ctx.lineTo(xB, y0 + jog);
      ctx.lineTo(xB + Math.abs(jog), y0);
      ctx.lineTo(w, y0);
      ctx.stroke();

      nodes.push([xA, y0], [xB, y0 + jog]);
    });

    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    for (const [nx, ny] of nodes) {
      ctx.beginPath();
      ctx.arc(nx, ny, lit ? 3.2 : 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** TERRITORY RUNNER: Abstract GPS loop routes, parcel boundaries & Snap-to-Close rings */
  private drawTerritoryParcelGrid(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    mobile: boolean,
    main: string,
    sub: string,
    accent: string,
    lit: boolean
  ): void {
    // Faint cadastral coordinate grid
    const g = mobile ? 96 : 74;
    ctx.strokeStyle = sub;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (let x = g; x < w; x += g) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = g; y < h; y += g) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();

    // Cadastral irregular parcel polygon boundaries
    ctx.strokeStyle = main;
    ctx.lineWidth = lit ? 1.25 : 0.9;
    const polyPts: Array<[number, number]> = [
      [w * 0.18, h * 0.24],
      [w * 0.42, h * 0.16],
      [w * 0.54, h * 0.36],
      [w * 0.44, h * 0.62],
      [w * 0.22, h * 0.58],
    ];
    ctx.beginPath();
    polyPts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    ctx.stroke();

    // Sweeping GPS run route & Snap-to-Close beacon rings
    const cx = w * (mobile ? 0.65 : 0.74);
    const cy = h * 0.52;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, h * 0.82);
    ctx.bezierCurveTo(w * 0.28, h * 0.76, w * 0.36, h * 0.42, cx - 72, cy + 16);
    ctx.bezierCurveTo(cx - 20, cy - 110, cx + 120, cy - 60, cx + 62, cy + 48);
    ctx.stroke();

    ctx.strokeStyle = accent;
    ctx.beginPath();
    ctx.arc(cx, cy, mobile ? 42 : 68, 0, Math.PI * 2);
    ctx.stroke();
    this.drawCross(ctx, cx, cy, 6);
    for (const [vx, vy] of polyPts) {
      this.drawCross(ctx, vx, vy, 3.5);
    }
  }

  /** 3D ULPIN: Fine architectural CAD grid, nested floor outlines & elevation ticks */
  private drawUlpinBlueprint(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    mobile: boolean,
    main: string,
    sub: string,
    accent: string,
    lit: boolean
  ): void {
    const minor = mobile ? 56 : 44;
    const major = minor * 3;

    ctx.strokeStyle = sub;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    for (let x = minor; x < w; x += minor) {
      if (x % major === 0) continue;
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = minor; y < h; y += minor) {
      if (y % major === 0) continue;
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();

    ctx.strokeStyle = main;
    ctx.lineWidth = lit ? 1.15 : 0.85;
    ctx.beginPath();
    for (let x = major; x < w; x += major) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = major; y < h; y += major) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();

    // Stacked architectural plan outlines with extension ticks
    const fx = Math.round(w * (mobile ? 0.14 : 0.18));
    const fy = Math.round(h * 0.22);
    const fw = Math.round(w * (mobile ? 0.72 : 0.36));
    const fh = Math.round(h * 0.44);
    ctx.strokeStyle = accent;
    ctx.strokeRect(fx + 0.5, fy + 0.5, fw, fh);
    ctx.strokeRect(fx + 22.5, fy - 24.5, fw, fh);

    for (const [cx, cy] of [
      [fx, fy],
      [fx + fw, fy],
      [fx, fy + fh],
      [fx + fw, fy + fh],
    ]) {
      this.drawCross(ctx, cx, cy, 5);
    }
  }

  /** COMPANION ROBOT: Mechanical schematic arcs, calibration ticks & orthogonal traces */
  private drawRobotSchematic(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    mobile: boolean,
    main: string,
    sub: string,
    accent: string,
    lit: boolean
  ): void {
    const cx = Math.round(w * (mobile ? 0.5 : 0.66));
    const cy = Math.round(h * 0.5);
    const rOuter = Math.min(w, h) * (mobile ? 0.36 : 0.34);
    const rInner = rOuter * 0.62;

    ctx.strokeStyle = sub;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
    ctx.moveTo(0, cy + 0.5);
    ctx.lineTo(w, cy + 0.5);
    ctx.moveTo(cx + 0.5, 0);
    ctx.lineTo(cx + 0.5, h);
    ctx.stroke();

    ctx.strokeStyle = main;
    ctx.lineWidth = lit ? 1.2 : 0.9;
    ctx.beginPath();
    ctx.arc(cx, cy, rInner, 0.2, Math.PI * 1.65);
    ctx.stroke();

    // Angular rotary graduations
    const ticks = mobile ? 16 : 24;
    ctx.strokeStyle = accent;
    ctx.beginPath();
    for (let i = 0; i < ticks; i++) {
      const a = (i / ticks) * Math.PI * 2;
      const len = i % 3 === 0 ? 10 : 5;
      ctx.moveTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter);
      ctx.lineTo(cx + Math.cos(a) * (rOuter + len), cy + Math.sin(a) * (rOuter + len));
    }
    ctx.stroke();
  }

  /** AFTER HOURS: Extremely subtle flowing harmonic musical wave lines */
  private drawAcousticWaves(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    mobile: boolean,
    main: string,
    sub: string,
    accent: string,
    lit: boolean
  ): void {
    const waves = mobile ? 3 : 5;
    for (let wi = 0; wi < waves; wi++) {
      const baseY = h * (0.24 + wi * (mobile ? 0.24 : 0.135));
      const amp = (mobile ? 10 : 15) + (wi % 2) * 7;
      const freq = (1.6 + wi * 0.45) * (Math.PI * 2 / w);
      const phase = wi * 0.95;

      ctx.strokeStyle = wi === 2 ? main : sub;
      ctx.lineWidth = wi === 2 && lit ? 1.25 : 0.85;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 14) {
        const y = baseY + Math.sin(x * freq + phase) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.strokeStyle = accent;
    ctx.lineWidth = 0.9;
    const step = mobile ? 120 : 96;
    for (let x = step; x < w; x += step) {
      this.drawCross(ctx, x, h * 0.51, 3);
    }
  }

  /** EXPERIENCE: Editorial vertical datum rails & specification hairline intersections */
  private drawTimelineSpecGrid(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    mobile: boolean,
    main: string,
    sub: string,
    accent: string,
    lit: boolean
  ): void {
    const cols = mobile ? [0.1, 0.9] : [0.12, 0.36, 0.64, 0.88];
    ctx.strokeStyle = sub;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (const xr of cols) {
      const x = Math.round(w * xr) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    ctx.stroke();

    ctx.strokeStyle = main;
    ctx.lineWidth = lit ? 1.15 : 0.85;
    for (const yr of [0.24, 0.5, 0.76]) {
      const y = Math.round(h * yr) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      ctx.strokeStyle = accent;
      for (const xr of cols) {
        this.drawCross(ctx, Math.round(w * xr), y, 4);
      }
      ctx.strokeStyle = main;
    }
  }

  /** CREDENTIALS: Nearly plain dark obsidian with minimal architectural corner framing */
  private drawArchiveFraming(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    mobile: boolean,
    main: string,
    sub: string,
    accent: string,
    lit: boolean
  ): void {
    const padX = mobile ? 20 : 54;
    const padY = mobile ? 26 : 44;
    const arm = mobile ? 14 : 22;

    ctx.strokeStyle = sub;
    ctx.lineWidth = 0.75;
    ctx.strokeRect(padX + 0.5, padY + 0.5, w - padX * 2, h - padY * 2);

    ctx.strokeStyle = lit ? accent : main;
    ctx.lineWidth = lit ? 1.25 : 0.95;
    const corners: Array<[number, number, number, number]> = [
      [padX, padY, 1, 1],
      [w - padX, padY, -1, 1],
      [padX, h - padY, 1, -1],
      [w - padX, h - padY, -1, -1],
    ];
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of corners) {
      ctx.moveTo(cx, cy + dy * arm);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * arm, cy);
    }
    ctx.stroke();
  }

  /** CONTACT: Gradually fades & simplifies into deep #08090B obsidian darkness */
  private drawContactObsidianFade(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    main: string,
    sub: string,
    lit: boolean
  ): void {
    ctx.save();
    ctx.globalAlpha = lit ? 0.55 : 0.32;
    ctx.strokeStyle = sub;
    ctx.lineWidth = 0.75;
    const yTop = Math.round(h * 0.22) + 0.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.14, yTop);
    ctx.lineTo(w * 0.86, yTop);
    ctx.stroke();
    ctx.strokeStyle = main;
    this.drawCross(ctx, w * 0.5, yTop, 4);
    ctx.restore();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    this.motionQuery?.removeEventListener?.('change', this.onEnvChange);
    this.pointerQuery?.removeEventListener?.('change', this.onEnvChange);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerdown', this.onPointerDown);
    document.removeEventListener('mouseleave', this.onPointerLeave);
    window.removeEventListener('blur', this.onPointerLeave);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.cache.clear();
  }
}
