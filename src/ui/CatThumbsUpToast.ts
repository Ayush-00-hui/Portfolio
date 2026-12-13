/**
 * High-DPI playful cartoon cat thumbs-up overlay ("YEAH!!") that slides smoothly
 * in from the left or right viewport edge whenever the visitor copies Ayush's email.
 * Zero external hotlinks, transparent vector-crisp Canvas rendering, non-blocking pointer events.
 */
export class CatThumbsUpToast {
  private readonly host: HTMLDivElement;
  private readonly runnerWrap: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;

  private rafId = 0;
  private hideTimer: number | null = null;
  private clearTimer: number | null = null;
  private startMs = 0;
  private nextFromRight = true;
  private activeFromRight = true;
  private reducedMotion = false;
  private disposed = false;

  constructor() {
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    this.host = document.createElement('div');
    this.host.className = 'cat-copy-toast-host';
    this.host.setAttribute('aria-hidden', 'true');
    this.host.hidden = true;

    this.runnerWrap = document.createElement('div');
    this.runnerWrap.className = 'cat-copy-runner is-right';

    this.canvas = document.createElement('canvas');
    this.canvas.width = 400;
    this.canvas.height = 350;
    this.canvas.className = 'cat-copy-canvas';
    this.ctx = this.canvas.getContext('2d');

    this.runnerWrap.appendChild(this.canvas);
    this.host.appendChild(this.runnerWrap);
    document.body.appendChild(this.host);
  }

  public trigger(): void {
    if (this.disposed) return;

    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    if (this.clearTimer !== null) {
      window.clearTimeout(this.clearTimer);
      this.clearTimer = null;
    }

    // Alternate left / right edge entry cleanly on repeated copies
    this.activeFromRight = this.nextFromRight;
    this.nextFromRight = !this.nextFromRight;

    this.runnerWrap.classList.toggle('is-right', this.activeFromRight);
    this.runnerWrap.classList.toggle('is-left', !this.activeFromRight);
    this.runnerWrap.classList.remove('is-visible');

    this.host.hidden = false;
    this.startMs = performance.now();
    this.drawFrame(0);

    // Force style flush so transition slides cleanly even on repeat clicks
    void this.runnerWrap.offsetWidth;
    this.runnerWrap.classList.add('is-visible');

    if (!this.reducedMotion) {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      const tick = (now: number) => {
        if (this.disposed || this.host.hidden) return;
        const sec = (now - this.startMs) / 1000;
        this.drawFrame(sec);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    const displayMs = this.reducedMotion ? 1900 : 2650;
    this.hideTimer = window.setTimeout(() => {
      this.runnerWrap.classList.remove('is-visible');
      this.clearTimer = window.setTimeout(() => {
        this.host.hidden = true;
        if (this.rafId) {
          cancelAnimationFrame(this.rafId);
          this.rafId = 0;
        }
        this.clearTimer = null;
      }, 360);
      this.hideTimer = null;
    }, displayMs);
  }

  private drawFrame(sec: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const W = 400;
    const H = 350;
    ctx.clearRect(0, 0, W, H);

    const m = this.reducedMotion ? 0 : 1;
    // Energetic double-beat meme pump rhythm (~3.6 pumps/sec)
    const beat = sec * 22;
    const pump = m * Math.sin(beat);
    const bounceY = m * Math.abs(Math.sin(beat * 0.5)) * 9;
    const headTilt = m * Math.sin(beat * 0.5) * 0.055;
    const mirror = this.activeFromRight ? 1 : -1;

    ctx.save();
    ctx.translate(W * 0.5, H * 0.52 - bounceY);
    if (mirror === -1) {
      ctx.scale(-1, 1);
    }

    // Soft studio drop shadow glow behind silhouette
    const halo = ctx.createRadialGradient(0, -10, 24, 0, -10, 148);
    halo.addColorStop(0, 'rgba(196, 154, 98, 0.22)');
    halo.addColorStop(1, 'rgba(9, 10, 12, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, -10, 148, 0, Math.PI * 2);
    ctx.fill();

    // Cheer body silhouette
    ctx.fillStyle = '#D5C6B8';
    ctx.strokeStyle = '#4A3326';
    ctx.lineWidth = 6.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, 48, 72, 62, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.quadraticCurveTo(68, 92, 0, 96);
    ctx.quadraticCurveTo(-68, 92, -72, 38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Secondary supporting cheering paw (far side)
    ctx.save();
    ctx.translate(-74, 34 - Math.max(0, -pump) * 10);
    ctx.rotate(-0.22 + pump * 0.14);
    ctx.fillStyle = '#D5C6B8';
    ctx.beginPath();
    ctx.ellipse(0, 0, 27, 23, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Chubby round cat head group
    ctx.save();
    ctx.translate(0, -34);
    ctx.rotate(headTilt);

    // Pointed rounded cat ears with peach inner triangles
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.fillStyle = '#D5C6B8';
      ctx.beginPath();
      ctx.moveTo(side * 34, -54);
      ctx.quadraticCurveTo(side * 66, -102, side * 88, -86);
      ctx.quadraticCurveTo(side * 96, -54, side * 78, -26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFA488';
      ctx.beginPath();
      ctx.moveTo(side * 46, -50);
      ctx.quadraticCurveTo(side * 66, -82, side * 78, -72);
      ctx.quadraticCurveTo(side * 82, -52, side * 70, -36);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Main plump head silhouette
    ctx.fillStyle = '#D5C6B8';
    ctx.beginPath();
    ctx.moveTo(-92, 4);
    ctx.bezierCurveTo(-94, -56, -48, -76, 0, -76);
    ctx.bezierCurveTo(48, -76, 94, -56, 92, 4);
    ctx.bezierCurveTo(92, 48, 46, 62, 0, 62);
    ctx.bezierCurveTo(-46, 62, -92, 48, -92, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rosy oval cheeks
    ctx.fillStyle = '#FF9C84';
    ctx.beginPath();
    ctx.ellipse(-52, 16, 15, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(52, 16, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Big shiny determined/hype meme eyes + angled brows
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = '#3C271B';
      ctx.beginPath();
      ctx.arc(side * 33, -2, 11.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFDF9';
      ctx.beginPath();
      ctx.arc(side * 33 - 3.5, -5.5, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Cute determined slanted brow
      ctx.strokeStyle = '#3C271B';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(side * 44, -22);
      ctx.lineTo(side * 22, -14);
      ctx.stroke();
    }

    // Crisp `:3` kitty smile
    ctx.strokeStyle = '#3C271B';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-14, 14);
    ctx.quadraticCurveTo(-7, 23, 0, 13);
    ctx.quadraticCurveTo(7, 23, 14, 14);
    ctx.stroke();

    ctx.restore(); // end head

    // Hero Foreground OVERSIZED THUMBS-UP PAW!
    const thumbLift = Math.max(0, pump) * 18;
    const thumbRot = -0.14 + pump * 0.2;
    ctx.save();
    ctx.translate(64, 24 - thumbLift);
    ctx.rotate(thumbRot);

    // Forearm & Fist sphere
    ctx.fillStyle = '#E1D3C5';
    ctx.strokeStyle = '#4A3326';
    ctx.lineWidth = 6.5;

    // Raised Thumb digit
    ctx.beginPath();
    ctx.moveTo(-12, -24);
    ctx.bezierCurveTo(-18, -68, 12, -74, 17, -36);
    ctx.lineTo(14, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Plump closed fist base
    ctx.beginPath();
    ctx.ellipse(6, 4, 38, 34, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cute curled finger knuckles
    ctx.lineWidth = 4.2;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.arc(28, k * 14 + 2, 10, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
    }

    // Pink thumb pad shine + kinetic sparkle ticks around thumb!
    ctx.fillStyle = '#FFB6A0';
    ctx.beginPath();
    ctx.ellipse(-1, -46, 5.5, 8.5, -0.1, 0, Math.PI * 2);
    ctx.fill();

    if (pump > 0.1 || this.reducedMotion) {
      ctx.strokeStyle = '#DFAA5D';
      ctx.lineWidth = 3.5;
      const bursts = [
        [-28, -58, -42, -72],
        [4, -78, 6, -96],
        [34, -54, 48, -66],
      ];
      for (const [x1, y1, x2, y2] of bursts) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }

    ctx.restore(); // end thumbs-up paw
    ctx.restore(); // end mirror/center transform

    // Crisp horizontal centered "YEAH!!" + studio pill badge (never mirrored!)
    const txtShakeX = m * Math.sin(beat * 1.4) * 3.2;
    const txtShakeY = m * Math.cos(beat * 1.9) * 2.4;
    ctx.save();
    ctx.translate(W * 0.5 + txtShakeX, H - 56 + txtShakeY);
    ctx.font = '900 42px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#090A0C';
    ctx.strokeText('YEAH!!', 0, 0);
    ctx.fillStyle = '#F7F5EE';
    ctx.fillText('YEAH!!', 0, 0);

    // Subtle dark Midnight-Studio email confirmation pill underneath
    ctx.fillStyle = 'rgba(13, 15, 19, 0.94)';
    ctx.strokeStyle = 'rgba(181, 155, 117, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-84, 24, 168, 24, 4);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 11px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#4ADE80';
    ctx.fillText('EMAIL COPIED ✓', 0, 36);
    ctx.restore();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.hideTimer !== null) window.clearTimeout(this.hideTimer);
    if (this.clearTimer !== null) window.clearTimeout(this.clearTimer);
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.host.remove();
  }
}
