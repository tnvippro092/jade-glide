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

  /** Play a crisp metallic sword-clash resonant chime + swift blade whoosh. */
  playSwordClash(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.triggerWhoosh(ctx, now, 0.11, 900, 2600, 0.065);
    this.triggerFmBell(ctx, 1318.51, now + 0.015, 0.28, 0.11, 2.73);
    this.triggerFmBell(ctx, 1975.53, now + 0.025, 0.22, 0.075, 2.41);
  }

  /** Play a crackling bright electric arpeggio zip for Chain Lightning strikes. */
  playLightningZap(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.triggerWhoosh(ctx, now, 0.08, 1800, 4200, 0.06);
    const notes = [1046.5, 1396.91, 1760.0, 2349.32];
    notes.forEach((freq, idx) => {
      this.triggerFmBell(ctx, freq, now + idx * 0.028, 0.11, 0.075, 3.4);
    });
  }

  /** Play an ethereal rising harmonic shimmer when a tile warps through Twin Portals. */
  playPortalWarp(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const pairs: ReadonlyArray<readonly [number, number]> = [
      [523.25, 1046.5],
      [659.25, 1318.51],
      [783.99, 1567.98],
    ];
    for (const [startFreq, endFreq] of pairs) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.24);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.055, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }

  /** Play a heroic triumphant pentatonic chord cascade on Boss / Spirit Guardian defeat. */
  playBossDefeat(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.triggerFmBell(ctx, 261.63, now, 0.65, 0.11, 1.5);
    this.triggerFmBell(ctx, 392.0, now + 0.03, 0.62, 0.1, 2.0);
    const cascade = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    cascade.forEach((freq, idx) => {
      this.triggerFmBell(ctx, freq, now + 0.06 + idx * 0.065, 0.56, 0.11, 2.0);
    });
  }

  /**
   * Play line-clear spectacle audio:
   * - 'koi': shimmering ascending pentatonic water-harp glissando (6 cascading notes + soft water shimmer whoosh)
   * - 'sword': crisp triple-blade metallic harmonic sweep (3 rapid rising sword-clash chimes + brisk air whoosh)
   * - 'both': layered Koi harp glissando + heroic Flying Sword chord
   */
  playLineClearSpectacle(kind: 'koi' | 'sword' | 'both'): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (kind === 'koi' || kind === 'both') {
      // Soft water shimmer whoosh + 6 sparkling ascending pentatonic water-harp notes
      this.triggerWhoosh(ctx, now, 0.34, 420, 1900, 0.065);
      const koiGlissando = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      koiGlissando.forEach((freq, idx) => {
        this.triggerFmBell(ctx, freq, now + idx * 0.042, 0.44, 0.095, 2.0);
      });
    }

    if (kind === 'sword' || kind === 'both') {
      const swordStart = kind === 'both' ? now + 0.045 : now;
      // Brisk air whoosh + 3 rapid rising metallic sword-clash harmonic chimes
      this.triggerWhoosh(ctx, swordStart, 0.18, 1100, 3600, 0.075);
      const tripleBlades = [1046.5, 1318.51, 1760.0];
      tripleBlades.forEach((freq, idx) => {
        const hitTime = swordStart + 0.015 + idx * 0.048;
        this.triggerFmBell(ctx, freq, hitTime, 0.28, 0.1, 2.73);
        this.triggerFmBell(ctx, freq * 1.5, hitTime + 0.01, 0.2, 0.055, 2.41);
      });
    }

    if (kind === 'both') {
      // Heroic Flying Sword chord crowning the layered Koi + Sword spectacle
      const chordTime = now + 0.14;
      const heroicChord = [523.25, 783.99, 1046.5, 1567.98];
      heroicChord.forEach((freq, idx) => {
        this.triggerFmBell(ctx, freq, chordTime + idx * 0.018, 0.56, 0.085, 2.0);
      });
    }
  }

  private triggerWhoosh(
    ctx: AudioContext,
    startTime: number,
    durationSec: number,
    freqStart: number,
    freqEnd: number,
    peakGain: number,
  ): void {
    if (
      typeof ctx.createBuffer === 'function' &&
      typeof ctx.createBufferSource === 'function' &&
      typeof ctx.createBiquadFilter === 'function'
    ) {
      const sampleRate = ctx.sampleRate || 22050;
      const sampleCount = Math.max(128, Math.floor(sampleRate * durationSec));
      const buffer = ctx.createBuffer(1, sampleCount, sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 0x4a7b2c1d;
      for (let i = 0; i < sampleCount; i += 1) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        data[i] = (seed / 0x100000000) * 2 - 1;
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(2.8, startTime);
      filter.frequency.setValueAtTime(freqStart, startTime);
      filter.frequency.exponentialRampToValueAtTime(freqEnd, startTime + durationSec);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(peakGain, startTime + durationSec * 0.25);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

      src.connect(filter);
      filter.connect(env);
      env.connect(ctx.destination);
      src.start(startTime);
      src.stop(startTime + durationSec + 0.02);
      return;
    }

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, startTime + durationSec);
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain * 0.5, startTime + durationSec * 0.25);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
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
