import { StudioAudio } from '../audio/StudioAudio';

export type EmotionId =
  | 'neutral'
  | 'happy'
  | 'excited'
  | 'curious'
  | 'surprised'
  | 'confused'
  | 'angry'
  | 'sad'
  | 'sleepy'
  | 'love';

export interface EmotionOption {
  id: EmotionId;
  label: string;
  accent: string;
}

export const EMOTION_OPTIONS: readonly EmotionOption[] = [
  { id: 'neutral', label: 'Neutral', accent: '#f6c37a' },
  { id: 'happy', label: 'Happy', accent: '#34d399' },
  { id: 'excited', label: 'Excited', accent: '#fbbf24' },
  { id: 'curious', label: 'Curious', accent: '#60a5fa' },
  { id: 'surprised', label: 'Surprised', accent: '#a78bfa' },
  { id: 'confused', label: 'Confused', accent: '#f59e0b' },
  { id: 'angry', label: 'Angry', accent: '#ef4444' },
  { id: 'sad', label: 'Sad', accent: '#38bdf8' },
  { id: 'sleepy', label: 'Sleepy', accent: '#94a3b8' },
  { id: 'love', label: 'Love', accent: '#fb7185' },
] as const;

export interface EmotionKnobOptions {
  initial?: EmotionId;
  onChange?: (emotion: EmotionId, index: number) => void;
}

const STYLE_ELEMENT_ID = 'emotion-knob-styles';
const DETENT_COUNT = EMOTION_OPTIONS.length;
const STEP_DEG = 360 / DETENT_COUNT; // 36 deg per detent

function injectKnobStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ELEMENT_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = `
    .emotion-knob-root {
      --knob-accent: #f6c37a;
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      user-select: none;
      -webkit-user-select: none;
      touch-action: manipulation;
    }

    .emotion-knob-dial-wrap {
      position: relative;
      width: 224px;
      height: 224px;
      display: grid;
      place-items: center;
    }

    .emotion-knob-track {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      background:
        radial-gradient(circle at 30% 25%, rgba(255, 255, 255, 0.06), transparent 55%),
        radial-gradient(circle at 50% 50%, #151821 0%, #0d0f15 74%, #090b10 100%);
      border: 1px solid rgba(244, 241, 234, 0.14);
      box-shadow:
        inset 0 2px 10px rgba(0, 0, 0, 0.78),
        inset 0 -1px 2px rgba(255, 255, 255, 0.07),
        0 14px 32px rgba(0, 0, 0, 0.45);
    }

    .emotion-knob-ring-glow {
      position: absolute;
      inset: 14px;
      border-radius: 50%;
      border: 1px dashed rgba(244, 241, 234, 0.1);
      pointer-events: none;
    }

    .emotion-knob-detent {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 28px;
      height: 28px;
      margin: -14px 0 0 -14px;
      padding: 0;
      border: none;
      background: transparent;
      cursor: var(--cursor-torch-bright, pointer);
      display: grid;
      place-items: center;
      border-radius: 50%;
      transition: transform 0.18s ease;
    }

    .emotion-knob-detent:hover {
      transform: scale(1.22);
    }

    .emotion-knob-detent-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: rgba(244, 241, 234, 0.28);
      border: 1px solid rgba(244, 241, 234, 0.18);
      transition: background-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease;
    }

    .emotion-knob-detent[data-active='true'] .emotion-knob-detent-dot {
      background: var(--knob-accent);
      border-color: #fff6e8;
      transform: scale(1.38);
      box-shadow: 0 0 10px var(--knob-accent);
    }

    .emotion-knob-inner {
      position: relative;
      width: 118px;
      height: 118px;
      border-radius: 50%;
      cursor: grab;
      touch-action: none;
      outline: none;
      background:
        radial-gradient(circle at 32% 28%, #343947 0%, #1d2029 52%, #111319 100%);
      border: 1px solid rgba(244, 241, 234, 0.2);
      box-shadow:
        0 10px 22px rgba(0, 0, 0, 0.65),
        inset 0 2px 3px rgba(255, 255, 255, 0.14),
        inset 0 -4px 8px rgba(0, 0, 0, 0.65);
      transition: box-shadow 0.2s ease, border-color 0.2s ease;
    }

    .emotion-knob-inner:hover {
      border-color: rgba(244, 241, 234, 0.36);
    }

    .emotion-knob-inner:focus-visible {
      border-color: var(--knob-accent);
      box-shadow:
        0 0 0 3px rgba(246, 195, 122, 0.28),
        0 10px 22px rgba(0, 0, 0, 0.65),
        inset 0 2px 3px rgba(255, 255, 255, 0.14);
    }

    .emotion-knob-inner.is-dragging {
      cursor: grabbing;
    }

    .emotion-knob-cap {
      position: absolute;
      inset: 14px;
      border-radius: 50%;
      background:
        conic-gradient(
          from 0deg,
          rgba(255, 255, 255, 0.05),
          rgba(0, 0, 0, 0.18),
          rgba(255, 255, 255, 0.07),
          rgba(0, 0, 0, 0.2),
          rgba(255, 255, 255, 0.05)
        ),
        #181b23;
      border: 1px solid rgba(255, 255, 255, 0.07);
      box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.7);
      pointer-events: none;
    }

    .emotion-knob-rotor {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      pointer-events: none;
      will-change: transform;
    }

    .emotion-knob-indicator {
      position: absolute;
      left: 50%;
      top: 9px;
      width: 4px;
      height: 20px;
      margin-left: -2px;
      border-radius: 999px;
      background: var(--knob-accent);
      box-shadow: 0 0 10px var(--knob-accent);
    }

    .emotion-knob-center-readout {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      text-align: center;
      padding: 12px;
    }

    .emotion-knob-inner.is-disabled,
    .emotion-knob-root.is-disabled .emotion-knob-detent {
      cursor: not-allowed;
      opacity: 0.52;
    }

    .emotion-knob-index {
      font-family: var(--font-mono, ui-monospace, monospace);
      font-size: 10px;
      letter-spacing: 0.1em;
      color: rgba(244, 241, 234, 0.72);
      line-height: 1;
      margin-bottom: 4px;
    }

    .emotion-knob-label {
      font-family: var(--font-display, sans-serif);
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.02em;
      color: var(--knob-accent);
      line-height: 1.1;
    }

    .emotion-knob-caption {
      display: flex;
      align-items: center;
      gap: 8px;
      font-family: var(--font-mono, ui-monospace, monospace);
      font-size: 11px;
      color: rgba(244, 241, 234, 0.80);
      letter-spacing: 0.04em;
    }

    .emotion-knob-caption strong {
      color: var(--knob-accent);
      font-weight: 600;
    }

    @media (max-width: 520px) {
      .emotion-knob-dial-wrap {
        width: 204px;
        height: 204px;
      }
      .emotion-knob-inner {
        width: 108px;
        height: 108px;
      }
    }
  `;
  document.head.appendChild(style);
}

/**
 * Physical-style rotary emotion selector with 10 detents, smooth angular
 * interpolation, pointer drag, detent click, intentional wheel, touch, and
 * accessible `role="slider"` keyboard semantics.
 */
export class EmotionKnob {
  public readonly element: HTMLElement;
  private readonly sliderEl: HTMLElement;
  private readonly rotorEl: HTMLElement;
  private readonly indexEl: HTMLElement;
  private readonly labelEl: HTMLElement;
  private readonly captionValueEl: HTMLElement;
  private readonly detentEls: HTMLButtonElement[] = [];

  private currentIndex = 0;
  private displayAngle = 0;
  private targetAngle = 0;
  private isDragging = false;
  private disabled = false;
  private dragPointerId: number | null = null;
  private rafId: number | null = null;
  private wheelAccumulator = 0;
  private onChange?: (emotion: EmotionId, index: number) => void;

  constructor(container: HTMLElement, options: EmotionKnobOptions = {}) {
    injectKnobStyles();
    this.onChange = options.onChange;

    this.element = document.createElement('div');
    this.element.className = 'emotion-knob-root';

    const dialWrap = document.createElement('div');
    dialWrap.className = 'emotion-knob-dial-wrap';

    const track = document.createElement('div');
    track.className = 'emotion-knob-track';
    dialWrap.appendChild(track);

    const ringGlow = document.createElement('div');
    ringGlow.className = 'emotion-knob-ring-glow';
    dialWrap.appendChild(ringGlow);

    // 10 radial detents placed around the outer circular track (0 = 12 o'clock)
    const radius = 92;
    EMOTION_OPTIONS.forEach((opt, idx) => {
      const angleRad = ((idx * STEP_DEG - 90) * Math.PI) / 180;
      const dx = Math.cos(angleRad) * radius;
      const dy = Math.sin(angleRad) * radius;

      const detent = document.createElement('button');
      detent.type = 'button';
      detent.className = 'emotion-knob-detent';
      detent.tabIndex = -1;
      detent.setAttribute('data-detent', opt.id);
      detent.setAttribute('data-index', String(idx));
      detent.setAttribute('aria-label', `Select ${opt.label} expression`);
      detent.title = opt.label;
      detent.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;

      const dot = document.createElement('span');
      dot.className = 'emotion-knob-detent-dot';
      detent.appendChild(dot);

      detent.addEventListener('click', () => {
        if (this.disabled) return;
        this.selectIndex(idx, true);
        this.sliderEl.focus({ preventScroll: true });
      });

      this.detentEls.push(detent);
      dialWrap.appendChild(detent);
    });

    // Rotating inner physical knob with ARIA slider semantics
    this.sliderEl = document.createElement('div');
    this.sliderEl.className = 'emotion-knob-inner';
    this.sliderEl.setAttribute('role', 'slider');
    this.sliderEl.setAttribute('tabindex', '0');
    this.sliderEl.setAttribute('aria-label', 'Companion robot emotion selector');
    this.sliderEl.setAttribute('aria-valuemin', '0');
    this.sliderEl.setAttribute('aria-valuemax', String(DETENT_COUNT - 1));

    const cap = document.createElement('div');
    cap.className = 'emotion-knob-cap';
    this.sliderEl.appendChild(cap);

    this.rotorEl = document.createElement('div');
    this.rotorEl.className = 'emotion-knob-rotor';
    const indicator = document.createElement('span');
    indicator.className = 'emotion-knob-indicator';
    this.rotorEl.appendChild(indicator);
    this.sliderEl.appendChild(this.rotorEl);

    const readout = document.createElement('div');
    readout.className = 'emotion-knob-center-readout';
    this.indexEl = document.createElement('span');
    this.indexEl.className = 'emotion-knob-index';
    this.labelEl = document.createElement('span');
    this.labelEl.className = 'emotion-knob-label';
    readout.appendChild(this.indexEl);
    readout.appendChild(this.labelEl);
    this.sliderEl.appendChild(readout);

    dialWrap.appendChild(this.sliderEl);
    this.element.appendChild(dialWrap);

    const caption = document.createElement('div');
    caption.className = 'emotion-knob-caption';
    caption.innerHTML = '<span>EXPRESSION</span>';
    this.captionValueEl = document.createElement('strong');
    caption.appendChild(this.captionValueEl);
    this.element.appendChild(caption);

    container.innerHTML = '';
    container.appendChild(this.element);

    this.bindEvents();

    const initialIdx = options.initial
      ? Math.max(0, EMOTION_OPTIONS.findIndex((o) => o.id === options.initial))
      : 0;
    this.selectIndex(initialIdx, false, true);
  }

  public getValue(): EmotionId {
    return EMOTION_OPTIONS[this.currentIndex].id;
  }

  public getIndex(): number {
    return this.currentIndex;
  }

  /**
   * Synchronize the rotary knob from an external source (e.g. poke or inactivity)
   * without re-emitting onChange.
   */
  public setValue(emotion: EmotionId, emit = false): void {
    const idx = EMOTION_OPTIONS.findIndex((o) => o.id === emotion);
    if (idx === -1) return;
    this.selectIndex(idx, emit);
  }

  /**
   * Enable or disable user interaction and focusability (e.g., when Chapter 03 is inactive).
   */
  public setEnabled(enabled: boolean): void {
    this.disabled = !enabled;
    this.element.classList.toggle('is-disabled', this.disabled);
    this.sliderEl.classList.toggle('is-disabled', this.disabled);
    this.sliderEl.tabIndex = enabled ? 0 : -1;
    if (this.disabled) {
      this.isDragging = false;
      this.dragPointerId = null;
      this.sliderEl.classList.remove('is-dragging');
      this.sliderEl.setAttribute('aria-disabled', 'true');
    } else {
      this.sliderEl.removeAttribute('aria-disabled');
    }
    for (const btn of this.detentEls) {
      btn.disabled = this.disabled;
      btn.tabIndex = -1;
    }
  }

  private selectIndex(idx: number, emit: boolean, immediate = false): void {
    const clamped = ((idx % DETENT_COUNT) + DETENT_COUNT) % DETENT_COUNT;
    const changed = clamped !== this.currentIndex;
    this.currentIndex = clamped;

    const option = EMOTION_OPTIONS[clamped];
    this.element.style.setProperty('--knob-accent', option.accent);
    this.sliderEl.setAttribute('aria-valuenow', String(clamped));
    this.sliderEl.setAttribute('aria-valuetext', option.label);
    this.indexEl.textContent = `${String(clamped + 1).padStart(2, '0')} / ${DETENT_COUNT}`;
    this.labelEl.textContent = option.label;
    this.captionValueEl.textContent = option.label.toUpperCase();

    this.detentEls.forEach((el, i) => {
      el.setAttribute('data-active', i === clamped ? 'true' : 'false');
    });

    // Shortest angular path from current displayAngle to desired detent angle
    const desiredMod = clamped * STEP_DEG;
    const currentMod = ((this.displayAngle % 360) + 360) % 360;
    let delta = desiredMod - currentMod;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    this.targetAngle = this.displayAngle + delta;

    if (immediate) {
      this.displayAngle = this.targetAngle;
      this.rotorEl.style.transform = `rotate(${this.displayAngle.toFixed(2)}deg)`;
    } else {
      this.startAnimation();
    }

    if (emit && changed) {
      StudioAudio.playDetentClick();
      this.onChange?.(option.id, clamped);
    }
  }

  private bindEvents(): void {
    this.sliderEl.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.sliderEl.addEventListener('keydown', this.onKeyDown);
    this.element.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private angleFromPointer(clientX: number, clientY: number): number {
    const rect = this.sliderEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    // 0 deg at 12 o'clock, increasing clockwise
    const rad = Math.atan2(clientX - cx, -(clientY - cy));
    return ((rad * 180) / Math.PI + 360) % 360;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.disabled) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.isDragging = true;
    this.dragPointerId = e.pointerId;
    this.sliderEl.classList.add('is-dragging');
    this.sliderEl.focus({ preventScroll: true });
    try {
      this.sliderEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if synthetic event without active pointer
    }
    this.updateFromPointerAngle(e.clientX, e.clientY);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging || (this.dragPointerId !== null && e.pointerId !== this.dragPointerId)) return;
    this.updateFromPointerAngle(e.clientX, e.clientY);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging || (this.dragPointerId !== null && e.pointerId !== this.dragPointerId)) return;
    this.isDragging = false;
    this.dragPointerId = null;
    this.sliderEl.classList.remove('is-dragging');
    try {
      if (this.sliderEl.hasPointerCapture(e.pointerId)) {
        this.sliderEl.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    // Snap cleanly to active detent
    this.selectIndex(this.currentIndex, false);
  };

  private updateFromPointerAngle(clientX: number, clientY: number): void {
    const angle = this.angleFromPointer(clientX, clientY);
    const snappedIdx = Math.round(angle / STEP_DEG) % DETENT_COUNT;

    // Track continuous rotor angle while dragging for tactile feel
    const currentMod = ((this.displayAngle % 360) + 360) % 360;
    let delta = angle - currentMod;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    this.displayAngle += delta;
    this.targetAngle = this.displayAngle;
    this.rotorEl.style.transform = `rotate(${this.displayAngle.toFixed(2)}deg)`;

    if (snappedIdx !== this.currentIndex) {
      this.currentIndex = snappedIdx;
      const option = EMOTION_OPTIONS[snappedIdx];
      this.element.style.setProperty('--knob-accent', option.accent);
      this.sliderEl.setAttribute('aria-valuenow', String(snappedIdx));
      this.sliderEl.setAttribute('aria-valuetext', option.label);
      this.indexEl.textContent = `${String(snappedIdx + 1).padStart(2, '0')} / ${DETENT_COUNT}`;
      this.labelEl.textContent = option.label;
      this.captionValueEl.textContent = option.label.toUpperCase();
      this.detentEls.forEach((el, i) => {
        el.setAttribute('data-active', i === snappedIdx ? 'true' : 'false');
      });
      this.onChange?.(option.id, snappedIdx);
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.disabled) return;
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      next = Math.min(DETENT_COUNT - 1, this.currentIndex + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      next = Math.max(0, this.currentIndex - 1);
    } else if (e.key === 'Home') {
      next = 0;
    } else if (e.key === 'End') {
      next = DETENT_COUNT - 1;
    } else if (e.key === 'PageUp') {
      next = Math.min(DETENT_COUNT - 1, this.currentIndex + 2);
    } else if (e.key === 'PageDown') {
      next = Math.max(0, this.currentIndex - 2);
    }

    if (next !== null) {
      e.preventDefault();
      this.selectIndex(next, true);
    }
  };

  /**
   * Intentional wheel interaction: only captures wheel when the knob slider
   * is actively focused (or Shift is held), so normal page scrolling is never hijacked.
   */
  private onWheel = (e: WheelEvent): void => {
    if (this.disabled) return;
    const isFocused = document.activeElement === this.sliderEl;
    if (!isFocused && !e.shiftKey) return;

    e.preventDefault();
    this.wheelAccumulator += e.deltaY;
    if (Math.abs(this.wheelAccumulator) >= 35) {
      const dir = this.wheelAccumulator > 0 ? 1 : -1;
      this.wheelAccumulator = 0;
      this.selectIndex(this.currentIndex + dir, true);
    }
  };

  private startAnimation(): void {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      this.displayAngle = this.targetAngle;
      this.rotorEl.style.transform = `rotate(${this.displayAngle.toFixed(2)}deg)`;
      return;
    }
    if (this.rafId !== null) return;
    const step = () => {
      const diff = this.targetAngle - this.displayAngle;
      if (Math.abs(diff) < 0.15) {
        this.displayAngle = this.targetAngle;
        this.rotorEl.style.transform = `rotate(${this.displayAngle.toFixed(2)}deg)`;
        this.rafId = null;
        return;
      }
      this.displayAngle += diff * 0.24;
      this.rotorEl.style.transform = `rotate(${this.displayAngle.toFixed(2)}deg)`;
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.sliderEl.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.sliderEl.removeEventListener('keydown', this.onKeyDown);
    this.element.removeEventListener('wheel', this.onWheel);
  }
}
