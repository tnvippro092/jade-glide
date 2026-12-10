import { ACHIEVEMENTS, MAX_RELIC_LEVEL, REALMS, TRAILS } from '../../game/catalog';
import { createInitialProgress, sanitizePlayerName } from '../../game/cultivation';
import { BRACKET_SIZE } from '../../game/leaderboard';
import {
  MAX_REALM_ID,
  MAX_SUB_TIER,
  SUPPORTED_LOCALES,
  type AchievementId,
  type LeagueTierId,
  type Locale,
  type PlayerProgress,
  type PlayerStats,
  type RealmId,
  type RelicLevels,
  type SubTier,
  type ThemeId,
  type TrailId,
  type WeeklyLeagueProgress,
} from '../../game/types';

/** LocalStorage key for persisted player cultivation progress. */
export const PROGRESS_STORAGE_KEY = 'linh_tien_dot_pha_progress_v1';

/** Minimal Storage reader interface for testable persistence. */
export type StorageReader = Pick<Storage, 'getItem'>;

/** Minimal Storage writer interface for testable persistence. */
export type StorageWriter = Pick<Storage, 'setItem'>;

const VALID_THEME_IDS = new Set<ThemeId>(REALMS.map((r) => r.themeId));
const VALID_TRAIL_IDS = new Set<TrailId>(TRAILS.map((t) => t.id));
const VALID_ACHIEVEMENT_IDS = new Set<AchievementId>(ACHIEVEMENTS.map((a) => a.id));
const VALID_LOCALES = new Set<Locale>(SUPPORTED_LOCALES);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readInt(value: unknown, fallback: number, min: number, max = Number.MAX_SAFE_INTEGER): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
    ? value
    : fallback;
}

function readNonNegNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function readBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function readLocale(value: unknown, fallback: Locale): Locale {
  return typeof value === 'string' && VALID_LOCALES.has(value as Locale)
    ? (value as Locale)
    : fallback;
}

function sanitizeLevelStars(raw: unknown): Record<number, number> {
  const result: Record<number, number> = {};
  if (!isPlainObject(raw)) {
    return result;
  }
  for (const [key, value] of Object.entries(raw)) {
    const levelId = Number(key);
    if (
      Number.isInteger(levelId) &&
      levelId > 0 &&
      typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= 3
    ) {
      result[levelId] = value;
    }
  }
  return result;
}

function readFilteredArray<T>(
  value: unknown,
  predicate: (item: unknown) => item is T,
  fallback: T[],
): T[] {
  if (!Array.isArray(value)) {
    return [...fallback];
  }
  const seen = new Set<T>();
  for (const item of value) {
    if (predicate(item)) {
      seen.add(item);
    }
  }
  return Array.from(seen);
}

function sanitizeRelics(rawRelics: unknown, defaults: RelicLevels): RelicLevels {
  if (!isPlainObject(rawRelics)) {
    return { ...defaults };
  }
  return {
    gourd: readInt(rawRelics.gourd, defaults.gourd, 0, MAX_RELIC_LEVEL),
    compass: readInt(rawRelics.compass, defaults.compass, 0, MAX_RELIC_LEVEL),
    bell: readInt(rawRelics.bell, defaults.bell, 0, MAX_RELIC_LEVEL),
  };
}

function sanitizeStats(rawStats: unknown, defaults: PlayerStats): PlayerStats {
  if (!isPlainObject(rawStats)) {
    return { ...defaults };
  }
  const fastest = rawStats.fastestClearSec;
  const fastestClearSec =
    fastest === null
      ? null
      : typeof fastest === 'number' && Number.isFinite(fastest) && fastest >= 0
        ? fastest
        : defaults.fastestClearSec;

  return {
    levelsCompleted: readInt(rawStats.levelsCompleted, defaults.levelsCompleted, 0),
    perfectClearsTotal: readInt(rawStats.perfectClearsTotal, defaults.perfectClearsTotal, 0),
    perfectStreak: readInt(rawStats.perfectStreak, defaults.perfectStreak, 0),
    bestPerfectStreak: readInt(rawStats.bestPerfectStreak, defaults.bestPerfectStreak, 0),
    maxComboEver: readInt(rawStats.maxComboEver, defaults.maxComboEver, 0),
    fastestClearSec,
    frozenThawedTotal: readInt(rawStats.frozenThawedTotal, defaults.frozenThawedTotal, 0),
    spinnersClearedTotal: readInt(rawStats.spinnersClearedTotal, defaults.spinnersClearedTotal, 0),
    sealsShatteredTotal: readInt(rawStats.sealsShatteredTotal, defaults.sealsShatteredTotal, 0),
    dailyCompletedTotal: readInt(rawStats.dailyCompletedTotal, defaults.dailyCompletedTotal, 0),
  };
}

function sanitizeWeeklyLeague(
  rawWeekly: unknown,
  defaults: WeeklyLeagueProgress,
): WeeklyLeagueProgress {
  if (!isPlainObject(rawWeekly)) {
    return {
      ...defaults,
      pendingPromotionReward: defaults.pendingPromotionReward
        ? { ...defaults.pendingPromotionReward }
        : null,
    };
  }

  const weekId =
    typeof rawWeekly.weekId === 'string' && /^\d{4}-W\d{2}$/.test(rawWeekly.weekId)
      ? rawWeekly.weekId
      : defaults.weekId;
  const tierId = readInt(rawWeekly.tierId, defaults.tierId, 0, 4) as LeagueTierId;
  const weeklyScore = readInt(rawWeekly.weeklyScore, defaults.weeklyScore, 0);
  const bestRankThisWeek = readInt(
    rawWeekly.bestRankThisWeek,
    defaults.bestRankThisWeek,
    1,
    BRACKET_SIZE,
  );

  let pendingPromotionReward: WeeklyLeagueProgress['pendingPromotionReward'] = null;
  if (isPlainObject(rawWeekly.pendingPromotionReward)) {
    const rawReward = rawWeekly.pendingPromotionReward;
    const fromTier = readInt(rawReward.fromTier, -1, 0, 4);
    const toTier = readInt(rawReward.toTier, -1, 0, 4);
    const rank = readInt(rawReward.rank, -1, 1, BRACKET_SIZE);
    const spiritStones = readInt(rawReward.spiritStones, -1, 0);
    const hints = readInt(rawReward.hints, -1, 0);
    if (fromTier >= 0 && toTier >= 0 && rank >= 1 && spiritStones >= 0 && hints >= 0) {
      pendingPromotionReward = {
        fromTier: fromTier as LeagueTierId,
        toTier: toTier as LeagueTierId,
        rank,
        spiritStones,
        hints,
      };
    }
  }

  return {
    weekId,
    tierId,
    weeklyScore,
    bestRankThisWeek,
    pendingPromotionReward,
  };
}

function getSafeBrowserStorage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch {
    // Accessing localStorage in restricted contexts may throw SecurityError.
  }
  return null;
}

/**
 * Load persisted PlayerProgress, gracefully recovering from missing, corrupted,
 * wrong-typed, or partial JSON payloads by merging validated fields over defaults.
 */
export function loadProgress(storage?: StorageReader): PlayerProgress {
  const defaults = createInitialProgress();
  const reader = storage ?? getSafeBrowserStorage();
  if (!reader) {
    return defaults;
  }

  let raw: string | null = null;
  try {
    raw = reader.getItem(PROGRESS_STORAGE_KEY);
  } catch {
    return defaults;
  }

  if (!raw) {
    return defaults;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return defaults;
  }

  if (!isPlainObject(parsed)) {
    return defaults;
  }

  const unlockedThemes = readFilteredArray(
    parsed.unlockedThemes,
    (x): x is ThemeId => typeof x === 'string' && VALID_THEME_IDS.has(x as ThemeId),
    defaults.unlockedThemes,
  );
  if (!unlockedThemes.includes('jade')) {
    unlockedThemes.unshift('jade');
  }

  const equippedTheme =
    typeof parsed.equippedTheme === 'string' &&
    VALID_THEME_IDS.has(parsed.equippedTheme as ThemeId) &&
    unlockedThemes.includes(parsed.equippedTheme as ThemeId)
      ? (parsed.equippedTheme as ThemeId)
      : defaults.equippedTheme;

  const unlockedTrails = readFilteredArray(
    parsed.unlockedTrails,
    (x): x is TrailId => typeof x === 'string' && VALID_TRAIL_IDS.has(x as TrailId),
    defaults.unlockedTrails,
  );
  if (!unlockedTrails.includes('azure_dragon')) {
    unlockedTrails.unshift('azure_dragon');
  }

  const equippedTrail =
    typeof parsed.equippedTrail === 'string' &&
    VALID_TRAIL_IDS.has(parsed.equippedTrail as TrailId) &&
    unlockedTrails.includes(parsed.equippedTrail as TrailId)
      ? (parsed.equippedTrail as TrailId)
      : defaults.equippedTrail;

  const lastDailyDate =
    typeof parsed.lastDailyDate === 'string' || parsed.lastDailyDate === null
      ? parsed.lastDailyDate
      : defaults.lastDailyDate;

  const lastSpinDate =
    typeof parsed.lastSpinDate === 'string' || parsed.lastSpinDate === null
      ? parsed.lastSpinDate
      : defaults.lastSpinDate;

  const playerName =
    typeof parsed.playerName === 'string'
      ? sanitizePlayerName(parsed.playerName)
      : defaults.playerName;
  const hasChangedName = readBool(parsed.hasChangedName, defaults.hasChangedName);

  return {
    schemaVersion: readInt(parsed.schemaVersion, defaults.schemaVersion, 1),
    highestLevel: readInt(parsed.highestLevel, defaults.highestLevel, 1),
    qi: readNonNegNumber(parsed.qi, defaults.qi),
    realmId: readInt(parsed.realmId, defaults.realmId, 0, MAX_REALM_ID) as RealmId,
    subTier: readInt(parsed.subTier, defaults.subTier, 0, MAX_SUB_TIER) as SubTier,
    ascensionTier: readInt(parsed.ascensionTier, defaults.ascensionTier, 0),
    pendingBreakthrough: readBool(parsed.pendingBreakthrough, defaults.pendingBreakthrough),
    spiritStones: readNonNegNumber(parsed.spiritStones, defaults.spiritStones),
    hintsRemaining: readInt(parsed.hintsRemaining, defaults.hintsRemaining, 0),
    hammersRemaining: readInt(parsed.hammersRemaining, defaults.hammersRemaining, 0),
    shufflesRemaining: readInt(parsed.shufflesRemaining, defaults.shufflesRemaining, 0),
    streakFreezes: readInt(parsed.streakFreezes, defaults.streakFreezes, 0),
    starsTotal: readInt(parsed.starsTotal, defaults.starsTotal, 0),
    starChestProgress: readInt(parsed.starChestProgress, defaults.starChestProgress, 0),
    starChestsClaimed: readInt(parsed.starChestsClaimed, defaults.starChestsClaimed, 0),
    levelStars: sanitizeLevelStars(parsed.levelStars),
    lastSpinDate,
    spinsUsedToday: readInt(parsed.spinsUsedToday, defaults.spinsUsedToday, 0, 2),
    claimedChestLevels: readFilteredArray(
      parsed.claimedChestLevels,
      (x): x is number => typeof x === 'number' && Number.isInteger(x) && x > 0 && x % 5 === 0,
      defaults.claimedChestLevels,
    ),
    dailyStreak: readInt(parsed.dailyStreak, defaults.dailyStreak, 0),
    lastDailyDate,
    completedDailyDates: readFilteredArray(
      parsed.completedDailyDates,
      (x): x is string => typeof x === 'string' && x.length > 0,
      defaults.completedDailyDates,
    ),
    unlockedThemes,
    equippedTheme,
    unlockedTrails,
    equippedTrail,
    unlockedAchievements: readFilteredArray(
      parsed.unlockedAchievements,
      (x): x is AchievementId =>
        typeof x === 'string' && VALID_ACHIEVEMENT_IDS.has(x as AchievementId),
      defaults.unlockedAchievements,
    ),
    relics: sanitizeRelics(parsed.relics, defaults.relics),
    playerName,
    hasChangedName,
    locale: readLocale(parsed.locale, defaults.locale),
    soundEnabled: readBool(parsed.soundEnabled, defaults.soundEnabled),
    musicEnabled: readBool(parsed.musicEnabled, defaults.musicEnabled),
    hapticsEnabled: readBool(parsed.hapticsEnabled, defaults.hapticsEnabled),
    stats: sanitizeStats(parsed.stats, defaults.stats),
    weeklyLeague: sanitizeWeeklyLeague(parsed.weeklyLeague, defaults.weeklyLeague!),
  };
}

/**
 * Persist PlayerProgress to localStorage safely, ignoring quota or private-mode errors.
 */
export function saveProgress(progress: PlayerProgress, storage?: StorageWriter): void {
  const writer = storage ?? getSafeBrowserStorage();
  if (!writer) {
    return;
  }
  try {
    writer.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore QuotaExceededError or SecurityError in private browsing.
  }
}
