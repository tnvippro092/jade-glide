import { AdService } from '../core/ads/AdService';
import { AudioEngine } from '../core/audio/AudioEngine';
import { HapticsService } from '../core/haptics/HapticsService';
import { type LeaderboardAdapter, PlayGamesAdapter } from '../core/leaderboard/PlayGamesAdapter';
import {
  type StorageReader,
  type StorageWriter,
  loadProgress,
  saveProgress,
} from '../core/storage/StorageService';
import {
  type DoubleQiResult,
  type LevelCompletionResult,
  type MilestoneChestResult,
  applyDoubleQiBonus,
  applyLevelCompletion,
  claimMilestoneChest,
  purchaseStreakFreeze,
  purchaseTrail,
} from './cultivation';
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
  type MoveOutcome,
  type MoveStatus,
  applyTileTap,
  isBoardWon,
  isDeadlocked,
} from './boardRules';
import { generateDailyLevel, generateLevel } from './generator';
import { findWinningMove } from './solver';
import {
  type BoardState,
  type Direction,
  type LevelDefinition,
  type Locale,
  type MascotMood,
  type PlayerProgress,
  type ThemeId,
  type TrailId,
  cloneBoard,
} from './types';

export const COMBO_WINDOW_MS = 3500;
export const IDLE_HINT_PULSE_MS = 8000;
export const INITIAL_HEARTS = 3;
export const REVIVE_HEARTS = 2;
export const FREE_UNDOS_PER_LEVEL = 1;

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
}

export type GameSessionState = SessionState;

export interface TapResult {
  accepted: boolean;
  reason?: 'animating' | 'not_playing' | 'invalid';
  moveStatus?: MoveStatus;
  outcome?: MoveOutcome;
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
    }
  | { type: 'tile_blocked'; tileId: number; dir: Direction; hearts: number }
  | { type: 'tile_frozen_tap'; tileId: number }
  | { type: 'tile_seal_tap'; tileId: number }
  | { type: 'tile_animation_completed'; tileId: number }
  | { type: 'undo'; board: BoardState }
  | { type: 'hint_shown'; tileId: number }
  | { type: 'hint_pulse' }
  | { type: 'combo_expired' }
  | { type: 'deadlocked' }
  | { type: 'level_won'; result: LevelCompletionResult }
  | { type: 'level_lost'; levelId: number }
  | { type: 'revived'; hearts: number }
  | { type: 'double_qi_claimed'; result: DoubleQiResult }
  | { type: 'theme_changed'; themeId: ThemeId }
  | { type: 'trail_changed'; trailId: TrailId }
  | { type: 'chest_claimed'; milestoneLevel: number; result: MilestoneChestResult }
  | { type: 'progress_changed'; progress: PlayerProgress };

export interface GameSessionDependencies {
  ads?: AdService;
  audio?: AudioEngine;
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

  private tilesCleared = 0;
  private frozenThawedCount = 0;
  private spinnersClearedCount = 0;
  private sealsShatteredCount = 0;

  constructor(deps: GameSessionDependencies = {}) {
    this.storageWriter = deps.storageWriter;
    this.now = deps.now ?? (() => Date.now());
    this.progress = deps.initialProgress
      ? cloneProgressPayload(deps.initialProgress)
      : loadProgress(deps.storageReader);

    this.ads = deps.ads ?? new AdService();
    this.audio = deps.audio ?? new AudioEngine(this.progress.soundEnabled);
    this.haptics = deps.haptics ?? new HapticsService({ enabled: this.progress.hapticsEnabled });
    this.leaderboard = deps.leaderboard ?? new PlayGamesAdapter();

    this.audio.setEnabled(this.progress.soundEnabled);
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
    const targetId = this.progress.highestLevel;
    if (!isDaily && !this.isBreakthroughContext()) {
      const shown = this.ads.maybeShowInterstitial({
        levelId: completedLevelId,
        levelsSinceLastAd: this.levelsSinceLastAd,
        nowMs: nowMs ?? this.now(),
        isBreakthroughContext: this.isBreakthroughContext(),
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
      this.audio.playFrozenClink();
      this.haptics.light();
      this.emit({ type: 'tile_frozen_tap', tileId });
      return { accepted: true, moveStatus: 'frozen_tap', outcome };
    }

    if (outcome.status === 'seal_tap') {
      this.audio.playBlocked();
      this.haptics.light();
      this.emit({ type: 'tile_seal_tap', tileId });
      return { accepted: true, moveStatus: 'seal_tap', outcome };
    }

    if (outcome.status === 'blocked') {
      this.hearts = Math.max(0, this.hearts - 1);
      this.combo = 0;
      this.comboRemainingMs = 0;
      this.lastPraise = null;
      this.mascotMood = this.hearts <= 1 ? 'worried' : 'idle';
      this.audio.playBlocked();
      this.haptics.error();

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
        this.emit({ type: 'level_lost', levelId: this.levelDef.id });
      }

      return { accepted: true, moveStatus: 'blocked', outcome };
    }

    // status === 'cleared'
    this.undoStack.push({
      board: cloneBoard(this.board),
      tilesCleared: this.tilesCleared,
      frozenThawedCount: this.frozenThawedCount,
      spinnersClearedCount: this.spinnersClearedCount,
      sealsShatteredCount: this.sealsShatteredCount,
    });

    this.animatingTileIds.add(tileId);
    this.board = outcome.nextBoard;
    this.activeHintTileId = null;

    this.tilesCleared += 1;
    this.frozenThawedCount += outcome.thawedIds.length;
    if (target.spinner) {
      this.spinnersClearedCount += 1;
    }
    this.sealsShatteredCount += outcome.shatteredSealIds.length;

    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboRemainingMs = COMBO_WINDOW_MS;
    this.lastPraise = resolvePraiseFeedback(this.combo, outcome.newlyFreedCount);

    this.audio.playClear(this.combo);
    this.haptics.light();
    if (outcome.thawedIds.length > 0 || outcome.shatteredSealIds.length > 0) {
      this.audio.playShatter();
      if (outcome.shatteredSealIds.length > 0) {
        this.haptics.heavy();
      } else {
        this.haptics.medium();
      }
    }

    const won = isBoardWon(this.board);
    const deadlocked = !won && isDeadlocked(this.board);

    if (won) {
      this.status = 'won';
      this.mascotMood = 'ecstatic';
      this.comboRemainingMs = 0;

      const endMs = nowMs ?? this.now();
      const durationSec = Math.max(0.1, (endMs - this.levelStartMs) / 1000);
      const completion = applyLevelCompletion(this.progress, {
        levelId: this.levelDef.id,
        tilesCleared: this.tilesCleared,
        maxCombo: this.maxCombo,
        heartsLeft: this.hearts,
        durationSec,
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
      if (!this.isBreakthroughTrial && !completion.breakthroughCompleted && !completion.breakthroughArmed) {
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
    } else if (deadlocked) {
      this.status = 'deadlocked';
      this.combo = 0;
      this.comboRemainingMs = 0;
      this.mascotMood = 'worried';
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
    });

    if (won && this.lastReward) {
      this.emit({ type: 'level_won', result: this.lastReward });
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

    if (this.combo > 0) {
      this.comboRemainingMs = Math.max(0, this.comboRemainingMs - dtMs);
      if (this.comboRemainingMs === 0) {
        this.combo = 0;
        this.lastPraise = null;
        this.mascotMood = this.hearts === 1 ? 'worried' : 'idle';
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

      this.animatingTileIds.clear();
      this.activeHintTileId = null;
      this.idleMs = 0;
      this.hintPulseActive = false;
      this.combo = 0;
      this.comboRemainingMs = 0;
      this.lastPraise = null;

      this.status = isDeadlocked(this.board) ? 'deadlocked' : 'playing';
      this.mascotMood =
        this.status === 'deadlocked' ? 'worried' : this.hearts <= 1 ? 'worried' : 'idle';

      this.haptics.light();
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
    this.freeUndosLeft = FREE_UNDOS_PER_LEVEL;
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
  }

  private isBreakthroughContext(): boolean {
    return (
      this.isBreakthroughTrial ||
      Boolean(this.levelDef.isBossStage) ||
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
