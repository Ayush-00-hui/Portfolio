export type ProjectTransitionKind = 'territory-to-ulpin' | 'ulpin-to-robot';

export interface TransitionFrame {
  kind: ProjectTransitionKind;
  /** Normalized scroll progress across the seam: 0 = source project, 1 = target project. */
  progress: number;
  /** Scroll direction: +1 downward, -1 upward. */
  direction: 1 | -1;
  /** Focal X coordinate in CSS pixels. */
  anchorX: number;
  /** Focal Y coordinate in CSS pixels. */
  anchorY: number;
  /** Whether the user prefers reduced motion. */
  reducedMotion: boolean;
  /** Current timestamp (ms). */
  now: number;
}

interface Pt {
  x: number;
  y: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

function lerpColorHex(hexA: number, hexB: number, t: number): string {
  const k = clamp01(t);
  const rA = (hexA >> 16) & 0xff;
  const gA = (hexA >> 8) & 0xff;
  const bA = hexA & 0xff;
  const rB = (hexB >> 16) & 0xff;
  const gB = (hexB >> 8) & 0xff;
  const bB = hexB & 0xff;
  const r = Math.round(lerp(rA, rB, k));
  const g = Math.round(lerp(gA, gB, k));
  const b = Math.round(lerp(bA, bB, k));
  return `rgb(${r}, ${g}, ${b})`;
}

// Organic 8-vertex GPS territory loop in normalized [-1, 1] space
const TERRITORY_LOOP_PTS: Pt[] = [
  { x: -0.78, y: -0.18 },
  { x: -0.35, y: -0.62 },
  { x: 0.28, y: -0.55 },
  { x: 0.82, y: -0.12 },
  { x: 0.72, y: 0.36 },
  { x: 0.16, y: 0.64 },
  { x: -0.44, y: 0.52 },
  { x: -0.84, y: 0.18 },
];

// Isometric diamond parcel boundary (8 corresponding vertices for smooth morphing)
const PARCEL_ISOMETRIC_PTS: Pt[] = [
  { x: -0.95, y: 0.0 },
  { x: -0.475, y: -0.26 },
  { x: 0.0, y: -0.52 },
  { x: 0.475, y: -0.26 },
  { x: 0.95, y: 0.0 },
  { x: 0.475, y: 0.26 },
  { x: 0.0, y: 0.52 },
  { x: -0.475, y: 0.26 },
];

// Deterministic dissolve particle offsets around the territory perimeter
const DISSOLVE_SEEDS: { angle: number; dist: number; size: number }[] = Array.from(
  { length: 22 },
  (_, i) => ({
    angle: (i / 22) * Math.PI * 2 + (i % 3) * 0.19,
    dist: 0.65 + ((i * 37) % 100) / 100,
    size: 1.5 + (i % 3) * 0.9,
  })
);

/**
 * Non-interactive, pointer-events-none fullscreen canvas overlay that renders
 * reversible, scroll-driven cinematic transitions between adjacent 3D projects.
 * Auto-hides (display: none) whenever inactive.
 */
export class TransitionOverlay {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private visible = false;
  private disposed = false;

  public mount(parent: HTMLElement = document.body): void {
    if (this.disposed || this.canvas) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'nexus-transition-overlay';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.setAttribute('data-transition-overlay', 'true');
    canvas.style.position = 'fixed';
    canvas.style.inset = '0';
    canvas.style.width = '100vw';
    canvas.style.height = '100vh';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '25';
    canvas.style.display = 'none';

    parent.appendChild(canvas);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
  }

  public resize(): void {
    if (!this.canvas || this.disposed) return;
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const isMobile = vw < 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);

    if (vw === this.width && vh === this.height && dpr === this.dpr) return;
    this.width = vw;
    this.height = vh;
    this.dpr = dpr;

    this.canvas.width = Math.round(vw * dpr);
    this.canvas.height = Math.round(vh * dpr);
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public hide(): void {
    if (!this.visible && (!this.canvas || this.canvas.style.display === 'none')) {
      return;
    }
    this.visible = false;
    if (this.ctx && this.canvas) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.canvas.style.display = 'none';
    }
  }

  public render(frame: TransitionFrame): void {
    if (this.disposed) return;
    if (!this.canvas) this.mount();
    if (!this.canvas || !this.ctx) return;

    const p = clamp01(frame.progress);
    if (p <= 0.015 || p >= 0.985) {
      this.hide();
      return;
    }

    if (!this.visible) {
      this.visible = true;
      this.canvas.style.display = 'block';
    }
    this.resize();

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // Envelope fade at edges so entry/exit never pops
    const envelope = smoothstep(0.02, 0.14, p) * (1 - smoothstep(0.86, 0.98, p));
    if (envelope <= 0.005) return;

    if (frame.reducedMotion) {
      this.renderReducedMotion(ctx, frame, p, envelope);
      return;
    }

    if (frame.kind === 'territory-to-ulpin') {
      this.renderTerritoryToUlpin(ctx, frame, p, envelope);
    } else {
      this.renderUlpinToRobot(ctx, frame, p, envelope);
    }
  }

  private renderReducedMotion(
    ctx: CanvasRenderingContext2D,
    frame: TransitionFrame,
    p: number,
    envelope: number
  ): void {
    const cx = frame.anchorX;
    const cy = frame.anchorY;
    const isUlpin = frame.kind === 'territory-to-ulpin';
    const accent = isUlpin
      ? lerpColorHex(0x10b981, 0xe29b4d, p)
      : lerpColorHex(0xe29b4d, 0x38bdf8, p);

    ctx.save();
    ctx.globalAlpha = envelope * 0.45;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.25;
    const halfW = Math.min(180, this.width * 0.24);
    ctx.beginPath();
    ctx.moveTo(cx - halfW, cy);
    ctx.lineTo(cx + halfW, cy);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(lerp(cx - halfW, cx + halfW, p), cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderTerritoryToUlpin(
    ctx: CanvasRenderingContext2D,
    frame: TransitionFrame,
    p: number,
    envelope: number
  ): void {
    const cx = frame.anchorX;
    const cy = frame.anchorY;
    const scale = Math.min(this.width, this.height) * 0.21;

    // 1. Previous cartographic environment dissolves (0.0 -> 0.55)
    const envAlpha = (1 - smoothstep(0.12, 0.58, p)) * envelope;
    if (envAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = envAlpha * 0.35;
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1;
      const spread = 1 + p * 0.35;
      for (let i = -2; i <= 2; i++) {
        const offset = i * 32 * spread;
        ctx.beginPath();
        ctx.moveTo(cx - scale * 1.35, cy + offset * 0.55);
        ctx.lineTo(cx + scale * 1.35, cy + offset * 0.55);
        ctx.stroke();
      }

      // Dissolving GPS terrain particles
      ctx.fillStyle = '#10b981';
      for (const seed of DISSOLVE_SEEDS) {
        const drift = p * 1.15;
        const r = scale * (seed.dist + drift * 0.75);
        const px = cx + Math.cos(seed.angle) * r;
        const py = cy + Math.sin(seed.angle) * r * 0.62 - drift * 18;
        ctx.globalAlpha = envAlpha * 0.55;
        ctx.fillRect(px, py, seed.size, seed.size);
      }
      ctx.restore();
    }

    // 2. Captured territory polygon morphs into architectural parcel boundary (0.12 -> 0.58)
    const morphT = smoothstep(0.12, 0.58, p);
    const polyPts: Pt[] = TERRITORY_LOOP_PTS.map((pt, i) => {
      const target = PARCEL_ISOMETRIC_PTS[i];
      return {
        x: cx + lerp(pt.x, target.x, morphT) * scale,
        y: cy + lerp(pt.y, target.y, morphT) * scale + lerp(0, 26, morphT),
      };
    });

    const strokeColor = lerpColorHex(0x10b981, 0xe29b4d, morphT);
    ctx.save();
    ctx.globalAlpha = envelope * 0.85;
    ctx.beginPath();
    ctx.moveTo(polyPts[0].x, polyPts[0].y);
    for (let i = 1; i < polyPts.length; i++) {
      ctx.lineTo(polyPts[i].x, polyPts[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = morphT < 0.5 ? 'rgba(16, 185, 129, 0.12)' : 'rgba(226, 155, 77, 0.12)';
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Polygon vertices / parcel corner markers
    ctx.fillStyle = '#f4f1ea';
    for (let i = 0; i < polyPts.length; i++) {
      // On parcel, emphasize the 4 corners (even indices)
      const isCorner = i % 2 === 0;
      const r = isCorner ? 3 : lerp(2.5, 0, morphT);
      if (r <= 0.2) continue;
      ctx.beginPath();
      ctx.arc(polyPts[i].x, polyPts[i].y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3. Building extrudes from parcel boundary as 3D ULPIN becomes active (0.36 -> 0.92)
    const extrudeT = smoothstep(0.36, 0.88, p);
    if (extrudeT > 0.01) {
      const baseCy = cy + 26;
      const bScale = scale * 0.62;
      const floors = 4;
      const maxStackH = scale * 0.82;

      ctx.save();
      // Underground utility lines dipping below parcel
      const ugAlpha = smoothstep(0.45, 0.75, p) * envelope * 0.55;
      if (ugAlpha > 0.01) {
        ctx.globalAlpha = ugAlpha;
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - bScale * 0.7, baseCy + 14);
        ctx.lineTo(cx, baseCy + 28);
        ctx.lineTo(cx + bScale * 0.7, baseCy + 14);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Sequential floor plate extrusion
      for (let f = 0; f < floors; f++) {
        const floorProgress = clamp01((extrudeT - f * 0.14) / 0.45);
        if (floorProgress <= 0.01) continue;

        const yOffset = -((f + 1) / floors) * maxStackH * floorProgress;
        const fy = baseCy + yOffset;
        const w = bScale * (f === 3 ? 0.72 : 0.92);
        const h = bScale * (f === 3 ? 0.36 : 0.46);

        ctx.globalAlpha = envelope * floorProgress * 0.85;
        ctx.beginPath();
        ctx.moveTo(cx, fy - h * 0.5);
        ctx.lineTo(cx + w * 0.5, fy);
        ctx.lineTo(cx, fy + h * 0.5);
        ctx.lineTo(cx - w * 0.5, fy);
        ctx.closePath();

        ctx.fillStyle = f === 3 ? 'rgba(226, 155, 77, 0.16)' : 'rgba(244, 241, 234, 0.09)';
        ctx.fill();
        ctx.strokeStyle = f === 3 ? '#e29b4d' : 'rgba(244, 241, 234, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Vertical structural risers connecting to base
        if (f === floors - 1 || floorProgress > 0.2) {
          ctx.globalAlpha = envelope * floorProgress * 0.32;
          ctx.beginPath();
          ctx.moveTo(cx - w * 0.5, fy);
          ctx.lineTo(cx - w * 0.5, baseCy);
          ctx.moveTo(cx + w * 0.5, fy);
          ctx.lineTo(cx + w * 0.5, baseCy);
          ctx.moveTo(cx, fy + h * 0.5);
          ctx.lineTo(cx, baseCy + h * 0.5);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  private renderUlpinToRobot(
    ctx: CanvasRenderingContext2D,
    frame: TransitionFrame,
    p: number,
    envelope: number
  ): void {
    const cx = frame.anchorX;
    const cy = frame.anchorY;
    const scale = Math.min(this.width, this.height) * 0.19;

    // 1. Architectural annotation lines retract (0.0 -> 0.38)
    const retractT = 1 - smoothstep(0.06, 0.38, p);
    if (retractT > 0.01) {
      ctx.save();
      ctx.globalAlpha = envelope * retractT * 0.75;
      ctx.strokeStyle = '#e29b4d';
      ctx.lineWidth = 1.2;
      const reach = scale * (0.45 + 0.75 * retractT);

      // Left & right callout leader lines retracting inward
      const yOffsets = [-scale * 0.42, 0, scale * 0.42];
      for (const yo of yOffsets) {
        const dir = yo === 0 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(cx + dir * scale * 0.38, cy + yo);
        ctx.lineTo(cx + dir * reach, cy + yo);
        ctx.stroke();

        ctx.fillStyle = '#e29b4d';
        ctx.beginPath();
        ctx.arc(cx + dir * reach, cy + yo, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Model transitions into engineering blueprint (0.18 -> 0.62)
    const blueprintIn = smoothstep(0.18, 0.45, p);
    const blueprintOut = 1 - smoothstep(0.58, 0.85, p);
    const blueprintAlpha = blueprintIn * blueprintOut * envelope;
    if (blueprintAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = blueprintAlpha * 0.65;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;

      // Blueprint grid + construction circle + crosshairs
      const gridR = scale * 1.15;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, scale * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - gridR, cy);
      ctx.lineTo(cx + gridR, cy);
      ctx.moveTo(cx, cy - gridR * 0.85);
      ctx.lineTo(cx, cy + gridR * 0.85);
      ctx.stroke();
      ctx.setLineDash([]);

      // Blueprint bounding frame
      const bw = scale * lerp(1.1, 0.92, smoothstep(0.35, 0.65, p));
      const bh = scale * lerp(1.15, 0.74, smoothstep(0.35, 0.65, p));
      ctx.strokeRect(cx - bw * 0.5, cy - bh * 0.55, bw, bh);
      ctx.restore();
    }

    // 3. Blueprint transforms into robot silhouette (0.45 -> 0.96)
    const robotT = smoothstep(0.45, 0.78, p);
    if (robotT > 0.01) {
      ctx.save();
      ctx.globalAlpha = envelope * robotT * 0.9;

      const headW = scale * 0.92;
      const headH = scale * 0.64;
      const headY = cy - scale * 0.14;
      const radius = lerp(4, 22, robotT);

      // Head outer chassis
      ctx.strokeStyle = lerpColorHex(0x38bdf8, 0xf4f1ea, robotT);
      ctx.fillStyle = 'rgba(15, 18, 24, 0.78)';
      ctx.lineWidth = 2;
      this.roundRect(ctx, cx - headW * 0.5, headY - headH * 0.5, headW, headH, radius);
      ctx.fill();
      ctx.stroke();

      // Side ear pods
      const earW = scale * 0.1;
      const earH = scale * 0.28;
      this.roundRect(ctx, cx - headW * 0.5 - earW * 0.8, headY - earH * 0.5, earW, earH, 4);
      ctx.stroke();
      this.roundRect(ctx, cx + headW * 0.5 - earW * 0.2, headY - earH * 0.5, earW, earH, 4);
      ctx.stroke();

      // Torso shoulder arc below head
      const torsoW = scale * 0.74;
      const torsoH = scale * 0.34;
      const torsoY = headY + headH * 0.5 + scale * 0.08;
      ctx.globalAlpha = envelope * robotT * 0.65;
      this.roundRect(ctx, cx - torsoW * 0.5, torsoY, torsoW, torsoH, 12);
      ctx.stroke();

      // Inner OLED visor
      const visorW = headW * 0.76;
      const visorH = headH * 0.62;
      ctx.globalAlpha = envelope * robotT * 0.92;
      ctx.fillStyle = '#090d14';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.2;
      this.roundRect(ctx, cx - visorW * 0.5, headY - visorH * 0.5, visorW, visorH, 12);
      ctx.fill();
      ctx.stroke();

      // 4. Robot OLED face wakes up (0.68 -> 0.95)
      const wakeT = smoothstep(0.68, 0.9, p);
      if (wakeT > 0.01) {
        const eyeSpread = visorW * 0.24;
        const eyeY = headY - visorH * 0.06;
        const eyeW = visorW * 0.14;
        const eyeH = Math.max(2, visorH * 0.32 * wakeT);

        ctx.globalAlpha = envelope * wakeT;
        ctx.fillStyle = '#38bdf8';
        this.roundRect(ctx, cx - eyeSpread - eyeW * 0.5, eyeY - eyeH * 0.5, eyeW, eyeH, 4);
        ctx.fill();
        this.roundRect(ctx, cx + eyeSpread - eyeW * 0.5, eyeY - eyeH * 0.5, eyeW, eyeH, 4);
        ctx.fill();

        // Subtle OLED wake smile
        if (wakeT > 0.45) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(cx, headY + visorH * 0.16, visorW * 0.1, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  public dispose(): void {
    this.disposed = true;
    this.hide();
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
    this.canvas = null;
    this.ctx = null;
  }
}
