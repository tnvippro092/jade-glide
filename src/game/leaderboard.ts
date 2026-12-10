import type { LeagueTierId, PlayerProgress, RealmId, WeeklyLeagueProgress } from './types';

const MS_PER_DAY = 86_400_000;
const MS_PER_WEEK = 7 * MS_PER_DAY;
const MIN_WEEK_PROGRESS = 0.15;

export const PROMOTION_TOP_N = 5;
export const BRACKET_SIZE = 30;

/** Definition of one weekly sect league tier and its Top-5 promotion reward. */
export interface LeagueTierDef {
  id: LeagueTierId;
  nameVi: string;
  nameEn: string;
  promotionReward: {
    spiritStones: number;
    hints: number;
  };
}

/** Canonical 5-tier Weekly Sect League hierarchy (0 = Mortal .. 4 = Immortal). */
export const LEAGUE_TIERS: readonly LeagueTierDef[] = [
  {
    id: 0,
    nameVi: 'Phàm Nhân Bảng',
    nameEn: 'Mortal League',
    promotionReward: { spiritStones: 100, hints: 1 },
  },
  {
    id: 1,
    nameVi: 'Linh Bảng',
    nameEn: 'Spirit League',
    promotionReward: { spiritStones: 150, hints: 2 },
  },
  {
    id: 2,
    nameVi: 'Địa Bảng',
    nameEn: 'Earth League',
    promotionReward: { spiritStones: 220, hints: 2 },
  },
  {
    id: 3,
    nameVi: 'Thiên Bảng',
    nameEn: 'Heaven League',
    promotionReward: { spiritStones: 300, hints: 3 },
  },
  {
    id: 4,
    nameVi: 'Tiên Đế Bảng',
    nameEn: 'Immortal League',
    promotionReward: { spiritStones: 450, hints: 4 },
  },
] as const;

/** Input parameters for computing weekly league score from a stage clear. */
export interface StageLeaderboardScoreInput {
  levelId: number;
  maxCombo: number;
  heartsLeft: number;
  durationSec: number;
  isBossStage: boolean;
  isBreakthrough: boolean;
  isDaily: boolean;
}

/** Single participant row inside a 30-player weekly league bracket. */
export interface LeagueParticipant {
  id: string;
  name: string;
  realmId: RealmId;
  score: number;
  rank: number;
  isPlayer: boolean;
  inPromotionZone: boolean;
}

/** Computed snapshot of the player's current 30-cultivator weekly bracket. */
export interface WeeklyBracketSnapshot {
  weekId: string;
  tier: LeagueTierDef;
  tierId: LeagueTierId;
  participants: LeagueParticipant[];
  playerRank: number;
  playerScore: number;
  inPromotionZone: boolean;
  pointsToNextRank: number;
  pointsToTop5: number;
  timeRemainingMs: number;
  pendingPromotionReward: WeeklyLeagueProgress['pendingPromotionReward'];
}

/** Result returned by claimWeeklyLeagueReward. */
export interface ClaimWeeklyRewardResult {
  ok: boolean;
  nextProgress: PlayerProgress;
  spiritStonesAwarded: number;
  hintsAwarded: number;
}

/** Result returned by recordWeeklyLeagueWin. */
export interface RecordWeeklyWinResult {
  nextProgress: PlayerProgress;
  previousRank: number;
  newRank: number;
  rankDelta: number;
  scoreGain: number;
}

const RIVAL_NAME_POOL: readonly string[] = [
  'Lâm Phong',
  'Vân Dao',
  'Mộc Thanh',
  'Hàn Lập',
  'Tô Minh',
  'Diệp Phàm',
  'Bạch Tiểu Thuần',
  'Lục Tuyết Kỳ',
  'Trần Trường Sinh',
  'Ninh Khuyết',
  'Tiêu Viêm',
  'Lý Thất Dạ',
  'Cố Trường Ca',
  'Tần Mục',
  'Mạnh Hạo',
  'Mei Lin',
  'Kenji Sato',
  'Aria Chen',
  'Sora Takahashi',
  'Minh Nguyen',
  'Elena Rostova',
  "Liam O'Connor",
  'Hana Kim',
  'Lucas Silva',
  'Nadia Al-Mansoor',
  'Arthur Pendleton',
  'Zara Patel',
  'Kai Nakamura',
  'Chloe Laurent',
  'Rohan Verma',
  'Yuna Park',
  'Theo Vance',
  'Ananya Rao',
  'Julian Mercer',
  'Klara Lindqvist',
];

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Return the LeagueTierDef for a valid tier ID (defaults to tier 0). */
export function getLeagueTierById(tierId: LeagueTierId): LeagueTierDef {
  return LEAGUE_TIERS[tierId] ?? LEAGUE_TIERS[0];
}

/** Return the UTC ISO-8601 week identifier ('YYYY-Www', e.g. '2026-W50'). */
export function getIsoWeekId(now: Date = new Date()): string {
  const utcDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const isoYear = utcDate.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / 7);
  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}

/** Return milliseconds remaining until the next Monday 00:00:00.000 UTC rollover. */
export function getTimeRemainingInWeekMs(now: Date = new Date()): number {
  const dayOffsetFromMonday = (now.getUTCDay() + 6) % 7;
  const currentMondayMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - dayOffsetFromMonday,
  );
  const nextMondayMs = currentMondayMs + MS_PER_WEEK;
  return Math.max(0, nextMondayMs - now.getTime());
}

/** Create a fresh WeeklyLeagueProgress state for the current ISO week at Tier 0. */
export function createInitialWeeklyLeague(now: Date = new Date()): WeeklyLeagueProgress {
  return {
    weekId: getIsoWeekId(now),
    tierId: 0,
    weeklyScore: 0,
    bestRankThisWeek: BRACKET_SIZE,
    pendingPromotionReward: null,
  };
}

/**
 * Compute weekly league points awarded for clearing a stage.
 * Rewards combo chains, Perfect Clear (3+ hearts), speed (<15s), Boss/Breakthrough 2x, and Daily runs.
 */
export function calculateStageLeaderboardScore(input: StageLeaderboardScoreInput): number {
  let score = 60 + Math.min(200, Math.max(0, input.levelId) * 4);
  score += Math.max(0, input.maxCombo) * 18;
  if (input.heartsLeft >= 3) {
    score *= 1.5;
  }
  if (input.durationSec < 15) {
    score += 80;
  }
  if (input.isBossStage || input.isBreakthrough) {
    score *= 2;
  }
  if (input.isDaily) {
    score += 120;
  }
  return Math.round(score);
}

function generateDeterministicRivals(
  weekId: string,
  tierId: LeagueTierId,
  elapsedFraction: number,
): Omit<LeagueParticipant, 'rank' | 'inPromotionZone'>[] {
  const rivalCount = BRACKET_SIZE - 1;
  const rng = createPrng(hashSeed(`${weekId}:tier:${tierId}`));

  const shuffledNames = [...RIVAL_NAME_POOL];
  for (let i = shuffledNames.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledNames[i], shuffledNames[j]] = [shuffledNames[j], shuffledNames[i]];
  }

  const tierMultiplier = 1 + tierId * 0.55;
  const rivals: Omit<LeagueParticipant, 'rank' | 'inPromotionZone'>[] = [];

  for (let i = 0; i < rivalCount; i++) {
    const t = i / (rivalCount - 1);
    const jitter = (rng() - 0.5) * 140;
    const endOfWeekScore = (180 + Math.pow(t, 1.75) * 2050 + jitter) * tierMultiplier;
    const scaledScore = Math.max(20, Math.round(endOfWeekScore * elapsedFraction));
    const realmOffset = Math.floor(rng() * 3);
    const realmId = Math.min(7, tierId + realmOffset) as RealmId;

    rivals.push({
      id: `rival_${weekId}_${tierId}_${i}`,
      name: shuffledNames[i],
      realmId,
      score: scaledScore,
      isPlayer: false,
    });
  }

  return rivals;
}

/**
 * Build a deterministic 30-player Weekly League bracket for the player's current week & tier.
 * Ties favor the player so matching a rival's score overtakes their rank.
 */
export function buildWeeklyBracket(
  progress: PlayerProgress,
  now: Date = new Date(),
  weekProgressOverride?: number,
): WeeklyBracketSnapshot {
  const league = progress.weeklyLeague ?? createInitialWeeklyLeague(now);
  const weekId = league.weekId;
  const tierId = league.tierId;
  const tier = getLeagueTierById(tierId);
  const timeRemainingMs = getTimeRemainingInWeekMs(now);
  const rawElapsed = (MS_PER_WEEK - timeRemainingMs) / MS_PER_WEEK;
  const elapsedFraction =
    weekProgressOverride !== undefined
      ? Math.max(MIN_WEEK_PROGRESS, Math.min(1, weekProgressOverride))
      : Math.max(MIN_WEEK_PROGRESS, Math.min(1, rawElapsed));

  const rivals = generateDeterministicRivals(weekId, tierId, elapsedFraction);
  const playerScore = Math.max(0, Math.round(league.weeklyScore));
  const playerLabel = progress.locale === 'en' ? 'You' : 'Bạn';
  const playerName =
    progress.playerName && progress.playerName.trim().length > 0
      ? progress.playerName.trim()
      : playerLabel;

  const combined: Omit<LeagueParticipant, 'rank' | 'inPromotionZone'>[] = [
    ...rivals,
    {
      id: 'player',
      name: playerName,
      realmId: progress.realmId,
      score: playerScore,
      isPlayer: true,
    },
  ];

  combined.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    if (a.isPlayer !== b.isPlayer) {
      return a.isPlayer ? -1 : 1;
    }
    return a.id.localeCompare(b.id);
  });

  const participants: LeagueParticipant[] = combined.map((entry, idx) => {
    const rank = idx + 1;
    return {
      ...entry,
      rank,
      inPromotionZone: rank <= PROMOTION_TOP_N,
    };
  });

  const playerIndex = participants.findIndex((p) => p.isPlayer);
  const playerRank = playerIndex + 1;
  const pointsToNextRank =
    playerIndex <= 0 ? 0 : Math.max(0, participants[playerIndex - 1].score - playerScore);
  const pointsToTop5 =
    playerRank <= PROMOTION_TOP_N
      ? 0
      : Math.max(0, participants[PROMOTION_TOP_N - 1].score - playerScore);

  return {
    weekId,
    tier,
    tierId,
    participants,
    playerRank,
    playerScore,
    inPromotionZone: playerRank <= PROMOTION_TOP_N,
    pointsToNextRank,
    pointsToTop5,
    timeRemainingMs,
    pendingPromotionReward: league.pendingPromotionReward
      ? { ...league.pendingPromotionReward }
      : null,
  };
}

/**
 * Purely synchronize weekly league rollover when the UTC ISO week changes.
 * Evaluates the previous week at 1.0 completion; Top 5 promotes (capped at Tier 4)
 * and arms pendingPromotionReward.
 */
export function syncWeeklyLeagueRollover(
  progress: PlayerProgress,
  now: Date = new Date(),
): PlayerProgress {
  const currentWeekId = getIsoWeekId(now);
  if (!progress.weeklyLeague) {
    return {
      ...progress,
      weeklyLeague: createInitialWeeklyLeague(now),
    };
  }

  const prev = progress.weeklyLeague;
  if (prev.weekId === currentWeekId) {
    return progress;
  }

  const prevSnapshot = buildWeeklyBracket(
    {
      ...progress,
      weeklyLeague: {
        ...prev,
        pendingPromotionReward: prev.pendingPromotionReward
          ? { ...prev.pendingPromotionReward }
          : null,
      },
    },
    now,
    1.0,
  );

  const fromTier = prev.tierId;
  const promoted = prevSnapshot.playerRank <= PROMOTION_TOP_N;
  const toTier = promoted ? (Math.min(4, fromTier + 1) as LeagueTierId) : fromTier;
  const tierDef = getLeagueTierById(fromTier);

  const pendingPromotionReward = promoted
    ? {
        fromTier,
        toTier,
        rank: prevSnapshot.playerRank,
        spiritStones: tierDef.promotionReward.spiritStones,
        hints: tierDef.promotionReward.hints,
      }
    : prev.pendingPromotionReward
      ? { ...prev.pendingPromotionReward }
      : null;

  return {
    ...progress,
    weeklyLeague: {
      weekId: currentWeekId,
      tierId: toTier,
      weeklyScore: 0,
      bestRankThisWeek: BRACKET_SIZE,
      pendingPromotionReward,
    },
  };
}

/** Claim a pending weekly promotion/champion reward and clear it from progress. */
export function claimWeeklyLeagueReward(progress: PlayerProgress): ClaimWeeklyRewardResult {
  const pending = progress.weeklyLeague?.pendingPromotionReward;
  if (!progress.weeklyLeague || !pending) {
    return {
      ok: false,
      nextProgress: progress,
      spiritStonesAwarded: 0,
      hintsAwarded: 0,
    };
  }

  const nextProgress: PlayerProgress = {
    ...progress,
    spiritStones: progress.spiritStones + pending.spiritStones,
    hintsRemaining: progress.hintsRemaining + pending.hints,
    weeklyLeague: {
      ...progress.weeklyLeague,
      pendingPromotionReward: null,
    },
  };

  return {
    ok: true,
    nextProgress,
    spiritStonesAwarded: pending.spiritStones,
    hintsAwarded: pending.hints,
  };
}

/** Record weekly league points from a stage win and compute the resulting rank delta. */
export function recordWeeklyLeagueWin(
  progress: PlayerProgress,
  scoreGain: number,
  now: Date = new Date(),
): RecordWeeklyWinResult {
  const synced = syncWeeklyLeagueRollover(progress, now);
  const previousBracket = buildWeeklyBracket(synced, now);
  const safeGain = Math.max(0, Math.round(scoreGain));
  const currentLeague = synced.weeklyLeague ?? createInitialWeeklyLeague(now);

  const updatedProgress: PlayerProgress = {
    ...synced,
    weeklyLeague: {
      ...currentLeague,
      weeklyScore: currentLeague.weeklyScore + safeGain,
      pendingPromotionReward: currentLeague.pendingPromotionReward
        ? { ...currentLeague.pendingPromotionReward }
        : null,
    },
  };

  const newBracket = buildWeeklyBracket(updatedProgress, now);
  const bestRankThisWeek = Math.min(currentLeague.bestRankThisWeek, newBracket.playerRank);
  updatedProgress.weeklyLeague!.bestRankThisWeek = bestRankThisWeek;

  return {
    nextProgress: updatedProgress,
    previousRank: previousBracket.playerRank,
    newRank: newBracket.playerRank,
    rankDelta: previousBracket.playerRank - newBracket.playerRank,
    scoreGain: safeGain,
  };
}
