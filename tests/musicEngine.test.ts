import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../src/core/audio/AudioEngine';
import {
  BOSS_MUSIC_THEME,
  HOME_MUSIC_THEME,
  MusicEngine,
  STAGE_MUSIC_THEMES,
  computeTensionTier,
  degreeToHz,
  resolveMusicTheme,
} from '../src/core/audio/MusicEngine';

interface MockAudioParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  cancelScheduledValues: ReturnType<typeof vi.fn>;
}

function createMockAudioParam(initial = 0): MockAudioParam {
  const param: MockAudioParam = {
    value: initial,
    setValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    linearRampToValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    exponentialRampToValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    cancelScheduledValues: vi.fn(),
  };
  return param;
}

function createMockAudioContextClass(options?: {
  includeFilter?: boolean;
  includeCompressor?: boolean;
}) {
  const includeFilter = options?.includeFilter ?? true;
  const includeCompressor = options?.includeCompressor ?? true;

  type MockOscillator = {
    type: OscillatorType;
    frequency: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  };

  type MockGain = {
    gain: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  };

  type MockFilter = {
    type: BiquadFilterType;
    Q: MockAudioParam;
    frequency: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  };

  type MockCompressor = {
    threshold: MockAudioParam;
    knee: MockAudioParam;
    ratio: MockAudioParam;
    attack: MockAudioParam;
    release: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  };

  const instances: Array<{
    state: AudioContextState;
    currentTime: number;
    sampleRate: number;
    destination: object;
    oscillatorCount: number;
    filterCount: number;
    compressorCount: number;
    bufferSourceCount: number;
    oscillators: MockOscillator[];
    masterGains: MockGain[];
    filters: MockFilter[];
    compressors: MockCompressor[];
    resume: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
  }> = [];

  class MockAudioContext {
    state: AudioContextState = 'running';
    currentTime = 0;
    sampleRate = 22050;
    destination = { isDestination: true };
    oscillatorCount = 0;
    filterCount = 0;
    compressorCount = 0;
    bufferSourceCount = 0;
    oscillators: MockOscillator[] = [];
    masterGains: MockGain[] = [];
    filters: MockFilter[] = [];
    compressors: MockCompressor[] = [];
    resume = vi.fn(async () => {
      this.state = 'running';
    });
    close = vi.fn(async () => {
      this.state = 'closed';
    });

    constructor() {
      if (includeFilter) {
        (this as Record<string, unknown>).createBiquadFilter = () => {
          this.filterCount += 1;
          const node: MockFilter = {
            type: 'lowpass',
            Q: createMockAudioParam(1),
            frequency: createMockAudioParam(1000),
            connect: vi.fn(),
            disconnect: vi.fn(),
          };
          this.filters.push(node);
          return node;
        };
      }
      if (includeCompressor) {
        (this as Record<string, unknown>).createDynamicsCompressor = () => {
          this.compressorCount += 1;
          const node: MockCompressor = {
            threshold: createMockAudioParam(-24),
            knee: createMockAudioParam(30),
            ratio: createMockAudioParam(12),
            attack: createMockAudioParam(0.003),
            release: createMockAudioParam(0.25),
            connect: vi.fn(),
            disconnect: vi.fn(),
          };
          this.compressors.push(node);
          return node;
        };
      }
      instances.push(this);
    }

    createGain() {
      const node: MockGain = {
        gain: createMockAudioParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      this.masterGains.push(node);
      return node;
    }

    createOscillator() {
      this.oscillatorCount += 1;
      const osc: MockOscillator = {
        type: 'sine',
        frequency: createMockAudioParam(440),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      };
      this.oscillators.push(osc);
      return osc;
    }

    createBuffer(_channels: number, length: number, sampleRate: number) {
      const data = new Float32Array(length);
      return {
        length,
        sampleRate,
        getChannelData: () => data,
      };
    }

    createBufferSource() {
      this.bufferSourceCount += 1;
      return {
        buffer: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null as (() => void) | null,
      };
    }
  }

  return { MockAudioContext, instances };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Music themes & resolution', () => {
  it('defines 8 distinct Xianxia pentatonic stage themes with valid BPMs and 16-step patterns', () => {
    expect(STAGE_MUSIC_THEMES).toHaveLength(8);

    const ids = new Set(STAGE_MUSIC_THEMES.map((t) => t.id));
    const names = new Set(STAGE_MUSIC_THEMES.map((t) => t.name));
    const roots = new Set(STAGE_MUSIC_THEMES.map((t) => t.rootHz));
    const scales = new Set(STAGE_MUSIC_THEMES.map((t) => t.scaleSemitones.join(',')));

    expect(ids.size).toBe(8);
    expect(names.size).toBe(8);
    expect(roots.size).toBe(8);
    expect(scales.size).toBeGreaterThanOrEqual(5);

    for (const theme of STAGE_MUSIC_THEMES) {
      expect(theme.bpm).toBeGreaterThanOrEqual(94);
      expect(theme.bpm).toBeLessThanOrEqual(118);
      expect(theme.rootHz).toBeGreaterThan(150);
      expect(theme.scaleSemitones).toHaveLength(5);
      expect(theme.melody).toHaveLength(16);
      expect(theme.bass).toHaveLength(16);
      expect(theme.pipa).toHaveLength(16);
      expect(theme.melody.some((n) => n !== null)).toBe(true);
      expect(theme.bass.some((n) => n !== null)).toBe(true);
      expect(theme.pipa.some((n) => n !== null)).toBe(true);
    }
  });

  it('defines distinct Home (84 BPM) and Boss (128 BPM) themes with 16-step patterns', () => {
    expect(HOME_MUSIC_THEME.bpm).toBe(84);
    expect(BOSS_MUSIC_THEME.bpm).toBe(128);
    expect(HOME_MUSIC_THEME.id).not.toBe(BOSS_MUSIC_THEME.id);

    for (const theme of [HOME_MUSIC_THEME, BOSS_MUSIC_THEME]) {
      expect(theme.scaleSemitones).toHaveLength(5);
      expect(theme.melody).toHaveLength(16);
      expect(theme.bass).toHaveLength(16);
      expect(theme.pipa).toHaveLength(16);
      expect(STAGE_MUSIC_THEMES.every((s) => s.id !== theme.id)).toBe(true);
    }
  });

  it('cycles all 8 stage themes across stages 1..8 and resolves home and boss themes', () => {
    const resolvedIds = Array.from({ length: 8 }, (_, i) =>
      resolveMusicTheme('stage', i + 1).id,
    );
    expect(new Set(resolvedIds).size).toBe(8);
    expect(resolvedIds).toEqual(STAGE_MUSIC_THEMES.map((t) => t.id));

    // Wraps cleanly after stage 8
    expect(resolveMusicTheme('stage', 9).id).toBe(STAGE_MUSIC_THEMES[0].id);
    expect(resolveMusicTheme('stage', 16).id).toBe(STAGE_MUSIC_THEMES[7].id);

    // Home and Boss modes
    expect(resolveMusicTheme('home', 4)).toBe(HOME_MUSIC_THEME);
    expect(resolveMusicTheme('boss', 3)).toBe(BOSS_MUSIC_THEME);
  });

  it('converts positive, zero, and negative scale degrees accurately', () => {
    const scale = [0, 2, 4, 7, 9];
    expect(degreeToHz(261.63, scale, 0)).toBeCloseTo(261.63, 2);
    expect(degreeToHz(261.63, scale, 5)).toBeCloseTo(523.26, 1);
    expect(degreeToHz(261.63, scale, -5)).toBeCloseTo(130.815, 2);
  });
});

describe('computeTensionTier', () => {
  it('escalates 0 -> 1 -> 2 -> 3 across combo 0, 2, 4, 7 and feverActive', () => {
    expect(computeTensionTier(0, false, false)).toBe(0);
    expect(computeTensionTier(1, false, false)).toBe(0);
    expect(computeTensionTier(2, false, false)).toBe(1);
    expect(computeTensionTier(3, false, false)).toBe(1);
    expect(computeTensionTier(4, false, false)).toBe(2);
    expect(computeTensionTier(6, false, false)).toBe(2);
    expect(computeTensionTier(7, false, false)).toBe(3);
    expect(computeTensionTier(12, false, false)).toBe(3);
    expect(computeTensionTier(0, true, false)).toBe(3);
  });

  it('starts higher during boss fights and escalates with combo or fever', () => {
    expect(computeTensionTier(0, false, true)).toBe(1);
    expect(computeTensionTier(1, false, true)).toBe(1);
    expect(computeTensionTier(2, false, true)).toBe(2);
    expect(computeTensionTier(4, false, true)).toBe(2);
    expect(computeTensionTier(7, false, true)).toBe(3);
    expect(computeTensionTier(0, true, true)).toBe(3);
  });
});

describe('MusicEngine', () => {
  it('handles headless Node environment safely without AudioContext and tracks state accurately', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);

    const engine = new MusicEngine(true);
    expect(engine.isEnabled()).toBe(true);
    expect(engine.getState()).toEqual({
      enabled: true,
      mode: 'home',
      levelId: 1,
      themeId: HOME_MUSIC_THEME.id,
      tensionTier: 0,
      effectiveBpm: HOME_MUSIC_THEME.bpm,
    });

    expect(() => engine.unlock()).not.toThrow();

    // Switch to stage 3
    engine.setContext('stage', 3);
    const stage3 = resolveMusicTheme('stage', 3);
    expect(engine.getState().mode).toBe('stage');
    expect(engine.getState().levelId).toBe(3);
    expect(engine.getState().themeId).toBe(stage3.id);
    expect(engine.getState().tensionTier).toBe(0);
    const bpmTier0 = engine.getState().effectiveBpm;
    expect(bpmTier0).toBe(stage3.bpm);

    // Escalate tension and verify effectiveBpm rises monotonically (+6%, +12%, +18%)
    engine.setTension(2, false);
    expect(engine.getState().tensionTier).toBe(1);
    const bpmTier1 = engine.getState().effectiveBpm;
    expect(bpmTier1).toBeGreaterThan(bpmTier0);
    expect(bpmTier1).toBeCloseTo(stage3.bpm * 1.06, 2);

    engine.setTension(4, false);
    expect(engine.getState().tensionTier).toBe(2);
    const bpmTier2 = engine.getState().effectiveBpm;
    expect(bpmTier2).toBeGreaterThan(bpmTier1);
    expect(bpmTier2).toBeCloseTo(stage3.bpm * 1.12, 2);

    engine.setTension(0, true);
    expect(engine.getState().tensionTier).toBe(3);
    const bpmTier3 = engine.getState().effectiveBpm;
    expect(bpmTier3).toBeGreaterThan(bpmTier2);
    expect(bpmTier3).toBeCloseTo(stage3.bpm * 1.18, 2);

    // Switch to boss mode with combo 0 -> tension tier 1 & boss theme
    engine.setTension(0, false);
    engine.setContext('boss', 5);
    expect(engine.getState().mode).toBe('boss');
    expect(engine.getState().themeId).toBe(BOSS_MUSIC_THEME.id);
    expect(engine.getState().tensionTier).toBe(1);
    expect(engine.getState().effectiveBpm).toBeCloseTo(BOSS_MUSIC_THEME.bpm * 1.06, 2);

    // Toggle enabled false / true
    engine.setEnabled(false);
    expect(engine.isEnabled()).toBe(false);
    expect(engine.getState().enabled).toBe(false);

    engine.setEnabled(true);
    expect(engine.isEnabled()).toBe(true);
    expect(engine.getState().enabled).toBe(true);

    // Pause / resume and destroy safely
    expect(() => engine.setPaused(true)).not.toThrow();
    expect(() => engine.setPaused(false)).not.toThrow();
    expect(() => engine.destroy()).not.toThrow();
  });

  it('schedules Xianxia instruments with Web Audio, ramps gain on disable/pause, and cleans up on destroy', () => {
    vi.useFakeTimers();
    const { MockAudioContext, instances } = createMockAudioContextClass();
    vi.stubGlobal('AudioContext', MockAudioContext);

    const engine = new MusicEngine(true);
    engine.setContext('stage', 1);
    engine.unlock();

    expect(instances).toHaveLength(1);
    const ctx = instances[0];
    const masterGain = ctx.masterGains[0];
    expect(masterGain).toBeDefined();

    // Advance time so scheduler fires multiple steps across tension tiers
    const initialOscCount = ctx.oscillatorCount;
    expect(initialOscCount).toBeGreaterThan(0);

    engine.setTension(7, true);
    ctx.currentTime += 0.6;
    vi.advanceTimersByTime(300);
    const climaxOscCount = ctx.oscillatorCount;
    expect(climaxOscCount).toBeGreaterThan(initialOscCount);

    // Disabling ramps master gain to 0 and halts further note scheduling
    engine.setEnabled(false);
    expect(masterGain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(
      0,
      expect.any(Number),
    );
    const countAfterDisable = ctx.oscillatorCount;
    ctx.currentTime += 1.0;
    vi.advanceTimersByTime(500);
    expect(ctx.oscillatorCount).toBe(countAfterDisable);

    // Re-enabling ramps gain back up and resumes scheduling
    engine.setEnabled(true);
    ctx.currentTime += 0.6;
    vi.advanceTimersByTime(300);
    expect(ctx.oscillatorCount).toBeGreaterThan(countAfterDisable);

    // Background pause halts scheduling cleanly
    engine.setPaused(true);
    const countAfterPause = ctx.oscillatorCount;
    ctx.currentTime += 0.8;
    vi.advanceTimersByTime(400);
    expect(ctx.oscillatorCount).toBe(countAfterPause);

    engine.setPaused(false);
    ctx.currentTime += 0.5;
    vi.advanceTimersByTime(200);
    expect(ctx.oscillatorCount).toBeGreaterThan(countAfterPause);

    // Destroy clears timer, disconnects master gain, and closes AudioContext
    const countBeforeDestroy = ctx.oscillatorCount;
    engine.destroy();
    expect(masterGain.disconnect).toHaveBeenCalledTimes(1);
    expect(ctx.close).toHaveBeenCalledTimes(1);

    ctx.currentTime += 1.0;
    vi.advanceTimersByTime(500);
    expect(ctx.oscillatorCount).toBe(countBeforeDestroy);
  });

  it('resyncs nextNoteTime on backlog stalls instead of firing a stacked burst of notes', () => {
    vi.useFakeTimers();
    const { MockAudioContext, instances } = createMockAudioContextClass();
    vi.stubGlobal('AudioContext', MockAudioContext);

    const engine = new MusicEngine(true);
    engine.setContext('boss', 5);
    engine.setTension(7, true); // Fastest Boss Tier 3 (~151 BPM)
    engine.unlock();

    const ctx = instances[0];
    const oscBeforeStall = ctx.oscillators.length;

    // Simulate a 6-second Android frame stall / background resume without triggering setPaused
    ctx.currentTime += 6.0;
    vi.advanceTimersByTime(90);

    const newOscs = ctx.oscillators.slice(oscBeforeStall);
    expect(newOscs.length).toBeGreaterThan(0);

    // Every newly scheduled oscillator must be resynced at or ahead of ctx.currentTime (no past burst)
    const startTimes = newOscs.map((osc) => osc.start.mock.calls[0]?.[0] as number);
    for (const startTime of startTimes) {
      expect(startTime).toBeGreaterThanOrEqual(ctx.currentTime);
    }

    // At most 2 steps can be scheduled in a single tick (each step has <= 14 oscillators even at Boss Tier 3)
    const distinctStepStarts = new Set(startTimes.map((t) => Number(t.toFixed(2))));
    expect(distinctStepStarts.size).toBeLessThanOrEqual(4); // max 2 steps (plus 16th offbeats)
    expect(newOscs.length).toBeLessThanOrEqual(28);

    engine.destroy();
  });

  it('never creates raw sawtooth or square oscillators and ramps voice envelopes cleanly to zero before stop', () => {
    vi.useFakeTimers();
    const { MockAudioContext, instances } = createMockAudioContextClass();
    vi.stubGlobal('AudioContext', MockAudioContext);

    const engine = new MusicEngine(true);
    engine.setContext('boss', 5);
    engine.setTension(7, true); // Exercises Guzheng, Dizi, Pipa, Taiko, Woodblock, JadeChime, DroneBass
    engine.unlock();

    const ctx = instances[0];
    // Step through an entire 16-step bar cleanly
    for (let i = 0; i < 20; i += 1) {
      ctx.currentTime += 0.18;
      vi.advanceTimersByTime(90);
    }

    expect(ctx.oscillators.length).toBeGreaterThan(40);
    for (const osc of ctx.oscillators) {
      expect(osc.type).not.toBe('sawtooth');
      expect(osc.type).not.toBe('square');
      expect(['sine', 'triangle']).toContain(osc.type);

      // Verify clean node cleanup hook exists and runs safely
      if (osc.onended) {
        osc.onended();
        expect(osc.disconnect).toHaveBeenCalled();
      }
    }

    // Verify voice envelope gains ramp cleanly to 0 before osc.stop
    const voiceGainsWithZeroRamp = ctx.masterGains
      .slice(1)
      .filter((g) =>
        g.gain.linearRampToValueAtTime.mock.calls.some((call) => call[0] === 0),
      );
    expect(voiceGainsWithZeroRamp.length).toBeGreaterThan(10);

    engine.destroy();
  });

  it('wires master lowpass + DynamicsCompressor chain when supported and falls back cleanly on minimal mocks', () => {
    vi.useFakeTimers();

    // Full AudioContext with filter + compressor
    const fullMock = createMockAudioContextClass({
      includeFilter: true,
      includeCompressor: true,
    });
    vi.stubGlobal('AudioContext', fullMock.MockAudioContext);

    const fullEngine = new MusicEngine(true);
    fullEngine.unlock();

    const fullCtx = fullMock.instances[0];
    const masterGain = fullCtx.masterGains[0];
    const masterFilter = fullCtx.filters[0];
    const masterCompressor = fullCtx.compressors[0];

    expect(masterFilter).toBeDefined();
    expect(masterCompressor).toBeDefined();
    expect(masterFilter.type).toBe('lowpass');
    expect(masterFilter.frequency.setValueAtTime).toHaveBeenCalledWith(5200, expect.any(Number));
    expect(masterFilter.Q.setValueAtTime).toHaveBeenCalledWith(0.7, expect.any(Number));
    expect(masterCompressor.threshold.setValueAtTime).toHaveBeenCalledWith(-16, expect.any(Number));
    expect(masterCompressor.knee.setValueAtTime).toHaveBeenCalledWith(18, expect.any(Number));
    expect(masterCompressor.ratio.setValueAtTime).toHaveBeenCalledWith(8, expect.any(Number));
    expect(masterCompressor.attack.setValueAtTime).toHaveBeenCalledWith(0.004, expect.any(Number));
    expect(masterCompressor.release.setValueAtTime).toHaveBeenCalledWith(0.14, expect.any(Number));

    // Chain: masterGain -> masterFilter -> masterCompressor -> destination
    expect(masterGain.connect).toHaveBeenCalledWith(masterFilter);
    expect(masterFilter.connect).toHaveBeenCalledWith(masterCompressor);
    expect(masterCompressor.connect).toHaveBeenCalledWith(fullCtx.destination);

    fullEngine.destroy();
    expect(masterGain.disconnect).toHaveBeenCalled();
    expect(masterFilter.disconnect).toHaveBeenCalled();
    expect(masterCompressor.disconnect).toHaveBeenCalled();

    // Minimal AudioContext without filter or compressor
    const minimalMock = createMockAudioContextClass({
      includeFilter: false,
      includeCompressor: false,
    });
    vi.stubGlobal('AudioContext', minimalMock.MockAudioContext);

    const minimalEngine = new MusicEngine(true);
    expect(() => minimalEngine.unlock()).not.toThrow();
    const minCtx = minimalMock.instances[0];
    expect(minCtx.filters).toHaveLength(0);
    expect(minCtx.compressors).toHaveLength(0);
    expect(minCtx.masterGains[0].connect).toHaveBeenCalledWith(minCtx.destination);
    expect(minCtx.oscillatorCount).toBeGreaterThan(0);

    minimalEngine.destroy();
  });
});

describe('AudioEngine.playLineClearSpectacle', () => {
  it('safely no-ops in headless Node without AudioContext', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);

    const audio = new AudioEngine(true);
    expect(() => audio.playLineClearSpectacle('koi')).not.toThrow();
    expect(() => audio.playLineClearSpectacle('sword')).not.toThrow();
    expect(() => audio.playLineClearSpectacle('both')).not.toThrow();
  });

  it('synthesizes koi glissando, sword sweep, and layered both spectacle when AudioContext exists', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass();
    vi.stubGlobal('AudioContext', MockAudioContext);

    const audio = new AudioEngine(true);

    audio.playLineClearSpectacle('koi');
    const ctx = instances[0];
    const koiOsc = ctx.oscillatorCount;
    const koiWhoosh = ctx.bufferSourceCount;
    expect(koiOsc).toBe(12); // 6 FM bell notes * 2 oscillators
    expect(koiWhoosh).toBe(1);

    // Master SFX bus wired: masterGain -> 6500 Hz lowpass -> DynamicsCompressor -> destination
    expect(ctx.filters[0].type).toBe('lowpass');
    expect(ctx.filters[0].frequency.setValueAtTime).toHaveBeenCalledWith(6500, expect.any(Number));
    expect(ctx.compressors[0]).toBeDefined();
    expect(ctx.masterGains[0].connect).toHaveBeenCalledWith(ctx.filters[0]);
    expect(ctx.filters[0].connect).toHaveBeenCalledWith(ctx.compressors[0]);
    expect(ctx.compressors[0].connect).toHaveBeenCalledWith(ctx.destination);

    audio.playLineClearSpectacle('sword');
    const swordOsc = ctx.oscillatorCount - koiOsc;
    const swordWhoosh = ctx.bufferSourceCount - koiWhoosh;
    expect(swordOsc).toBe(12); // 3 triple blades * (primary + harmonic) * 2 oscillators
    expect(swordWhoosh).toBe(1);

    const beforeBothOsc = ctx.oscillatorCount;
    const beforeBothWhoosh = ctx.bufferSourceCount;
    audio.playLineClearSpectacle('both');
    const bothOsc = ctx.oscillatorCount - beforeBothOsc;
    const bothWhoosh = ctx.bufferSourceCount - beforeBothWhoosh;
    expect(bothOsc).toBeGreaterThan(koiOsc);
    expect(bothOsc).toBeGreaterThan(swordOsc);
    expect(bothWhoosh).toBe(2);
  });

  it('gracefully skips master filter/compressor on minimal AudioContext mocks', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({
      includeFilter: false,
      includeCompressor: false,
    });
    vi.stubGlobal('AudioContext', MockAudioContext);

    const audio = new AudioEngine(true);
    expect(() => audio.playClear(5)).not.toThrow();
    expect(() => audio.playBlocked()).not.toThrow();
    expect(() => audio.playPortalWarp()).not.toThrow();
    expect(() => audio.playLineClearSpectacle('both')).not.toThrow();

    const ctx = instances[0];
    expect(ctx.filters).toHaveLength(0);
    expect(ctx.compressors).toHaveLength(0);
    expect(ctx.masterGains[0].connect).toHaveBeenCalledWith(ctx.destination);
  });
});
