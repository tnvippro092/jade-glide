import {
  ACHIEVEMENTS,
  REALMS,
  STREAK_FREEZE_COST,
  getRealmById,
  getTrailById,
} from './catalog';
import { createInitialWeeklyLeague } from './leaderboard';
import type {
  AchievementId,
  Locale,
  PlayerProgress,
  PlayerStats,
  RealmId,
  SubTier,
  TrailId,
} from './types';

const MS_PER_DAY = 86_400_000;

/** Input parameters for computing level completion rewards. */
export interface LevelRewardInput {
  tilesCleared: number;
  maxCombo: number;
  heartsLeft: number;
  isDaily: boolean;
  isBreakthrough: boolean;
}

/** Computed Qi and Spirit Stone rewards for a cleared level. */
export interface LevelReward {
  qi: number;
  spiritStones: number;
  isPerfect: boolean;
}

/** Full input payload for applying a completed level to player progression. */
export interface LevelCompletionInput {
  levelId: number;
  tilesCleared: number;
  maxCombo: number;
  heartsLeft: number;
  durationSec: number;
  frozenThawed?: number;
  spinnersCleared?: number;
  sealsShattered?: number;
  isDaily?: boolean;
  dailyDate?: string;
  isBreakthrough?: boolean;
}

/** Outcome returned by applyLevelCompletion. */
export interface LevelCompletionResult {
  nextProgress: PlayerProgress;
  reward: LevelReward;
  subTierAdvanced: boolean;
  breakthroughArmed: boolean;
  breakthroughCompleted: boolean;
  unlockedAchievements: AchievementId[];
  streakFreezeUsed: boolean;
}

/** Outcome returned by applyDoubleQiBonus. */
export interface DoubleQiResult {
  nextProgress: PlayerProgress;
  subTierAdvanced: boolean;
  breakthroughArmed: boolean;
}

/** Outcome returned by purchaseTrail and purchaseStreakFreeze. */
export interface PurchaseResult {
  ok: boolean;
  nextProgress: PlayerProgress;
}

/** Outcome returned by claimMilestoneChest. */
export interface MilestoneChestResult {
  ok: boolean;
  nextProgress: PlayerProgress;
  spiritStonesAwarded: number;
  hintsAwarded: number;
}

/** Create a fresh initial PlayerProgress snapshot for a new player. */
export function createInitialProgress(locale: Locale = 'vi', now?: Date): PlayerProgress {
  return {
    schemaVersion: 1,
    highestLevel: 1,
    qi: 0,
    realmId: 0,
    subTier: 0,
    ascensionTier: 0,
    pendingBreakthrough: false,
    spiritStones: 0,
    hintsRemaining: 3,
    streakFreezes: 1,
    claimedChestLevels: [],
    dailyStreak: 0,
    lastDailyDate: null,
    completedDailyDates: [],
    unlockedThemes: ['jade'],
    equippedTheme: 'jade',
    unlockedTrails: ['azure_dragon'],
    equippedTrail: 'azure_dragon',
    unlockedAchievements: [],
    locale,
    soundEnabled: true,
    hapticsEnabled: true,
    stats: {
      levelsCompleted: 0,
      perfectClearsTotal: 0,
      perfectStreak: 0,
      bestPerfectStreak: 0,
      maxComboEver: 0,
      fastestClearSec: null,
      frozenThawedTotal: 0,
      spinnersClearedTotal: 0,
      sealsShatteredTotal: 0,
      dailyCompletedTotal: 0,
    },
    weeklyLeague: createInitialWeeklyLeague(now),
  };
}

/**
 * Calculate Qi and Spirit Stone rewards for a completed level.
 * Perfect Clear (3+ hearts) applies +50% Qi; Combo x8+ applies 1.5x Qi.
 */
export function calculateLevelReward(input: LevelRewardInput): LevelReward {
  const isPerfect = input.heartsLeft >= 3;
  const baseTileQi = Math.max(12, Math.max(0, input.tilesCleared) * 4);
  const modeBonusQi = (input.isDaily ? 40 : 0) + (input.isBreakthrough ? 48 : 0);
  const baseQi = baseTileQi + modeBonusQi;

  const perfectMult = isPerfect ? 1.5 : 1;
  const comboMult = input.maxCombo >= 8 ? 1.5 : 1;
  const qi = Math.round(baseQi * perfectMult * comboMult);

  const baseStones = 10 + Math.floor(Math.max(0, input.tilesCleared) / 4) * 2;
  const spiritStones =
    baseStones +
    (isPerfect ? 10 : 0) +
    (input.maxCombo >= 8 ? 5 : 0) +
    (input.isDaily ? 25 : 0) +
    (input.isBreakthrough ? 30 : 0);

  return { qi, spiritStones, isPerfect };
}

function cloneProgress(progress: PlayerProgress): PlayerProgress {
  return {
    ...progress,
    claimedChestLevels: [...progress.claimedChestLevels],
    completedDailyDates: [...progress.completedDailyDates],
    unlockedThemes: [...progress.unlockedThemes],
    unlockedTrails: [...progress.unlockedTrails],
    unlockedAchievements: [...progress.unlockedAchievements],
    stats: { ...progress.stats },
    weeklyLeague: progress.weeklyLeague
      ? {
          ...progress.weeklyLeague,
          pendingPromotionReward: progress.weeklyLeague.pendingPromotionReward
            ? { ...progress.weeklyLeague.pendingPromotionReward }
            : null,
        }
      : undefined,
  };
}

function advanceCultivationQi(
  next: PlayerProgress,
  addedQi: number,
): { subTierAdvanced: boolean; breakthroughArmed: boolean } {
  const safeQi = Math.max(0, addedQi);
  const realm = getRealmById(next.realmId);

  if (next.pendingBreakthrough) {
    next.qi = realm.qiPerSubTier;
    return { subTierAdvanced: false, breakthroughArmed: false };
  }

  let qi = next.qi + safeQi;
  let subTier = next.subTier;
  let subTierAdvanced = false;
  let breakthroughArmed = false;

  while (qi >= realm.qiPerSubTier) {
    if (subTier < 2) {
      qi -= realm.qiPerSubTier;
      subTier = (subTier + 1) as SubTier;
      next.hintsRemaining += 1;
      subTierAdvanced = true;
    } else {
      qi = realm.qiPerSubTier;
      next.pendingBreakthrough = true;
      breakthroughArmed = true;
      break;
    }
  }

  next.qi = qi;
  next.subTier = subTier;
  return { subTierAdvanced, breakthroughArmed };
}

function parseUtcDayMs(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return Date.UTC(year, month - 1, day);
}

function updateDailyStreak(next: PlayerProgress, dailyDate: string): boolean {
  if (next.completedDailyDates.includes(dailyDate)) {
    return false;
  }

  next.completedDailyDates.push(dailyDate);
  let streakFreezeUsed = false;

  if (!next.lastDailyDate) {
    next.dailyStreak = 1;
    next.lastDailyDate = dailyDate;
    return false;
  }

  const prevMs = parseUtcDayMs(next.lastDailyDate);
  const currMs = parseUtcDayMs(dailyDate);

  if (prevMs === null || currMs === null) {
    next.dailyStreak = Math.max(1, next.dailyStreak);
    next.lastDailyDate = dailyDate;
    return false;
  }

  const diffDays = Math.round((currMs - prevMs) / MS_PER_DAY);
  if (diffDays === 1) {
    next.dailyStreak += 1;
  } else if (diffDays === 2) {
    if (next.streakFreezes > 0) {
      next.streakFreezes -= 1;
      next.dailyStreak += 1;
      streakFreezeUsed = true;
    } else {
      next.dailyStreak = 1;
    }
  } else if (diffDays > 2) {
    next.dailyStreak = 1;
  }

  if (diffDays >= 1) {
    next.lastDailyDate = dailyDate;
  }

  return streakFreezeUsed;
}

const ACHIEVEMENT_CHECKS: Record<AchievementId, (p: PlayerProgress) => boolean> = {
  perfect_5_streak: (p) => p.stats.bestPerfectStreak >= 5,
  combo_10: (p) => p.stats.maxComboEver >= 10,
  speed_12s: (p) => p.stats.fastestClearSec !== null && p.stats.fastestClearSec <= 12,
  daily_3: (p) => p.dailyStreak >= 3,
  daily_7: (p) => p.dailyStreak >= 7,
  daily_14: (p) => p.dailyStreak >= 14,
  frost_master: (p) => p.stats.frozenThawedTotal >= 25,
  spinner_master: (p) => p.stats.spinnersClearedTotal >= 25,
  seal_breaker: (p) => p.stats.sealsShatteredTotal >= 15,
  realm_foundation: (p) => p.realmId >= 1 || p.ascensionTier > 0,
  realm_golden_core: (p) => p.realmId >= 2 || p.ascensionTier > 0,
  realm_ascension: (p) => p.realmId >= 7 || p.ascensionTier > 0,
};

function evaluateAchievements(next: PlayerProgress): AchievementId[] {
  const newlyUnlocked: AchievementId[] = [];
  for (const def of ACHIEVEMENTS) {
    if (next.unlockedAchievements.includes(def.id)) {
      continue;
    }
    if (ACHIEVEMENT_CHECKS[def.id](next)) {
      next.unlockedAchievements.push(def.id);
      next.spiritStones += def.spiritStoneReward;
      newlyUnlocked.push(def.id);
    }
  }
  return newlyUnlocked;
}

function updateStats(stats: PlayerStats, input: LevelCompletionInput, isPerfect: boolean): void {
  stats.levelsCompleted += 1;
  if (isPerfect) {
    stats.perfectClearsTotal += 1;
    stats.perfectStreak += 1;
    stats.bestPerfectStreak = Math.max(stats.bestPerfectStreak, stats.perfectStreak);
  } else {
    stats.perfectStreak = 0;
  }

  stats.maxComboEver = Math.max(stats.maxComboEver, input.maxCombo);
  const safeDuration = Math.max(0, input.durationSec);
  stats.fastestClearSec =
    stats.fastestClearSec === null ? safeDuration : Math.min(stats.fastestClearSec, safeDuration);
  stats.frozenThawedTotal += Math.max(0, input.frozenThawed ?? 0);
  stats.spinnersClearedTotal += Math.max(0, input.spinnersCleared ?? 0);
  stats.sealsShatteredTotal += Math.max(0, input.sealsShattered ?? 0);
  if (input.isDaily) {
    stats.dailyCompletedTotal += 1;
  }
}

/**
 * Purely apply a completed level to player progression: updates Qi, sub-tiers,
 * Breakthrough Trials, Realm Themes, daily streak (+Streak Freeze), stats, and achievements.
 */
export function applyLevelCompletion(
  progress: PlayerProgress,
  input: LevelCompletionInput,
): LevelCompletionResult {
  const next = cloneProgress(progress);
  const isBreakthrough =
    progress.pendingBreakthrough && !input.isDaily && input.isBreakthrough !== false;
  const reward = calculateLevelReward({
    tilesCleared: input.tilesCleared,
    maxCombo: input.maxCombo,
    heartsLeft: input.heartsLeft,
    isDaily: Boolean(input.isDaily),
    isBreakthrough,
  });

  if (!input.isDaily && input.levelId >= next.highestLevel) {
    next.highestLevel = input.levelId + 1;
  }

  next.spiritStones += reward.spiritStones;

  let subTierAdvanced = false;
  let breakthroughArmed = false;
  let breakthroughCompleted = false;

  if (isBreakthrough) {
    breakthroughCompleted = true;
    next.pendingBreakthrough = false;
    next.subTier = 0;
    next.qi = 0;
    next.hintsRemaining += 1;

    if (next.realmId < 7) {
      next.realmId = (next.realmId + 1) as RealmId;
      const unlockedTheme = getRealmById(next.realmId).themeId;
      if (!next.unlockedThemes.includes(unlockedTheme)) {
        next.unlockedThemes.push(unlockedTheme);
      }
    } else {
      next.ascensionTier += 1;
      const maxTheme = getRealmById(7).themeId;
      if (!next.unlockedThemes.includes(maxTheme)) {
        next.unlockedThemes.push(maxTheme);
      }
    }
  } else {
    const qiOutcome = advanceCultivationQi(next, reward.qi);
    subTierAdvanced = qiOutcome.subTierAdvanced;
    breakthroughArmed = qiOutcome.breakthroughArmed;
  }

  updateStats(next.stats, input, reward.isPerfect);

  let streakFreezeUsed = false;
  if (input.isDaily && input.dailyDate) {
    streakFreezeUsed = updateDailyStreak(next, input.dailyDate);
  }

  const unlockedAchievements = evaluateAchievements(next);

  return {
    nextProgress: next,
    reward,
    subTierAdvanced,
    breakthroughArmed,
    breakthroughCompleted,
    unlockedAchievements,
    streakFreezeUsed,
  };
}

/** Apply bonus Qi and Spirit Stones (e.g., from Tụ Linh x2 rewarded ad). */
export function applyDoubleQiBonus(
  progress: PlayerProgress,
  bonusQi: number,
  bonusStones: number,
): DoubleQiResult {
  const next = cloneProgress(progress);
  next.spiritStones += Math.max(0, bonusStones);
  const { subTierAdvanced, breakthroughArmed } = advanceCultivationQi(next, bonusQi);
  return {
    nextProgress: next,
    subTierAdvanced,
    breakthroughArmed,
  };
}

/** Purchase (or equip if already owned) a Spirit Arrow trail without duplicate charges. */
export function purchaseTrail(progress: PlayerProgress, trailId: TrailId): PurchaseResult {
  const trail = getTrailById(trailId);
  if (!trail) {
    return { ok: false, nextProgress: progress };
  }

  if (progress.unlockedTrails.includes(trailId)) {
    if (progress.equippedTrail === trailId) {
      return { ok: true, nextProgress: progress };
    }
    const next = cloneProgress(progress);
    next.equippedTrail = trailId;
    return { ok: true, nextProgress: next };
  }

  if (progress.spiritStones < trail.cost) {
    return { ok: false, nextProgress: progress };
  }

  const next = cloneProgress(progress);
  next.spiritStones -= trail.cost;
  next.unlockedTrails.push(trailId);
  next.equippedTrail = trailId;
  return { ok: true, nextProgress: next };
}

/** Purchase one Phù Hộ Mệnh (Streak Freeze) for STREAK_FREEZE_COST Spirit Stones. */
export function purchaseStreakFreeze(progress: PlayerProgress): PurchaseResult {
  if (progress.spiritStones < STREAK_FREEZE_COST) {
    return { ok: false, nextProgress: progress };
  }

  const next = cloneProgress(progress);
  next.spiritStones -= STREAK_FREEZE_COST;
  next.streakFreezes += 1;
  return { ok: true, nextProgress: next };
}

/** Claim a Rương Cơ Duyên Milestone Chest every 5 cleared levels. */
export function claimMilestoneChest(
  progress: PlayerProgress,
  milestoneLevel: number,
): MilestoneChestResult {
  if (
    milestoneLevel <= 0 ||
    milestoneLevel % 5 !== 0 ||
    progress.highestLevel <= milestoneLevel ||
    progress.claimedChestLevels.includes(milestoneLevel)
  ) {
    return {
      ok: false,
      nextProgress: progress,
      spiritStonesAwarded: 0,
      hintsAwarded: 0,
    };
  }

  const spiritStonesAwarded = 60 + Math.floor(milestoneLevel / 5) * 10;
  const hintsAwarded = 1;

  const next = cloneProgress(progress);
  next.spiritStones += spiritStonesAwarded;
  next.hintsRemaining += hintsAwarded;
  next.claimedChestLevels.push(milestoneLevel);

  return {
    ok: true,
    nextProgress: next,
    spiritStonesAwarded,
    hintsAwarded,
  };
}

/** Compute the normalized 0..1 fill ratio for the Thanh Tụ Linh cultivation bar. */
export function getCultivationBarRatio(progress: PlayerProgress): number {
  if (progress.pendingBreakthrough) {
    return 1;
  }
  const realm = getRealmById(progress.realmId);
  return Math.max(0, Math.min(1, progress.qi / realm.qiPerSubTier));
}
