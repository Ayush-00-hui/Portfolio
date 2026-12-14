const STYLE_ID = 'robot-warning-overlay-styles';

function injectWarningStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .robot-warning-overlay {
      position: fixed;
      inset: 0;
      z-index: 120;
      pointer-events: none;
      display: grid;
      place-items: center;
      padding: 24px;
      background: radial-gradient(circle at 50% 50%, rgba(127, 29, 29, 0.22) 0%, rgba(153, 27, 27, 0.48) 70%, rgba(220, 38, 38, 0.68) 100%);
      box-shadow: inset 0 0 110px rgba(220, 38, 38, 0.72);
      opacity: 0;
      transition: opacity 0.22s ease;
    }

    .robot-warning-overlay[hidden] {
      display: none !important;
    }

    .robot-warning-overlay.is-visible {
      opacity: 1;
      animation: robot-warning-pulse 3.2s ease-in-out forwards;
    }

    .robot-warning-overlay.reduced-motion.is-visible {
      animation: none;
      opacity: 1;
    }

    @keyframes robot-warning-pulse {
      0% { opacity: 0; }
      5% { opacity: 1; }
      82% { opacity: 1; }
      100% { opacity: 0; }
    }

    @keyframes robot-card-glow {
      0% {
        box-shadow: 0 0 28px rgba(239, 68, 68, 0.35), inset 0 0 20px rgba(220, 38, 38, 0.18);
      }
      50% {
        box-shadow: 0 0 64px rgba(239, 68, 68, 0.65), inset 0 0 32px rgba(220, 38, 38, 0.28);
      }
      100% {
        box-shadow: 0 0 36px rgba(239, 68, 68, 0.42), inset 0 0 22px rgba(220, 38, 38, 0.2);
      }
    }

    .robot-warning-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 10px;
      padding: 28px 36px;
      background: #0c0a0e;
      border: 2px solid #ef4444;
      box-shadow:
        0 0 44px rgba(239, 68, 68, 0.45),
        inset 0 0 24px rgba(220, 38, 38, 0.2);
      max-width: min(520px, 92vw);
    }

    .robot-warning-overlay.is-visible .robot-warning-card {
      animation: robot-card-glow 3.2s ease-in-out 1 forwards;
    }

    .robot-warning-overlay.reduced-motion.is-visible .robot-warning-card {
      animation: none;
    }

    .robot-warning-triangle {
      width: 56px;
      height: 56px;
      color: #ef4444;
      filter: drop-shadow(0 0 12px rgba(239, 68, 68, 0.65));
      transform-origin: center;
    }

    .robot-warning-overlay.is-visible .robot-warning-triangle {
      animation: robot-triangle-pulse 3.2s ease-in-out 1 forwards;
    }

    .robot-warning-overlay.reduced-motion .robot-warning-triangle {
      animation: none;
    }

    @keyframes robot-triangle-pulse {
      0% { transform: scale(0.96); }
      45% { transform: scale(1.08); }
      100% { transform: scale(1); }
    }

    .robot-warning-title {
      margin: 0;
      font-family: var(--font-display, sans-serif);
      font-size: clamp(1.9rem, 4.8vw, 3.1rem);
      font-weight: 800;
      letter-spacing: -0.02em;
      line-height: 1;
      color: #ef4444;
      text-shadow: 0 0 22px rgba(239, 68, 68, 0.55);
    }

    .robot-warning-sub {
      margin: 0;
      font-family: var(--font-mono, ui-monospace, monospace);
      font-size: clamp(0.75rem, 1.5vw, 0.9rem);
      letter-spacing: 0.14em;
      color: #fecaca;
    }
  `;
  document.head.appendChild(style);
}

/**
 * Temporary ~2s fullscreen red warning overlay triggered on the 5th robot poke.
 * Non-blocking (`pointer-events: none`), single controlled pulse, accessible `role="alert"`.
 */
export class RobotWarningOverlay {
  public readonly element: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly subEl: HTMLElement;
  private hideTimer: number | null = null;
  private onComplete?: () => void;

  constructor(reducedMotion = false) {
    injectWarningStyles();

    this.element = document.createElement('div');
    this.element.id = 'robot-warning-overlay';
    this.element.className = 'robot-warning-overlay';
    if (reducedMotion) {
      this.element.classList.add('reduced-motion');
    }
    this.element.setAttribute('role', 'alert');
    this.element.setAttribute('aria-live', 'assertive');
    this.element.setAttribute('aria-atomic', 'true');
    this.element.hidden = true;

    const card = document.createElement('div');
    card.className = 'robot-warning-card';

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'robot-warning-triangle');

    const tri = document.createElementNS(svgNS, 'path');
    tri.setAttribute('d', 'M12 3L2.5 20h19L12 3z');
    tri.setAttribute('stroke', 'currentColor');
    tri.setAttribute('stroke-width', '2');
    tri.setAttribute('stroke-linejoin', 'round');

    const line = document.createElementNS(svgNS, 'path');
    line.setAttribute('d', 'M12 9.5v4.5');
    line.setAttribute('stroke', 'currentColor');
    line.setAttribute('stroke-width', '2.2');
    line.setAttribute('stroke-linecap', 'round');

    const dot = document.createElementNS(svgNS, 'circle');
    dot.setAttribute('cx', '12');
    dot.setAttribute('cy', '17');
    dot.setAttribute('r', '1.15');
    dot.setAttribute('fill', 'currentColor');

    svg.append(tri, line, dot);

    this.titleEl = document.createElement('h3');
    this.titleEl.className = 'robot-warning-title';
    this.titleEl.textContent = 'STOP IT BROOO!';

    this.subEl = document.createElement('p');
    this.subEl.className = 'robot-warning-sub';
    this.subEl.textContent = 'PERSONAL SPACE VIOLATION DETECTED.';

    card.append(svg, this.titleEl, this.subEl);
    this.element.appendChild(card);

    if (typeof document !== 'undefined') {
      document.body.appendChild(this.element);
    }
  }

  public setReducedMotion(reducedMotion: boolean): void {
    this.element.classList.toggle('reduced-motion', reducedMotion);
  }

  public trigger(durationMs = 2000, onComplete?: () => void): void {
    this.clearTimer();
    this.onComplete = onComplete;

    this.element.hidden = false;
    this.element.classList.remove('is-visible');
    // Force reflow so consecutive triggers restart the pulse cleanly
    void this.element.offsetWidth;
    this.element.classList.add('is-visible');

    this.hideTimer = window.setTimeout(() => {
      this.hide();
      this.onComplete?.();
      this.onComplete = undefined;
    }, durationMs);
  }

  public hide(): void {
    this.clearTimer();
    this.element.classList.remove('is-visible');
    this.element.hidden = true;
  }

  private clearTimer(): void {
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  public dispose(): void {
    this.hide();
    this.element.remove();
  }
}
