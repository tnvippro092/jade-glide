import { describe, it, expect } from 'vitest';
import { createInitialProgress } from '../src/game/cultivation';
import { SUPPORTED_LOCALES } from '../src/game/types';
import {
  PROGRESS_STORAGE_KEY,
  loadProgress,
  saveProgress,
} from '../src/core/storage/StorageService';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string): string | null {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
  };
}

describe('StorageService (Review Focus #2)', () => {
  it('returns canonical defaults when storage is empty or missing', () => {
    const empty = createMemoryStorage();
    expect(loadProgress(empty)).toEqual(createInitialProgress());
  });

  it('gracefully recovers from corrupted JSON, primitives, arrays, and null', () => {
    const defaults = createInitialProgress();

    expect(loadProgress(createMemoryStorage({ [PROGRESS_STORAGE_KEY]: '{not valid json' }))).toEqual(
      defaults,
    );
    expect(loadProgress(createMemoryStorage({ [PROGRESS_STORAGE_KEY]: 'null' }))).toEqual(defaults);
    expect(loadProgress(createMemoryStorage({ [PROGRESS_STORAGE_KEY]: '[1,2,3]' }))).toEqual(
      defaults,
    );
    expect(loadProgress(createMemoryStorage({ [PROGRESS_STORAGE_KEY]: '"hello"' }))).toEqual(
      defaults,
    );
    expect(loadProgress(createMemoryStorage({ [PROGRESS_STORAGE_KEY]: '42' }))).toEqual(defaults);
  });

  it('recovers cleanly from partial saves and wrong field types without crashing', () => {
    const defaults = createInitialProgress();
    const partialAndDirty = {
      highestLevel: 9,
      spiritStones: 240,
      realmId: 99, // invalid -> fallback
      subTier: 'bad', // invalid -> fallback
      hintsRemaining: -4, // invalid -> fallback
      claimedChestLevels: [5, 'bad', -1, 10],
      unlockedThemes: ['invalid_theme'],
      equippedTheme: 'nope',
      locale: 'en',
      stats: {
        levelsCompleted: 8,
        fastestClearSec: 'fast', // invalid -> null
      },
    };

    const storage = createMemoryStorage({
      [PROGRESS_STORAGE_KEY]: JSON.stringify(partialAndDirty),
    });

    const loaded = loadProgress(storage);
    expect(loaded.highestLevel).toBe(9);
    expect(loaded.spiritStones).toBe(240);
    expect(loaded.realmId).toBe(defaults.realmId);
    expect(loaded.subTier).toBe(defaults.subTier);
    expect(loaded.hintsRemaining).toBe(defaults.hintsRemaining);
    expect(loaded.claimedChestLevels).toEqual([5, 10]);
    expect(loaded.unlockedThemes).toEqual(['jade']);
    expect(loaded.equippedTheme).toBe('jade');
    expect(loaded.unlockedTrails).toEqual(['azure_dragon']);
    expect(loaded.equippedTrail).toBe('azure_dragon');
    expect(loaded.locale).toBe('en');
    expect(loaded.stats.levelsCompleted).toBe(8);
    expect(loaded.stats.fastestClearSec).toBeNull();
    expect(loaded.stats.maxComboEver).toBe(0);
    expect(loaded.streakFreezes).toBe(defaults.streakFreezes);
  });

  it('round-trips valid PlayerProgress cleanly', () => {
    const storage = createMemoryStorage();
    const progress = {
      ...createInitialProgress('en'),
      highestLevel: 14,
      qi: 85,
      realmId: 2 as const,
      subTier: 1 as const,
      ascensionTier: 1,
      pendingBreakthrough: true,
      spiritStones: 420,
      hintsRemaining: 6,
      streakFreezes: 3,
      claimedChestLevels: [5, 10],
      dailyStreak: 4,
      lastDailyDate: '2026-12-10',
      completedDailyDates: ['2026-12-09', '2026-12-10'],
      unlockedThemes: ['jade', 'azure', 'gold'] as ('jade' | 'azure' | 'gold')[],
      equippedTheme: 'gold' as const,
      unlockedTrails: ['azure_dragon', 'golden_thunder'] as ('azure_dragon' | 'golden_thunder')[],
      equippedTrail: 'golden_thunder' as const,
      unlockedAchievements: ['combo_10', 'speed_12s'] as ('combo_10' | 'speed_12s')[],
      soundEnabled: false,
      hapticsEnabled: false,
    };

    saveProgress(progress, storage);
    expect(loadProgress(storage)).toEqual(progress);
  });

  it('does not throw when storage.getItem or storage.setItem throws (private mode / quota)', () => {
    const throwingStorage = {
      getItem(): string | null {
        throw new Error('SecurityError');
      },
      setItem(): void {
        throw new Error('QuotaExceededError');
      },
    };

    expect(loadProgress(throwingStorage)).toEqual(createInitialProgress());
    expect(() => saveProgress(createInitialProgress(), throwingStorage)).not.toThrow();
  });

  it('migrates legacy v1 saves missing weeklyLeague cleanly with zero data loss', () => {
    const legacyV1Save = {
      schemaVersion: 1,
      highestLevel: 27,
      qi: 65,
      realmId: 3,
      subTier: 2,
      ascensionTier: 0,
      pendingBreakthrough: true,
      spiritStones: 890,
      hintsRemaining: 5,
      streakFreezes: 2,
      claimedChestLevels: [5, 10, 15, 20, 25],
      dailyStreak: 6,
      lastDailyDate: '2026-12-09',
      completedDailyDates: ['2026-12-08', '2026-12-09'],
      unlockedThemes: ['jade', 'azure', 'gold', 'violet'],
      equippedTheme: 'violet',
      unlockedTrails: ['azure_dragon', 'crimson_lotus'],
      equippedTrail: 'crimson_lotus',
      unlockedAchievements: ['combo_10'],
      locale: 'en',
      soundEnabled: false,
      hapticsEnabled: true,
      stats: {
        levelsCompleted: 26,
        perfectClearsTotal: 19,
        perfectStreak: 3,
        bestPerfectStreak: 7,
        maxComboEver: 11,
        fastestClearSec: 8.4,
        frozenThawedTotal: 30,
        spinnersClearedTotal: 18,
        sealsShatteredTotal: 12,
        dailyCompletedTotal: 6,
      },
    };

    const storage = createMemoryStorage({
      [PROGRESS_STORAGE_KEY]: JSON.stringify(legacyV1Save),
    });

    const migrated = loadProgress(storage);
    expect(migrated.highestLevel).toBe(27);
    expect(migrated.realmId).toBe(3);
    expect(migrated.spiritStones).toBe(890);
    expect(migrated.equippedTheme).toBe('violet');
    expect(migrated.equippedTrail).toBe('crimson_lotus');
    expect(migrated.stats.levelsCompleted).toBe(26);
    expect(migrated.weeklyLeague).toBeDefined();
    expect(migrated.weeklyLeague?.tierId).toBe(0);
    expect(migrated.weeklyLeague?.weeklyScore).toBe(0);
    expect(migrated.weeklyLeague?.pendingPromotionReward).toBeNull();
    // New power-up, star mastery, alchemy, and leaderboard identity fields hydrate safely with defaults
    expect(migrated.hammersRemaining).toBe(1);
    expect(migrated.shufflesRemaining).toBe(1);
    expect(migrated.starsTotal).toBe(0);
    expect(migrated.starChestProgress).toBe(0);
    expect(migrated.starChestsClaimed).toBe(0);
    expect(migrated.levelStars).toEqual({});
    expect(migrated.lastSpinDate).toBeNull();
    expect(migrated.spinsUsedToday).toBe(0);
    expect(migrated.playerName).toBeNull();
    expect(migrated.hasChangedName).toBe(false);
  });

  it('persists all 12 SUPPORTED_LOCALES and sanitizes star mastery & alchemy fields', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const storage = createMemoryStorage();
      const progress = {
        ...createInitialProgress(locale),
        hammersRemaining: 5,
        shufflesRemaining: 4,
        starsTotal: 33,
        starChestProgress: 3,
        starChestsClaimed: 2,
        levelStars: { 1: 3, 2: 2, 3: 1 },
        lastSpinDate: '2026-12-10',
        spinsUsedToday: 2,
      };
      saveProgress(progress, storage);
      expect(loadProgress(storage)).toEqual(progress);
    }

    // Invalid locale & dirty levelStars entries sanitize safely
    const dirtyStorage = createMemoryStorage({
      [PROGRESS_STORAGE_KEY]: JSON.stringify({
        locale: 'klingon',
        hammersRemaining: -3,
        shufflesRemaining: 'two',
        spinsUsedToday: 9,
        levelStars: { '1': 3, '2': 5, '-1': 2, foo: 1, '4': 2 },
      }),
    });
    const loaded = loadProgress(dirtyStorage);
    expect(loaded.locale).toBe('vi');
    expect(loaded.hammersRemaining).toBe(1);
    expect(loaded.shufflesRemaining).toBe(1);
    expect(loaded.spinsUsedToday).toBe(0);
    expect(loaded.levelStars).toEqual({ 1: 3, 4: 2 });
  });

  it('persists 12 realms (0..11), 4 sub-tiers (0..3), and Passive Spirit Relics (0..5) with legacy migration', () => {
    const storage = createMemoryStorage();
    const highRealm = {
      ...createInitialProgress('vi'),
      realmId: 11 as const,
      subTier: 3 as const,
      relics: { gourd: 5, compass: 3, bell: 4 },
    };
    saveProgress(highRealm, storage);
    expect(loadProgress(storage)).toEqual(highRealm);

    // Out-of-range realmId (12), subTier (4), and dirty relics sanitize cleanly
    const dirtyStorage = createMemoryStorage({
      [PROGRESS_STORAGE_KEY]: JSON.stringify({
        realmId: 12,
        subTier: 4,
        relics: { gourd: 9, compass: -1, bell: 'max' },
      }),
    });
    const sanitized = loadProgress(dirtyStorage);
    expect(sanitized.realmId).toBe(0);
    expect(sanitized.subTier).toBe(0);
    expect(sanitized.relics).toEqual({ gourd: 0, compass: 0, bell: 0 });

    // Legacy save missing relics migrates to { gourd: 0, compass: 0, bell: 0 }
    const legacyNoRelics = createMemoryStorage({
      [PROGRESS_STORAGE_KEY]: JSON.stringify({
        realmId: 9,
        subTier: 3,
      }),
    });
    const migrated = loadProgress(legacyNoRelics);
    expect(migrated.realmId).toBe(9);
    expect(migrated.subTier).toBe(3);
    expect(migrated.relics).toEqual({ gourd: 0, compass: 0, bell: 0 });
  });

  it('migrates legacy saves missing musicEnabled to true and persists musicEnabled cleanly', () => {
    const legacyNoMusic = createMemoryStorage({
      [PROGRESS_STORAGE_KEY]: JSON.stringify({
        highestLevel: 12,
        soundEnabled: false,
      }),
    });
    const migrated = loadProgress(legacyNoMusic);
    expect(migrated.highestLevel).toBe(12);
    expect(migrated.soundEnabled).toBe(false);
    expect(migrated.musicEnabled).toBe(true);

    // Wrong-typed musicEnabled falls back to true
    const dirtyMusic = createMemoryStorage({
      [PROGRESS_STORAGE_KEY]: JSON.stringify({
        musicEnabled: 'muted',
      }),
    });
    expect(loadProgress(dirtyMusic).musicEnabled).toBe(true);

    // Round-trip musicEnabled: false cleanly
    const storage = createMemoryStorage();
    const muted = {
      ...createInitialProgress('vi'),
      musicEnabled: false,
    };
    saveProgress(muted, storage);
    expect(loadProgress(storage).musicEnabled).toBe(false);
  });

  it('persists playerName & hasChangedName, sanitizes dirty names, and migrates legacy saves cleanly', () => {
    const storage = createMemoryStorage();
    const named = {
      ...createInitialProgress('vi'),
      playerName: 'Lâm Phong',
      hasChangedName: true,
    };
    saveProgress(named, storage);
    const loaded = loadProgress(storage);
    expect(loaded.playerName).toBe('Lâm Phong');
    expect(loaded.hasChangedName).toBe(true);

    // Dirty/HTML/invalid names sanitize safely on load
    const dirtyHtml = createMemoryStorage({
      [PROGRESS_STORAGE_KEY]: JSON.stringify({
        playerName: '  <Hàn>   Lập  ',
        hasChangedName: true,
      }),
    });
    expect(loadProgress(dirtyHtml).playerName).toBe('Hàn Lập');
    expect(loadProgress(dirtyHtml).hasChangedName).toBe(true);

    const invalidName = createMemoryStorage({
      [PROGRESS_STORAGE_KEY]: JSON.stringify({
        playerName: '<<<>>>',
        hasChangedName: 'yes',
      }),
    });
    expect(loadProgress(invalidName).playerName).toBeNull();
    expect(loadProgress(invalidName).hasChangedName).toBe(false);
  });
});
