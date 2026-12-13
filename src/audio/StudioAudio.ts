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

  /** Soft filtered mechanical PBT keycap click (~24ms). */
  public playKeyTap(): void {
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
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  /** Crisp hardware toggle click (lamp, X-ray, quality preset). */
  public playToggleClick(): void {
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
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /** Gentle two-note warm interface confirmation (~110ms). */
  public playConfirm(): void {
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
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.09);
    });
  }

  /** Soft rounded voxel pop (Creeper or territory capture). */
  public playVoxelPop(): void {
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
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Playful companion robot harmonic chirp. */
  public playRobotChirp(excited = false): void {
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
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.125);
  }

  /** Mechanical toggle switch throw (~34ms). */
  public playSwitchThrow(): void {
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
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  /** Subtle brass rotary detent tick (~26ms). */
  public playDialDetent(): void {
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
    gain.connect(ctx.destination);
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
}

export const StudioAudio = new StudioAudioEngine();
