import { AdService } from '../core/ads/AdService';
import { AudioEngine } from '../core/audio/AudioEngine';
import { MusicEngine, type MusicMode } from '../core/audio/MusicEngine';
import { HapticsService } from '../core/haptics/HapticsService';
import { type LeaderboardAdapter, PlayGamesAdapter } from '../core/leaderboard/PlayGamesAdapter';
import {
  type StorageReader,
  type StorageWriter,
  loadProgress,
  saveProgress,
} from '../core/storage/StorageService';
import {
  ALCHEMY_REWARDS,
  type AlchemyReward,
  type AlchemySpinResult,
  type DoubleQiResult,
  type LevelCompletionResult,
  type MilestoneChestResult,
  type RelicUpgradeResult,
  type RenameResult,
  type StarChestResult,
  applyDoubleQiBonus,
  applyLevelCompletion,
  canSpinAlchemyAd as canSpinAlchemyAdProgress,
  canSpinAlchemyFree as canSpinAlchemyFreeProgress,
  claimMilestoneChest,
  claimStarChest as claimStarChestProgress,
  purchaseStreakFreeze,
  purchaseTrail,
  renamePlayerOnce as renamePlayerOnceProgress,
  spinAlchemyFurnace as spinAlchemyFurnaceProgress,
  upgradeRelic as upgradeRelicProgress,
} from './cultivation';
import { getRelicBonuses } from './catalog';
import {
  type ClaimWeeklyRewardResult,
  type WeeklyBracketSnapshot,
  buildWeeklyBracket,
  calculateStageLeaderboardScore,
  claimWeeklyLeagueReward,
  recordWeeklyLeagueWin,
  syncWeeklyLeagueRollover,
} from './leaderboard';
import {
  type HammerOutcome,
  type MoveOutcome,
  type MoveStatus,
  applyBossCounterLock,
  applyHammerToTile,
  applyTileTap,
  clearAllBossLocks,
  isBoardWon,
  isDeadlocked,
} from './boardRules';
import { generateDailyLevel, generateLevel } from './generator';
import { findWinningMove, shuffleBoardToSolvable } from './solver';
import {
  SUPPORTED_LOCALES,
  type BoardState,
  type BossArchetype,
  type Direction,
  type LevelDefinition,
  type Locale,
  type MascotMood,
  type PlayerProgress,
  type RelicId,
  type ThemeId,
  type TrailId,
  cloneBoard,
} from './types';

export const COMBO_WINDOW_MS = 3500;
export const IDLE_HINT_PULSE_MS = 8000;
export const INITIAL_HEARTS = 3;
export const REVIVE_HEARTS = 2;
export const FREE_UNDOS_PER_LEVEL = 1;
export const FEVER_CHARGE_PER_CLEAR = 25;
export const FEVER_DURATION_MS = 8000;
export const BOSS_STRIKE_INTERVAL = 4;
export const BOSS_STUN_TURNS = 2;

/** Determine the escalating Spirit Guardian boss archetype for a given stage number. */
export function getBossArchetypeForLevel(levelId: number): BossArchetype {
  return levelId <= 20 ? 'tiger' : levelId <= 50 ? 'phoenix' : 'dragon';
}

export type SessionStatus = 'playing' | 'won' | 'lost' | 'deadlocked';

export interface PraiseFeedback {
  tier: 1 | 2 | 3 | 4 | 'chain';
  key: string;
  combo: number;
  newlyFreedCount: number;
}

export interface LeaderboardWinDelta {
  scoreGain: number;
  previousRank: number;
  newRank: number;
  rankDelta: number;
}

export interface SessionState {
  board: BoardState;
  levelDef: LevelDefinition;
  hearts: number;
  maxHearts: number;
  combo: number;
  maxCombo: number;
  comboRemainingMs: number;
  freeUndosLeft: number;
  undoStackDepth: number;
  status: SessionStatus;
  activeHintTileId: number | null;
  hintPulseActive: boolean;
  isBreakthroughTrial: boolean;
  isBossStage: boolean;
  mascotMood: MascotMood;
  lastPraise: PraiseFeedback | null;
  lastReward: LevelCompletionResult | null;
  lastLeaderboardDelta: LeaderboardWinDelta | null;
  canClaimDoubleQi: boolean;
  idleMs: number;
  restartCount: number;
  tilesCleared: number;
  feverCharge: number;
  feverActive: boolean;
  feverRemainingMs: number;
  hammerMode: boolean;
  mistakesThisLevel: number;
  starsPreview: 1 | 2 | 3;
  bossArchetype: BossArchetype;
  bossMovesUntilStrike: number;
  bossStunnedMoves: number;
  bellShieldsLeft: number;
  comboWindowMs: number;
}

export type GameSessionState = SessionState;

export interface TapResult {
  accepted: boolean;
  reason?: 'animating' | 'not_playing' | 'invalid';
  moveStatus?: MoveStatus;
  outcome?: MoveOutcome;
  hammerOutcome?: HammerOutcome;
}

export type SessionEvent =
  | { type: 'level_started'; levelDef: LevelDefinition; isRestart: boolean }
  | {
      type: 'tile_cleared';
      tileId: number;
      dir: Direction;
      outcome: MoveOutcome;
      combo: number;
      praise: PraiseFeedback | null;
      lightningStrikeIds: number[];
      usedPortalId: number | null;
      clearedRows: number[];
      clearedCols: number[];
    }
  | { type: 'tile_blocked'; tileId: number; dir: Direction; hearts: number }
  | { type: 'tile_frozen_tap'; tileId: number }
  | { type: 'tile_seal_tap'; tileId: number }
  | { type: 'tile_armored_tap'; tileId: number }
  | { type: 'tile_boss_locked_tap'; tileId: number }
  | { type: 'countdown_exploded'; tileIds: number[]; hearts: number }
  | { type: 'boss_counter_strike'; lockedTileId: number; board: BoardState }
  | { type: 'boss_strike_blocked'; shieldsRemaining: number }
  | { type: 'boss_stunned'; turns: number; unlockedIds: number[]; board: BoardState }
  | { type: 'relic_upgraded'; relicId: RelicId; newLevel: number }
  | { type: 'tile_animation_completed'; tileId: number }
  | { type: 'undo'; board: BoardState }
  | { type: 'hint_shown'; tileId: number }
  | { type: 'hint_pulse' }
  | { type: 'combo_expired' }
  | { type: 'fever_started'; durationMs: number }
  | { type: 'fever_ended' }
  | { type: 'hammer_mode_changed'; active: boolean }
  | { type: 'hammer_used'; tileId: number; action: 'shattered' | 'thawed'; board: BoardState }
  | { type: 'board_shuffled'; board: BoardState; changedTileIds: number[] }
  | { type: 'star_chest_claimed'; stones: number; hints: number; hammers: number; shuffles: number }
  | { type: 'alchemy_spun'; slotIndex: number; reward: AlchemyReward }
  | { type: 'deadlocked' }
  | { type: 'level_won'; result: LevelCompletionResult }
  | { type: 'level_lost'; levelId: number }
  | { type: 'revived'; hearts: number }
  | { type: 'double_qi_claimed'; result: DoubleQiResult }
  | { type: 'theme_changed'; themeId: ThemeId }
  | { type: 'trail_changed'; trailId: TrailId }
  | { type: 'chest_claimed'; milestoneLevel: number; result: MilestoneChestResult }
  | { type: 'player_renamed'; playerName: string }
  | { type: 'progress_changed'; progress: PlayerProgress };

export interface GameSessionDependencies {
  ads?: AdService;
  audio?: AudioEngine;
  music?: MusicEngine;
  haptics?: HapticsService;
  leaderboard?: LeaderboardAdapter;
  storageReader?: StorageReader;
  storageWriter?: StorageWriter;
  initialProgress?: PlayerProgress;
  now?: () => number;
}

interface UndoSnapshot {
  board: BoardState;
  tilesCleared: number;
  frozenThawedCount: number;
  spinnersClearedCount: number;
  sealsShatteredCount: number;
  bossMovesUntilStrike: number;
  bossStunnedMoves: number;
}

export function getTodayIsoDate(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function cloneProgressPayload(progress: PlayerProgress): PlayerProgress {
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

function resolvePraiseFeedback(combo: number, newlyFreedCount: number): PraiseFeedback | null {
  if (combo >= 8) {
    return { tier: 4, key: 'praise.tier4', combo, newlyFreedCount };
  }
  if (newlyFreedCount >= 3) {
    return { tier: 'chain', key: 'feedback.chainUnblock', combo, newlyFreedCount };
  }
  if (combo >= 6) {
    return { tier: 3, key: 'praise.tier3', combo, newlyFreedCount };
  }
  if (combo >= 4) {
    return { tier: 2, key: 'praise.tier2', combo, newlyFreedCount };
  }
  if (combo >= 2) {
    return { tier: 1, key: 'praise.tier1', combo, newlyFreedCount };
  }
  return null;
}

/**
 * Pure, DOM-free live game session controller bridging board rules, solver hints,
 * cultivation rewards, AdMob pacing, persistence, audio, and haptics.
 */
export class GameSession {
  readonly ads: AdService;
  readonly audio: AudioEngine;
  readonly music: MusicEngine;
  readonly haptics: HapticsService;
  readonly leaderboard: LeaderboardAdapter;

  private readonly storageWriter?: StorageWriter;
  private readonly now: () => number;
  private readonly listeners = new Set<(event: SessionEvent) => void>();

  private progress: PlayerProgress;
  private initialLevelDef: LevelDefinition;
  private levelDef: LevelDefinition;
  private board: BoardState;

  private hearts = INITIAL_HEARTS;
  private readonly maxHearts = INITIAL_HEARTS;
  private combo = 0;
  private maxCombo = 0;
  private comboRemainingMs = 0;
  private freeUndosLeft = FREE_UNDOS_PER_LEVEL;
  private undoStack: UndoSnapshot[] = [];
  private animatingTileIds = new Set<number>();

  private status: SessionStatus = 'playing';
  private activeHintTileId: number | null = null;
  private hintPulseActive = false;
  private isBreakthroughTrial = false;
  private mascotMood: MascotMood = 'idle';
  private lastPraise: PraiseFeedback | null = null;
  private lastReward: LevelCompletionResult | null = null;
  private lastLeaderboardDelta: LeaderboardWinDelta | null = null;
  private canClaimDoubleQi = false;
  private idleMs = 0;

  private restartCount = 0;
  private levelsSinceLastAd = 0;
  private levelStartMs = 0;
  private runId = 0;
  private undoInFlight = false;
  private hammerAdInFlight = false;
  private shuffleInFlight = false;

  private tilesCleared = 0;
  private frozenThawedCount = 0;
  private spinnersClearedCount = 0;
  private sealsShatteredCount = 0;
  private mistakesThisLevel = 0;

  private feverCharge = 0;
  private feverActive = false;
  private feverRemainingMs = 0;
  private feverTriggeredThisLevel = false;
  private hammerMode = false;

  private bossMovesUntilStrike = 0;
  private bossStunnedMoves = 0;
  private bellShieldsLeft = 0;

  constructor(deps: GameSessionDependencies = {}) {
    this.storageWriter = deps.storageWriter;
    this.now = deps.now ?? (() => Date.now());
    this.progress = deps.initialProgress
      ? cloneProgressPayload(deps.initialProgress)
      : loadProgress(deps.storageReader);

    this.ads = deps.ads ?? new AdService();
    this.audio = deps.audio ?? new AudioEngine(this.progress.soundEnabled);
    this.music = deps.music ?? new MusicEngine(this.progress.musicEnabled);
    this.haptics = deps.haptics ?? new HapticsService({ enabled: this.progress.hapticsEnabled });
    this.leaderboard = deps.leaderboard ?? new PlayGamesAdapter();

    this.audio.setEnabled(this.progress.soundEnabled);
    this.music.setEnabled(this.progress.musicEnabled);
    this.haptics.setEnabled(this.progress.hapticsEnabled);

    const initialDef = generateLevel(this.progress.highestLevel);
    this.initialLevelDef = initialDef;
    this.levelDef = { ...initialDef, board: cloneBoard(initialDef.board) };
    this.board = cloneBoard(initialDef.board);
    this.resetRunState(initialDef, this.progress.pendingBreakthrough, true);
  }

  subscribe(listener: (event: SessionEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): SessionState {
    return {
      board: cloneBoard(this.board),
      levelDef: { ...this.levelDef, board: cloneBoard(this.levelDef.board) },
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      combo: this.combo,
      maxCombo: this.maxCombo,
      comboRemainingMs: this.comboRemainingMs,
      freeUndosLeft: this.freeUndosLeft,
      undoStackDepth: this.undoStack.length,
      status: this.status,
      activeHintTileId: this.activeHintTileId,
      hintPulseActive: this.hintPulseActive,
      isBreakthroughTrial: this.isBreakthroughTrial,
      isBossStage: Boolean(this.levelDef.isBossStage || this.isBreakthroughTrial),
      mascotMood: this.mascotMood,
      lastPraise: this.lastPraise ? { ...this.lastPraise } : null,
      lastReward: this.lastReward,
      lastLeaderboardDelta: this.lastLeaderboardDelta ? { ...this.lastLeaderboardDelta } : null,
      canClaimDoubleQi: this.canClaimDoubleQi,
      idleMs: this.idleMs,
      restartCount: this.restartCount,
      tilesCleared: this.tilesCleared,
      feverCharge: this.feverCharge,
      feverActive: this.feverActive,
      feverRemainingMs: this.feverRemainingMs,
      hammerMode: this.hammerMode,
      mistakesThisLevel: this.mistakesThisLevel,
      starsPreview: this.computeStarsPreview(),
      bossArchetype: getBossArchetypeForLevel(
        this.levelDef.id > 0 ? this.levelDef.id : this.progress.highestLevel,
      ),
      bossMovesUntilStrike: this.bossMovesUntilStrike,
      bossStunnedMoves: this.bossStunnedMoves,
      bellShieldsLeft: this.bellShieldsLeft,
      comboWindowMs: this.getComboWindowMs(),
    };
  }

  getComboState(): { combo: number; comboRemainingMs: number } {
    return {
      combo: this.combo,
      comboRemainingMs: this.comboRemainingMs,
    };
  }

  getProgress(): PlayerProgress {
    return cloneProgressPayload(this.progress);
  }

  /** Replace progress cleanly (e.g., first-launch locale setup) without stale state. */
  setInitialProgress(progress: PlayerProgress): void {
    this.progress = cloneProgressPayload(progress);
    this.audio.setEnabled(this.progress.soundEnabled);
    this.music.setEnabled(this.progress.musicEnabled);
    this.haptics.setEnabled(this.progress.hapticsEnabled);
    this.persistProgress();
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
  }

  startLevel(levelId?: number): void {
    const targetId = Math.max(1, Math.floor(levelId ?? this.progress.highestLevel));
    const def = generateLevel(targetId);
    const isBreakthrough = this.progress.pendingBreakthrough && targetId >= this.progress.highestLevel;
    const decoratedDef: LevelDefinition = {
      ...def,
      isBreakthroughTrial: isBreakthrough,
    };
    this.resetRunState(decoratedDef, isBreakthrough, true);
    this.emit({ type: 'level_started', levelDef: this.levelDef, isRestart: false });
  }

  /** Advance from a completed stage to the next frontier stage, honoring interstitial pacing. */
  advanceToNextLevel(nowMs?: number): void {
    const completedLevelId = this.levelDef.id;
    const isDaily = Boolean(this.levelDef.isDaily);
    const isBossContext = Boolean(this.levelDef.isBossStage || this.isBreakthroughTrial);
    const targetId = this.progress.highestLevel;
    if (!isDaily && !this.isBreakthroughContext()) {
      const shown = this.ads.maybeShowInterstitial({
        levelId: completedLevelId,
        levelsSinceLastAd: this.levelsSinceLastAd,
        nowMs: nowMs ?? this.now(),
        isBreakthroughContext: this.isBreakthroughContext(),
        isBossContext,
      });
      if (shown) {
        this.levelsSinceLastAd = 0;
      }
    }
    this.startLevel(targetId);
  }

  startDailyChallenge(dateStr?: string): void {
    const targetDate = dateStr ?? getTodayIsoDate(this.now());
    const def = generateDailyLevel(targetDate);
    this.resetRunState(def, false, true);
    this.emit({ type: 'level_started', levelDef: this.levelDef, isRestart: false });
  }

  startCustomBoard(def: LevelDefinition): void {
    const clonedDef: LevelDefinition = {
      ...def,
      board: cloneBoard(def.board),
    };
    const isBreakthrough =
      clonedDef.isBreakthroughTrial !== undefined
        ? Boolean(clonedDef.isBreakthroughTrial)
        : this.progress.pendingBreakthrough &&
          !clonedDef.isDaily &&
          clonedDef.id >= this.progress.highestLevel;
    clonedDef.isBreakthroughTrial = isBreakthrough;
    this.resetRunState(clonedDef, isBreakthrough, true);
    this.emit({ type: 'level_started', levelDef: this.levelDef, isRestart: false });
  }

  tapTile(tileId: number, nowMs?: number): TapResult {
    if (this.hammerMode) {
      if (this.status !== 'playing' && this.status !== 'deadlocked') {
        return { accepted: false, reason: 'not_playing' };
      }
      if (this.animatingTileIds.has(tileId)) {
        return { accepted: false, reason: 'animating' };
      }
      const hammerOutcome = this.useHammerOnTile(tileId, nowMs);
      if (hammerOutcome.status === 'invalid') {
        return { accepted: false, reason: 'invalid', moveStatus: 'invalid', hammerOutcome };
      }
      return { accepted: true, moveStatus: 'cleared', hammerOutcome };
    }

    if (this.status !== 'playing') {
      return { accepted: false, reason: 'not_playing' };
    }
    if (this.animatingTileIds.has(tileId)) {
      return { accepted: false, reason: 'animating' };
    }

    const target = this.board.tiles.find((t) => t.id === tileId);
    const outcome = applyTileTap(this.board, tileId);

    if (outcome.status === 'invalid' || !target) {
      return { accepted: false, reason: 'invalid', moveStatus: 'invalid', outcome };
    }

    this.idleMs = 0;
    this.hintPulseActive = false;

    if (outcome.status === 'frozen_tap') {
      this.mascotMood = 'curious';
      this.audio.playFrozenClink();
      this.haptics.light();
      this.emit({ type: 'tile_frozen_tap', tileId });
      return { accepted: true, moveStatus: 'frozen_tap', outcome };
    }

    if (outcome.status === 'seal_tap') {
      this.mascotMood = 'curious';
      this.audio.playBlocked();
      this.haptics.light();
      this.emit({ type: 'tile_seal_tap', tileId });
      return { accepted: true, moveStatus: 'seal_tap', outcome };
    }

    if (outcome.status === 'armored_tap') {
      this.mascotMood = 'curious';
      this.audio.playFrozenClink();
      this.haptics.light();
      this.emit({ type: 'tile_armored_tap', tileId });
      return { accepted: true, moveStatus: 'armored_tap', outcome };
    }

    if (outcome.status === 'boss_locked_tap') {
      this.mascotMood = 'curious';
      this.audio.playFrozenClink();
      this.haptics.light();
      this.emit({ type: 'tile_boss_locked_tap', tileId });
      return { accepted: true, moveStatus: 'boss_locked_tap', outcome };
    }

    if (outcome.status === 'blocked') {
      this.hearts = Math.max(0, this.hearts - 1);
      this.mistakesThisLevel += 1;
      this.combo = 0;
      this.comboRemainingMs = 0;
      this.lastPraise = null;
      this.mascotMood = this.hearts <= 1 ? 'worried' : 'idle';
      this.audio.playBlocked();
      this.haptics.error();
      this.music.setTension(this.combo, this.feverActive);

      if (target.dir) {
        this.emit({
          type: 'tile_blocked',
          tileId,
          dir: target.dir,
          hearts: this.hearts,
        });
      }

      if (this.hearts === 0) {
        this.status = 'lost';
        this.music.setTension(this.combo, this.feverActive);
        this.emit({ type: 'level_lost', levelId: this.levelDef.id });
      }

      return { accepted: true, moveStatus: 'blocked', outcome };
    }

    // status === 'cleared'
    const linkedPartner =
      outcome.linkedClearedId !== null
        ? this.board.tiles.find((t) => t.id === outcome.linkedClearedId)
        : undefined;

    this.undoStack.push({
      board: cloneBoard(this.board),
      tilesCleared: this.tilesCleared,
      frozenThawedCount: this.frozenThawedCount,
      spinnersClearedCount: this.spinnersClearedCount,
      sealsShatteredCount: this.sealsShatteredCount,
      bossMovesUntilStrike: this.bossMovesUntilStrike,
      bossStunnedMoves: this.bossStunnedMoves,
    });

    this.animatingTileIds.add(tileId);
    this.board = outcome.nextBoard;
    this.activeHintTileId = null;

    this.tilesCleared += outcome.linkedClearedId !== null ? 2 : 1;
    this.frozenThawedCount += outcome.thawedIds.length;
    if (target.spinner) {
      this.spinnersClearedCount += 1;
    }
    if (linkedPartner?.spinner) {
      this.spinnersClearedCount += 1;
    }
    this.sealsShatteredCount += outcome.shatteredSealIds.length;

    const bonuses = getRelicBonuses(this.progress.relics);
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboRemainingMs = this.getComboWindowMs();
    this.lastPraise = resolvePraiseFeedback(this.combo, outcome.newlyFreedCount);

    let feverJustStarted = false;
    if (!this.feverActive) {
      this.feverCharge = Math.min(
        100,
        this.feverCharge + FEVER_CHARGE_PER_CLEAR * bonuses.feverChargeMult,
      );
      if (this.feverCharge >= 100) {
        this.feverActive = true;
        this.feverRemainingMs = FEVER_DURATION_MS;
        this.feverCharge = 100;
        this.feverTriggeredThisLevel = true;
        feverJustStarted = true;
      }
    }

    this.audio.playClear(this.combo);
    if (outcome.clearedRows.length > 0 && outcome.clearedCols.length > 0) {
      this.audio.playLineClearSpectacle('both');
    } else if (outcome.clearedRows.length > 0) {
      this.audio.playLineClearSpectacle('koi');
    } else if (outcome.clearedCols.length > 0) {
      this.audio.playLineClearSpectacle('sword');
    }
    this.music.setTension(this.combo, this.feverActive);
    this.haptics.light();
    if (
      outcome.thawedIds.length > 0 ||
      outcome.shatteredSealIds.length > 0 ||
      outcome.armorCrackedIds.length > 0 ||
      outcome.bossUnlockedIds.length > 0
    ) {
      this.audio.playShatter();
      if (outcome.shatteredSealIds.length > 0) {
        this.haptics.heavy();
      } else {
        this.haptics.medium();
      }
    }

    const won = isBoardWon(this.board);

    let countdownExploded = false;
    let lostFromCountdown = false;
    if (outcome.countdownExplodedIds.length > 0) {
      countdownExploded = true;
      this.hearts = Math.max(0, this.hearts - 1);
      this.mistakesThisLevel += 1;
      this.audio.playBlocked();
      this.haptics.error();
      if (!won && this.hearts <= 0) {
        lostFromCountdown = true;
        this.status = 'lost';
        this.mascotMood = 'worried';
      }
    }

    let queuedBossEvent: SessionEvent | null = null;
    if (Boolean(this.levelDef.isBossStage) && !won && !lostFromCountdown) {
      if (feverJustStarted) {
        this.bossStunnedMoves = BOSS_STUN_TURNS;
        this.bossMovesUntilStrike = BOSS_STRIKE_INTERVAL;
        const clearedLocks = clearAllBossLocks(this.board);
        this.board = clearedLocks.nextBoard;
        queuedBossEvent = {
          type: 'boss_stunned',
          turns: BOSS_STUN_TURNS,
          unlockedIds: clearedLocks.unlockedIds,
          board: cloneBoard(this.board),
        };
      } else if (this.bossStunnedMoves > 0) {
        this.bossStunnedMoves -= 1;
      } else if (this.combo < 3) {
        this.bossMovesUntilStrike -= 1;
        if (this.bossMovesUntilStrike <= 0) {
          this.bossMovesUntilStrike = BOSS_STRIKE_INTERVAL;
          if (this.bellShieldsLeft > 0) {
            this.bellShieldsLeft -= 1;
            queuedBossEvent = {
              type: 'boss_strike_blocked',
              shieldsRemaining: this.bellShieldsLeft,
            };
          } else {
            const strike = applyBossCounterLock(
              this.board,
              this.tilesCleared + this.levelDef.seed,
            );
            if (strike.lockedTileId !== null) {
              this.board = strike.nextBoard;
              queuedBossEvent = {
                type: 'boss_counter_strike',
                lockedTileId: strike.lockedTileId,
                board: cloneBoard(this.board),
              };
            }
          }
        }
      }
    }

    const deadlocked = !won && !lostFromCountdown && isDeadlocked(this.board);

    if (won) {
      this.completeLevelWin(nowMs);
    } else if (lostFromCountdown) {
      this.mascotMood = 'worried';
      this.music.setTension(this.combo, this.feverActive);
    } else if (deadlocked) {
      this.status = 'deadlocked';
      this.combo = 0;
      this.comboRemainingMs = 0;
      this.mascotMood = 'worried';
      this.music.setTension(this.combo, this.feverActive);
    } else if (countdownExploded) {
      this.mascotMood = 'worried';
    } else if (feverJustStarted) {
      this.mascotMood = 'fever';
    } else if (this.combo >= 8) {
      this.mascotMood = 'ecstatic';
    } else if (this.feverActive) {
      this.mascotMood = 'fever';
    } else {
      this.mascotMood =
        this.combo >= 4 || outcome.newlyFreedCount >= 3 ? 'ecstatic' : 'happy';
    }

    this.emit({
      type: 'tile_cleared',
      tileId,
      dir: target.dir ?? 'up',
      outcome,
      combo: this.combo,
      praise: this.lastPraise ? { ...this.lastPraise } : null,
      lightningStrikeIds: [...outcome.lightningStrikeIds],
      usedPortalId: outcome.usedPortalId,
      clearedRows: [...outcome.clearedRows],
      clearedCols: [...outcome.clearedCols],
    });

    if (feverJustStarted) {
      this.emit({ type: 'fever_started', durationMs: FEVER_DURATION_MS });
    }

    if (countdownExploded) {
      this.emit({
        type: 'countdown_exploded',
        tileIds: [...outcome.countdownExplodedIds],
        hearts: this.hearts,
      });
    }

    if (queuedBossEvent) {
      this.emit(queuedBossEvent);
    }

    if (won && this.lastReward) {
      this.emit({ type: 'level_won', result: this.lastReward });
    } else if (lostFromCountdown) {
      this.emit({ type: 'level_lost', levelId: this.levelDef.id });
    } else if (deadlocked) {
      this.emit({ type: 'deadlocked' });
    }

    return { accepted: true, moveStatus: 'cleared', outcome };
  }

  completeTileAnimation(tileId: number): void {
    if (!this.animatingTileIds.has(tileId)) {
      return;
    }
    this.animatingTileIds.delete(tileId);
    this.emit({ type: 'tile_animation_completed', tileId });
  }

  tick(dtMs: number): void {
    if (dtMs <= 0 || this.status !== 'playing') {
      return;
    }

    if (this.feverActive) {
      this.feverRemainingMs = Math.max(0, this.feverRemainingMs - dtMs);
      if (this.feverRemainingMs === 0) {
        this.feverActive = false;
        this.feverCharge = 0;
        if (this.mascotMood === 'fever') {
          this.mascotMood = this.hearts <= 1 ? 'worried' : this.combo > 0 ? 'happy' : 'idle';
        }
        this.music.setTension(this.combo, this.feverActive);
        this.emit({ type: 'fever_ended' });
      }
    }

    if (this.combo > 0) {
      this.comboRemainingMs = Math.max(0, this.comboRemainingMs - dtMs);
      if (this.comboRemainingMs === 0) {
        this.combo = 0;
        this.lastPraise = null;
        if (!this.feverActive) {
          this.mascotMood = this.hearts === 1 ? 'worried' : 'idle';
        }
        this.music.setTension(this.combo, this.feverActive);
        this.emit({ type: 'combo_expired' });
      }
    }

    this.idleMs += dtMs;
    if (!this.hintPulseActive && this.idleMs >= IDLE_HINT_PULSE_MS) {
      this.hintPulseActive = true;
      this.emit({ type: 'hint_pulse' });
    }
  }

  async useUndo(): Promise<boolean> {
    if (this.undoInFlight) {
      return false;
    }
    if (this.undoStack.length === 0) {
      return false;
    }
    if (this.status !== 'playing' && this.status !== 'deadlocked') {
      return false;
    }

    const wasDeadlocked = this.status === 'deadlocked';
    const runId = this.runId;

    this.undoInFlight = true;
    try {
      if (!wasDeadlocked) {
        if (this.freeUndosLeft > 0) {
          this.freeUndosLeft -= 1;
        } else {
          const res = await this.ads.showRewarded('undo');
          const postStatus: SessionStatus = this.status;
          if (
            !res.rewarded ||
            runId !== this.runId ||
            this.undoStack.length === 0 ||
            (postStatus !== 'playing' && postStatus !== 'deadlocked')
          ) {
            return false;
          }
        }
      }

      const snapshot = this.undoStack.pop()!;
      this.board = cloneBoard(snapshot.board);
      this.tilesCleared = snapshot.tilesCleared;
      this.frozenThawedCount = snapshot.frozenThawedCount;
      this.spinnersClearedCount = snapshot.spinnersClearedCount;
      this.sealsShatteredCount = snapshot.sealsShatteredCount;
      this.bossMovesUntilStrike = snapshot.bossMovesUntilStrike;
      this.bossStunnedMoves = snapshot.bossStunnedMoves;

      this.animatingTileIds.clear();
      this.activeHintTileId = null;
      this.idleMs = 0;
      this.hintPulseActive = false;
      this.combo = 0;
      this.comboRemainingMs = 0;
      this.lastPraise = null;
      if (this.hammerMode) {
        this.hammerMode = false;
        this.emit({ type: 'hammer_mode_changed', active: false });
      }

      this.status = isDeadlocked(this.board) ? 'deadlocked' : 'playing';
      this.mascotMood =
        this.status === 'deadlocked' ? 'worried' : this.hearts <= 1 ? 'worried' : 'idle';

      this.haptics.light();
      this.music.setTension(this.combo, this.feverActive);
      this.emit({ type: 'undo', board: cloneBoard(this.board) });
      return true;
    } finally {
      this.undoInFlight = false;
    }
  }

  async useHint(): Promise<number | null> {
    if (this.status !== 'playing' && this.status !== 'deadlocked') {
      return null;
    }

    const winningTileId = findWinningMove(this.board);
    if (winningTileId === null) {
      return null;
    }

    const runId = this.runId;
    if (this.progress.hintsRemaining > 0) {
      this.progress = {
        ...this.progress,
        hintsRemaining: this.progress.hintsRemaining - 1,
      };
      this.persistProgress();
      this.emit({ type: 'progress_changed', progress: this.getProgress() });
    } else {
      const res = await this.ads.showRewarded('hint');
      if (!res.rewarded || runId !== this.runId || this.status !== 'playing') {
        return null;
      }
    }

    this.activeHintTileId = winningTileId;
    this.idleMs = 0;
    this.hintPulseActive = false;
    this.haptics.light();
    this.emit({ type: 'hint_shown', tileId: winningTileId });
    return winningTileId;
  }

  /**
   * Toggle Jade Hammer targeting mode. If hammersRemaining === 0 when turning on,
   * presents the 'hammer' rewarded ad placement and grants +1 hammer on completion.
   */
  async toggleHammerMode(): Promise<boolean> {
    if (this.status !== 'playing' && this.status !== 'deadlocked') {
      return false;
    }
    if (this.hammerMode) {
      this.hammerMode = false;
      this.emit({ type: 'hammer_mode_changed', active: false });
      return false;
    }

    if (this.progress.hammersRemaining > 0) {
      this.hammerMode = true;
      this.haptics.light();
      this.emit({ type: 'hammer_mode_changed', active: true });
      return true;
    }

    if (this.hammerAdInFlight) {
      return false;
    }

    const runId = this.runId;
    this.hammerAdInFlight = true;
    try {
      const res = await this.ads.showRewarded('hammer');
      const postStatus: SessionStatus = this.status;
      if (
        !res.rewarded ||
        runId !== this.runId ||
        (postStatus !== 'playing' && postStatus !== 'deadlocked')
      ) {
        return false;
      }

      this.progress = {
        ...this.progress,
        hammersRemaining: this.progress.hammersRemaining + 1,
      };
      this.persistProgress();
      this.emit({ type: 'progress_changed', progress: this.getProgress() });

      this.hammerMode = true;
      this.haptics.medium();
      this.emit({ type: 'hammer_mode_changed', active: true });
      return true;
    } finally {
      this.hammerAdInFlight = false;
    }
  }

  /**
   * Strike a single tile directly with the Jade Hammer: thaws frozen tiles or shatters
   * any thawed arrow/seal, consuming 1 hammer and pushing an undo snapshot.
   */
  useHammerOnTile(tileId: number, nowMs?: number): HammerOutcome {
    if (
      (this.status !== 'playing' && this.status !== 'deadlocked') ||
      this.animatingTileIds.has(tileId) ||
      this.progress.hammersRemaining <= 0
    ) {
      return {
        status: 'invalid',
        nextBoard: cloneBoard(this.board),
        targetTileId: tileId,
        newlyFreedCount: 0,
      };
    }

    const target = this.board.tiles.find((t) => t.id === tileId);
    const outcome = applyHammerToTile(this.board, tileId);
    if (outcome.status === 'invalid' || !target) {
      return outcome;
    }

    this.undoStack.push({
      board: cloneBoard(this.board),
      tilesCleared: this.tilesCleared,
      frozenThawedCount: this.frozenThawedCount,
      spinnersClearedCount: this.spinnersClearedCount,
      sealsShatteredCount: this.sealsShatteredCount,
      bossMovesUntilStrike: this.bossMovesUntilStrike,
      bossStunnedMoves: this.bossStunnedMoves,
    });

    this.progress = {
      ...this.progress,
      hammersRemaining: Math.max(0, this.progress.hammersRemaining - 1),
    };
    this.persistProgress();
    this.emit({ type: 'progress_changed', progress: this.getProgress() });

    if (this.hammerMode) {
      this.hammerMode = false;
      this.emit({ type: 'hammer_mode_changed', active: false });
    }

    this.board = outcome.nextBoard;
    this.activeHintTileId = null;
    this.idleMs = 0;
    this.hintPulseActive = false;

    if (outcome.status === 'thawed') {
      this.frozenThawedCount += 1;
    } else if (target.kind === 'seal') {
      this.sealsShatteredCount += 1;
    } else {
      this.tilesCleared += 1;
      if (target.spinner) {
        this.spinnersClearedCount += 1;
      }
    }

    this.audio.playShatter();
    this.haptics.heavy();

    const won = isBoardWon(this.board);
    const deadlocked = !won && isDeadlocked(this.board);

    if (won) {
      this.completeLevelWin(nowMs);
    } else if (deadlocked) {
      this.status = 'deadlocked';
      this.mascotMood = 'worried';
    } else {
      this.status = 'playing';
      this.mascotMood = this.feverActive ? 'fever' : 'happy';
    }

    this.emit({
      type: 'hammer_used',
      tileId,
      action: outcome.status,
      board: cloneBoard(this.board),
    });

    if (won && this.lastReward) {
      this.emit({ type: 'level_won', result: this.lastReward });
    } else if (deadlocked) {
      this.emit({ type: 'deadlocked' });
    }

    return outcome;
  }

  /**
   * Re-orient remaining thawed arrows into a guaranteed-solvable board layout.
   * Watches the 'shuffle' rewarded ad if shufflesRemaining === 0.
   */
  async useShuffle(seed?: number): Promise<boolean> {
    if (this.shuffleInFlight) {
      return false;
    }
    if ((this.status !== 'playing' && this.status !== 'deadlocked') || isBoardWon(this.board)) {
      return false;
    }

    const runId = this.runId;
    this.shuffleInFlight = true;
    try {
      let grantedViaAd = false;
      if (this.progress.shufflesRemaining === 0) {
        const res = await this.ads.showRewarded('shuffle');
        const postStatus: SessionStatus = this.status;
        if (
          !res.rewarded ||
          runId !== this.runId ||
          (postStatus !== 'playing' && postStatus !== 'deadlocked') ||
          isBoardWon(this.board)
        ) {
          return false;
        }
        this.progress = {
          ...this.progress,
          shufflesRemaining: this.progress.shufflesRemaining + 1,
        };
        grantedViaAd = true;
      }

      const shuffleSeed =
        seed ??
        ((this.levelDef.seed ^
          Math.imul(this.tilesCleared + 1, 2654435761) ^
          Math.imul(this.undoStack.length + 1, 1013904223)) >>>
          0);
      const outcome = shuffleBoardToSolvable(this.board, shuffleSeed);
      if (!outcome.shuffled) {
        if (grantedViaAd) {
          this.persistProgress();
          this.emit({ type: 'progress_changed', progress: this.getProgress() });
        }
        return false;
      }

      this.undoStack.push({
        board: cloneBoard(this.board),
        tilesCleared: this.tilesCleared,
        frozenThawedCount: this.frozenThawedCount,
        spinnersClearedCount: this.spinnersClearedCount,
        sealsShatteredCount: this.sealsShatteredCount,
        bossMovesUntilStrike: this.bossMovesUntilStrike,
        bossStunnedMoves: this.bossStunnedMoves,
      });

      this.progress = {
        ...this.progress,
        shufflesRemaining: Math.max(0, this.progress.shufflesRemaining - 1),
      };
      this.persistProgress();
      this.emit({ type: 'progress_changed', progress: this.getProgress() });

      if (this.hammerMode) {
        this.hammerMode = false;
        this.emit({ type: 'hammer_mode_changed', active: false });
      }

      this.board = outcome.nextBoard;
      this.animatingTileIds.clear();
      this.activeHintTileId = null;
      this.idleMs = 0;
      this.hintPulseActive = false;

      this.status = isDeadlocked(this.board) ? 'deadlocked' : 'playing';
      this.mascotMood =
        this.status === 'deadlocked' ? 'worried' : this.feverActive ? 'fever' : 'happy';

      this.haptics.medium();
      this.emit({
        type: 'board_shuffled',
        board: cloneBoard(this.board),
        changedTileIds: [...outcome.changedTileIds],
      });
      return true;
    } finally {
      this.shuffleInFlight = false;
    }
  }

  async reviveWithAd(): Promise<boolean> {
    if (this.status !== 'lost') {
      return false;
    }

    const runId = this.runId;
    const res = await this.ads.showRewarded('revive');
    if (!res.rewarded || runId !== this.runId || this.status !== 'lost') {
      return false;
    }

    this.hearts = REVIVE_HEARTS;
    this.status = isDeadlocked(this.board) ? 'deadlocked' : 'playing';
    this.mascotMood = this.status === 'deadlocked' ? 'worried' : 'happy';
    this.idleMs = 0;
    this.hintPulseActive = false;
    this.haptics.medium();
    this.emit({ type: 'revived', hearts: this.hearts });
    return true;
  }

  async claimDoubleQi(): Promise<boolean> {
    if (this.status !== 'won' || !this.lastReward || !this.canClaimDoubleQi) {
      return false;
    }

    const runId = this.runId;
    const res = await this.ads.showRewarded('double_qi');
    if (!res.rewarded || runId !== this.runId || !this.canClaimDoubleQi) {
      return false;
    }

    const bonus = applyDoubleQiBonus(
      this.progress,
      this.lastReward.reward.qi,
      this.lastReward.reward.spiritStones,
    );

    this.progress = bonus.nextProgress;
    this.canClaimDoubleQi = false;
    this.lastReward = {
      ...this.lastReward,
      nextProgress: this.progress,
      subTierAdvanced: this.lastReward.subTierAdvanced || bonus.subTierAdvanced,
      breakthroughArmed: this.lastReward.breakthroughArmed || bonus.breakthroughArmed,
    };

    this.persistProgress();
    this.audio.playChestOpen();
    this.haptics.medium();
    this.emit({ type: 'double_qi_claimed', result: bonus });
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return true;
  }

  async restartLevel(nowMs?: number): Promise<void> {
    const isFirstRestart = this.restartCount === 0;
    this.restartCount += 1;

    const shown = this.ads.maybeShowInterstitial({
      levelId: this.levelDef.id,
      levelsSinceLastAd: this.levelsSinceLastAd,
      nowMs: nowMs ?? this.now(),
      isBreakthroughContext: this.isBreakthroughContext(),
      isBossContext: Boolean(this.levelDef.isBossStage || this.isBreakthroughTrial),
      isFirstRestart,
    });
    if (shown) {
      this.levelsSinceLastAd = 0;
    }

    this.resetRunState(this.initialLevelDef, this.isBreakthroughTrial, false);
    this.emit({ type: 'level_started', levelDef: this.levelDef, isRestart: true });
  }

  equipTheme(themeId: ThemeId): boolean {
    if (!this.progress.unlockedThemes.includes(themeId)) {
      return false;
    }
    this.progress = {
      ...this.progress,
      equippedTheme: themeId,
    };
    this.persistProgress();
    this.haptics.light();
    this.emit({ type: 'theme_changed', themeId });
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return true;
  }

  buyOrEquipTrail(trailId: TrailId): boolean {
    const res = purchaseTrail(this.progress, trailId);
    if (!res.ok) {
      return false;
    }
    this.progress = res.nextProgress;
    this.persistProgress();
    this.haptics.light();
    this.emit({ type: 'trail_changed', trailId });
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return true;
  }

  buyStreakFreezeWithStones(): boolean {
    const res = purchaseStreakFreeze(this.progress);
    if (!res.ok) {
      return false;
    }
    this.progress = res.nextProgress;
    this.persistProgress();
    this.haptics.medium();
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return true;
  }

  /** Upgrade a Passive Spirit Relic (Pháp Bảo Bị Động) using Spirit Stones and persist. */
  upgradeRelic(relicId: RelicId): RelicUpgradeResult {
    const res = upgradeRelicProgress(this.progress, relicId);
    if (!res.ok) {
      return res;
    }
    this.progress = res.nextProgress;
    this.persistProgress();
    this.audio.playChestOpen();
    this.haptics.medium();
    this.emit({ type: 'relic_upgraded', relicId, newLevel: res.newLevel });
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return {
      ...res,
      nextProgress: this.getProgress(),
    };
  }

  async earnStreakFreezeWithAd(): Promise<boolean> {
    const res = await this.ads.showRewarded('streak_freeze');
    if (!res.rewarded) {
      return false;
    }
    this.progress = {
      ...this.progress,
      streakFreezes: this.progress.streakFreezes + 1,
    };
    this.persistProgress();
    this.haptics.medium();
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return true;
  }

  claimChest(milestoneLevel: number): MilestoneChestResult {
    const res = claimMilestoneChest(this.progress, milestoneLevel);
    if (!res.ok) {
      return res;
    }
    this.progress = res.nextProgress;
    this.persistProgress();
    this.audio.playChestOpen();
    this.haptics.medium();
    this.emit({ type: 'chest_claimed', milestoneLevel, result: res });
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return res;
  }

  claimStarChest(): StarChestResult {
    const res = claimStarChestProgress(this.progress);
    if (!res.claimed) {
      return res;
    }
    this.progress = res.progress;
    this.persistProgress();
    this.audio.playChestOpen();
    this.haptics.medium();
    this.emit({
      type: 'star_chest_claimed',
      stones: res.spiritStones,
      hints: res.hints,
      hammers: res.hammers,
      shuffles: res.shuffles,
    });
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return {
      ...res,
      progress: this.getProgress(),
    };
  }

  canSpinAlchemyFree(todayIso?: string): boolean {
    return canSpinAlchemyFreeProgress(this.progress, todayIso ?? getTodayIsoDate(this.now()));
  }

  canSpinAlchemyAd(todayIso?: string): boolean {
    return canSpinAlchemyAdProgress(this.progress, todayIso ?? getTodayIsoDate(this.now()));
  }

  async spinAlchemyFurnace(
    slotIndexOverride?: number,
    todayIsoOverride?: string,
  ): Promise<AlchemySpinResult | null> {
    const todayIso = todayIsoOverride ?? getTodayIsoDate(this.now());
    const isFree = this.canSpinAlchemyFree(todayIso);
    const isAd = !isFree && this.canSpinAlchemyAd(todayIso);
    if (!isFree && !isAd) {
      return null;
    }

    if (isAd) {
      const adRes = await this.ads.showRewarded('alchemy_spin');
      if (!adRes.rewarded) {
        return null;
      }
    }

    const slotIndex =
      slotIndexOverride !== undefined
        ? slotIndexOverride
        : Math.floor(Math.random() * ALCHEMY_REWARDS.length);
    const res = spinAlchemyFurnaceProgress(this.progress, todayIso, slotIndex, isAd);
    if (!res.spun) {
      return null;
    }

    this.progress = res.progress;
    this.persistProgress();
    this.audio.playChestOpen();
    this.haptics.medium();
    this.emit({
      type: 'alchemy_spun',
      slotIndex: res.slotIndex,
      reward: { ...res.reward },
    });
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return {
      ...res,
      progress: this.getProgress(),
    };
  }

  getWeeklyBracket(now?: Date): WeeklyBracketSnapshot {
    const evalDate = now ?? new Date(this.now());
    return buildWeeklyBracket(this.progress, evalDate);
  }

  syncWeeklyRollover(now?: Date): PlayerProgress {
    const evalDate = now ?? new Date(this.now());
    const synced = syncWeeklyLeagueRollover(this.progress, evalDate);
    if (synced !== this.progress) {
      this.progress = cloneProgressPayload(synced);
      this.persistProgress();
      this.emit({ type: 'progress_changed', progress: this.getProgress() });
    }
    return this.getProgress();
  }

  /** Allow the player to customize their Weekly League display name once, persisting if valid. */
  renamePlayerOnce(rawName: string): RenameResult {
    const res = renamePlayerOnceProgress(this.progress, rawName);
    if (!res.ok || !res.playerName) {
      return res;
    }
    this.progress = cloneProgressPayload(res.nextProgress);
    this.persistProgress();
    this.haptics.medium();
    this.emit({ type: 'player_renamed', playerName: res.playerName });
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return {
      ...res,
      nextProgress: this.getProgress(),
    };
  }

  claimWeeklyReward(): ClaimWeeklyRewardResult {
    const res = claimWeeklyLeagueReward(this.progress);
    if (!res.ok) {
      return res;
    }
    this.progress = cloneProgressPayload(res.nextProgress);
    this.persistProgress();
    this.audio.playChestOpen();
    this.haptics.medium();
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return {
      ...res,
      nextProgress: this.getProgress(),
    };
  }

  setLocale(locale: Locale): boolean {
    if (!SUPPORTED_LOCALES.includes(locale)) {
      return false;
    }
    this.progress = {
      ...this.progress,
      locale,
    };
    this.persistProgress();
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return true;
  }

  toggleLocale(): Locale {
    const nextLocale: Locale = this.progress.locale === 'vi' ? 'en' : 'vi';
    this.progress = {
      ...this.progress,
      locale: nextLocale,
    };
    this.persistProgress();
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return nextLocale;
  }

  toggleSound(): boolean {
    const next = !this.progress.soundEnabled;
    this.audio.setEnabled(next);
    this.progress = {
      ...this.progress,
      soundEnabled: next,
    };
    this.persistProgress();
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return next;
  }

  setMusicEnabled(enabled: boolean): void {
    this.music.setEnabled(enabled);
    this.progress = {
      ...this.progress,
      musicEnabled: enabled,
    };
    this.persistProgress();
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
  }

  setMusicContext(mode: MusicMode, levelId?: number): void {
    this.music.setContext(mode, levelId);
    if (mode === 'home') {
      this.music.setTension(0, false);
    }
  }

  toggleHaptics(): boolean {
    const next = !this.progress.hapticsEnabled;
    this.haptics.setEnabled(next);
    this.progress = {
      ...this.progress,
      hapticsEnabled: next,
    };
    this.persistProgress();
    this.emit({ type: 'progress_changed', progress: this.getProgress() });
    return next;
  }

  private resetRunState(
    def: LevelDefinition,
    isBreakthrough: boolean,
    resetRestartCounter: boolean,
  ): void {
    this.runId += 1;
    this.initialLevelDef = { ...def, board: cloneBoard(def.board) };
    this.levelDef = { ...def, board: cloneBoard(def.board) };
    this.board = cloneBoard(def.board);
    this.isBreakthroughTrial = isBreakthrough;

    if (resetRestartCounter) {
      this.restartCount = 0;
    }

    this.hearts = INITIAL_HEARTS;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboRemainingMs = 0;

    const bonuses = getRelicBonuses(this.progress.relics);
    this.freeUndosLeft = FREE_UNDOS_PER_LEVEL + bonuses.extraFreeUndos;
    if (bonuses.countdownGraceMoves > 0) {
      for (const tile of this.board.tiles) {
        if (tile.countdown != null && tile.countdown > 0) {
          tile.countdown += bonuses.countdownGraceMoves;
        }
      }
    }
    this.bossMovesUntilStrike = def.isBossStage ? BOSS_STRIKE_INTERVAL : 0;
    this.bossStunnedMoves = 0;
    this.bellShieldsLeft = bonuses.bossShieldCharges;

    this.undoStack = [];
    this.animatingTileIds.clear();

    this.status = isDeadlocked(this.board) ? 'deadlocked' : 'playing';
    this.activeHintTileId = def.tutorialHintTileId ?? null;
    this.hintPulseActive = false;
    this.mascotMood = this.status === 'deadlocked' ? 'worried' : 'idle';
    this.lastPraise = null;
    this.lastReward = null;
    this.lastLeaderboardDelta = null;
    this.canClaimDoubleQi = false;
    this.idleMs = 0;
    this.levelStartMs = this.now();

    this.tilesCleared = 0;
    this.frozenThawedCount = 0;
    this.spinnersClearedCount = 0;
    this.sealsShatteredCount = 0;
    this.mistakesThisLevel = 0;

    this.feverCharge = 0;
    this.feverActive = false;
    this.feverRemainingMs = 0;
    this.feverTriggeredThisLevel = false;
    this.hammerMode = false;

    this.music.setContext(def.isBossStage ? 'boss' : 'stage', def.id);
    this.music.setTension(0, false);
  }

  private getComboWindowMs(): number {
    return COMBO_WINDOW_MS + getRelicBonuses(this.progress.relics).comboWindowBonusMs;
  }

  private computeStarsPreview(): 1 | 2 | 3 {
    return this.mistakesThisLevel === 0 ? 3 : this.mistakesThisLevel === 1 ? 2 : 1;
  }

  private completeLevelWin(nowMs?: number): void {
    this.status = 'won';
    this.mascotMood = this.isBreakthroughTrial ? 'ascend' : 'ecstatic';
    this.comboRemainingMs = 0;
    this.feverRemainingMs = 0;
    this.music.setTension(this.combo, this.feverActive);

    const endMs = nowMs ?? this.now();
    const durationSec = Math.max(0.1, (endMs - this.levelStartMs) / 1000);
    const completion = applyLevelCompletion(this.progress, {
      levelId: this.levelDef.id,
      tilesCleared: this.tilesCleared,
      maxCombo: this.maxCombo,
      heartsLeft: this.hearts,
      durationSec,
      mistakes: this.mistakesThisLevel,
      feverTriggered: this.feverTriggeredThisLevel,
      frozenThawed: this.frozenThawedCount,
      spinnersCleared: this.spinnersClearedCount,
      sealsShattered: this.sealsShatteredCount,
      isDaily: Boolean(this.levelDef.isDaily),
      dailyDate: this.levelDef.dailyDate,
      isBreakthrough: this.isBreakthroughTrial,
    });

    const scoreGain = calculateStageLeaderboardScore({
      levelId: this.levelDef.id,
      maxCombo: this.maxCombo,
      heartsLeft: this.hearts,
      durationSec,
      isBossStage: Boolean(this.levelDef.isBossStage),
      isBreakthrough: this.isBreakthroughTrial,
      isDaily: Boolean(this.levelDef.isDaily),
    });
    const lbWin = recordWeeklyLeagueWin(
      completion.nextProgress,
      scoreGain,
      new Date(endMs),
    );

    this.progress = lbWin.nextProgress;
    this.lastLeaderboardDelta = {
      scoreGain: lbWin.scoreGain,
      previousRank: lbWin.previousRank,
      newRank: lbWin.newRank,
      rankDelta: lbWin.rankDelta,
    };
    this.lastReward = {
      ...completion,
      nextProgress: this.progress,
    };
    this.canClaimDoubleQi = true;
    if (
      !this.isBreakthroughTrial &&
      !completion.breakthroughCompleted &&
      !completion.breakthroughArmed
    ) {
      this.levelsSinceLastAd += 1;
    }
    this.persistProgress();

    if (this.progress.weeklyLeague) {
      void this.leaderboard
        .submitWeeklyScore(
          this.progress.weeklyLeague.weeklyScore,
          this.progress.weeklyLeague.tierId,
        )
        .catch(() => false);
    }

    if (completion.breakthroughCompleted) {
      this.audio.playBreakthrough();
      this.haptics.heavy();
    } else if (this.levelDef.isBossStage) {
      this.haptics.heavy();
    } else {
      this.audio.playWin();
      this.haptics.medium();
    }
  }

  private isBreakthroughContext(): boolean {
    return (
      this.isBreakthroughTrial ||
      this.progress.pendingBreakthrough ||
      Boolean(this.lastReward?.breakthroughArmed) ||
      Boolean(this.lastReward?.breakthroughCompleted)
    );
  }

  private persistProgress(): void {
    saveProgress(this.progress, this.storageWriter);
  }

  private emit(event: SessionEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}
