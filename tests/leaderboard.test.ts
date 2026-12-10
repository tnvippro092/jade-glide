import { describe, it, expect, vi } from 'vitest';
import {
  BRACKET_SIZE,
  LEAGUE_TIERS,
  PROMOTION_TOP_N,
  buildWeeklyBracket,
  calculateStageLeaderboardScore,
  claimWeeklyLeagueReward,
  createInitialWeeklyLeague,
  getIsoWeekId,
  getTimeRemainingInWeekMs,
  recordWeeklyLeagueWin,
  syncWeeklyLeagueRollover,
} from '../src/game/leaderboard';
import { PlayGamesAdapter } from '../src/core/leaderboard/PlayGamesAdapter';
import { createInitialProgress } from '../src/game/cultivation';
import { GameSession } from '../src/game/session';
import type { LevelDefinition, TileState } from '../src/game/types';

function makeTile(overrides: Partial<TileState> & { id: number; row: number; col: number }): TileState {
  return {
    dir: 'up',
    color: 'jade',
    kind: 'arrow',
    frozen: 0,
    spinner: false,
    keyColor: null,
    sealColor: null,
    ...overrides,
  };
}

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('Weekly League Leaderboard engine', () => {
  it('defines 5 canonical tiers with exact rewards and constants', () => {
    expect(PROMOTION_TOP_N).toBe(5);
    expect(BRACKET_SIZE).toBe(30);
    expect(LEAGUE_TIERS).toHaveLength(5);

    expect(LEAGUE_TIERS.map((t) => t.id)).toEqual([0, 1, 2, 3, 4]);
    expect(LEAGUE_TIERS.map((t) => t.nameVi)).toEqual([
      'Phàm Nhân Bảng',
      'Linh Bảng',
      'Địa Bảng',
      'Thiên Bảng',
      'Tiên Đế Bảng',
    ]);
    expect(LEAGUE_TIERS.map((t) => t.nameEn)).toEqual([
      'Mortal League',
      'Spirit League',
      'Earth League',
      'Heaven League',
      'Immortal League',
    ]);
    expect(LEAGUE_TIERS.map((t) => t.promotionReward)).toEqual([
      { spiritStones: 100, hints: 1 },
      { spiritStones: 150, hints: 2 },
      { spiritStones: 220, hints: 2 },
      { spiritStones: 300, hints: 3 },
      { spiritStones: 450, hints: 4 },
    ]);
  });

  it('computes UTC ISO-8601 week IDs and remaining week milliseconds accurately', () => {
    expect(getIsoWeekId(new Date('2026-12-10T05:43:23Z'))).toBe('2026-W50');
    expect(getIsoWeekId(new Date('2025-12-29T00:00:00Z'))).toBe('2026-W01');
    expect(getIsoWeekId(new Date('2021-01-01T12:00:00Z'))).toBe('2020-W53');

    // Sunday 23:59:59 UTC -> 1000ms until Monday 00:00:00 UTC
    expect(getTimeRemainingInWeekMs(new Date('2026-12-13T23:59:59.000Z'))).toBe(1000);
    // Monday 00:00:00 UTC -> full 7 days remaining
    expect(getTimeRemainingInWeekMs(new Date('2026-12-14T00:00:00.000Z'))).toBe(7 * 86_400_000);
  });

  it('calculates stage leaderboard scores including Perfect +50%, speed, Boss 2x, and Daily bonuses', () => {
    // Base: 60 + min(200, 10*4)=40 -> 100, + 4*18=72 -> 172
    const standard = calculateStageLeaderboardScore({
      levelId: 10,
      maxCombo: 4,
      heartsLeft: 2,
      durationSec: 20,
      isBossStage: false,
      isBreakthrough: false,
      isDaily: false,
    });
    expect(standard).toBe(172);

    // Perfect (+50%): 172 * 1.5 = 258; Speed (<15s): +80 -> 338
    const perfectFast = calculateStageLeaderboardScore({
      levelId: 10,
      maxCombo: 4,
      heartsLeft: 3,
      durationSec: 12,
      isBossStage: false,
      isBreakthrough: false,
      isDaily: false,
    });
    expect(perfectFast).toBe(338);

    // Boss 2x: 338 * 2 = 676
    const bossPerfectFast = calculateStageLeaderboardScore({
      levelId: 10,
      maxCombo: 4,
      heartsLeft: 3,
      durationSec: 12,
      isBossStage: true,
      isBreakthrough: false,
      isDaily: false,
    });
    expect(bossPerfectFast).toBe(676);

    // Breakthrough 2x + Daily (+120) + levelId cap at 200 (levelId=100 -> 60+200=260)
    const dailyBreakthrough = calculateStageLeaderboardScore({
      levelId: 100,
      maxCombo: 0,
      heartsLeft: 2,
      durationSec: 25,
      isBossStage: false,
      isBreakthrough: true,
      isDaily: true,
    });
    // 260 * 2 + 120 = 640
    expect(dailyBreakthrough).toBe(640);
  });

  it('builds a deterministic 30-player bracket sorted descending with tie-breaking favoring the player', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    const baseProgress = createInitialProgress('en', now);
    const snapshotA = buildWeeklyBracket(baseProgress, now);
    const snapshotB = buildWeeklyBracket(baseProgress, now);

    expect(snapshotA).toEqual(snapshotB);
    expect(snapshotA.participants).toHaveLength(30);
    expect(snapshotA.participants.filter((p) => p.isPlayer)).toHaveLength(1);
    expect(snapshotA.weekId).toBe('2026-W50');
    expect(snapshotA.tierId).toBe(0);

    // Verify descending score order & 1-based sequential ranks
    for (let i = 0; i < snapshotA.participants.length; i++) {
      expect(snapshotA.participants[i].rank).toBe(i + 1);
      expect(snapshotA.participants[i].inPromotionZone).toBe(i + 1 <= 5);
      if (i > 0) {
        expect(snapshotA.participants[i - 1].score).toBeGreaterThanOrEqual(
          snapshotA.participants[i].score,
        );
      }
    }

    // Tie-breaking favors the player: set player score equal to rank #3 rival's score
    const rival3Score = snapshotA.participants[2].score;
    const tiedProgress = {
      ...baseProgress,
      weeklyLeague: {
        ...baseProgress.weeklyLeague!,
        weeklyScore: rival3Score,
      },
    };
    const tiedSnapshot = buildWeeklyBracket(tiedProgress, now);
    expect(tiedSnapshot.playerRank).toBeLessThanOrEqual(3);
    expect(tiedSnapshot.inPromotionZone).toBe(true);
    expect(tiedSnapshot.pointsToTop5).toBe(0);

    // Higher tier scales rival scores upward
    const tier3Progress = {
      ...baseProgress,
      weeklyLeague: {
        ...baseProgress.weeklyLeague!,
        tierId: 3 as const,
      },
    };
    const tier3Snapshot = buildWeeklyBracket(tier3Progress, now);
    expect(tier3Snapshot.participants[0].score).toBeGreaterThan(snapshotA.participants[0].score);
  });

  it('promotes Top 5 players on weekly rollover, caps at Tier 4 with champion reward, and claims rewards', () => {
    const week50 = new Date('2026-12-10T12:00:00Z');
    const week51 = new Date('2026-12-14T08:00:00Z');

    // Score extremely high in week 50 to guarantee Top 5
    const progress = createInitialProgress('vi', week50);
    progress.weeklyLeague = {
      ...createInitialWeeklyLeague(week50),
      tierId: 0,
      weeklyScore: 99999,
    };

    const rolled = syncWeeklyLeagueRollover(progress, week51);
    expect(rolled.weeklyLeague?.weekId).toBe('2026-W51');
    expect(rolled.weeklyLeague?.tierId).toBe(1);
    expect(rolled.weeklyLeague?.weeklyScore).toBe(0);
    expect(rolled.weeklyLeague?.pendingPromotionReward).toEqual({
      fromTier: 0,
      toTier: 1,
      rank: 1,
      spiritStones: 100,
      hints: 1,
    });

    const claim = claimWeeklyLeagueReward(rolled);
    expect(claim.ok).toBe(true);
    expect(claim.spiritStonesAwarded).toBe(100);
    expect(claim.hintsAwarded).toBe(1);
    expect(claim.nextProgress.spiritStones).toBe(100);
    expect(claim.nextProgress.hintsRemaining).toBe(3);
    expect(claim.nextProgress.weeklyLeague?.pendingPromotionReward).toBeNull();

    // Duplicate claim fails cleanly
    const secondClaim = claimWeeklyLeagueReward(claim.nextProgress);
    expect(secondClaim.ok).toBe(false);
    expect(secondClaim.spiritStonesAwarded).toBe(0);

    // Tier 4 Top 5 stays at Tier 4 and earns 450 Spirit Stones + 4 Hints
    const tier4Progress = createInitialProgress('vi', week50);
    tier4Progress.weeklyLeague = {
      ...createInitialWeeklyLeague(week50),
      tierId: 4,
      weeklyScore: 99999,
    };
    const tier4Rolled = syncWeeklyLeagueRollover(tier4Progress, week51);
    expect(tier4Rolled.weeklyLeague?.tierId).toBe(4);
    expect(tier4Rolled.weeklyLeague?.pendingPromotionReward).toEqual({
      fromTier: 4,
      toTier: 4,
      rank: 1,
      spiritStones: 450,
      hints: 4,
    });

    // Non-Top-5 stays at current tier with no promotion reward
    const lowProgress = createInitialProgress('vi', week50);
    lowProgress.weeklyLeague = {
      ...createInitialWeeklyLeague(week50),
      tierId: 2,
      weeklyScore: 0,
    };
    const lowRolled = syncWeeklyLeagueRollover(lowProgress, week51);
    expect(lowRolled.weeklyLeague?.tierId).toBe(2);
    expect(lowRolled.weeklyLeague?.pendingPromotionReward).toBeNull();
  });

  it('records wins with rankDelta and updates bestRankThisWeek', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    const progress = createInitialProgress('en', now);
    const res = recordWeeklyLeagueWin(progress, 2500, now);

    expect(res.scoreGain).toBe(2500);
    expect(res.previousRank).toBeGreaterThan(res.newRank);
    expect(res.rankDelta).toBe(res.previousRank - res.newRank);
    expect(res.nextProgress.weeklyLeague?.weeklyScore).toBe(2500);
    expect(res.nextProgress.weeklyLeague?.bestRankThisWeek).toBe(res.newRank);
  });

  it('displays custom playerName in buildWeeklyBracket and falls back to localized You/Bạn when null', () => {
    const now = new Date('2026-12-10T12:00:00Z');

    const enDefault = createInitialProgress('en', now);
    const enBracket = buildWeeklyBracket(enDefault, now);
    expect(enBracket.participants.find((p) => p.isPlayer)?.name).toBe('You');

    const viDefault = createInitialProgress('vi', now);
    const viBracket = buildWeeklyBracket(viDefault, now);
    expect(viBracket.participants.find((p) => p.isPlayer)?.name).toBe('Bạn');

    const customNamed = {
      ...viDefault,
      playerName: 'Kiếm Tôn',
      hasChangedName: true,
    };
    const customBracket = buildWeeklyBracket(customNamed, now);
    expect(customBracket.participants.find((p) => p.isPlayer)?.name).toBe('Kiếm Tôn');
  });
});

describe('PlayGamesAdapter', () => {
  it('safely no-ops on web and invokes bridge on native when configured', async () => {
    const webAdapter = new PlayGamesAdapter({ isNative: () => false });
    expect(webAdapter.isAvailable()).toBe(false);
    await expect(webAdapter.submitWeeklyScore(500, 0)).resolves.toBe(false);
    await expect(webAdapter.showNativeLeaderboard()).resolves.toBe(false);

    const submitScore = vi.fn().mockResolvedValue(undefined);
    const showLeaderboard = vi.fn().mockResolvedValue(undefined);
    const nativeAdapter = new PlayGamesAdapter({
      isNative: () => true,
      leaderboardIds: { 0: 'CgkI_tier0' },
      bridge: { submitScore, showLeaderboard },
    });
    expect(nativeAdapter.isAvailable()).toBe(true);
    await expect(nativeAdapter.submitWeeklyScore(850, 0)).resolves.toBe(true);
    expect(submitScore).toHaveBeenCalledWith({ leaderboardId: 'CgkI_tier0', score: 850 });
    await expect(nativeAdapter.showNativeLeaderboard(0)).resolves.toBe(true);
    expect(showLeaderboard).toHaveBeenCalledWith({ leaderboardId: 'CgkI_tier0' });
  });
});

describe('GameSession Weekly League, Boss, Lightning & Portal integration', () => {
  it('exposes isBossStage, lastLeaderboardDelta, lightningStrikeIds, usedPortalId, and weekly methods', () => {
    let currentMs = Date.UTC(2026, 11, 10, 12, 0, 0);
    const storage = makeMemoryStorage();
    const session = new GameSession({
      storageReader: storage,
      storageWriter: storage,
      now: () => currentMs,
    });

    const events: Array<{ type: string; lightningStrikeIds?: number[]; usedPortalId?: number | null }> = [];
    session.subscribe((ev) => {
      if (ev.type === 'tile_cleared') {
        events.push({
          type: ev.type,
          lightningStrikeIds: ev.lightningStrikeIds,
          usedPortalId: ev.usedPortalId,
        });
      }
    });

    const bossLevel: LevelDefinition = {
      id: 10,
      seed: 123,
      isBossStage: true,
      board: {
        rows: 3,
        cols: 3,
        tiles: [
          makeTile({ id: 1, row: 1, col: 0, dir: 'right', lightning: true }),
          makeTile({ id: 2, row: 2, col: 0, dir: 'left', frozen: 2 }),
        ],
        portals: [
          { id: 7, a: { row: 1, col: 1 }, b: { row: 1, col: 2 }, color: 'violet' },
        ],
      },
    };

    session.startCustomBoard(bossLevel);
    expect(session.getState().isBossStage).toBe(true);
    expect(session.getState().lastLeaderboardDelta).toBeNull();

    // Tap lightning tile #1 which exits right through portal #7 and double-thaws tile #2
    const tap1 = session.tapTile(1, currentMs + 2000);
    expect(tap1.moveStatus).toBe('cleared');
    expect(events[0]).toEqual({
      type: 'tile_cleared',
      lightningStrikeIds: [2],
      usedPortalId: 7,
    });

    // Tap thawed tile #2 to win the Boss stage
    currentMs += 4000;
    const tap2 = session.tapTile(2, currentMs);
    expect(tap2.moveStatus).toBe('cleared');
    expect(session.getState().status).toBe('won');

    const delta = session.getState().lastLeaderboardDelta;
    expect(delta).not.toBeNull();
    expect(delta!.scoreGain).toBeGreaterThan(0);
    expect(delta!.newRank).toBeLessThanOrEqual(delta!.previousRank);
    expect(session.getProgress().weeklyLeague?.weeklyScore).toBe(delta!.scoreGain);

    const bracket = session.getWeeklyBracket(new Date(currentMs));
    expect(bracket.participants).toHaveLength(30);
    expect(bracket.playerScore).toBe(delta!.scoreGain);

    // Advance to next week and verify rollover + reward claim through session
    const nextWeek = new Date('2026-12-14T10:00:00Z');
    const synced = session.syncWeeklyRollover(nextWeek);
    expect(synced.weeklyLeague?.weekId).toBe('2026-W51');
    if (synced.weeklyLeague?.pendingPromotionReward) {
      const claim = session.claimWeeklyReward();
      expect(claim.ok).toBe(true);
      expect(claim.spiritStonesAwarded).toBe(100);
    }
  });
});
