import {
  ACHIEVEMENTS,
  MAX_RELIC_LEVEL,
  STREAK_FREEZE_COST,
  getRealmById,
  getRelicBonuses,
  getRelicById,
  getTrailById,
} from './catalog';
import { createInitialWeeklyLeague } from './leaderboard';
import {
  MAX_REALM_ID,
  MAX_SUB_TIER,
  type AchievementId,
  type Locale,
  type PlayerProgress,
  type PlayerStats,
  type RealmId,
  type RelicId,
  type SubTier,
  type TrailId,
} from './types';

const MS_PER_DAY = 86_400_000;

/** Stars required to open one Star Mastery Chest. */
export const STAR_CHEST_COST = 15;

/** Spirit Stones granted per Star Mastery Chest claim. */
export const STAR_CHEST_STONES = 120;

/** Reward kinds dispensed by the Daily Alchemy Furnace wheel. */
export type AlchemyRewardKind = 'stones' | 'hint' | 'hammer' | 'shuffle' | 'freeze';

/** Single prize entry on the Daily Alchemy Furnace wheel. */
export interface AlchemyReward {
  kind: AlchemyRewardKind;
  amount: number;
}

/** Deterministic 6-slot wheel reward table for the Daily Alchemy Furnace. */
export const ALCHEMY_REWARDS: readonly AlchemyReward[] = [
  { kind: 'stones', amount: 45 },
  { kind: 'hint', amount: 1 },
  { kind: 'hammer', amount: 1 },
  { kind: 'stones', amount: 90 },
  { kind: 'shuffle', amount: 1 },
  { kind: 'freeze', amount: 1 },
] as const;

/** Input parameters for computing level completion rewards. */
export interface LevelRewardInput {
  tilesCleared: number;
  maxCombo: number;
  heartsLeft: number;
  isDaily: boolean;
  isBreakthrough: boolean;
  feverTriggered?: boolean;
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
  mistakes?: number;
  feverTriggered?: boolean;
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
  starsEarned: 1 | 2 | 3;
  newStarsGained: number;
  subTierAdvanced: boolean;
  breakthroughArmed: boolean;
  breakthroughCompleted: boolean;
  unlockedAchievements: AchievementId[];
  streakFreezeUsed: boolean;
}

/** Outcome returned by claimStarChest. */
export interface StarChestResult {
  claimed: boolean;
  progress: PlayerProgress;
  spiritStones: number;
  hints: number;
  hammers: number;
  shuffles: number;
}

/** Outcome returned by spinAlchemyFurnace. */
export interface AlchemySpinResult {
  spun: boolean;
  progress: PlayerProgress;
  slotIndex: number;
  reward: AlchemyReward;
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

/** Outcome returned by upgradeRelic. */
export interface RelicUpgradeResult {
  ok: boolean;
  nextProgress: PlayerProgress;
  newLevel: number;
  cost: number;
}

/** Outcome returned by claimMilestoneChest. */
export interface MilestoneChestResult {
  ok: boolean;
  nextProgress: PlayerProgress;
  spiritStonesAwarded: number;
  hintsAwarded: number;
}

/** Minimum and maximum length for a custom leaderboard cultivator name. */
export const PLAYER_NAME_MIN_LEN = 2;
export const PLAYER_NAME_MAX_LEN = 18;

/** Outcome returned by renamePlayerOnce. */
export interface RenameResult {
  ok: boolean;
  reason?: 'already_changed' | 'invalid_name';
  nextProgress: PlayerProgress;
  playerName: string | null;
}

/**
 * Sanitize a raw player name input: strip `< >` HTML chars & control characters,
 * collapse repeated whitespace, trim, require >= 2 chars, and cap at 18 chars.
 */
export function sanitizePlayerName(raw: string): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const cleaned = raw
    .replace(/[<>]/g, '')
    // Strip ASCII/Unicode control characters except whitespace collapsed below.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < PLAYER_NAME_MIN_LEN) {
    return null;
  }
  const truncated = Array.from(cleaned).slice(0, PLAYER_NAME_MAX_LEN).join('').trim();
  return truncated.length >= PLAYER_NAME_MIN_LEN ? truncated : null;
}

/** Allow a player to set their custom Weekly League cultivator name exactly once. */
export function renamePlayerOnce(progress: PlayerProgress, rawName: string): RenameResult {
  if (progress.hasChangedName) {
    return {
      ok: false,
      reason: 'already_changed',
      nextProgress: cloneProgress(progress),
      playerName: progress.playerName,
    };
  }

  const clean = sanitizePlayerName(rawName);
  if (clean === null) {
    return {
      ok: false,
      reason: 'invalid_name',
      nextProgress: cloneProgress(progress),
      playerName: progress.playerName,
    };
  }

  const next = cloneProgress(progress);
  next.playerName = clean;
  next.hasChangedName = true;
  return {
    ok: true,
    nextProgress: next,
    playerName: clean,
  };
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
    hintsRemaining: 2,
    hammersRemaining: 1,
    shufflesRemaining: 1,
    streakFreezes: 1,
    starsTotal: 0,
    starChestProgress: 0,
    starChestsClaimed: 0,
    levelStars: {},
    lastSpinDate: null,
    spinsUsedToday: 0,
    claimedChestLevels: [],
    dailyStreak: 0,
    lastDailyDate: null,
    completedDailyDates: [],
    unlockedThemes: ['jade'],
    equippedTheme: 'jade',
    unlockedTrails: ['azure_dragon'],
    equippedTrail: 'azure_dragon',
    unlockedAchievements: [],
    relics: { gourd: 0, compass: 0, bell: 0 },
    playerName: null,
    hasChangedName: false,
    locale,
    soundEnabled: true,
    musicEnabled: true,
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
  const feverMult = input.feverTriggered ? 1.25 : 1;
  const qi = Math.round(baseQi * perfectMult * comboMult * feverMult);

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
    levelStars: { ...progress.levelStars },
    claimedChestLevels: [...progress.claimedChestLevels],
    completedDailyDates: [...progress.completedDailyDates],
    unlockedThemes: [...progress.unlockedThemes],
    unlockedTrails: [...progress.unlockedTrails],
    unlockedAchievements: [...progress.unlockedAchievements],
    relics: {
      gourd: progress.relics?.gourd ?? 0,
      compass: progress.relics?.compass ?? 0,
      bell: progress.relics?.bell ?? 0,
    },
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
    if (subTier < MAX_SUB_TIER) {
      qi -= realm.qiPerSubTier;
      subTier = (subTier + 1) as SubTier;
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
  realm_ascension: (p) => p.realmId >= MAX_REALM_ID || p.ascensionTier > 0,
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
  const baseReward = calculateLevelReward({
    tilesCleared: input.tilesCleared,
    maxCombo: input.maxCombo,
    heartsLeft: input.heartsLeft,
    isDaily: Boolean(input.isDaily),
    isBreakthrough,
    feverTriggered: Boolean(input.feverTriggered),
  });
  const relicBonuses = getRelicBonuses(progress.relics);
  const reward: LevelReward = {
    ...baseReward,
    qi: Math.round(baseReward.qi * relicBonuses.qiBonusMult),
  };

  const effectiveMistakes =
    typeof input.mistakes === 'number'
      ? Math.max(0, Math.floor(input.mistakes))
      : reward.isPerfect
        ? 0
        : Math.max(1, 3 - input.heartsLeft);
  const starsEarned: 1 | 2 | 3 =
    effectiveMistakes === 0 ? 3 : effectiveMistakes === 1 ? 2 : 1;

  let newStarsGained: number = starsEarned;
  if (!input.isDaily && input.levelId > 0) {
    const prevStars = next.levelStars[input.levelId] ?? 0;
    const bestStars = Math.max(prevStars, starsEarned);
    next.levelStars[input.levelId] = bestStars;
    newStarsGained = Math.max(0, bestStars - prevStars);
  }
  next.starsTotal += starsEarned;
  next.starChestProgress += starsEarned;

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

    if (next.realmId < MAX_REALM_ID) {
      next.realmId = (next.realmId + 1) as RealmId;
      const unlockedTheme = getRealmById(next.realmId).themeId;
      if (!next.unlockedThemes.includes(unlockedTheme)) {
        next.unlockedThemes.push(unlockedTheme);
      }
    } else {
      next.ascensionTier += 1;
      const maxTheme = getRealmById(MAX_REALM_ID).themeId;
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
    starsEarned,
    newStarsGained,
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

/** Upgrade a Passive Spirit Relic (Pháp Bảo Bị Động) from Lv 0..4 to Lv 1..5 using Spirit Stones. */
export function upgradeRelic(
  progress: PlayerProgress,
  relicId: RelicId,
): RelicUpgradeResult {
  const def = getRelicById(relicId);
  const currentLevel = Math.max(
    0,
    Math.min(MAX_RELIC_LEVEL, Math.floor(progress.relics?.[relicId] ?? 0)),
  );
  if (currentLevel >= MAX_RELIC_LEVEL) {
    return { ok: false, nextProgress: progress, newLevel: currentLevel, cost: 0 };
  }

  const cost = def.upgradeCosts[currentLevel] ?? 0;
  if (progress.spiritStones < cost) {
    return { ok: false, nextProgress: progress, newLevel: currentLevel, cost };
  }

  const next = cloneProgress(progress);
  next.spiritStones -= cost;
  const newLevel = currentLevel + 1;
  next.relics[relicId] = newLevel;
  return { ok: true, nextProgress: next, newLevel, cost };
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

/** Claim a Star Mastery Chest once starChestProgress reaches STAR_CHEST_COST (15 stars). */
export function claimStarChest(progress: PlayerProgress): StarChestResult {
  if (progress.starChestProgress < STAR_CHEST_COST) {
    return {
      claimed: false,
      progress,
      spiritStones: 0,
      hints: 0,
      hammers: 0,
      shuffles: 0,
    };
  }

  const next = cloneProgress(progress);
  next.starChestProgress -= STAR_CHEST_COST;
  next.starChestsClaimed += 1;
  next.spiritStones += STAR_CHEST_STONES;
  next.hintsRemaining += 1;
  next.hammersRemaining += 1;
  next.shufflesRemaining += 1;

  return {
    claimed: true,
    progress: next,
    spiritStones: STAR_CHEST_STONES,
    hints: 1,
    hammers: 1,
    shuffles: 1,
  };
}

/** Return effective Alchemy Furnace spins already used on todayIso (resets daily). */
export function getEffectiveSpinsUsedToday(progress: PlayerProgress, todayIso: string): number {
  return progress.lastSpinDate === todayIso ? progress.spinsUsedToday : 0;
}

/** Return true iff the player still has their daily free Alchemy Furnace spin available. */
export function canSpinAlchemyFree(progress: PlayerProgress, todayIso: string): boolean {
  return getEffectiveSpinsUsedToday(progress, todayIso) === 0;
}

/** Return true iff the player has used the free spin and can claim the 2nd Ad Bonus spin today. */
export function canSpinAlchemyAd(progress: PlayerProgress, todayIso: string): boolean {
  return getEffectiveSpinsUsedToday(progress, todayIso) === 1;
}

/**
 * Purely execute a Daily Alchemy Furnace wheel spin (1 free + 1 ad bonus per day, max 2/day).
 * Resets spinsUsedToday automatically when lastSpinDate !== todayIso.
 */
export function spinAlchemyFurnace(
  progress: PlayerProgress,
  todayIso: string,
  slotIndex: number,
  isAdBonus: boolean,
): AlchemySpinResult {
  const len = ALCHEMY_REWARDS.length;
  const normalizedSlot = ((Math.floor(slotIndex) % len) + len) % len;
  const reward: AlchemyReward = { ...ALCHEMY_REWARDS[normalizedSlot] };

  const spinsUsed = getEffectiveSpinsUsedToday(progress, todayIso);
  const allowed = (!isAdBonus && spinsUsed === 0) || (isAdBonus && spinsUsed === 1);
  if (!allowed) {
    return {
      spun: false,
      progress,
      slotIndex: normalizedSlot,
      reward,
    };
  }

  const next = cloneProgress(progress);
  next.lastSpinDate = todayIso;
  next.spinsUsedToday = spinsUsed + 1;

  switch (reward.kind) {
    case 'stones':
      next.spiritStones += reward.amount;
      break;
    case 'hint':
      next.hintsRemaining += reward.amount;
      break;
    case 'hammer':
      next.hammersRemaining += reward.amount;
      break;
    case 'shuffle':
      next.shufflesRemaining += reward.amount;
      break;
    case 'freeze':
      next.streakFreezes += reward.amount;
      break;
  }

  return {
    spun: true,
    progress: next,
    slotIndex: normalizedSlot,
    reward,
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
