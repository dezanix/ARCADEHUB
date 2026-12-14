class ArcadeSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  setEnabled(value: boolean) {
    this.enabled = value;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq: number, duration = 0.08, type: OscillatorType = 'square', volume = 0.08) {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Ignore audio autoplay block until user interaction
    }
  }

  move() {
    this.tone(320, 0.04, 'triangle', 0.05);
  }

  score() {
    this.tone(587, 0.07, 'square', 0.07);
    setTimeout(() => this.tone(880, 0.1, 'square', 0.07), 65);
  }

  hit() {
    this.tone(180, 0.08, 'sawtooth', 0.08);
  }

  win() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => this.tone(f, 0.12, 'square', 0.07), idx * 80);
    });
  }

  gameOver() {
    [340, 280, 210].forEach((f, idx) => {
      setTimeout(() => this.tone(f, 0.14, 'sawtooth', 0.08), idx * 110);
    });
  }
}

export const soundFx = new ArcadeSoundEngine();
