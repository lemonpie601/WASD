// Procedural Web Audio API sound effects & upbeat chiptune BGM synthesizer.
// Zero external audio assets needed — works offline and on Cloudflare Pages.

class SoundManager {
  private ctx: AudioContext | null = null;
  private sfxMuted = false;
  private bgmMuted = true; // default off until user enables, or toggled cleanly
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmWorld = 1;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
  }

  isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  isBgmMuted(): boolean {
    return this.bgmMuted;
  }

  setBgmMuted(muted: boolean): void {
    this.bgmMuted = muted;
    if (muted) {
      this.stopBgmLoop();
    } else {
      this.startBgmLoop();
    }
  }

  setWorldTheme(worldIndex: number): void {
    this.bgmWorld = worldIndex;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.14,
    delay = 0,
    endFreq?: number
  ): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        now + duration
      );
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTurn(): void {
    this.playTone(460, 0.045, 'triangle', 0.05, 0, 560);
  }

  playStart(): void {
    this.playTone(440, 0.08, 'triangle', 0.11, 0, 660);
    this.playTone(660, 0.11, 'triangle', 0.12, 0.06, 880);
  }

  playCoin(combo = 0): void {
    const base = 720 * Math.pow(1.06, Math.min(combo, 10));
    this.playTone(base, 0.075, 'sine', 0.13, 0);
    this.playTone(base * 1.5, 0.14, 'triangle', 0.13, 0.055);
  }

  playGoalUnlock(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.18, 'triangle', 0.12, i * 0.065);
    });
  }

  playSwitch(): void {
    this.playTone(340, 0.06, 'square', 0.08, 0, 480);
    this.playTone(620, 0.14, 'triangle', 0.11, 0.05, 780);
  }

  playPortal(): void {
    this.playTone(320, 0.18, 'sine', 0.12, 0, 960);
    this.playTone(640, 0.16, 'triangle', 0.09, 0.04, 1280);
  }

  playDeath(): void {
    this.playTone(260, 0.14, 'sawtooth', 0.13, 0, 95);
    this.playTone(170, 0.24, 'square', 0.1, 0.06, 55);
  }

  playClear(): void {
    const melody = [523.25, 659.25, 783.99, 659.25, 1046.5];
    const times = [0, 0.09, 0.18, 0.27, 0.36];
    melody.forEach((n, i) => {
      this.playTone(n, i === melody.length - 1 ? 0.42 : 0.12, 'triangle', 0.14, times[i]);
    });
  }

  playRouletteTick(): void {
    this.playTone(620 + Math.random() * 160, 0.035, 'square', 0.06);
  }

  playRouletteDone(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((n, i) => {
      this.playTone(n, 0.22, 'triangle', 0.1, i * 0.03);
    });
  }

  playEmote(): void {
    this.playTone(580, 0.06, 'sine', 0.09, 0, 820);
  }

  private startBgmLoop(): void {
    this.stopBgmLoop();
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Gentle cute 8-bit melody patterns per world
    const patterns: Record<number, number[]> = {
      1: [523, 0, 659, 784, 659, 0, 587, 523, 440, 0, 523, 659, 587, 0, 392, 0],
      2: [440, 0, 554, 587, 659, 0, 587, 554, 440, 0, 392, 440, 554, 0, 440, 0],
      3: [659, 0, 784, 988, 880, 0, 784, 659, 587, 0, 659, 784, 659, 0, 523, 0],
      4: [330, 392, 440, 0, 494, 440, 392, 330, 294, 330, 392, 0, 440, 392, 330, 0],
      5: [523, 659, 784, 988, 784, 659, 587, 784, 659, 784, 988, 1175, 988, 784, 659, 0],
    };

    const tick = () => {
      if (this.bgmMuted) return;
      const c = this.ensureContext();
      if (!c) return;
      const melody = patterns[this.bgmWorld] ?? patterns[1];
      const note = melody[this.bgmStep % melody.length];
      if (note > 0) {
        const now = c.currentTime;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.032, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + 0.18);
      }
      this.bgmStep++;
    };

    this.bgmTimer = window.setInterval(tick, 190);
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const sound = new SoundManager();
