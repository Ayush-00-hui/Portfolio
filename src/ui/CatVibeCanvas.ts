import type { PlaylistPlayerState } from '../services/PlaylistPlayer';

export type CatVibeState = PlaylistPlayerState;

interface CatProfile {
  cx: number;
  cy: number;
  scale: number;
  furColor: string;
  muzzleColor: string;
  earInner: string;
  headphoneColor: string;
  headphoneAccent: string;
  energetic: boolean;
  phaseOffset: number;
  blinkPeriod: number;
}

interface FloatingNote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  symbol: string;
  alpha: number;
  phase: number;
}

const LOGICAL_W = 460;
const LOGICAL_H = 300;

/**
 * Cute animated headphone-wearing cats for AFTER HOURS ("Just vibing.").
 * Decorative animation driven by the player state machine (never raw audio analysis).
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

  private readonly notes: FloatingNote[] = [
    { x: 145, y: 120, vx: 6, vy: 28, symbol: '♪', alpha: 0, phase: 0.0 },
    { x: 228, y: 140, vx: -5, vy: 24, symbol: '♫', alpha: 0, phase: 1.7 },
    { x: 308, y: 118, vx: 4, vy: 26, symbol: '♩', alpha: 0, phase: 3.1 },
    { x: 185, y: 155, vx: -4, vy: 22, symbol: '♪', alpha: 0, phase: 4.4 },
  ];

  private readonly cats: readonly CatProfile[] = [
    {
      cx: LOGICAL_W * 0.34,
      cy: LOGICAL_H - 106,
      scale: 1.0,
      furColor: '#e8c49a',
      muzzleColor: '#f3d9b8',
      earInner: '#f4a2a8',
      headphoneColor: '#27272a',
      headphoneAccent: '#e29b4d',
      energetic: true,
      phaseOffset: 0,
      blinkPeriod: 4.1,
    },
    {
      cx: LOGICAL_W * 0.67,
      cy: LOGICAL_H - 102,
      scale: 0.92,
      furColor: '#3f3f46',
      muzzleColor: '#52525b',
      earInner: '#f4a2a8',
      headphoneColor: '#e29b4d',
      headphoneAccent: '#27272a',
      energetic: false,
      phaseOffset: 0.85,
      blinkPeriod: 5.3,
    },
  ];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionQuery.matches;
    this.motionQuery.addEventListener('change', this.onMotionChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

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
        { rootMargin: '250px 0px' }
      );
      this.visibilityObserver.observe(this.canvas);
    }

    this.setupHiDpi();
    this.renderFrame(performance.now());
    this.syncLoop();
  }

  public setState(nextState: CatVibeState): void {
    this.state = nextState;
    this.renderFrame(performance.now());
    this.syncLoop();
  }

  public getState(): CatVibeState {
    return this.state;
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
  }

  private onMotionChange = (e: MediaQueryListEvent): void => {
    this.reducedMotion = e.matches;
    this.renderFrame(performance.now());
  };

  private onVisibilityChange = (): void => {
    this.syncLoop();
  };

  private syncLoop(): void {
    if (this.disposed) return;
    const shouldRun = this.isNearViewport && !document.hidden;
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

  private drawCat(
    ctx: CanvasRenderingContext2D,
    cat: CatProfile,
    t: number
  ): void {
    const motion = this.reducedMotion ? 0 : 1;
    const amp = cat.energetic ? 1.0 : 0.65;
    const speed = cat.energetic ? 6.8 : 5.4;
    const phase = t * (1.8 + this.playEnergy * speed) + cat.phaseOffset;

    const bob =
      motion *
      (Math.sin(phase) * (2.2 + this.playEnergy * 6.5 * amp) +
        this.waitBlend * Math.sin(t * 2.4 + cat.phaseOffset) * 1.4);

    const baseTilt =
      motion *
      (Math.sin(phase * 0.5) * (0.025 + this.playEnergy * 0.085 * amp));
    const errorTilt = this.errorBlend * (cat.energetic ? -0.14 : 0.11);
    const waitTilt = this.waitBlend * -0.05;
    const tilt = baseTilt + errorTilt + waitTilt;

    const blinkWindow = (t + cat.phaseOffset * 1.3) % cat.blinkPeriod;
    const blinking = blinkWindow < 0.14;

    const earTwitch =
      motion *
      (Math.sin(t * 3.1 + cat.phaseOffset * 2) * 0.04 * (0.4 + this.playEnergy + this.waitBlend) -
        this.errorBlend * 0.12);

    ctx.save();
    ctx.translate(cat.cx, cat.cy);
    ctx.scale(cat.scale, cat.scale);

    // Swaying Tail
    ctx.strokeStyle = cat.furColor;
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(40, 42);
    const tailWag =
      motion *
      Math.sin(t * (1.5 + this.playEnergy * 3.6 * amp) + cat.phaseOffset) *
      (10 + this.playEnergy * 15 * amp);
    ctx.quadraticCurveTo(82, 22 + tailWag, 76, -16 + tailWag * 0.6);
    ctx.stroke();

    // Cozy Body
    ctx.fillStyle = cat.furColor;
    ctx.beginPath();
    ctx.ellipse(0, 38, 45, 36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Chest patch
    ctx.fillStyle = cat.muzzleColor;
    ctx.beginPath();
    ctx.ellipse(0, 44, 20, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Paws resting & tapping on cushion
    const tapRate = cat.energetic ? 8.5 : 5.5;
    const leftPawLift =
      motion *
      this.playEnergy *
      Math.max(0, Math.sin(t * tapRate + cat.phaseOffset)) *
      (cat.energetic ? 6.5 : 3.5);
    const rightPawLift =
      motion *
      this.playEnergy *
      Math.max(0, Math.sin(t * tapRate + cat.phaseOffset + Math.PI)) *
      (cat.energetic ? 6.5 : 3.5);

    ctx.fillStyle = cat.muzzleColor;
    ctx.beginPath();
    ctx.ellipse(-20, 62 - leftPawLift, 11, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Right paw either taps or raises to adjust headphones during WAITING
    if (this.waitBlend > 0.15 && cat.energetic) {
      const adjustY = 62 - this.waitBlend * 68 + Math.sin(t * 5) * 2.5 * motion;
      const adjustX = 20 + this.waitBlend * 26;
      ctx.beginPath();
      ctx.ellipse(adjustX, adjustY, 10, 7, -0.35 * this.waitBlend, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(20, 62 - rightPawLift, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Head Group
    ctx.save();
    ctx.translate(0, -18 + bob);
    ctx.rotate(tilt);

    // Ears with subtle twitch/droop
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * 26, -26);
      ctx.rotate(dir * earTwitch);
      ctx.translate(-dir * 26, 26);

      ctx.fillStyle = cat.furColor;
      ctx.beginPath();
      ctx.moveTo(dir * 15, -27);
      ctx.lineTo(dir * 38, -56);
      ctx.lineTo(dir * 42, -16);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = cat.earInner;
      ctx.beginPath();
      ctx.moveTo(dir * 20, -27);
      ctx.lineTo(dir * 35, -47);
      ctx.lineTo(dir * 38, -20);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Round Head
    ctx.fillStyle = cat.furColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft Muzzle
    ctx.fillStyle = cat.muzzleColor;
    ctx.beginPath();
    ctx.ellipse(0, 11, 18, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Decorative Rhythm Pulses around headphone cups when PLAYING
    if (this.playEnergy > 0.12 && motion) {
      const pulse = (t * (cat.energetic ? 2.2 : 1.7) + cat.phaseOffset) % 1;
      const pulseAlpha = (1 - pulse) * this.playEnergy * 0.45;
      ctx.strokeStyle = `rgba(226, 155, 77, ${pulseAlpha})`;
      ctx.lineWidth = 2;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(dir * 47, 0, 14 + pulse * 14, dir === -1 ? Math.PI * 0.65 : -Math.PI * 0.35, dir === -1 ? Math.PI * 1.35 : Math.PI * 0.35);
        ctx.stroke();
      }
    }

    // Oversized Studio Headphones
    const hpWiggle = this.waitBlend * Math.sin(t * 8) * 0.04 * motion;
    ctx.save();
    ctx.rotate(hpWiggle);

    ctx.strokeStyle = cat.headphoneColor;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, -6, 48, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    for (const dir of [-1, 1]) {
      ctx.fillStyle = cat.headphoneColor;
      ctx.beginPath();
      ctx.roundRect(dir * 44 - 10, -18, 20, 36, 9);
      ctx.fill();

      ctx.strokeStyle = cat.headphoneAccent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(dir * 44 - 6, -12, 12, 24, 5);
      ctx.stroke();
    }
    ctx.restore();

    // Eyes: happy arcs when PLAYING, glance left when WAITING, wide/uneven on ERROR, calm blink on IDLE/PAUSED
    ctx.strokeStyle = '#18181b';
    ctx.fillStyle = '#18181b';
    ctx.lineWidth = 3.2;

    const glanceX =
      this.waitBlend * -3.5 +
      (!cat.energetic && this.playEnergy > 0.3 ? Math.sin(t * 1.2) * -1.8 : 0);

    for (const [idx, ex] of ([-15, 15] as const).entries()) {
      if (this.errorBlend > 0.45) {
        const radius = idx === 0 ? 5.6 : 4.2;
        ctx.beginPath();
        ctx.arc(ex, -2, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f4f1ea';
        ctx.beginPath();
        ctx.arc(ex - 1.5, -3.5, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#18181b';
      } else if (this.playEnergy > 0.55 || blinking) {
        ctx.beginPath();
        ctx.arc(ex, 0, 7, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(ex + glanceX, -2, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f4f1ea';
        ctx.beginPath();
        ctx.arc(ex + glanceX - 1.3, -3.4, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#18181b';
      }
    }

    // Nose
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(0, 8, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Mouth: decorative singing open/close in PLAYING, wavy in ERROR, cute ':3' otherwise
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2.2;
    if (this.errorBlend > 0.45) {
      ctx.beginPath();
      ctx.moveTo(-7, 14);
      ctx.quadraticCurveTo(-3, 11, 0, 14);
      ctx.quadraticCurveTo(3, 17, 7, 14);
      ctx.stroke();
    } else if (this.playEnergy > 0.35) {
      if (this.reducedMotion) {
        ctx.fillStyle = '#be123c';
        ctx.beginPath();
        ctx.ellipse(0, 14.5, cat.energetic ? 4.8 : 3.6, cat.energetic ? 4.2 : 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const singOpen =
          (0.5 + 0.5 * Math.sin(t * (cat.energetic ? 7.6 : 4.8) + cat.phaseOffset)) *
          this.playEnergy *
          (cat.energetic ? 6.5 : 3.8);
        if (singOpen > 1.8) {
          ctx.fillStyle = '#be123c';
          ctx.beginPath();
          ctx.ellipse(0, 14.5, cat.energetic ? 5.2 : 3.8, singOpen, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(-4, 12, 4, 0, Math.PI);
          ctx.arc(4, 12, 4, 0, Math.PI);
          ctx.stroke();
        }
      }
    } else {
      ctx.beginPath();
      ctx.arc(-4, 12, 4, 0, Math.PI);
      ctx.arc(4, 12, 4, 0, Math.PI);
      ctx.stroke();
    }

    // Subtle '?' indicator on ERROR
    if (this.errorBlend > 0.25) {
      ctx.fillStyle = `rgba(226, 155, 77, ${this.errorBlend})`;
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('?', cat.energetic ? -42 : 34, -44);
    }

    ctx.restore();
    ctx.restore();
  }

  private drawNotes(ctx: CanvasRenderingContext2D, dt: number, t: number): void {
    const targetNotes = this.state === 'PLAYING' && !this.reducedMotion ? 1 : 0;
    this.notesOpacity += (targetNotes - this.notesOpacity) * Math.min(1, dt * 6);

    if (this.notesOpacity < 0.02) return;

    ctx.save();
    ctx.font = '20px sans-serif';
    for (const note of this.notes) {
      note.y -= note.vy * dt;
      note.x += Math.sin(t * 2.2 + note.phase) * note.vx * dt;
      if (note.y < 28) {
        note.y = 148 + (note.phase % 20);
      }
      const heightFade = Math.max(0, Math.min(1, (note.y - 24) / 48));
      const alpha = this.notesOpacity * heightFade * 0.88;
      ctx.fillStyle = `rgba(226, 155, 77, ${alpha})`;
      ctx.fillText(note.symbol, note.x, note.y);
    }
    ctx.restore();
  }

  private loop = (now: number): void => {
    this.rafId = 0;
    if (this.disposed || !this.isNearViewport || document.hidden) return;
    this.renderFrame(now);
    this.rafId = requestAnimationFrame(this.loop);
  };

  private renderFrame(now: number): void {
    if (!this.ctx) return;

    const dt = Math.min(Math.max((now - this.lastNow) * 0.001, 0.001), 0.05);
    this.lastNow = now;
    const t = now * 0.001;

    const targetPlay = this.state === 'PLAYING' ? 1 : 0;
    const targetWait = this.state === 'WAITING' ? 1 : 0;
    const targetError = this.state === 'ERROR' ? 1 : 0;
    const lerpRate = Math.min(1, dt * 6);

    this.playEnergy += (targetPlay - this.playEnergy) * lerpRate;
    this.waitBlend += (targetWait - this.waitBlend) * lerpRate;
    this.errorBlend += (targetError - this.errorBlend) * lerpRate;

    this.ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Cozy ambient room glow
    const grad = this.ctx.createRadialGradient(
      LOGICAL_W * 0.5,
      LOGICAL_H * 0.55,
      20,
      LOGICAL_W * 0.5,
      LOGICAL_H * 0.55,
      LOGICAL_W * 0.6
    );
    const glowAlpha = 0.08 + this.playEnergy * 0.16 + this.waitBlend * 0.04;
    grad.addColorStop(0, `rgba(226, 155, 77, ${glowAlpha.toFixed(3)})`);
    grad.addColorStop(1, 'rgba(15, 16, 21, 0)');
    this.ctx.fillStyle = grad;
    this.ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Cushion Line
    this.ctx.strokeStyle = 'rgba(244, 241, 234, 0.14)';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.moveTo(40, LOGICAL_H - 40);
    this.ctx.lineTo(LOGICAL_W - 40, LOGICAL_H - 40);
    this.ctx.stroke();

    // Two distinct headphone cats
    for (const cat of this.cats) {
      this.drawCat(this.ctx, cat, t);
    }

    // Decorative floating notes (fade out cleanly when paused/idle/error)
    this.drawNotes(this.ctx, dt, t);
  }
}
