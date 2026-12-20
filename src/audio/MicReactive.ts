export type MicLevelCallback = (energy: number, active: boolean) => void;

/**
 * Strictly opt-in live Web Audio microphone reactivity controller.
 * Processes local FFT frequency amplitudes strictly in-memory (zero recording)
 * with graceful fallback to a procedural pulse oscillator if mic hardware is denied/absent.
 */
export class MicReactiveController {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;
  private rafId: number | null = null;
  private active = false;
  private simPulseMode = false;
  private simStartMs = 0;
  private smoothEnergy = 0;
  private readonly listeners = new Set<MicLevelCallback>();

  public isActive(): boolean {
    return this.active;
  }

  public isSimulatedFallback(): boolean {
    return this.simPulseMode;
  }

  public subscribe(cb: MicLevelCallback): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit(energy: number): void {
    for (const cb of this.listeners) cb(energy, this.active);
  }

  public async toggle(): Promise<{ active: boolean; simulated: boolean }> {
    if (this.active) {
      this.stop();
      return { active: false, simulated: false };
    }
    return this.start();
  }

  public async start(): Promise<{ active: boolean; simulated: boolean }> {
    if (this.active) return { active: true, simulated: this.simPulseMode };

    try {
      const policy = (
        document as unknown as {
          permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
          featurePolicy?: { allowsFeature?: (feature: string) => boolean };
        }
      ).permissionsPolicy ??
        (
          document as unknown as {
            featurePolicy?: { allowsFeature?: (feature: string) => boolean };
          }
        ).featurePolicy;
      if (policy?.allowsFeature && !policy.allowsFeature('microphone')) {
        throw new Error('Microphone blocked by Permissions-Policy');
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('MediaDevices unavailable');
      }
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      const source = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.72;
      source.connect(this.analyser);
      this.dataArray = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.simPulseMode = false;
    } catch {
      // Fallback cleanly to simulated acoustic pulse mode when browser mic is unavailable
      this.simPulseMode = true;
      this.simStartMs = performance.now();
    }

    this.active = true;
    this.tick();
    return { active: true, simulated: this.simPulseMode };
  }

  private tick = (): void => {
    if (!this.active) return;

    let raw = 0;
    if (!this.simPulseMode && this.analyser && this.dataArray) {
      this.analyser.getByteFrequencyData(this.dataArray);
      let sum = 0;
      const bins = Math.min(24, this.dataArray.length);
      for (let i = 0; i < bins; i++) sum += this.dataArray[i];
      raw = Math.min(1, (sum / Math.max(1, bins) / 145) * 1.15);
    } else if (this.simPulseMode) {
      const t = (performance.now() - this.simStartMs) / 1000;
      raw = 0.28 + Math.abs(Math.sin(t * 4.4)) * 0.48 + Math.abs(Math.sin(t * 11.2)) * 0.18;
    }

    this.smoothEnergy = this.smoothEnergy * 0.65 + raw * 0.35;
    this.emit(this.smoothEnergy);
    this.rafId = requestAnimationFrame(this.tick);
  };

  public stop(): void {
    this.active = false;
    this.simPulseMode = false;
    this.smoothEnergy = 0;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.analyser = null;
    this.dataArray = null;
    this.emit(0);
  }
}
