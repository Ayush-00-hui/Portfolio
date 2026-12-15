/**
 * Optional, purely procedural Web Audio soundscape for Midnight Studio interactions.
 * - Default OFF: never autoplays sound.
 * - Zero external audio file downloads or network requests.
 * - Respects prefers-reduced-motion unless explicitly enabled by user interaction.
 */
class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private lastPlayed = 0;
  private rainNode: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private rainOn = false;

  constructor() {
    try {
      const saved = localStorage.getItem('nexus_sound_enabled');
      if (saved === '1') {
        this.enabled = true;
      }
    } catch {
      // Ignore storage access errors
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    try {
      localStorage.setItem('nexus_sound_enabled', next ? '1' : '0');
    } catch {
      // Ignore storage failures
    }
    if (next) {
      this.ensureContext();
      this.playConfirm();
    } else if (this.rainOn) {
      this.setRainAmbience(false);
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        /* ignore autoplay gesture error */
      });
    }
    return this.ctx;
  }

  private canTrigger(minGapMs = 36): boolean {
    if (!this.enabled) return false;
    const now = performance.now();
    if (now - this.lastPlayed < minGapMs) return false;
    this.lastPlayed = now;
    return true;
  }

  /** Routes audio cleanly through StereoPannerNode when horizontal pan (-1..+1) is provided. */
  private connectOut(ctx: AudioContext, node: AudioNode, pan?: number): void {
    if (
      typeof pan === 'number' &&
      Math.abs(pan) > 0.02 &&
      typeof ctx.createStereoPanner === 'function'
    ) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), ctx.currentTime);
      node.connect(panner);
      panner.connect(ctx.destination);
    } else {
      node.connect(ctx.destination);
    }
  }

  /** Soft filtered mechanical PBT keycap click (~24ms). */
  public playKeyTap(pan?: number): void {
    if (!this.canTrigger(28)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320 + Math.random() * 45, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.025);

    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

    osc.connect(gain);
    this.connectOut(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  /** Crisp hardware toggle click (lamp, X-ray, quality preset). */
  public playToggleClick(pan?: number): void {
    if (!this.canTrigger(45)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.036);

    gain.gain.setValueAtTime(0.038, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

    osc.connect(gain);
    this.connectOut(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /** Gentle two-note warm interface confirmation (~110ms). */
  public playConfirm(pan?: number): void {
    if (!this.canTrigger(70)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.048;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.028, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.085);
      osc.connect(gain);
      this.connectOut(ctx, gain, pan);
      osc.start(start);
      osc.stop(start + 0.09);
    });
  }

  /** Soft rounded voxel pop (Creeper or territory capture). */
  public playVoxelPop(pan?: number): void {
    if (!this.canTrigger(45)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.042);

    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    osc.connect(gain);
    this.connectOut(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Playful companion robot harmonic chirp. */
  public playRobotChirp(excited = false, pan?: number): void {
    if (!this.canTrigger(80)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(excited ? 680 : 480, now);
    osc.frequency.exponentialRampToValueAtTime(excited ? 1040 : 620, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(excited ? 860 : 540, now + 0.11);

    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(gain);
    this.connectOut(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.125);
  }

  /** Mechanical toggle switch throw (~34ms). */
  public playSwitchThrow(pan?: number): void {
    if (!this.canTrigger(45)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.032);

    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

    osc.connect(gain);
    this.connectOut(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  /** Subtle brass rotary detent tick (~26ms). */
  public playDialDetent(pan?: number): void {
    if (!this.canTrigger(35)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.022);

    gain.gain.setValueAtTime(0.024, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

    osc.connect(gain);
    this.connectOut(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  /** Restrained transmission capsule confirmation tone (~135ms). */
  public playTerminalChime(): void {
    if (!this.canTrigger(120)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      const start = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.026, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.095);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.1);
    });
  }
  /** Tactile vinyl turntable scratch chirp (~90ms). */
  public playVinylScratch(): void {
    if (!this.canTrigger(60)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.09);

    gain.gain.setValueAtTime(0.022, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Warm pentatonic Rhodes-like chord voice for Hero mechanical keyboard synth mode. */
  public playSynthNote(noteIndex: number, pan = 0): void {
    if (!this.canTrigger(22)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
    const freq = scale[Math.abs(noteIndex) % scale.length];
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc1.connect(gain);
    osc2.connect(gain);
    this.connectOut(ctx, gain, pan);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.44);
    osc2.stop(now + 0.44);
  }

  public isRainActive(): boolean {
    return this.rainOn;
  }

  /** Soft procedural late-night filtered rain ambience (explicit user toggle only). */
  public setRainAmbience(next: boolean): boolean {
    this.rainOn = next;
    if (!next) {
      if (this.rainGain && this.ctx) {
        this.rainGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
      const node = this.rainNode;
      this.rainNode = null;
      this.rainGain = null;
      if (node) {
        window.setTimeout(() => {
          try {
            node.stop();
            node.disconnect();
          } catch {}
        }, 180);
      }
      return false;
    }

    if (typeof window === 'undefined') return false;
    // Enabling rain explicitly opts in audio safely on direct user interaction
    if (!this.enabled) {
      this.enabled = true;
      try {
        localStorage.setItem('nexus_sound_enabled', '1');
      } catch {}
    }
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (this.rainNode) return true;

    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.045 * white) / 1.045;
      data[i] = lastOut * 2.8;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 540;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.setTargetAtTime(0.032, ctx.currentTime, 0.25);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.rainNode = src;
    this.rainGain = gain;
    return true;
  }

  /** Crisp CW Morse telegraph beep (~60ms dot, ~160ms dash). */
  public playMorseTone(isDash = false): void {
    if (!this.canTrigger(32)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const dur = isDash ? 0.16 : 0.06;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  /** Soft double resonant glass tap when the companion robot knocks after long idle. */
  public playGlassTap(): void {
    if (!this.canTrigger(180)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const triggerTap = (offset: number) => {
      const t = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(840, t);
      osc.frequency.exponentialRampToValueAtTime(320, t + 0.045);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.04, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.06);
    };

    triggerTap(0);
    triggerTap(0.115);
  }

  /** Crisp mechanical detent click for Achievement Vault / rotary transitions. */
  public playDetentClick(pan?: number): void {
    if (!this.canTrigger(42)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.022);

    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

    osc.connect(gain);
    this.connectOut(ctx, gain, pan);
    osc.start(now);
    osc.stop(now + 0.03);
  }
}

export const StudioAudio = new StudioAudioEngine();
