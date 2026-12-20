import type { PlaylistPlayerState } from '../services/PlaylistPlayer';

export type CatVibeState = PlaylistPlayerState;

export type CharacterMood =
  | 'idle'
  | 'listening'
  | 'singing'
  | 'happy'
  | 'curious'
  | 'surprised'
  | 'sleepy'
  | 'confused'
  | 'annoyed';

interface CatConfig {
  id: 0 | 1;
  cx: number;
  cy: number;
  scale: number;
  furColor: string;
  furShade: string;
  muzzleColor: string;
  stripeColor: string;
  earInner: string;
  eyeIris: string;
  headphoneColor: string;
  headphoneAccent: string;
  energetic: boolean;
  phaseOffset: number;
  blinkPeriod: number;
}

interface CatRuntime {
  mood: CharacterMood;
  clickCount: number;
  clickResetTimer: number;
  happyTimer: number;
  annoyedTimer: number;
  adjustTimer: number;
  headTurn: number;
  lookX: number;
  lookY: number;
  earPerk: number;
  bubbleText: string | null;
  bubbleTimer: number;
  localPlayEnergy: number;
}

interface FloatingNote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  symbol: string;
  phase: number;
}

const LOGICAL_W = 560;
const LOGICAL_H = 300;
const PARTY_DURATION_SEC = 8.0;
const DOGE_CX = 266;
const DOGE_CY = 200;

const ANNOYED_LINES = [
  'Bro, let me listen.',
  "That's my favourite part.",
  'Personal space, please.',
] as const;

/**
 * Illustrated headphone-wearing cat duo for AFTER HOURS ("Just vibing.").
 * Driven by YouTube player state, track transitions, pointer proximity, and clicks.
 * Uses procedural rhythmic easing (no raw audio FFT) and pauses cleanly when offscreen.
 */
export class CatVibeCanvas {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly motionQuery: MediaQueryList;
  private readonly visibilityObserver: IntersectionObserver | null = null;
  private rafId = 0;
  private lastNow = performance.now();
  private state: CatVibeState = 'IDLE';
  private reducedMotion: boolean;
  private isNearViewport = true;
  private disposed = false;

  private playEnergy = 0;
  private waitBlend = 0;
  private errorBlend = 0;
  private notesOpacity = 0;
  private partyTimer = 0;
  private partyBlend = 0;
  private partyNotesOpacity = 0;
  private scratchTimer = 0;
  private scratchAngle = 0;
  private rainBlend = 0;
  private rainActive = false;
  private externalBeatEnergy = 0;
  private onTurntableScratchCb?: () => void;

  public setExternalBeatEnergy(energy: number): void {
    this.externalBeatEnergy = Math.max(0, Math.min(1, energy));
  }

  private pointerActive = false;
  private pointerX = LOGICAL_W * 0.5;
  private pointerY = LOGICAL_H * 0.5;

  private readonly notes: FloatingNote[] = [
    { x: 168, y: 112, vx: 7, vy: 24, symbol: '♪', phase: 0.0 },
    { x: 268, y: 126, vx: -6, vy: 21, symbol: '♫', phase: 1.9 },
    { x: 378, y: 114, vx: 5, vy: 22, symbol: '♩', phase: 3.3 },
    { x: 216, y: 142, vx: -5, vy: 19, symbol: '♪', phase: 4.8 },
  ];

  private readonly partyNotes: FloatingNote[] = [
    { x: 96, y: 108, vx: 9, vy: 28, symbol: '♬', phase: 0.5 },
    { x: 152, y: 84, vx: -8, vy: 26, symbol: '♪', phase: 1.6 },
    { x: 244, y: 92, vx: 7, vy: 30, symbol: '♫', phase: 2.7 },
    { x: 304, y: 76, vx: -9, vy: 27, symbol: '♩', phase: 3.9 },
    { x: 382, y: 96, vx: 8, vy: 29, symbol: '♬', phase: 5.0 },
    { x: 438, y: 112, vx: -7, vy: 25, symbol: '♫', phase: 6.1 },
  ];

  private readonly cats: readonly CatConfig[] = [
    {
      id: 0,
      cx: 184,
      cy: 196,
      scale: 1.0,
      furColor: '#E5D3B6',
      furShade: '#CEB896',
      muzzleColor: '#F4E9D7',
      stripeColor: '#B89B74',
      earInner: '#DF949A',
      eyeIris: '#24201C',
      headphoneColor: '#1B1E22',
      headphoneAccent: '#B59B75',
      energetic: true,
      phaseOffset: 0.0,
      blinkPeriod: 4.2,
    },
    {
      id: 1,
      cx: 368,
      cy: 200,
      scale: 0.94,
      furColor: '#2B2F37',
      furShade: '#1D2026',
      muzzleColor: '#3E434E',
      stripeColor: '#171A20',
      earInner: '#B47980',
      eyeIris: '#D9BC8C',
      headphoneColor: '#B59B75',
      headphoneAccent: '#141416',
      energetic: false,
      phaseOffset: 1.15,
      blinkPeriod: 5.4,
    },
  ];

  private readonly runtimes: [CatRuntime, CatRuntime] = [
    this.createRuntime('idle'),
    this.createRuntime('sleepy'),
  ];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionQuery.matches;
    this.motionQuery.addEventListener('change', this.onMotionChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.canvas.addEventListener('pointermove', this.onPointerMove, { passive: true });
    this.canvas.addEventListener('pointerleave', this.onPointerLeave, { passive: true });
    this.canvas.addEventListener('click', this.onClick);

    if (typeof IntersectionObserver !== 'undefined') {
      this.visibilityObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.target === this.canvas) {
              this.isNearViewport = entry.isIntersecting;
              this.syncLoop();
            }
          }
        },
        { rootMargin: '240px 0px' }
      );
      this.visibilityObserver.observe(this.canvas);
    }

    this.setupHiDpi();
    this.renderFrame(performance.now());
    this.syncLoop();
  }

  private createRuntime(mood: CharacterMood): CatRuntime {
    return {
      mood,
      clickCount: 0,
      clickResetTimer: 0,
      happyTimer: 0,
      annoyedTimer: 0,
      adjustTimer: 0,
      headTurn: 0,
      lookX: 0,
      lookY: 0,
      earPerk: 0,
      bubbleText: null,
      bubbleTimer: 0,
      localPlayEnergy: 0,
    };
  }

  public setState(nextState: CatVibeState): void {
    this.state = nextState;
    this.renderFrame(performance.now());
    this.syncLoop();
  }

  public getState(): CatVibeState {
    return this.state;
  }

  public getCatStates(): [CharacterMood, CharacterMood] {
    return [this.runtimes[0].mood, this.runtimes[1].mood];
  }

  public isPartyModeActive(): boolean {
    return this.partyTimer > 0;
  }

  public getPartyBlend(): number {
    return this.partyBlend;
  }

  /** Trigger headphone-adjust + curious reaction when user skips previous/next track. */
  public onTrackChange(): void {
    if (this.disposed) return;
    for (const rt of this.runtimes) {
      rt.adjustTimer = 1.05;
      rt.happyTimer = Math.max(rt.happyTimer, 0.45);
    }
    this.renderFrame(performance.now());
  }

  public setPlaying(on: boolean): void {
    this.setState(on ? 'PLAYING' : 'PAUSED');
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.visibilityObserver?.disconnect();
    this.motionQuery.removeEventListener('change', this.onMotionChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('click', this.onClick);
  }

  private toLogical(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    return {
      x: ((clientX - rect.left) / w) * LOGICAL_W,
      y: ((clientY - rect.top) / h) * LOGICAL_H,
    };
  }

  private getCatCenterX(cat: CatConfig): number {
    return cat.id === 0 ? cat.cx - 52 * this.partyBlend : cat.cx + 30 * this.partyBlend;
  }

  private findCatAt(lx: number, ly: number): 0 | 1 | null {
    let best: 0 | 1 | null = null;
    let bestDist = 78;
    for (const c of this.cats) {
      const cx = this.getCatCenterX(c);
      const d = Math.hypot(lx - cx, ly - (c.cy + 4));
      if (d < bestDist) {
        bestDist = d;
        best = c.id;
      }
    }
    return best;
  }

  private findTurntableAt(x: number, y: number): boolean {
    const tx = 76 - 20 * this.partyBlend;
    const ty = 236;
    return Math.hypot(x - tx, y - ty) <= 32;
  }

  private onPointerMove = (e: PointerEvent): void => {
    const { x, y } = this.toLogical(e.clientX, e.clientY);
    this.pointerActive = true;
    this.pointerX = x;
    this.pointerY = y;
    const hit = this.findCatAt(x, y);
    if (hit !== null || this.findTurntableAt(x, y)) {
      this.canvas.setAttribute('data-cursor', 'interactive');
    } else {
      this.canvas.removeAttribute('data-cursor');
    }
  };

  private onPointerLeave = (): void => {
    this.pointerActive = false;
    this.canvas.removeAttribute('data-cursor');
  };

  private onClick = (e: MouseEvent): void => {
    const { x, y } = this.toLogical(e.clientX, e.clientY);
    if (this.findTurntableAt(x, y)) {
      this.scratchTimer = 0.72;
      this.scratchAngle += 1.55;
      for (const rt of this.runtimes) {
        rt.adjustTimer = 0.55;
        rt.happyTimer = Math.max(rt.happyTimer, 1.15);
      }
      this.onTurntableScratchCb?.();
      this.renderFrame(performance.now());
      this.syncLoop();
      return;
    }
    const catIdx = this.findCatAt(x, y);
    if (catIdx !== null) {
      this.triggerCatInteraction(catIdx);
    }
  };

  public setOnTurntableScratch(cb: () => void): void {
    this.onTurntableScratchCb = cb;
  }

  public setRainActive(active: boolean): void {
    this.rainActive = active;
    this.renderFrame(performance.now());
    this.syncLoop();
  }

  /** Interactive click/tap state transitions without interrupting music playback. */
  public triggerCatInteraction(catIdx: 0 | 1): CharacterMood {
    const rt = this.runtimes[catIdx];

    // Prevent repeated triggers or timer resets while Doge Party Mode is active or exiting
    if (this.partyTimer > 0 || this.partyBlend > 0.05) {
      rt.clickCount = 0;
      rt.annoyedTimer = 0;
      rt.happyTimer = Math.max(rt.happyTimer, 1.1);
      rt.mood = 'happy';
      this.renderFrame(performance.now());
      this.syncLoop();
      return rt.mood;
    }

    rt.clickCount++;
    rt.clickResetTimer = 7.0;

    if (rt.clickCount === 7) {
      if (this.state === 'PLAYING') {
        this.activatePartyMode();
      } else {
        rt.annoyedTimer = 0;
        rt.happyTimer = 2.6;
        rt.bubbleText = 'Certified vibe inspector.';
        rt.bubbleTimer = 2.8;
        rt.clickCount = 0;
        rt.mood = 'happy';
      }
    } else if (rt.clickCount >= 3) {
      rt.happyTimer = 0;
      rt.annoyedTimer = 3.2;
      rt.bubbleText = ANNOYED_LINES[(rt.clickCount - 3) % ANNOYED_LINES.length];
      rt.bubbleTimer = 2.4;
      rt.mood = 'annoyed';
    } else {
      rt.annoyedTimer = 0;
      rt.happyTimer = 1.65;
      rt.bubbleText = null;
      rt.bubbleTimer = 0;
      rt.mood = 'happy';
    }

    this.renderFrame(performance.now());
    this.syncLoop();
    return rt.mood;
  }

  private activatePartyMode(): void {
    this.partyTimer = PARTY_DURATION_SEC;
    this.canvas.setAttribute('data-party', 'active');
    for (const rt of this.runtimes) {
      rt.clickCount = 0;
      rt.clickResetTimer = 0;
      rt.annoyedTimer = 0;
      rt.bubbleText = null;
      rt.bubbleTimer = 0;
      rt.happyTimer = 2.2;
      rt.mood = 'happy';
    }
  }

  private onMotionChange = (e: MediaQueryListEvent): void => {
    this.reducedMotion = e.matches;
    this.renderFrame(performance.now());
    this.syncLoop();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden && this.partyTimer > 0) {
      this.partyTimer = 0;
      this.canvas.removeAttribute('data-party');
    }
    this.syncLoop();
  };

  private syncLoop(): void {
    if (this.disposed) return;
    if (!this.isNearViewport && this.partyTimer > 0) {
      this.partyTimer = 0;
      this.canvas.removeAttribute('data-party');
    }
    const hasActiveBurst =
      this.partyTimer > 0 ||
      this.partyBlend > 0.01 ||
      this.scratchTimer > 0 ||
      this.rainBlend > 0.01 ||
      this.rainActive ||
      this.runtimes.some(
        (r) => r.happyTimer > 0 || r.annoyedTimer > 0 || r.adjustTimer > 0 || r.bubbleTimer > 0
      );
    const shouldRun =
      this.isNearViewport && !document.hidden && (!this.reducedMotion || hasActiveBurst);
    if (shouldRun && !this.rafId) {
      this.lastNow = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    } else if (!shouldRun && this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private setupHiDpi(): void {
    if (!this.ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = LOGICAL_W * dpr;
    this.canvas.height = LOGICAL_H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private updateRuntimeMood(cat: CatConfig, rt: CatRuntime, dt: number, t: number, wallDt = dt): void {
    if (rt.clickResetTimer > 0) {
      rt.clickResetTimer = Math.max(0, rt.clickResetTimer - wallDt);
      if (rt.clickResetTimer === 0) rt.clickCount = 0;
    }
    if (rt.happyTimer > 0) rt.happyTimer = Math.max(0, rt.happyTimer - wallDt);
    if (rt.annoyedTimer > 0) rt.annoyedTimer = Math.max(0, rt.annoyedTimer - wallDt);
    if (rt.adjustTimer > 0) rt.adjustTimer = Math.max(0, rt.adjustTimer - wallDt);
    if (rt.bubbleTimer > 0) {
      rt.bubbleTimer = Math.max(0, rt.bubbleTimer - wallDt);
      if (rt.bubbleTimer === 0) rt.bubbleText = null;
    }

    const catCx = this.getCatCenterX(cat);
    const nearCat =
      this.pointerActive && Math.hypot(this.pointerX - catCx, this.pointerY - cat.cy) < 120;

    if (rt.annoyedTimer > 0) {
      rt.mood = 'annoyed';
    } else if (rt.happyTimer > 0) {
      rt.mood = 'happy';
    } else if (rt.adjustTimer > 0.35) {
      rt.mood = rt.adjustTimer > 0.85 ? 'surprised' : 'curious';
    } else if (this.state === 'ERROR') {
      rt.mood = 'confused';
    } else if (this.state === 'WAITING') {
      rt.mood = 'curious';
    } else if (this.state === 'PLAYING') {
      if (this.partyBlend > 0.25) {
        rt.mood = Math.sin(t * 2.2 + cat.phaseOffset) > 0 ? 'singing' : 'happy';
      } else if (cat.energetic) {
        rt.mood = Math.sin(t * 0.9 + cat.phaseOffset) > 0.05 ? 'singing' : 'listening';
      } else {
        rt.mood = Math.sin(t * 0.55 + cat.phaseOffset) > 0.58 ? 'singing' : 'listening';
      }
    } else if (nearCat) {
      rt.mood = 'curious';
    } else {
      rt.mood = cat.energetic ? 'idle' : 'sleepy';
    }

    const targetDance = (this.state === 'PLAYING' || this.externalBeatEnergy > 0.12) && rt.mood !== 'annoyed' ? Math.max(this.state === 'PLAYING' ? 1 : 0, this.externalBeatEnergy) : 0;
    rt.localPlayEnergy += (targetDance - rt.localPlayEnergy) * Math.min(1, dt * 6);

    const targetLX = this.pointerActive
      ? Math.max(-1, Math.min(1, (this.pointerX - catCx) / 140)) * 3.8
      : 0;
    const targetLY = this.pointerActive
      ? Math.max(-1, Math.min(1, (this.pointerY - (cat.cy - 20)) / 120)) * 2.4
      : 0;
    const targetTurn = nearCat ? targetLX * 0.025 : 0;
    const targetPerk = nearCat ? 1 : 0;

    const k = Math.min(1, dt * 9);
    rt.lookX += (targetLX - rt.lookX) * k;
    rt.lookY += (targetLY - rt.lookY) * k;
    rt.headTurn += (targetTurn - rt.headTurn) * k;
    rt.earPerk += (targetPerk - rt.earPerk) * k;
  }

  private drawLoungeStage(ctx: CanvasRenderingContext2D): void {
    // Soft midnight acoustic rug/riser base (no harsh rectangular border!)
    const grad = ctx.createRadialGradient(
      LOGICAL_W * 0.5,
      200,
      24,
      LOGICAL_W * 0.5,
      200,
      250
    );
    const glow = 0.05 + this.playEnergy * 0.12 + this.waitBlend * 0.03 + this.partyBlend * 0.11;
    grad.addColorStop(0, `rgba(181, 155, 117, ${glow.toFixed(3)})`);
    grad.addColorStop(0.68, 'rgba(20, 20, 22, 0.25)');
    grad.addColorStop(1, 'rgba(9, 10, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle late-night rain streaks when Rain Ambience is toggled ON
    if (this.rainBlend > 0.02) {
      const nowSec = performance.now() * 0.001;
      ctx.save();
      ctx.strokeStyle = `rgba(186, 210, 238, ${(0.20 * this.rainBlend).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 22; i++) {
        const rx = ((i * 53 + nowSec * 42) % (LOGICAL_W + 40)) - 20;
        const ry = ((i * 37 + nowSec * 190) % 270);
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + 13);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Subtle matte charcoal studio floor pad + audio-reactive beat halo ring
    const beatHalo = this.playEnergy * (0.28 + Math.sin(performance.now() * 0.0075) * 0.14) + this.scratchTimer * 0.45;
    if (beatHalo > 0.04) {
      ctx.save();
      ctx.strokeStyle = `rgba(196, 154, 98, ${Math.min(0.65, beatHalo).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(278 - 4 * this.partyBlend, 266, 214 + 28 * this.partyBlend + beatHalo * 8, 21, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = '#141416';
    ctx.strokeStyle = this.partyBlend > 0.15 ? 'rgba(181, 155, 117, 0.42)' : '#282B30';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(278 - 4 * this.partyBlend, 266, 208 + 28 * this.partyBlend, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Small minimal vinyl record player balanced on left margin (rotates smoothly when playing)
    ctx.save();
    ctx.translate(76 - 20 * this.partyBlend, 228);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 34, 28, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Dark walnut plinth
    ctx.fillStyle = '#1B1612';
    ctx.strokeStyle = '#2E2620';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-24, -10, 48, 42, 4);
    ctx.fill();
    ctx.stroke();
    // Spinning dark vinyl platter + bronze label
    ctx.save();
    ctx.translate(-3, 10);
    const spin =
      (this.reducedMotion ? 0 : performance.now() * 0.0022 * this.playEnergy) + this.scratchAngle;
    ctx.rotate(spin);
    ctx.fillStyle = '#090A0C';
    ctx.strokeStyle = this.playEnergy > 0.2 ? 'rgba(180, 154, 118, 0.5)' : '#282B30';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(233, 230, 223, 0.08)';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0.2, 2.2);
    ctx.stroke();
    ctx.fillStyle = '#B49A76';
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#08090B';
    ctx.beginPath();
    ctx.arc(0, 0, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Pivoting bronze tonearm resting onto disc while playing
    const armAngle = -0.18 + this.playEnergy * 0.26;
    ctx.save();
    ctx.translate(16, -2);
    ctx.rotate(armAngle);
    ctx.strokeStyle = '#B49A76';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-4, 16);
    ctx.lineTo(-8, 20);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Small minimal studio turntable speaker accessory tucked cleanly far-right
    ctx.save();
    const speakerPulse = this.partyBlend * Math.max(0, Math.sin(performance.now() * 0.012)) * 1.6;
    ctx.translate(476 + 28 * this.partyBlend, 222 - speakerPulse * 0.6);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 40, 24, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#16171A';
    ctx.strokeStyle = '#282B30';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-20, -14, 40, 54, 4);
    ctx.fill();
    ctx.stroke();

    // Woofer & bronze tweeter ring
    ctx.fillStyle = '#0D0E10';
    ctx.beginPath();
    ctx.arc(0, 18, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = this.playEnergy > 0.2 ? 'rgba(181, 155, 117, 0.75)' : '#282B30';
    ctx.beginPath();
    ctx.arc(0, 18, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -3, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCat(
    ctx: CanvasRenderingContext2D,
    cat: CatConfig,
    rt: CatRuntime,
    t: number
  ): void {
    const motion = this.reducedMotion ? 0 : 1;
    const dance = rt.localPlayEnergy;
    const party = this.partyBlend;
    const amp = (cat.energetic ? 1.0 : 0.62) * (1 + party * 0.68);
    const freq = (cat.energetic ? 6.6 : 4.2) + party * 3.4;
    const phase = t * (1.7 + dance * freq) + cat.phaseOffset;

    const bob =
      motion *
      (Math.sin(phase) * (1.6 + dance * (5.8 + party * 4.4) * amp) +
        (rt.happyTimer > 0 ? Math.abs(Math.sin(t * 14)) * 5.0 : 0) +
        this.waitBlend * Math.sin(t * 2.4 + cat.phaseOffset) * 1.2);

    const tilt =
      motion * (Math.sin(phase * 0.5) * (0.02 + dance * (0.08 + party * 0.065) * amp)) +
      rt.headTurn +
      (rt.mood === 'confused' ? (cat.energetic ? -0.14 : 0.12) : 0) +
      (rt.mood === 'annoyed' ? -0.06 : 0) +
      (rt.adjustTimer > 0 ? 0.09 : 0);

    const blinkCycle = (t + cat.phaseOffset * 1.4) % cat.blinkPeriod;
    const isBlinking = blinkCycle < 0.14;

    const earWiggle =
      motion *
      (Math.sin(t * (3.0 + party * 4.5) + cat.phaseOffset * 2) * 0.04 * (0.35 + dance + party + this.waitBlend) +
        rt.earPerk * 0.09 -
        (rt.mood === 'annoyed' ? 0.18 : 0));

    // Gentle idle chest breathing + energetic groove on play/party
    const breath = motion * Math.sin(t * 1.9 + cat.phaseOffset) * 0.016;
    ctx.save();
    ctx.translate(this.getCatCenterX(cat) + motion * party * Math.sin(phase * 0.5) * 4.2, cat.cy);
    ctx.scale(cat.scale * (1 + breath), cat.scale * (1 - breath * 0.5));

    // Soft contact shadow directly under cat & cushion
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 68, 52, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Smooth S-curve Tail with independent secondary wag
    const tailWag =
      motion *
      Math.sin(t * (cat.energetic ? 1.8 + dance * 4.2 : 1.1 + dance * 2.1) + cat.phaseOffset) *
      (rt.happyTimer > 0 ? 24 : 9 + dance * 14 * amp);
    const tailDir = cat.energetic ? -1 : 1;
    ctx.strokeStyle = cat.furShade;
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tailDir * 36, 46);
    ctx.bezierCurveTo(
      tailDir * 70,
      44 + tailWag * 0.4,
      tailDir * 84,
      6 + tailWag * 0.7,
      tailDir * 68,
      -20 + tailWag * 0.9
    );
    ctx.stroke();

    ctx.strokeStyle = cat.furColor;
    ctx.lineWidth = 9.5;
    ctx.beginPath();
    ctx.moveTo(tailDir * 36, 46);
    ctx.bezierCurveTo(
      tailDir * 70,
      44 + tailWag * 0.4,
      tailDir * 84,
      6 + tailWag * 0.7,
      tailDir * 68,
      -20 + tailWag * 0.9
    );
    ctx.stroke();

    // Pear-shaped Cozy Body
    ctx.fillStyle = cat.furColor;
    ctx.beginPath();
    ctx.moveTo(-42, 48);
    ctx.bezierCurveTo(-46, 16, -24, 2, 0, 2);
    ctx.bezierCurveTo(24, 2, 46, 16, 42, 48);
    ctx.bezierCurveTo(40, 68, 22, 68, 0, 68);
    ctx.bezierCurveTo(-22, 68, -40, 68, -42, 48);
    ctx.closePath();
    ctx.fill();

    // Subtle body shading along lower belly
    ctx.fillStyle = cat.furShade;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(0, 56, 36, 11, 0, 0, Math.PI);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Fluffy Chest Bib
    ctx.fillStyle = cat.muzzleColor;
    ctx.beginPath();
    ctx.ellipse(0, 42, 18, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // Paws: tapping during listening/singing, raised wave on happy, raised earcup adjust on track change
    const tapRate = (cat.energetic ? 8.4 : 4.8) + party * 4.6;
    const tapAmp = (cat.energetic ? 6.5 : 3.2) * (1 + party * 0.8);
    const tapL = motion * dance * Math.max(0, Math.sin(t * tapRate + cat.phaseOffset)) * tapAmp;
    const tapR =
      motion *
      dance *
      Math.max(0, Math.sin(t * tapRate + cat.phaseOffset + Math.PI * 0.85)) *
      tapAmp;

    ctx.fillStyle = cat.muzzleColor;
    ctx.strokeStyle = cat.furShade;
    ctx.lineWidth = 1.5;

    // Left paw
    const happyWave = rt.happyTimer > 0 ? Math.abs(Math.sin(t * 15)) * 18 : 0;
    ctx.beginPath();
    ctx.ellipse(-20, 61 - tapL - happyWave, 11, 7.5, -happyWave * 0.02, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Right paw: adjusts headphone cup during track change or WAITING
    const adjustRatio = Math.max(this.waitBlend, Math.min(1, rt.adjustTimer * 1.4));
    if (adjustRatio > 0.12 && (cat.energetic || rt.adjustTimer > 0.1)) {
      const ax = 20 + adjustRatio * 24;
      const ay = 61 - adjustRatio * 74 + Math.sin(t * 9) * 2.5 * motion;
      ctx.beginPath();
      ctx.ellipse(ax, ay, 10.5, 7, -0.45 * adjustRatio, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(20, 61 - tapR, 11, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Head Group
    ctx.save();
    ctx.translate(0, -18 + bob);
    ctx.rotate(tilt);

    // Sculpted Pointed Cat Ears
    for (const dir of [-1, 1] as const) {
      ctx.save();
      ctx.translate(dir * 26, -24);
      ctx.rotate(dir * earWiggle);
      ctx.translate(-dir * 26, 24);

      ctx.fillStyle = cat.furColor;
      ctx.beginPath();
      ctx.moveTo(dir * 13, -24);
      ctx.quadraticCurveTo(dir * 26, -54, dir * 39, -56);
      ctx.quadraticCurveTo(dir * 45, -34, dir * 42, -12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = cat.earInner;
      ctx.beginPath();
      ctx.moveTo(dir * 19, -24);
      ctx.quadraticCurveTo(dir * 27, -45, dir * 35, -47);
      ctx.quadraticCurveTo(dir * 39, -32, dir * 37, -18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Cheek-contoured Head Silhouette
    ctx.fillStyle = cat.furColor;
    ctx.beginPath();
    ctx.moveTo(-42, 4);
    ctx.bezierCurveTo(-44, -26, -24, -40, 0, -40);
    ctx.bezierCurveTo(24, -40, 44, -26, 42, 4);
    ctx.bezierCurveTo(44, 24, 24, 34, 0, 34);
    ctx.bezierCurveTo(-24, 34, -44, 24, -42, 4);
    ctx.closePath();
    ctx.fill();

    // Subtle Forehead & Cheek Fur Markings
    ctx.strokeStyle = cat.stripeColor;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.55;
    for (const sx of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(sx, -35);
      ctx.lineTo(sx, -27);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Warm Muzzle Cushion
    ctx.fillStyle = cat.muzzleColor;
    ctx.beginPath();
    ctx.ellipse(-6, 12, 11, 8.5, 0, 0, Math.PI * 2);
    ctx.ellipse(6, 12, 11, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle Sound Ripple Arcs outside headphones only during active music
    if (dance > 0.15 && motion) {
      const pulse = (t * (cat.energetic ? 2.1 : 1.5) + cat.phaseOffset) % 1;
      const pAlpha = (1 - pulse) * dance * 0.34;
      ctx.strokeStyle = `rgba(181, 155, 117, ${pAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.6;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(
          dir * 48,
          0,
          14 + pulse * 13,
          dir === -1 ? Math.PI * 0.68 : -Math.PI * 0.32,
          dir === -1 ? Math.PI * 1.32 : Math.PI * 0.32
        );
        ctx.stroke();
      }
    }

    // Studio Headphones (layered padded band + metallic yoke + contoured earcups)
    const hpWiggle = adjustRatio * Math.sin(t * 10) * 0.035 * motion;
    ctx.save();
    ctx.rotate(hpWiggle);

    ctx.strokeStyle = cat.headphoneColor;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.arc(0, -6, 48, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();

    // Thin inner cushion band highlight
    ctx.strokeStyle = 'rgba(232, 230, 224, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -4, 44.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    for (const dir of [-1, 1]) {
      // Soft leather cushion rim
      ctx.fillStyle = '#121316';
      ctx.beginPath();
      ctx.roundRect(dir * 42 - 9, -18, 18, 36, 8);
      ctx.fill();

      // Acoustic outer cup
      ctx.fillStyle = cat.headphoneColor;
      ctx.beginPath();
      ctx.roundRect(dir * 45 - 8, -15, 16, 30, 7);
      ctx.fill();

      // Champagne bronze ring detail
      ctx.strokeStyle = cat.headphoneAccent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(dir * 45 - 5, -10, 10, 20, 4);
      ctx.stroke();
    }
    ctx.restore();

    // Eyes driven by 9-state mood system
    this.drawCatEyes(ctx, cat, rt, isBlinking);

    // Tiny triangular cat nose
    ctx.fillStyle = '#E0828D';
    ctx.beginPath();
    ctx.moveTo(-3.5, 6);
    ctx.lineTo(3.5, 6);
    ctx.lineTo(0, 10);
    ctx.closePath();
    ctx.fill();

    // Fine whiskers
    ctx.strokeStyle = cat.energetic ? 'rgba(90, 76, 56, 0.45)' : 'rgba(180, 184, 194, 0.35)';
    ctx.lineWidth = 1.2;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 18, 10);
      ctx.lineTo(dir * 34, 8);
      ctx.moveTo(dir * 18, 14);
      ctx.lineTo(dir * 33, 16);
      ctx.stroke();
    }

    // Expressive Mouth (singing alternates shapes, annoyed pout, cute :3)
    this.drawCatMouth(ctx, cat, rt, t);

    // Small '?' badge when confused
    if (rt.mood === 'confused') {
      ctx.fillStyle = '#B59B75';
      ctx.font = 'bold 16px "IBM Plex Mono", monospace';
      ctx.fillText('?', cat.energetic ? -42 : 34, -44);
    }

    ctx.restore();

    // Playful Speech Bubble above this cat on repeated poke / 7th click
    if (rt.bubbleText) {
      this.drawCatBubble(ctx, rt.bubbleText, rt.mood === 'annoyed');
    }

    ctx.restore();
  }

  private drawCatEyes(
    ctx: CanvasRenderingContext2D,
    cat: CatConfig,
    rt: CatRuntime,
    isBlinking: boolean
  ): void {
    const mood = rt.mood;
    ctx.strokeStyle = cat.energetic ? '#1B1A1E' : '#E8E6E0';
    ctx.fillStyle = cat.eyeIris;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';

    for (const [idx, ex] of ([-15, 15] as const).entries()) {
      if (mood === 'annoyed') {
        // Slanted narrowed eyes + brow line
        ctx.fillStyle = cat.eyeIris;
        ctx.beginPath();
        ctx.ellipse(ex + rt.lookX * 0.4, -2, 5, 2.8, idx === 0 ? 0.25 : -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = cat.energetic ? '#1D1C21' : '#E8E6E0';
        ctx.beginPath();
        ctx.moveTo(ex - 7, idx === 0 ? -9 : -5);
        ctx.lineTo(ex + 7, idx === 0 ? -5 : -9);
        ctx.stroke();
      } else if (mood === 'happy' || (mood === 'singing' && cat.energetic && isBlinking)) {
        // Joy crescent arcs ^^
        ctx.strokeStyle = cat.energetic ? '#1B1A1E' : '#E8E6E0';
        ctx.beginPath();
        ctx.arc(ex, 0, 6.8, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      } else if (mood === 'sleepy' || isBlinking) {
        // Soft relaxed drooping eyelid curve
        ctx.strokeStyle = cat.energetic ? '#1B1A1E' : '#D8D4CA';
        ctx.beginPath();
        ctx.arc(ex, -1, 6.5, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      } else if (mood === 'surprised' || mood === 'confused') {
        const r = mood === 'confused' && idx === 1 ? 4.2 : 6.0;
        ctx.fillStyle = cat.eyeIris;
        ctx.beginPath();
        ctx.arc(ex + rt.lookX * 0.4, -2 + rt.lookY * 0.4, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex + rt.lookX * 0.4 - 1.8, -4 + rt.lookY * 0.4, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Curious / Listening / Idle expressive pupils tracking pointer gently
        ctx.fillStyle = cat.eyeIris;
        ctx.beginPath();
        ctx.ellipse(ex + rt.lookX, -2 + rt.lookY, 4.8, 5.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex + rt.lookX - 1.4, -4 + rt.lookY, 1.6, 0, Math.PI * 2);
        ctx.fill();
        // Soft top eyelid fold for sleepy chill character on Cat 02
        if (!cat.energetic && mood !== 'curious') {
          ctx.fillStyle = cat.furColor;
          ctx.beginPath();
          ctx.fillRect(ex - 6, -8, 12, 4.2);
        }
      }
    }
  }

  private drawCatMouth(
    ctx: CanvasRenderingContext2D,
    cat: CatConfig,
    rt: CatRuntime,
    t: number
  ): void {
    const mood = rt.mood;
    ctx.strokeStyle = cat.energetic ? '#1D1C21' : '#D8D4CA';
    ctx.lineWidth = 2.0;

    if (mood === 'annoyed') {
      ctx.beginPath();
      ctx.moveTo(-5, 16);
      ctx.quadraticCurveTo(0, 12, 5, 16);
      ctx.stroke();
    } else if (mood === 'confused') {
      ctx.beginPath();
      ctx.moveTo(-6, 15);
      ctx.quadraticCurveTo(-2, 12, 1, 15);
      ctx.quadraticCurveTo(4, 18, 7, 14);
      ctx.stroke();
    } else if (mood === 'singing') {
      if (this.reducedMotion) {
        ctx.fillStyle = '#B84B59';
        ctx.beginPath();
        ctx.ellipse(0, 15, 4.2, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const cycle = Math.sin(t * (cat.energetic ? 7.2 : 4.4) + cat.phaseOffset);
        if (cycle > 0.25) {
          // Open oval singing vowel
          ctx.fillStyle = '#B84B59';
          ctx.beginPath();
          ctx.ellipse(0, 15.5, cat.energetic ? 4.8 : 3.6, 2.5 + cycle * (cat.energetic ? 3.8 : 2.2), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (cycle < -0.35) {
          // Happy smile
          ctx.beginPath();
          ctx.arc(0, 12, 5.5, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        } else {
          // ':3'
          ctx.beginPath();
          ctx.arc(-3.5, 12.5, 3.5, 0, Math.PI);
          ctx.arc(3.5, 12.5, 3.5, 0, Math.PI);
          ctx.stroke();
        }
      }
    } else if (mood === 'happy') {
      ctx.beginPath();
      ctx.arc(0, 11.5, 6.2, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-3.5, 12.5, 3.5, 0, Math.PI);
      ctx.arc(3.5, 12.5, 3.5, 0, Math.PI);
      ctx.stroke();
    }
  }

  private drawCatBubble(ctx: CanvasRenderingContext2D, text: string, isAnnoyed: boolean): void {
    ctx.save();
    ctx.font = '600 11.5px "Plus Jakarta Sans", sans-serif';
    const textW = ctx.measureText(text).width;
    const bw = Math.min(206, textW + 22);
    const bh = 28;
    const bx = -bw * 0.5;
    const by = -102;

    ctx.fillStyle = isAnnoyed ? '#1B1E22' : '#E8E6E0';
    ctx.strokeStyle = isAnnoyed ? '#B59B75' : '#282B30';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isAnnoyed ? '#E8E6E0' : '#090A0C';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, by + bh * 0.5 + 0.5);
    ctx.restore();
  }

  /**
   * Original procedural Midnight-Studio Shiba Inu ("Doge") companion rendered during
   * the hidden 8-second Doge Party Mode (omitting unpermitted external GIF hotlinks).
   */
  private drawDancingDoge(ctx: CanvasRenderingContext2D, t: number): void {
    const ease = this.partyBlend * this.partyBlend * (3 - 2 * this.partyBlend);
    if (ease <= 0.01) return;

    const motion = this.reducedMotion ? 0 : 1;
    const phase = t * 9.8;
    const swayX = motion * Math.sin(phase * 0.5) * 6.5;
    const bounce = motion * Math.abs(Math.sin(phase)) * 8.5;
    const tilt = motion * Math.sin(phase * 0.5) * 0.11;
    const scale = (0.72 + 0.28 * ease) * 0.96;
    const enterOffsetY = (1 - ease) * 24;

    ctx.save();
    ctx.globalAlpha = ease;
    ctx.translate(DOGE_CX + swayX, DOGE_CY + enterOffsetY);
    ctx.scale(scale, scale);

    // Contact shadow on riser
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.ellipse(0, 68, 46 - bounce * 0.4, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -bounce);

    // Curled fluffy Shiba tail wagging enthusiastically
    const tailAngle = motion * Math.sin(t * 11.5) * 0.32;
    ctx.save();
    ctx.translate(-32, 32);
    ctx.rotate(tailAngle);
    ctx.strokeStyle = '#B87E35';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-8, -14, 18, Math.PI * 0.4, Math.PI * 1.9);
    ctx.stroke();
    ctx.strokeStyle = '#DFAA5D';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(-8, -14, 18, Math.PI * 0.4, Math.PI * 1.9);
    ctx.stroke();
    ctx.restore();

    // Cozy Shiba torso
    ctx.fillStyle = '#DFAA5D';
    ctx.beginPath();
    ctx.moveTo(-38, 48);
    ctx.bezierCurveTo(-42, 16, -22, 2, 0, 2);
    ctx.bezierCurveTo(22, 2, 42, 16, 38, 48);
    ctx.bezierCurveTo(36, 66, 20, 67, 0, 67);
    ctx.bezierCurveTo(-20, 67, -36, 66, -38, 48);
    ctx.closePath();
    ctx.fill();

    // Cream urajiro chest marking
    ctx.fillStyle = '#F3E7D2';
    ctx.beginPath();
    ctx.ellipse(0, 42, 18, 21, 0, 0, Math.PI * 2);
    ctx.fill();

    // Energetic alternating paws
    const pawL = motion * Math.max(0, Math.sin(phase)) * 14;
    const pawR = motion * Math.max(0, Math.sin(phase + Math.PI)) * 14;
    ctx.fillStyle = '#F3E7D2';
    ctx.strokeStyle = '#B87E35';
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.ellipse(-20, 58 - pawL, 10.5, 7, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(20, 58 - pawR, 10.5, 7, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Shiba Head Group
    ctx.save();
    ctx.translate(0, -18);
    ctx.rotate(tilt);

    // Pointed Shiba triangular ears
    const earBounce = motion * Math.sin(t * 10) * 0.08;
    for (const dir of [-1, 1] as const) {
      ctx.save();
      ctx.translate(dir * 25, -24);
      ctx.rotate(dir * earBounce);
      ctx.translate(-dir * 25, 24);

      ctx.fillStyle = '#D9A154';
      ctx.beginPath();
      ctx.moveTo(dir * 12, -23);
      ctx.quadraticCurveTo(dir * 27, -53, dir * 37, -51);
      ctx.quadraticCurveTo(dir * 42, -31, dir * 38, -11);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#EED4B8';
      ctx.beginPath();
      ctx.moveTo(dir * 18, -23);
      ctx.quadraticCurveTo(dir * 26, -43, dir * 33, -42);
      ctx.quadraticCurveTo(dir * 36, -29, dir * 33, -17);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Broad cheeked Shiba head silhouette
    ctx.fillStyle = '#DFAA5D';
    ctx.beginPath();
    ctx.moveTo(-43, 6);
    ctx.bezierCurveTo(-44, -24, -22, -39, 0, -39);
    ctx.bezierCurveTo(22, -39, 44, -24, 43, 6);
    ctx.bezierCurveTo(43, 25, 23, 33, 0, 33);
    ctx.bezierCurveTo(-23, 33, -43, 25, -43, 6);
    ctx.closePath();
    ctx.fill();

    // Classic cream Shiba cheek + muzzle mask (urajiro)
    ctx.fillStyle = '#F3E7D2';
    ctx.beginPath();
    ctx.ellipse(-18, 13, 18, 15, -0.15, 0, Math.PI * 2);
    ctx.ellipse(18, 13, 18, 15, 0.15, 0, Math.PI * 2);
    ctx.ellipse(0, 16, 17, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Signature Shiba cream eyebrow spots
    ctx.fillStyle = '#F5EBDC';
    ctx.beginPath();
    ctx.ellipse(-13, -13, 4.5, 3, -0.2, 0, Math.PI * 2);
    ctx.ellipse(13, -13, 4.5, 3, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Rosy cheeks
    ctx.fillStyle = 'rgba(223, 128, 134, 0.42)';
    ctx.beginPath();
    ctx.ellipse(-24, 9, 6, 3.6, 0, 0, Math.PI * 2);
    ctx.ellipse(24, 9, 6, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Expressive happy eyes (alternates joyful arc wink during dance)
    const happyBlink = Math.sin(t * 4.4) > 0.72;
    for (const ex of [-14, 14] as const) {
      if (happyBlink) {
        ctx.strokeStyle = '#1E1A16';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, -1, 6.2, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#1E1A16';
        ctx.beginPath();
        ctx.arc(ex, -2, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 1.5, -3.8, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Dark rounded Shiba snout bridge & nose
    ctx.fillStyle = '#241F1B';
    ctx.beginPath();
    ctx.ellipse(0, 6, 5.2, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Happy Shiba smile & pink tongue bounce
    ctx.strokeStyle = '#241F1B';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, 14);
    ctx.stroke();

    ctx.fillStyle = '#D86A76';
    ctx.beginPath();
    ctx.ellipse(0, 17, 5, 4.5 + Math.abs(Math.sin(phase)) * 1.8, 0, 0, Math.PI);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(-4.5, 14, 4.5, 0, Math.PI * 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4.5, 14, 4.5, Math.PI * 0.1, Math.PI);
    ctx.stroke();

    // Studio Headphones with champagne-bronze party accent
    ctx.strokeStyle = '#1B1E22';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, -6, 46, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(181, 155, 117, 0.5)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -4, 42.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = '#121316';
      ctx.beginPath();
      ctx.roundRect(dir * 41 - 8, -16, 16, 32, 7);
      ctx.fill();
      ctx.fillStyle = '#1B1E22';
      ctx.beginPath();
      ctx.roundRect(dir * 44 - 7, -13, 14, 26, 6);
      ctx.fill();
      ctx.strokeStyle = '#B59B75';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.roundRect(dir * 44 - 4.5, -9, 9, 18, 3.5);
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();
  }

  private drawNotes(ctx: CanvasRenderingContext2D, dt: number, t: number): void {
    const targetNotes = this.state === 'PLAYING' && !this.reducedMotion ? 1 : 0;
    this.notesOpacity += (targetNotes - this.notesOpacity) * Math.min(1, dt * 5);

    const targetPartyNotes =
      this.partyBlend > 0.05 && this.state === 'PLAYING' && !this.reducedMotion ? this.partyBlend : 0;
    this.partyNotesOpacity += (targetPartyNotes - this.partyNotesOpacity) * Math.min(1, dt * 6);

    if (this.notesOpacity < 0.02 && this.partyNotesOpacity < 0.02) return;

    ctx.save();
    if (this.notesOpacity >= 0.02) {
      ctx.font = '18px sans-serif';
      for (const note of this.notes) {
        note.y -= note.vy * dt * (1 + this.partyBlend * 0.45);
        note.x += Math.sin(t * 2.1 + note.phase) * note.vx * dt;
        if (note.y < 24) {
          note.y = 148 + (note.phase % 18);
        }
        const heightFade = Math.max(0, Math.min(1, (note.y - 22) / 48));
        const alpha = this.notesOpacity * heightFade * 0.85;
        ctx.fillStyle = `rgba(181, 155, 117, ${alpha.toFixed(3)})`;
        ctx.fillText(note.symbol, note.x, note.y);
      }
    }

    if (this.partyNotesOpacity >= 0.02) {
      ctx.font = 'bold 17px sans-serif';
      for (let i = 0; i < this.partyNotes.length; i++) {
        const note = this.partyNotes[i];
        note.y -= note.vy * dt;
        note.x += Math.sin(t * 3.1 + note.phase) * note.vx * dt;
        if (note.y < 20) {
          note.y = 114 + ((note.phase * 7) % 24);
        }
        const heightFade = Math.max(0, Math.min(1, (note.y - 18) / 36));
        const alpha = this.partyNotesOpacity * heightFade * 0.92;
        ctx.fillStyle =
          i % 2 === 0
            ? `rgba(223, 170, 93, ${alpha.toFixed(3)})`
            : `rgba(232, 230, 224, ${alpha.toFixed(3)})`;
        ctx.fillText(note.symbol, note.x, note.y);
      }
    }
    ctx.restore();
  }

  private loop = (now: number): void => {
    this.rafId = 0;
    if (this.disposed || !this.isNearViewport || document.hidden) return;
    this.renderFrame(now);
    const hasActiveBurst =
      this.partyTimer > 0 ||
      this.partyBlend > 0.01 ||
      this.scratchTimer > 0 ||
      this.rainBlend > 0.01 ||
      this.rainActive ||
      this.runtimes.some(
        (r) => r.happyTimer > 0 || r.annoyedTimer > 0 || r.adjustTimer > 0 || r.bubbleTimer > 0
      );
    if (!this.reducedMotion || hasActiveBurst) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private renderFrame(now: number): void {
    if (!this.ctx) return;

    const wallDt = Math.min(Math.max((now - this.lastNow) * 0.001, 0.001), 0.5);
    const dt = Math.min(wallDt, 0.05);
    this.lastNow = now;
    const t = now * 0.001;

    if (this.partyTimer > 0) {
      if (this.state === 'PAUSED' || this.state === 'IDLE' || this.state === 'ERROR') {
        this.partyTimer = 0;
        this.canvas.removeAttribute('data-party');
      } else {
        this.partyTimer = Math.max(0, this.partyTimer - wallDt);
        if (this.partyTimer === 0) {
          this.canvas.removeAttribute('data-party');
        }
      }
    }

    const targetParty = this.partyTimer > 0 ? 1 : 0;
    this.partyBlend += (targetParty - this.partyBlend) * Math.min(1, dt * (targetParty ? 7.5 : 5.2));
    if (targetParty === 0 && this.partyBlend < 0.004) {
      this.partyBlend = 0;
    }

    if (this.scratchTimer > 0) {
      this.scratchTimer = Math.max(0, this.scratchTimer - dt);
      if (!this.reducedMotion) {
        this.scratchAngle += Math.sin(this.scratchTimer * 28) * dt * 16;
      }
    }
    this.rainBlend += ((this.rainActive ? 1 : 0) - this.rainBlend) * Math.min(1, dt * 5);

    const targetPlay = this.state === 'PLAYING' ? 1 : 0;
    const targetWait = this.state === 'WAITING' ? 1 : 0;
    const targetError = this.state === 'ERROR' ? 1 : 0;
    const lerpRate = Math.min(1, dt * 6);

    this.playEnergy += (targetPlay - this.playEnergy) * lerpRate;
    this.waitBlend += (targetWait - this.waitBlend) * lerpRate;
    this.errorBlend += (targetError - this.errorBlend) * lerpRate;

    for (let i = 0; i < this.cats.length; i++) {
      this.updateRuntimeMood(this.cats[i], this.runtimes[i], dt, t, wallDt);
    }

    this.ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    this.drawLoungeStage(this.ctx);

    if (this.partyBlend > 0.01) {
      this.drawDancingDoge(this.ctx, t);
    }

    for (let i = 0; i < this.cats.length; i++) {
      this.drawCat(this.ctx, this.cats[i], this.runtimes[i], t);
    }

    this.drawNotes(this.ctx, dt, t);
  }
}
