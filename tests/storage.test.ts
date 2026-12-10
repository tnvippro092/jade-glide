import { describe, it, expect } from 'vitest';
import { createInitialProgress } from '../src/game/cultivation';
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
});
