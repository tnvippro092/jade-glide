import { describe, it, expect } from 'vitest';
import {
  REALMS,
  THEMES,
  TRAILS,
  ACHIEVEMENTS,
  STREAK_FREEZE_COST,
} from '../src/game/catalog';
import {
  createInitialProgress,
  calculateLevelReward,
  applyLevelCompletion,
  applyDoubleQiBonus,
  purchaseTrail,
  purchaseStreakFreeze,
  claimMilestoneChest,
  getCultivationBarRatio,
} from '../src/game/cultivation';

describe('catalog definitions', () => {
  it('defines 8 realms, 8 themes, 6 trails, 12 achievements, and streak freeze cost', () => {
    expect(REALMS).toHaveLength(8);
    expect(REALMS.map((r) => r.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);

    expect(THEMES).toHaveLength(8);
    expect(THEMES.map((t) => t.id)).toEqual([
      'jade',
      'azure',
      'gold',
      'violet',
      'crimson',
      'indigo',
      'celestial',
      'prismatic',
    ]);

    const jadeTheme = THEMES.find((t) => t.id === 'jade')!;
    expect(jadeTheme.skyTopCss).toBe('#EDF2EF');
    expect(jadeTheme.skyBottomCss).toBe('#D9E6E0');
    expect(jadeTheme.trimGoldHex).toBe(0xc59b52);
    expect(jadeTheme.tileColors).toEqual({
      jade: 0x4b947c,
      gold: 0xd4a14e,
      azure: 0x5c93b8,
      violet: 0x8e6d98,
    });

    expect(TRAILS).toHaveLength(6);
    expect(TRAILS.map((t) => t.id)).toEqual([
      'azure_dragon',
      'golden_thunder',
      'crimson_lotus',
      'starlight',
      'frost_crystal',
      'prismatic_aura',
    ]);
    expect(TRAILS.map((t) => t.cost)).toEqual([0, 150, 250, 400, 600, 1000]);

    expect(ACHIEVEMENTS).toHaveLength(12);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(12);
    for (const achievement of ACHIEVEMENTS) {
      expect(achievement.target).toBeGreaterThan(0);
      expect(achievement.spiritStoneReward).toBeGreaterThan(0);
    }

    expect(STREAK_FREEZE_COST).toBe(120);
  });
});

describe('createInitialProgress', () => {
  it('initializes canonical starting values and respects locale', () => {
    const vi = createInitialProgress();
    expect(vi.highestLevel).toBe(1);
    expect(vi.realmId).toBe(0);
    expect(vi.subTier).toBe(0);
    expect(vi.ascensionTier).toBe(0);
    expect(vi.pendingBreakthrough).toBe(false);
    expect(vi.hintsRemaining).toBe(3);
    expect(vi.spiritStones).toBe(0);
    expect(vi.streakFreezes).toBe(1);
    expect(vi.claimedChestLevels).toEqual([]);
    expect(vi.unlockedThemes).toEqual(['jade']);
    expect(vi.equippedTheme).toBe('jade');
    expect(vi.unlockedTrails).toEqual(['azure_dragon']);
    expect(vi.equippedTrail).toBe('azure_dragon');
    expect(vi.locale).toBe('vi');

    const en = createInitialProgress('en');
    expect(en.locale).toBe('en');
  });
});

describe('calculateLevelReward', () => {
  it('applies +50% Qi for Perfect Clear and 1.5x Qi for Combo x8+ cleanly', () => {
    const base = calculateLevelReward({
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 2,
      isDaily: false,
      isBreakthrough: false,
    });
    expect(base.isPerfect).toBe(false);

    const perfectOnly = calculateLevelReward({
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 3,
      isDaily: false,
      isBreakthrough: false,
    });
    expect(perfectOnly.isPerfect).toBe(true);
    expect(perfectOnly.qi).toBe(Math.round(base.qi * 1.5));

    const comboOnly = calculateLevelReward({
      tilesCleared: 10,
      maxCombo: 8,
      heartsLeft: 2,
      isDaily: false,
      isBreakthrough: false,
    });
    expect(comboOnly.isPerfect).toBe(false);
    expect(comboOnly.qi).toBe(Math.round(base.qi * 1.5));

    const both = calculateLevelReward({
      tilesCleared: 10,
      maxCombo: 9,
      heartsLeft: 3,
      isDaily: false,
      isBreakthrough: false,
    });
    expect(both.isPerfect).toBe(true);
    expect(both.qi).toBe(Math.round(base.qi * 1.5 * 1.5));

    const dailyAndBreakthrough = calculateLevelReward({
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 2,
      isDaily: true,
      isBreakthrough: true,
    });
    expect(dailyAndBreakthrough.qi).toBeGreaterThan(base.qi);
    expect(dailyAndBreakthrough.spiritStones).toBeGreaterThan(base.spiritStones);
  });
});

describe('cultivation progression and breakthroughs', () => {
  it('advances sub-tiers (+1 hint each), arms pendingBreakthrough at Peak 100%, and completes Breakthrough', () => {
    const initial = createInitialProgress('en');
    const qiPerSub = REALMS[0].qiPerSubTier;

    // Advance from subTier 0 -> 1 -> 2 without mutating initial
    const bonusRes = applyDoubleQiBonus(initial, qiPerSub * 2 + 10, 0);
    expect(initial.subTier).toBe(0);
    expect(initial.hintsRemaining).toBe(3);

    expect(bonusRes.nextProgress.realmId).toBe(0);
    expect(bonusRes.nextProgress.subTier).toBe(2);
    expect(bonusRes.nextProgress.hintsRemaining).toBe(5);
    expect(bonusRes.nextProgress.pendingBreakthrough).toBe(false);
    expect(getCultivationBarRatio(bonusRes.nextProgress)).toBeCloseTo(10 / qiPerSub, 5);

    // Fill Peak subTier to 100% -> arms pendingBreakthrough and clamps bar at 1
    const armRes = applyLevelCompletion(bonusRes.nextProgress, {
      levelId: 1,
      tilesCleared: 40,
      maxCombo: 10,
      heartsLeft: 3,
      durationSec: 15,
    });
    expect(armRes.breakthroughArmed).toBe(true);
    expect(armRes.nextProgress.realmId).toBe(0);
    expect(armRes.nextProgress.subTier).toBe(2);
    expect(armRes.nextProgress.pendingBreakthrough).toBe(true);
    expect(armRes.nextProgress.highestLevel).toBe(2);
    expect(getCultivationBarRatio(armRes.nextProgress)).toBe(1);

    // Clearing the Breakthrough Trial advances realmId, unlocks Theme, grants +1 Hint & realm achievement
    const hintsBeforeBreakthrough = armRes.nextProgress.hintsRemaining;
    const btRes = applyLevelCompletion(armRes.nextProgress, {
      levelId: 2,
      tilesCleared: 12,
      maxCombo: 5,
      heartsLeft: 3,
      durationSec: 14,
      isBreakthrough: true,
    });
    expect(btRes.breakthroughCompleted).toBe(true);
    expect(btRes.nextProgress.realmId).toBe(1);
    expect(btRes.nextProgress.subTier).toBe(0);
    expect(btRes.nextProgress.pendingBreakthrough).toBe(false);
    expect(btRes.nextProgress.unlockedThemes).toContain(REALMS[1].themeId);
    expect(btRes.nextProgress.hintsRemaining).toBe(hintsBeforeBreakthrough + 1);
    expect(btRes.nextProgress.unlockedAchievements).toContain('realm_foundation');
    expect(btRes.unlockedAchievements).toContain('realm_foundation');
  });

  it('increments ascensionTier when breaking through at max realm (realmId 7)', () => {
    const maxRealmPending = {
      ...createInitialProgress(),
      realmId: 7 as const,
      subTier: 2 as const,
      qi: REALMS[7].qiPerSubTier,
      pendingBreakthrough: true,
      unlockedThemes: REALMS.map((r) => r.themeId),
    };

    const res = applyLevelCompletion(maxRealmPending, {
      levelId: 120,
      tilesCleared: 16,
      maxCombo: 8,
      heartsLeft: 3,
      durationSec: 18,
      isBreakthrough: true,
    });

    expect(res.breakthroughCompleted).toBe(true);
    expect(res.nextProgress.realmId).toBe(7);
    expect(res.nextProgress.ascensionTier).toBe(1);
    expect(res.nextProgress.subTier).toBe(0);
    expect(res.nextProgress.pendingBreakthrough).toBe(false);
  });

  it('does not consume pendingBreakthrough on Daily/non-breakthrough runs and ignores isBreakthrough when not pending', () => {
    const pending = {
      ...createInitialProgress(),
      realmId: 0 as const,
      subTier: 2 as const,
      qi: REALMS[0].qiPerSubTier,
      pendingBreakthrough: true,
    };

    // 1. Daily Challenge while pendingBreakthrough === true must NOT complete Breakthrough or grant Breakthrough bonus
    const dailyDuringPending = applyLevelCompletion(pending, {
      levelId: 1,
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 2,
      durationSec: 20,
      isDaily: true,
      dailyDate: '2026-12-10',
      isBreakthrough: false,
    });
    const expectedDailyReward = calculateLevelReward({
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 2,
      isDaily: true,
      isBreakthrough: false,
    });
    expect(dailyDuringPending.breakthroughCompleted).toBe(false);
    expect(dailyDuringPending.nextProgress.pendingBreakthrough).toBe(true);
    expect(dailyDuringPending.nextProgress.realmId).toBe(0);
    expect(dailyDuringPending.nextProgress.hintsRemaining).toBe(pending.hintsRemaining);
    expect(dailyDuringPending.reward).toEqual(expectedDailyReward);

    // 2. Non-breakthrough replay (isBreakthrough: false) while pendingBreakthrough === true must NOT complete Breakthrough
    const replayDuringPending = applyLevelCompletion(pending, {
      levelId: 1,
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 2,
      durationSec: 20,
      isBreakthrough: false,
    });
    expect(replayDuringPending.breakthroughCompleted).toBe(false);
    expect(replayDuringPending.nextProgress.pendingBreakthrough).toBe(true);
    expect(replayDuringPending.nextProgress.realmId).toBe(0);

    // 3. input.isBreakthrough === true when pendingBreakthrough === false must NOT grant Breakthrough bonus
    const notPending = createInitialProgress();
    const spuriousFlag = applyLevelCompletion(notPending, {
      levelId: 1,
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 2,
      durationSec: 20,
      isBreakthrough: true,
    });
    const expectedNormalReward = calculateLevelReward({
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 2,
      isDaily: false,
      isBreakthrough: false,
    });
    expect(spuriousFlag.breakthroughCompleted).toBe(false);
    expect(spuriousFlag.reward).toEqual(expectedNormalReward);
  });

  it('evaluates achievements once and awards Spirit Stones, and handles daily streak freezes', () => {
    let p = createInitialProgress();
    // 5 consecutive perfect clears + combo >= 10 + speed <= 12s + special tile stats
    for (let i = 1; i <= 5; i++) {
      const res = applyLevelCompletion(p, {
        levelId: i,
        tilesCleared: 10,
        maxCombo: i === 1 ? 10 : 4,
        heartsLeft: 3,
        durationSec: i === 1 ? 10 : 20,
        frozenThawed: i === 1 ? 25 : 0,
        spinnersCleared: i === 1 ? 25 : 0,
        sealsShattered: i === 1 ? 15 : 0,
      });
      p = res.nextProgress;
    }

    expect(p.unlockedAchievements).toContain('combo_10');
    expect(p.unlockedAchievements).toContain('speed_12s');
    expect(p.unlockedAchievements).toContain('frost_master');
    expect(p.unlockedAchievements).toContain('spinner_master');
    expect(p.unlockedAchievements).toContain('seal_breaker');
    expect(p.unlockedAchievements).toContain('perfect_5_streak');

    // Re-running another perfect clear should NOT re-award perfect_5_streak
    const stonesBefore = p.spiritStones;
    const extra = applyLevelCompletion(p, {
      levelId: 6,
      tilesCleared: 10,
      maxCombo: 12,
      heartsLeft: 3,
      durationSec: 9,
    });
    expect(extra.unlockedAchievements).toEqual([]);
    expect(extra.nextProgress.spiritStones).toBe(stonesBefore + extra.reward.spiritStones);

    // Daily streak with 1-day gap automatically consumes 1 Streak Freeze
    let daily = createInitialProgress();
    daily = applyLevelCompletion(daily, {
      levelId: 1,
      tilesCleared: 10,
      maxCombo: 3,
      heartsLeft: 3,
      durationSec: 20,
      isDaily: true,
      dailyDate: '2026-12-10',
    }).nextProgress;
    expect(daily.dailyStreak).toBe(1);
    expect(daily.streakFreezes).toBe(1);

    // Miss 2026-12-11, play 2026-12-12 -> freeze consumed, streak becomes 2
    const afterFreeze = applyLevelCompletion(daily, {
      levelId: 1,
      tilesCleared: 10,
      maxCombo: 3,
      heartsLeft: 3,
      durationSec: 20,
      isDaily: true,
      dailyDate: '2026-12-12',
    });
    expect(afterFreeze.streakFreezeUsed).toBe(true);
    expect(afterFreeze.nextProgress.dailyStreak).toBe(2);
    expect(afterFreeze.nextProgress.streakFreezes).toBe(0);

    // Consecutive day 2026-12-13 -> streak 3 unlocks daily_3
    const day3 = applyLevelCompletion(afterFreeze.nextProgress, {
      levelId: 1,
      tilesCleared: 10,
      maxCombo: 3,
      heartsLeft: 3,
      durationSec: 20,
      isDaily: true,
      dailyDate: '2026-12-13',
    });
    expect(day3.nextProgress.dailyStreak).toBe(3);
    expect(day3.unlockedAchievements).toContain('daily_3');
  });
});

describe('Spirit Stone armory & milestone chests', () => {
  it('validates trail purchases and prevents duplicate charges', () => {
    const poor = createInitialProgress();
    const fail = purchaseTrail(poor, 'golden_thunder');
    expect(fail.ok).toBe(false);
    expect(fail.nextProgress.spiritStones).toBe(0);
    expect(fail.nextProgress.unlockedTrails).toEqual(['azure_dragon']);

    const rich = { ...poor, spiritStones: 200 };
    const buy = purchaseTrail(rich, 'golden_thunder');
    expect(buy.ok).toBe(true);
    expect(buy.nextProgress.spiritStones).toBe(50);
    expect(buy.nextProgress.unlockedTrails).toContain('golden_thunder');
    expect(buy.nextProgress.equippedTrail).toBe('golden_thunder');

    // Buying again equips without charging again
    const rebuy = purchaseTrail(buy.nextProgress, 'golden_thunder');
    expect(rebuy.ok).toBe(true);
    expect(rebuy.nextProgress.spiritStones).toBe(50);
  });

  it('validates Streak Freeze purchases at 120 Spirit Stones', () => {
    const poor = { ...createInitialProgress(), spiritStones: 119 };
    expect(purchaseStreakFreeze(poor).ok).toBe(false);

    const rich = { ...createInitialProgress(), spiritStones: 200 };
    const bought = purchaseStreakFreeze(rich);
    expect(bought.ok).toBe(true);
    expect(bought.nextProgress.spiritStones).toBe(80);
    expect(bought.nextProgress.streakFreezes).toBe(2);
  });

  it('claims Milestone Chests every 5 cleared levels and blocks invalid or duplicate claims', () => {
    const p = { ...createInitialProgress(), highestLevel: 6 };

    // Unreached milestone (10) or non-multiple (3) or 0 must fail
    expect(claimMilestoneChest(p, 0).ok).toBe(false);
    expect(claimMilestoneChest(p, 3).ok).toBe(false);
    expect(claimMilestoneChest(p, 10).ok).toBe(false);

    // Level 5 is cleared because highestLevel === 6 > 5
    const claimed = claimMilestoneChest(p, 5);
    expect(claimed.ok).toBe(true);
    expect(claimed.spiritStonesAwarded).toBe(70); // 60 + floor(5/5)*10
    expect(claimed.hintsAwarded).toBe(1);
    expect(claimed.nextProgress.spiritStones).toBe(70);
    expect(claimed.nextProgress.hintsRemaining).toBe(4);
    expect(claimed.nextProgress.claimedChestLevels).toEqual([5]);

    // Duplicate claim fails
    const dup = claimMilestoneChest(claimed.nextProgress, 5);
    expect(dup.ok).toBe(false);
    expect(dup.spiritStonesAwarded).toBe(0);
    expect(dup.hintsAwarded).toBe(0);
    expect(dup.nextProgress.spiritStones).toBe(70);
  });
});
