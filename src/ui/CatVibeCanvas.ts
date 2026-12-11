/**
 * Cute animated headphone-wearing cats for AFTER HOURS ("Just vibing.").
 * Transitions smoothly between relaxed idle and energetic head-bobbing when playing.
 */
export class CatVibeCanvas {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private rafId = 0;
  private playing = false;
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private energy = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.loop(performance.now());
  }

  public setPlaying(on: boolean): void {
    this.playing = on;
  }

  private drawCat(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    furColor: string,
    earInner: string,
    headphoneColor: string,
    t: number,
    phaseOffset: number
  ): void {
    const bob = Math.sin(t * (this.playing ? 7.2 : 1.8) + phaseOffset) * (3 + this.energy * 7);
    const tilt = Math.sin(t * (this.playing ? 3.6 : 0.9) + phaseOffset) * (0.03 + this.energy * 0.08);
    const blinking = ((t + phaseOffset) % 4.3) < 0.14;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Swaying Tail
    ctx.strokeStyle = furColor;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(42, 42);
    const tailWag = Math.sin(t * (this.playing ? 5.0 : 1.6) + phaseOffset) * (12 + this.energy * 16);
    ctx.quadraticCurveTo(85, 20 + tailWag, 78, -18 + tailWag * 0.6);
    ctx.stroke();

    // Cozy Body
    ctx.fillStyle = furColor;
    ctx.beginPath();
    ctx.ellipse(0, 38, 46, 36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head Group (bobs & tilts to the beat)
    ctx.save();
    ctx.translate(0, -18 + bob);
    ctx.rotate(tilt);

    // Ears
    for (const dir of [-1, 1]) {
      ctx.fillStyle = furColor;
      ctx.beginPath();
      ctx.moveTo(dir * 16, -28);
      ctx.lineTo(dir * 38, -56);
      ctx.lineTo(dir * 42, -16);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = earInner;
      ctx.beginPath();
      ctx.moveTo(dir * 21, -28);
      ctx.lineTo(dir * 35, -47);
      ctx.lineTo(dir * 38, -20);
      ctx.closePath();
      ctx.fill();
    }

    // Round Head
    ctx.fillStyle = furColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Oversized Studio Headphones (Band + Cushions)
    ctx.strokeStyle = headphoneColor;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, -6, 48, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    ctx.fillStyle = headphoneColor;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(dir * 44 - 10, -18, 20, 36, 9);
      ctx.fill();
    }

    // Eyes (Happy ^ ^ when vibing, calm blink when idle)
    ctx.strokeStyle = '#18181b';
    ctx.fillStyle = '#18181b';
    ctx.lineWidth = 3.5;
    for (const ex of [-15, 15]) {
      if (this.playing || blinking) {
        ctx.beginPath();
        ctx.arc(ex, 0, 7, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(ex, -2, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Cute Nose & Mouth
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(0, 8, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-4, 12, 4, 0, Math.PI);
    ctx.arc(4, 12, 4, 0, Math.PI);
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    if (!this.ctx) return;

    const targetEnergy = this.playing && !this.reducedMotion ? 1 : 0;
    this.energy += (targetEnergy - this.energy) * 0.08;

    const w = this.canvas.width;
    const h = this.canvas.height;
    const t = now * 0.001;

    this.ctx.clearRect(0, 0, w, h);

    // Cozy minimal room glow
    const grad = this.ctx.createRadialGradient(w * 0.5, h * 0.55, 20, w * 0.5, h * 0.55, w * 0.6);
    grad.addColorStop(0, this.playing ? 'rgba(226, 155, 77, 0.22)' : 'rgba(226, 155, 77, 0.09)');
    grad.addColorStop(1, 'rgba(15, 16, 21, 0)');
    this.ctx.fillStyle = grad;
    this.ctx.fillRect(0, 0, w, h);

    // Ground Cushion Line
    this.ctx.strokeStyle = 'rgba(244, 241, 234, 0.14)';
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.moveTo(40, h - 42);
    this.ctx.lineTo(w - 40, h - 42);
    this.ctx.stroke();

    // Two Cozy Vibing Cats
    this.drawCat(this.ctx, w * 0.35, h - 108, 1.0, '#e8c49a', '#f4a2a8', '#27272a', t, 0);
    this.drawCat(this.ctx, w * 0.66, h - 104, 0.92, '#3f3f46', '#f4a2a8', '#e29b4d', t, 1.1);

    // Floating Music Notes when Playing
    if (this.energy > 0.15) {
      this.ctx.fillStyle = `rgba(226, 155, 77, ${this.energy * 0.85})`;
      this.ctx.font = '20px sans-serif';
      for (let i = 0; i < 3; i++) {
        const ny = h - 190 - ((t * 28 + i * 35) % 85);
        const nx = w * (0.3 + i * 0.2) + Math.sin(t * 2 + i) * 10;
        this.ctx.fillText(i % 2 === 0 ? '♪' : '♫', nx, ny);
      }
    }
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
  }
}
