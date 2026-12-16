export interface UnoAudioSettings {
  muted: boolean;
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  musicEnabled: boolean;
}

const STORAGE_KEY = 'arcadehub_uno_audio_v1';

class UnoSoundController {
  private ctx: AudioContext | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;
  private globalEnabled = true;
  private settings: UnoAudioSettings = {
    muted: false,
    masterVolume: 0.8,
    sfxVolume: 0.85,
    musicVolume: 0.3,
    musicEnabled: false,
  };

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          this.settings = { ...this.settings, ...JSON.parse(raw) };
        }
      } catch {
        // Ignore storage errors
      }
    }
  }

  getSettings(): UnoAudioSettings {
    return { ...this.settings };
  }

  setGlobalEnabled(enabled: boolean): void {
    this.globalEnabled = enabled;
    if (!enabled) this.stopMusic();
    else if (this.settings.musicEnabled && !this.settings.muted) this.startMusic();
  }

  updateSettings(patch: Partial<UnoAudioSettings>): UnoAudioSettings {
    this.settings = { ...this.settings, ...patch };
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
      } catch {
        // Ignore storage errors
      }
    }
    if (this.settings.musicEnabled && !this.settings.muted && this.globalEnabled) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
    return this.getSettings();
  }

  private getContext(): AudioContext | null {
    if (!this.globalEnabled || this.settings.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const gainLevel = Math.max(
      0.001,
      Math.min(0.4, volume * this.settings.masterVolume * this.settings.sfxVolume),
    );
    try {
      const start = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(gainLevel, start);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    } catch {
      // Ignore Web Audio errors before user gesture
    }
  }

  cardPlay(): void {
    this.playTone(440, 0.055, 'triangle', 0.14);
    this.playTone(620, 0.06, 'square', 0.08, 0.035);
  }

  cardDraw(): void {
    this.playTone(270, 0.05, 'triangle', 0.1);
    this.playTone(340, 0.045, 'triangle', 0.08, 0.04);
  }

  cardDiscard(): void {
    this.playTone(540, 0.045, 'square', 0.09);
    this.playTone(430, 0.05, 'square', 0.08, 0.045);
    this.playTone(320, 0.06, 'square', 0.08, 0.09);
  }

  cardShuffle(): void {
    [220, 290, 350, 410].forEach((f, idx) => {
      this.playTone(f, 0.04, 'triangle', 0.07, idx * 0.035);
    });
  }

  cardSwap(): void {
    [330, 440, 587, 440, 330].forEach((f, idx) => {
      this.playTone(f, 0.065, 'triangle', 0.1, idx * 0.045);
    });
  }

  stackAlert(): void {
    this.playTone(220, 0.09, 'sawtooth', 0.11);
    this.playTone(330, 0.11, 'sawtooth', 0.11, 0.07);
  }

  unoCall(): void {
    this.playTone(660, 0.09, 'square', 0.12);
    this.playTone(990, 0.15, 'square', 0.13, 0.08);
  }

  challengeWin(): void {
    [523, 659, 784].forEach((f, i) => this.playTone(f, 0.11, 'square', 0.1, i * 0.06));
  }

  challengeFail(): void {
    this.playTone(240, 0.13, 'sawtooth', 0.12);
    this.playTone(170, 0.18, 'sawtooth', 0.12, 0.11);
  }

  elimination(): void {
    [320, 240, 165, 110].forEach((f, i) => this.playTone(f, 0.13, 'sawtooth', 0.12, i * 0.08));
  }

  victory(): void {
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      this.playTone(f, 0.15, 'square', 0.11, i * 0.085),
    );
  }

  startMusic(): void {
    if (this.musicTimer || !this.settings.musicEnabled || this.settings.muted || !this.globalEnabled) {
      return;
    }
    const bassNotes = [110, 110, 130.81, 146.83, 110, 164.81, 146.83, 130.81];
    this.musicTimer = setInterval(() => {
      if (!this.globalEnabled || this.settings.muted || !this.settings.musicEnabled) return;
      const ctx = this.getContext();
      if (!ctx) return;
      const freq = bassNotes[this.musicStep % bassNotes.length];
      this.musicStep += 1;
      const vol = Math.max(
        0.001,
        Math.min(0.12, 0.07 * this.settings.masterVolume * this.settings.musicVolume),
      );
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(vol, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + 0.19);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
      } catch {
        // Ignore
      }
    }, 260);
  }

  stopMusic(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const unoSoundFx = new UnoSoundController();
