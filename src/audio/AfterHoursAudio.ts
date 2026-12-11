/**
 * Real Web Audio API engine for the AFTER HOURS listening studio.
 * Never autoplays; activates only on explicit user click.
 * Synthesizes a warm late-night sub-bass & Rhodes-like chord groove
 * routed through an AnalyserNode so Bass / Mids / Treble drive the 3D scene.
 */
export class AfterHoursAudio {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private stepTimer: number | null = null;
  private step = 0;
  private playing = false;
  private muted = false;
  private volume = 0.65;

  public start(): void {
    if (this.playing) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    this.playing = true;
    this.triggerBeatStep();
    this.stepTimer = window.setInterval(() => this.triggerBeatStep(), 460);
  }

  private triggerBeatStep(): void {
    if (!this.ctx || !this.masterGain || !this.playing) return;
    const now = this.ctx.currentTime;

    // Deep sub-bass pulse on 1, 3, 5, 7
    if (this.step % 2 === 0) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const bassFreq = this.step % 8 === 0 ? 55 : this.step % 8 === 4 ? 65.41 : 49.0;
      osc.frequency.setValueAtTime(bassFreq * 1.4, now);
      osc.frequency.exponentialRampToValueAtTime(bassFreq, now + 0.14);

      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.44);
    }

    // Warm Rhodes-like mid chord every 4 steps
    if (this.step % 4 === 0) {
      const chord = this.step % 8 === 0 ? [220, 261.63, 329.63] : [196, 246.94, 293.66];
      for (const freq of chord) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.9);
      }
    }

    this.step = (this.step + 1) % 16;
  }

  public stop(): void {
    this.playing = false;
    if (this.stepTimer !== null) {
      clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && !this.muted) {
      this.masterGain.gain.value = this.volume;
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
    }
    return this.muted;
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getBands(): { bass: number; mids: number; treble: number } {
    if (!this.analyser || !this.freqData || !this.playing) {
      return { bass: 0, mids: 0, treble: 0 };
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const len = this.freqData.length;
    let b = 0, m = 0, t = 0;
    const bEnd = Math.floor(len * 0.18);
    const mEnd = Math.floor(len * 0.55);
    for (let i = 0; i < len; i++) {
      const val = this.freqData[i] / 255;
      if (i < bEnd) b += val;
      else if (i < mEnd) m += val;
      else t += val;
    }
    return {
      bass: b / Math.max(1, bEnd),
      mids: m / Math.max(1, mEnd - bEnd),
      treble: t / Math.max(1, len - mEnd),
    };
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
