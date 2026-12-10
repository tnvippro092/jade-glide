/** Pentatonic crystal-bell scale from C5 to E6 (Hz). */
export const PENTATONIC_FREQS = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
] as const;

type AudioContextCtor = typeof AudioContext;

function resolveAudioContextCtor(): AudioContextCtor | null {
  if (typeof globalThis === 'undefined') {
    return null;
  }
  const win = globalThis as typeof globalThis & {
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Procedural Web Audio API pentatonic FM bell and guzheng synthesizer.
 * Safely degrades to a no-op in headless/Node environments without AudioContext.
 */
export class AudioEngine {
  private enabled: boolean;
  private ctx: AudioContext | null = null;

  constructor(enabled = true) {
    this.enabled = enabled;
  }

  /** Enable or mute procedural audio playback. */
  setEnabled(on: boolean): void {
    this.enabled = on;
  }

  /** Return whether audio output is enabled. */
  isEnabled(): boolean {
    return this.enabled;
  }

  /** Play an ascending pentatonic crystal-bell/guzheng note mapped from the combo count. */
  playClear(combo = 1): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const index = Math.min(
      PENTATONIC_FREQS.length - 1,
      Math.max(0, Math.floor(combo) - 1),
    );
    const freq = PENTATONIC_FREQS[index];
    this.triggerFmBell(ctx, freq, ctx.currentTime, 0.34, 0.14);
  }

  /** Play a muted porcelain/wood thud when a tapped tile is blocked. */
  playBlocked(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Play a crisp crystalline clink when tapping or chipping a frozen tile. */
  playFrozenClink(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.triggerFmBell(ctx, 1567.98, now, 0.14, 0.08, 2.75);
  }

  /** Play a sparkling harmonic shatter when ice shells or stone seals break. */
  playShatter(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const partials = [1046.5, 1318.51, 1760.0];
    partials.forEach((freq, idx) => {
      this.triggerFmBell(ctx, freq, now + idx * 0.025, 0.22, 0.08, 3.1);
    });
  }

  /** Play a triumphant ascending pentatonic arpeggio for Realm Breakthroughs. */
  playBreakthrough(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const arpeggio = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    arpeggio.forEach((freq, idx) => {
      this.triggerFmBell(ctx, freq, now + idx * 0.085, 0.55, 0.13, 2.0);
    });
  }

  /** Play an uplifting pentatonic cadence on stage completion. */
  playWin(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const cadence = [523.25, 587.33, 659.25, 783.99, 1046.5];
    cadence.forEach((freq, idx) => {
      this.triggerFmBell(ctx, freq, now + idx * 0.07, 0.36, 0.11, 2.0);
    });
  }

  /** Play a warm golden chime when claiming a Milestone Chest. */
  playChestOpen(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [783.99, 880.0, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      this.triggerFmBell(ctx, freq, now + idx * 0.065, 0.4, 0.11, 2.5);
    });
  }

  private getReadyContext(): AudioContext | null {
    if (!this.enabled) {
      return null;
    }
    if (!this.ctx) {
      const Ctor = resolveAudioContextCtor();
      if (!Ctor) {
        return null;
      }
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private triggerFmBell(
    ctx: AudioContext,
    carrierFreq: number,
    startTime: number,
    durationSec: number,
    peakGain: number,
    modRatio = 2.0,
  ): void {
    const carrier = ctx.createOscillator();
    const modulator = ctx.createOscillator();
    const modGain = ctx.createGain();
    const env = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(carrierFreq, startTime);

    modulator.type = 'sine';
    modulator.frequency.setValueAtTime(carrierFreq * modRatio, startTime);

    modGain.gain.setValueAtTime(carrierFreq * 0.45, startTime);
    modGain.gain.exponentialRampToValueAtTime(1, startTime + durationSec * 0.7);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    modulator.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(ctx.destination);

    modulator.start(startTime);
    carrier.start(startTime);
    modulator.stop(startTime + durationSec + 0.02);
    carrier.stop(startTime + durationSec + 0.02);
  }
}
