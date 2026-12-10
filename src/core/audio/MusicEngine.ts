export type MusicMode = 'home' | 'stage' | 'boss';

export type TensionTier = 0 | 1 | 2 | 3;

export type MusicThemeDef = {
  id: string;
  name: string;
  bpm: number;
  rootHz: number;
  scaleSemitones: readonly number[];
  melody: readonly (number | null)[];
  bass: readonly (number | null)[];
  pipa: readonly (number | null)[];
};

export interface MusicEngineState {
  enabled: boolean;
  mode: MusicMode;
  levelId: number;
  themeId: string;
  tensionTier: TensionTier;
  effectiveBpm: number;
}

/** Chinese Wusheng (pentatonic) modes in semitone intervals. */
const SCALE_GONG = [0, 2, 4, 7, 9] as const;
const SCALE_SHANG = [0, 2, 5, 7, 10] as const;
const SCALE_JUE = [0, 3, 5, 8, 10] as const;
const SCALE_ZHI = [0, 2, 5, 7, 9] as const;
const SCALE_YU = [0, 3, 5, 7, 10] as const;

/** Serene sunlit celadon sanctuary home theme (guzheng + airy flute, 84 BPM). */
export const HOME_MUSIC_THEME: MusicThemeDef = {
  id: 'home-celadon-sanctuary',
  name: 'Sunlit Celadon Sanctuary',
  bpm: 84,
  rootHz: 261.63, // C4
  scaleSemitones: SCALE_GONG,
  melody: [0, null, 2, null, 4, null, 5, 4, 2, null, 3, null, 2, 1, 0, null],
  bass: [-5, null, null, null, -2, null, null, null, -3, null, null, null, -5, null, null, null],
  pipa: [null, 2, null, 4, null, 5, null, 2, null, 3, null, 4, null, 2, null, 0],
};

/** Dramatic D-minor Xianxia war theme (128 BPM, driving Taiko & rapid Pipa). */
export const BOSS_MUSIC_THEME: MusicThemeDef = {
  id: 'boss-thunder-war',
  name: 'Tribulation Thunder War',
  bpm: 128,
  rootHz: 293.66, // D4
  scaleSemitones: SCALE_YU,
  melody: [0, 0, 3, 2, 4, 3, 2, 0, 5, 5, 4, 3, 4, 3, 2, 1],
  bass: [-5, null, -5, -5, -2, null, -3, -2, -5, null, -5, -4, -3, null, -2, -3],
  pipa: [0, 2, 3, 5, 4, 3, 2, 0, 5, 7, 5, 4, 3, 5, 4, 2],
};

/**
 * Eight distinct, catchy Xianxia pentatonic stage themes spanning Gong, Shang,
 * Jue, Zhi, and Yu modes across different keys and BPMs (94..118).
 */
export const STAGE_MUSIC_THEMES: readonly MusicThemeDef[] = [
  {
    id: 'stage-jade-courtyard',
    name: 'Jade Courtyard Breeze',
    bpm: 96,
    rootHz: 261.63, // C4 Gong
    scaleSemitones: SCALE_GONG,
    melody: [0, null, 2, 3, 4, null, 5, 4, 3, null, 2, 1, 2, null, 0, null],
    bass: [-5, null, null, null, -3, null, null, null, -2, null, null, null, -5, null, -2, null],
    pipa: [0, 2, 4, 5, 4, 2, 3, 4, 3, 2, 0, 2, 1, 2, 4, 2],
  },
  {
    id: 'stage-lotus-pavilion',
    name: 'Moonlit Lotus Pavilion',
    bpm: 102,
    rootHz: 293.66, // D4 Zhi
    scaleSemitones: SCALE_ZHI,
    melody: [0, 2, 3, null, 5, 4, 3, 2, 3, null, 4, 5, 6, 5, 3, null],
    bass: [-5, null, -2, null, -3, null, -5, null, -4, null, -2, null, -5, null, null, null],
    pipa: [2, 3, 5, 3, 2, 0, 2, 3, 4, 5, 7, 5, 4, 3, 2, 0],
  },
  {
    id: 'stage-bamboo-mist',
    name: 'Emerald Bamboo Mist',
    bpm: 94,
    rootHz: 329.63, // E4 Yu
    scaleSemitones: SCALE_YU,
    melody: [5, null, 4, 3, 2, null, 3, 5, 4, 3, 2, 0, 1, null, 0, null],
    bass: [-5, null, null, -2, -3, null, null, -5, -4, null, null, -2, -5, null, null, null],
    pipa: [0, 3, 2, 5, 4, 3, 2, 4, 3, 2, 0, 3, 1, 2, 3, 0],
  },
  {
    id: 'stage-golden-crane',
    name: 'Golden Crane Ascent',
    bpm: 112,
    rootHz: 392.0, // G4 Gong
    scaleSemitones: SCALE_GONG,
    melody: [0, 1, 2, 4, 5, null, 4, 2, 3, 4, 5, 6, 5, null, 4, 2],
    bass: [-5, null, -5, null, -2, null, -2, null, -3, null, -4, null, -5, null, -2, null],
    pipa: [0, 2, 4, 2, 5, 4, 2, 0, 3, 5, 4, 2, 5, 6, 5, 4],
  },
  {
    id: 'stage-cloud-peak',
    name: 'Cloud Peak Sword Dance',
    bpm: 116,
    rootHz: 220.0, // A3 Shang
    scaleSemitones: SCALE_SHANG,
    melody: [5, 5, 6, 5, 4, null, 2, 4, 5, 7, 6, 5, 4, 2, 3, null],
    bass: [0, null, 0, -2, -1, null, 0, null, 2, null, 0, -2, -1, null, 0, null],
    pipa: [2, 5, 4, 5, 6, 5, 4, 2, 5, 7, 5, 4, 2, 4, 5, 2],
  },
  {
    id: 'stage-crimson-lantern',
    name: 'Crimson Lantern Festival',
    bpm: 118,
    rootHz: 349.23, // F4 Zhi
    scaleSemitones: SCALE_ZHI,
    melody: [2, 3, 5, 3, 2, 1, 0, 2, 3, 5, 6, 5, 4, 3, 2, null],
    bass: [-5, null, -2, null, -5, null, -3, null, -4, null, -2, null, -3, null, -5, null],
    pipa: [0, 2, 3, 5, 3, 2, 1, 2, 3, 5, 6, 5, 3, 2, 0, 2],
  },
  {
    id: 'stage-azure-cavern',
    name: 'Azure Spirit Cavern',
    bpm: 98,
    rootHz: 246.94, // B3 Jue
    scaleSemitones: SCALE_JUE,
    melody: [5, null, 3, 4, 5, 7, 5, null, 4, 3, 2, 3, 4, null, 2, 0],
    bass: [0, null, null, null, -2, null, 0, null, -1, null, null, -2, 0, null, null, null],
    pipa: [0, 2, 4, 5, 4, 2, 3, 5, 7, 5, 4, 2, 3, 2, 0, 2],
  },
  {
    id: 'stage-celestial-river',
    name: 'Celestial Starlight River',
    bpm: 108,
    rootHz: 311.13, // Eb4 Yu
    scaleSemitones: SCALE_YU,
    melody: [0, 2, 3, 5, 4, null, 5, 7, 6, 5, 3, 4, 2, null, 3, 0],
    bass: [-5, null, -3, null, -2, null, -5, null, -4, null, -2, null, -3, null, -5, null],
    pipa: [0, 2, 5, 3, 4, 5, 7, 5, 6, 5, 4, 2, 3, 5, 2, 0],
  },
];

const TEMPO_MULTIPLIERS: Record<TensionTier, number> = {
  0: 1.0,
  1: 1.06,
  2: 1.12,
  3: 1.18,
};

const MASTER_VOLUME = 0.16;
const SCHEDULER_INTERVAL_MS = 90;
const LOOKAHEAD_SEC = 0.22;

/** Resolve the music theme for a given mode and stage level ID. */
export function resolveMusicTheme(mode: MusicMode, levelId: number): MusicThemeDef {
  if (mode === 'home') {
    return HOME_MUSIC_THEME;
  }
  if (mode === 'boss') {
    return BOSS_MUSIC_THEME;
  }
  const normalizedLevel =
    Number.isFinite(levelId) && levelId >= 1 ? Math.floor(levelId) : 1;
  const idx = (normalizedLevel - 1) % STAGE_MUSIC_THEMES.length;
  return STAGE_MUSIC_THEMES[idx];
}

/**
 * Compute adaptive intensity tier (0..3) from live combo, fever state, and boss flag.
 * - 3 (climax): rapid guzheng tremolo + double-time Taiko + high flute octave + +18% BPM
 * - 2 (urgent): deep Taiko war-drum pulse + jade chimes + +12% BPM
 * - 1 (lively): Pipa counter-pluck + bamboo woodblock + +6% BPM
 * - 0 (serene): Guzheng pluck + airy Dizi flute + warm drone
 */
export function computeTensionTier(
  combo: number,
  feverActive: boolean,
  isBoss: boolean,
): TensionTier {
  if (feverActive || combo >= 7) {
    return 3;
  }
  if (combo >= 4 || (isBoss && combo >= 2)) {
    return 2;
  }
  if (combo >= 2 || isBoss) {
    return 1;
  }
  return 0;
}

/** Convert an integer scale degree (including negative/multi-octave) to frequency in Hz. */
export function degreeToHz(
  rootHz: number,
  scaleSemitones: readonly number[],
  degree: number,
): number {
  const len = Math.max(1, scaleSemitones.length);
  const octaveShift = Math.floor(degree / len);
  const idx = ((degree % len) + len) % len;
  const semitones = scaleSemitones[idx] + octaveShift * 12;
  return rootHz * Math.pow(2, semitones / 12);
}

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
 * Adaptive procedural Web Audio Xianxia Music Engine.
 * Synthesizes Guzheng, Dizi flute, Pipa, Taiko war drums, bamboo woodblock,
 * and jade bell chimes with seamless tension layering and tempo scaling.
 * Safely degrades to a no-op in headless/Node environments without AudioContext.
 */
export class MusicEngine {
  private enabled: boolean;
  private paused = false;
  private destroyed = false;

  private mode: MusicMode = 'home';
  private levelId = 1;
  private theme: MusicThemeDef = HOME_MUSIC_THEME;
  private combo = 0;
  private feverActive = false;
  private tensionTier: TensionTier = 0;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private stepIndex = 0;
  private nextNoteTime = 0;

  constructor(enabled = true) {
    this.enabled = enabled;
  }

  /** Enable or disable background music with smooth gain ramping. */
  setEnabled(on: boolean): void {
    if (this.destroyed) {
      this.enabled = false;
      return;
    }
    this.enabled = on;
    if (!on) {
      this.rampMasterGain(0, 0.12);
      this.stopScheduler();
      return;
    }

    if (!this.paused && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.rampMasterGain(MASTER_VOLUME, 0.16);
      this.startScheduler();
    }
  }

  /** Return whether music playback is currently enabled. */
  isEnabled(): boolean {
    return this.enabled;
  }

  /** Unlock / initialize AudioContext on first user gesture and start playback if enabled. */
  unlock(): void {
    if (this.destroyed) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (this.enabled && !this.paused) {
      this.rampMasterGain(MASTER_VOLUME, 0.18);
      this.startScheduler();
    }
  }

  /** Switch musical mode/stage cleanly without clicks or pops. */
  setContext(mode: MusicMode, levelId?: number): void {
    this.mode = mode;
    if (typeof levelId === 'number' && Number.isFinite(levelId)) {
      this.levelId = Math.max(1, Math.floor(levelId));
    }

    const nextTheme = resolveMusicTheme(this.mode, this.levelId);
    const themeChanged = nextTheme.id !== this.theme.id;
    this.theme = nextTheme;
    this.tensionTier = computeTensionTier(
      this.combo,
      this.feverActive,
      this.mode === 'boss',
    );

    if (themeChanged) {
      this.stepIndex = 0;
      if (this.ctx && this.masterGain && this.enabled && !this.paused) {
        const now = this.ctx.currentTime;
        const g = this.masterGain.gain;
        if (typeof g.cancelScheduledValues === 'function') {
          g.cancelScheduledValues(now);
        }
        g.setValueAtTime(Math.max(0.0001, g.value), now);
        g.linearRampToValueAtTime(0.005, now + 0.045);
        g.linearRampToValueAtTime(MASTER_VOLUME, now + 0.16);
        this.nextNoteTime = now + 0.06;
      }
    }
  }

  /** Update live combo and fever state to adapt orchestration and tempo smoothly. */
  setTension(combo: number, feverActive: boolean): void {
    this.combo = Math.max(0, Math.floor(Number.isFinite(combo) ? combo : 0));
    this.feverActive = Boolean(feverActive);
    this.tensionTier = computeTensionTier(
      this.combo,
      this.feverActive,
      this.mode === 'boss',
    );
  }

  /** Pause or resume playback (e.g., on document visibilitychange). */
  setPaused(paused: boolean): void {
    if (this.destroyed) {
      return;
    }
    this.paused = paused;
    if (paused) {
      this.rampMasterGain(0, 0.09);
      this.stopScheduler();
      return;
    }

    if (this.enabled && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.rampMasterGain(MASTER_VOLUME, 0.14);
      this.startScheduler();
    }
  }

  /** Return a snapshot of the current music engine state. */
  getState(): MusicEngineState {
    return {
      enabled: this.enabled,
      mode: this.mode,
      levelId: this.levelId,
      themeId: this.theme.id,
      tensionTier: this.tensionTier,
      effectiveBpm: this.computeEffectiveBpm(),
    };
  }

  /** Stop all timers, disconnect nodes, and close the AudioContext cleanly. */
  destroy(): void {
    this.destroyed = true;
    this.stopScheduler();

    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Ignore disconnect errors on already-closed contexts.
      }
      this.masterGain = null;
    }

    if (this.ctx) {
      const ctxToClose = this.ctx;
      this.ctx = null;
      if (typeof ctxToClose.close === 'function') {
        try {
          void ctxToClose.close().catch(() => {});
        } catch {
          // Ignore synchronous close errors in mock contexts.
        }
      }
    }
  }

  private computeEffectiveBpm(): number {
    const mult = TEMPO_MULTIPLIERS[this.tensionTier];
    return Number((this.theme.bpm * mult).toFixed(2));
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      return this.ctx;
    }
    const Ctor = resolveAudioContextCtor();
    if (!Ctor) {
      return null;
    }
    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      const now = ctx.currentTime;
      master.gain.setValueAtTime(this.enabled && !this.paused ? MASTER_VOLUME : 0, now);
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.masterGain = master;
      return ctx;
    } catch {
      return null;
    }
  }

  private rampMasterGain(targetValue: number, durationSec: number): void {
    if (!this.ctx || !this.masterGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const gainParam = this.masterGain.gain;
    if (typeof gainParam.cancelScheduledValues === 'function') {
      gainParam.cancelScheduledValues(now);
    }
    gainParam.setValueAtTime(gainParam.value, now);
    gainParam.linearRampToValueAtTime(targetValue, now + durationSec);
  }

  private startScheduler(): void {
    if (this.schedulerTimer !== null || !this.ctx || this.destroyed) {
      return;
    }
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.scheduleLoop();
    this.schedulerTimer = setInterval(() => {
      this.scheduleLoop();
    }, SCHEDULER_INTERVAL_MS);
  }

  private stopScheduler(): void {
    if (this.schedulerTimer !== null) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private scheduleLoop(): void {
    if (!this.ctx || !this.masterGain || !this.enabled || this.paused || this.destroyed) {
      return;
    }
    const now = this.ctx.currentTime;
    // Prevent note burst after background tab throttling.
    if (this.nextNoteTime < now - 0.25) {
      this.nextNoteTime = now + 0.04;
    }

    while (this.nextNoteTime < now + LOOKAHEAD_SEC) {
      const stepDuration = 60 / this.computeEffectiveBpm() / 2; // 8th-note grid
      this.scheduleStep(this.ctx, this.masterGain, this.stepIndex, this.nextNoteTime, stepDuration);
      this.nextNoteTime += stepDuration;
      this.stepIndex = (this.stepIndex + 1) % 16;
    }
  }

  private scheduleStep(
    ctx: AudioContext,
    dest: AudioNode,
    step: number,
    time: number,
    stepDur: number,
  ): void {
    const theme = this.theme;
    const tier = this.tensionTier;
    const isBoss = this.mode === 'boss';
    const isHome = this.mode === 'home';

    const melDeg = theme.melody[step % theme.melody.length];
    const bassDeg = theme.bass[step % theme.bass.length];
    const pipaDeg = theme.pipa[step % theme.pipa.length];

    // Base layer (Tier 0+): Warm drone bass
    if (bassDeg !== null) {
      const bassHz = degreeToHz(theme.rootHz, theme.scaleSemitones, bassDeg);
      this.playDroneBass(ctx, dest, bassHz, time, stepDur * 2.6, isBoss ? 0.28 : 0.22);
    }

    // Base layer (Tier 0+): Guzheng plucked melody + airy Dizi flute phrases
    if (melDeg !== null) {
      const melHz = degreeToHz(theme.rootHz, theme.scaleSemitones, melDeg);
      this.playGuzheng(ctx, dest, melHz, time, stepDur * 2.1, isHome ? 0.26 : 0.3);

      // Tier 3 Climax: rapid guzheng tremolo re-plucks on 16th-note offbeats
      if (tier >= 3) {
        this.playGuzheng(ctx, dest, melHz, time + stepDur * 0.5, stepDur * 1.1, 0.21);
      }

      // Airy Dizi bamboo flute carries sustained phrase accents
      if (step % 4 === 0 || (tier >= 2 && step % 4 === 2)) {
        const fluteHz = tier >= 3 ? melHz * 2 : melHz;
        this.playDiziFlute(ctx, dest, fluteHz, time, stepDur * 1.85, isHome ? 0.16 : 0.14);
      }
    }

    // Tier 1+ (Lively) or gentle Home harp accents: Pipa counter-pluck + bamboo woodblock
    if (pipaDeg !== null && (tier >= 1 || isBoss)) {
      const pipaHz = degreeToHz(theme.rootHz, theme.scaleSemitones, pipaDeg);
      this.playPipa(ctx, dest, pipaHz, time, stepDur * 0.72, isBoss ? 0.2 : 0.16);
      if (isBoss && tier >= 2) {
        this.playPipa(
          ctx,
          dest,
          degreeToHz(theme.rootHz, theme.scaleSemitones, pipaDeg + 2),
          time + stepDur * 0.5,
          stepDur * 0.55,
          0.13,
        );
      }
    }

    if (tier >= 1 && (step % 4 === 2 || (tier >= 2 && step % 2 === 1))) {
      this.playWoodblock(ctx, dest, time, step % 4 === 2 ? 0.13 : 0.08);
    }

    // Tier 2+ (Urgent) & Boss mode: Deep Taiko war-drum pulse + jade bell chimes
    if (tier >= 2 || isBoss) {
      const isStrongBeat = step % 4 === 0;
      const isSyncopated = step === 6 || step === 14;
      if (isStrongBeat) {
        this.playTaiko(ctx, dest, time, isBoss ? 0.42 : 0.34, 138, 46);
      } else if (isSyncopated) {
        this.playTaiko(ctx, dest, time, 0.24, 152, 52);
      }

      // Tier 3 Climax: double-time Taiko driving pulse
      if (tier >= 3) {
        if (step % 2 === 0) {
          this.playTaiko(ctx, dest, time + stepDur * 0.5, 0.22, 148, 50);
        }
        if (step % 4 === 2) {
          this.playTaiko(ctx, dest, time, 0.28, 138, 46);
        }
      }

      // Jade bell chime highlights on phrase peaks
      if (step === 0 || step === 8 || (tier >= 3 && step === 12)) {
        const chimeDeg = melDeg !== null ? melDeg + 5 : 5;
        const chimeHz = degreeToHz(theme.rootHz, theme.scaleSemitones, chimeDeg);
        this.playJadeChime(ctx, dest, chimeHz, time, 0.48, 0.11);
      }
    } else if (isHome && step === 0 && melDeg !== null) {
      // Soft temple jade chime on bar 1 of Home sanctuary
      const chimeHz = degreeToHz(theme.rootHz, theme.scaleSemitones, melDeg + 5);
      this.playJadeChime(ctx, dest, chimeHz, time, 0.55, 0.065);
    }
  }

  /** Guzheng plucked string: warm triangle + harmonic overtone through resonant low-pass envelope. */
  private playGuzheng(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    duration: number,
    gainPeak: number,
  ): void {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const env = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.003, time);

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.setValueAtTime(0.24, time);
    harmonicGain.gain.exponentialRampToValueAtTime(0.02, time + duration * 0.7);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + 0.007);
    env.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.08, duration));

    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(2.8, time);
      filter.frequency.setValueAtTime(Math.min(7200, freq * 5.5), time);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(240, freq * 1.45),
        time + Math.max(0.08, duration * 0.85),
      );
      osc1.connect(filter);
      osc2.connect(harmonicGain);
      harmonicGain.connect(filter);
      filter.connect(env);
    } else {
      osc1.connect(env);
      osc2.connect(harmonicGain);
      harmonicGain.connect(env);
    }

    env.connect(dest);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.03);
    osc2.stop(time + duration + 0.03);
  }

  /** Dizi bamboo flute: pure sine with gentle LFO vibrato and soft attack/release envelope. */
  private playDiziFlute(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    duration: number,
    gainPeak: number,
  ): void {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.2, time);
    lfoGain.gain.setValueAtTime(freq * 0.0085, time);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const attack = Math.min(0.07, duration * 0.25);
    const releaseStart = Math.max(time + attack + 0.02, time + duration * 0.72);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + attack);
    env.gain.setValueAtTime(gainPeak * 0.88, releaseStart);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(env);
    env.connect(dest);

    lfo.start(time);
    osc.start(time);
    lfo.stop(time + duration + 0.03);
    osc.stop(time + duration + 0.03);
  }

  /** Pipa bright pluck: short snappy sawtooth-triangle blend through bandpass filter. */
  private playPipa(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    duration: number,
    gainPeak: number,
  ): void {
    const saw = ctx.createOscillator();
    const tri = ctx.createOscillator();
    const env = ctx.createGain();

    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(freq, time);

    tri.type = 'triangle';
    tri.frequency.setValueAtTime(freq * 2, time);

    const triGain = ctx.createGain();
    triGain.gain.setValueAtTime(0.35, time);

    const dur = Math.max(0.08, duration);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    if (typeof ctx.createBiquadFilter === 'function') {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(2.2, time);
      bp.frequency.setValueAtTime(Math.min(5400, freq * 2.4), time);
      saw.connect(bp);
      tri.connect(triGain);
      triGain.connect(bp);
      bp.connect(env);
    } else {
      saw.connect(env);
      tri.connect(triGain);
      triGain.connect(env);
    }

    env.connect(dest);
    saw.start(time);
    tri.start(time);
    saw.stop(time + dur + 0.02);
    tri.stop(time + dur + 0.02);
  }

  /** Taiko war drum: low sine pitch drop (138Hz -> 46Hz) with punchy attack envelope. */
  private playTaiko(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    gainPeak: number,
    startHz = 138,
    endHz = 46,
  ): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(endHz, time + 0.14);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.26);

    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.28);
  }

  /** Bamboo woodblock: crisp dry wooden percussive ping. */
  private playWoodblock(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    gainPeak: number,
  ): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, time);
    osc.frequency.exponentialRampToValueAtTime(640, time + 0.035);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.065);
  }

  /** Jade bell chime: sparkling metallic harmonic ping. */
  private playJadeChime(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    duration: number,
    gainPeak: number,
  ): void {
    const carrier = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    const env = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, time);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2.756, time);
    overtoneGain.gain.setValueAtTime(0.28, time);
    overtoneGain.gain.exponentialRampToValueAtTime(0.005, time + duration * 0.55);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    carrier.connect(env);
    overtone.connect(overtoneGain);
    overtoneGain.connect(env);
    env.connect(dest);

    carrier.start(time);
    overtone.start(time);
    carrier.stop(time + duration + 0.02);
    overtone.stop(time + duration + 0.02);
  }

  /** Warm low drone / bass grounding note. */
  private playDroneBass(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    duration: number,
    gainPeak: number,
  ): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    const dur = Math.max(0.18, duration);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + 0.045);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }
}
