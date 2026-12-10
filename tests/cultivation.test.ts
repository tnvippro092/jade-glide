import { describe, it, expect } from 'vitest';
import {
  REALMS,
  RELICS,
  MAX_RELIC_LEVEL,
  THEMES,
  TRAILS,
  ACHIEVEMENTS,
  STREAK_FREEZE_COST,
  getDragonEvolutionStage,
  getRelicBonuses,
  getRelicById,
} from '../src/game/catalog';
import {
  PLAYER_NAME_MAX_LEN,
  PLAYER_NAME_MIN_LEN,
  STAR_CHEST_COST,
  STAR_CHEST_STONES,
  ALCHEMY_REWARDS,
  createInitialProgress,
  calculateLevelReward,
  applyLevelCompletion,
  applyDoubleQiBonus,
  purchaseTrail,
  purchaseStreakFreeze,
  upgradeRelic,
  claimMilestoneChest,
  claimStarChest,
  spinAlchemyFurnace,
  canSpinAlchemyFree,
  canSpinAlchemyAd,
  getCultivationBarRatio,
  sanitizePlayerName,
  renamePlayerOnce,
} from '../src/game/cultivation';
import { MAX_REALM_ID, MAX_SUB_TIER } from '../src/game/types';

describe('catalog definitions', () => {
  it('defines 12 realms, 3 relics, 8 themes, 6 trails, 12 achievements, and streak freeze cost', () => {
    expect(REALMS).toHaveLength(12);
    expect(REALMS.map((r) => r.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(MAX_REALM_ID).toBe(11);
    expect(MAX_SUB_TIER).toBe(3);

    expect(RELICS).toHaveLength(3);
    expect(RELICS.map((r) => r.id)).toEqual(['gourd', 'compass', 'bell']);
    expect(MAX_RELIC_LEVEL).toBe(5);
    expect(getDragonEvolutionStage(0)).toBe(1);
    expect(getDragonEvolutionStage(3)).toBe(1);
    expect(getDragonEvolutionStage(4)).toBe(2);
    expect(getDragonEvolutionStage(7)).toBe(2);
    expect(getDragonEvolutionStage(8)).toBe(3);
    expect(getDragonEvolutionStage(11)).toBe(3);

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
    expect(vi.hintsRemaining).toBe(2);
    expect(vi.hammersRemaining).toBe(1);
    expect(vi.shufflesRemaining).toBe(1);
    expect(vi.spiritStones).toBe(0);
    expect(vi.streakFreezes).toBe(1);
    expect(vi.claimedChestLevels).toEqual([]);
    expect(vi.unlockedThemes).toEqual(['jade']);
    expect(vi.equippedTheme).toBe('jade');
    expect(vi.unlockedTrails).toEqual(['azure_dragon']);
    expect(vi.equippedTrail).toBe('azure_dragon');
    expect(vi.relics).toEqual({ gourd: 0, compass: 0, bell: 0 });
    expect(vi.playerName).toBeNull();
    expect(vi.hasChangedName).toBe(false);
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
  it('advances 4 sub-tiers (0->1->2->3 without spamming hints), arms pendingBreakthrough at Viên Mãn 100%, and grants +1 Hint on Major Breakthrough', () => {
    const initial = createInitialProgress('en');
    const qiPerSub = REALMS[0].qiPerSubTier;

    // Advance from subTier 0 -> 1 -> 2 -> 3 without mutating initial or spamming +1 hint per minor sub-tier
    const bonusRes = applyDoubleQiBonus(initial, qiPerSub * 3 + 10, 0);
    expect(initial.subTier).toBe(0);
    expect(initial.hintsRemaining).toBe(2);

    expect(bonusRes.nextProgress.realmId).toBe(0);
    expect(bonusRes.nextProgress.subTier).toBe(3);
    expect(bonusRes.nextProgress.hintsRemaining).toBe(2);
    expect(bonusRes.nextProgress.pendingBreakthrough).toBe(false);
    expect(getCultivationBarRatio(bonusRes.nextProgress)).toBeCloseTo(10 / qiPerSub, 5);

    // Fill subTier 3 (Viên Mãn) to 100% -> arms pendingBreakthrough and clamps bar at 1
    const armRes = applyLevelCompletion(bonusRes.nextProgress, {
      levelId: 1,
      tilesCleared: 40,
      maxCombo: 10,
      heartsLeft: 3,
      durationSec: 15,
    });
    expect(armRes.breakthroughArmed).toBe(true);
    expect(armRes.nextProgress.realmId).toBe(0);
    expect(armRes.nextProgress.subTier).toBe(3);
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

  it('advances through Realm 7 -> 8..11, unlocks realm_ascension at Realm 11, and increments ascensionTier beyond Realm 11', () => {
    // Realm 7 -> 8 does NOT yet unlock realm_ascension or increment ascensionTier
    const realm7Pending = {
      ...createInitialProgress(),
      realmId: 7 as const,
      subTier: 3 as const,
      qi: REALMS[7].qiPerSubTier,
      pendingBreakthrough: true,
      unlockedThemes: Array.from(new Set(REALMS.map((r) => r.themeId))),
    };
    const toRealm8 = applyLevelCompletion(realm7Pending, {
      levelId: 100,
      tilesCleared: 16,
      maxCombo: 8,
      heartsLeft: 3,
      durationSec: 18,
      isBreakthrough: true,
    });
    expect(toRealm8.breakthroughCompleted).toBe(true);
    expect(toRealm8.nextProgress.realmId).toBe(8);
    expect(toRealm8.nextProgress.ascensionTier).toBe(0);
    expect(toRealm8.nextProgress.unlockedAchievements).not.toContain('realm_ascension');

    // Realm 10 -> 11 unlocks Chí Tôn Tiên Đế and realm_ascension
    const realm10Pending = {
      ...toRealm8.nextProgress,
      realmId: 10 as const,
      subTier: 3 as const,
      qi: REALMS[10].qiPerSubTier,
      pendingBreakthrough: true,
    };
    const toRealm11 = applyLevelCompletion(realm10Pending, {
      levelId: 119,
      tilesCleared: 16,
      maxCombo: 8,
      heartsLeft: 3,
      durationSec: 18,
      isBreakthrough: true,
    });
    expect(toRealm11.nextProgress.realmId).toBe(11);
    expect(toRealm11.nextProgress.ascensionTier).toBe(0);
    expect(toRealm11.unlockedAchievements).toContain('realm_ascension');

    // Breaking through at max realm (realmId 11) increments ascensionTier
    const maxRealmPending = {
      ...toRealm11.nextProgress,
      subTier: 3 as const,
      qi: REALMS[11].qiPerSubTier,
      pendingBreakthrough: true,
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
    expect(res.nextProgress.realmId).toBe(11);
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
    expect(claimed.nextProgress.hintsRemaining).toBe(3);
    expect(claimed.nextProgress.claimedChestLevels).toEqual([5]);

    // Duplicate claim fails
    const dup = claimMilestoneChest(claimed.nextProgress, 5);
    expect(dup.ok).toBe(false);
    expect(dup.spiritStonesAwarded).toBe(0);
    expect(dup.hintsAwarded).toBe(0);
    expect(dup.nextProgress.spiritStones).toBe(70);
  });
});

describe('3-Star Mastery, Star Chest & Daily Alchemy Furnace', () => {
  it('initializes power-up, star chest, and alchemy fields cleanly', () => {
    const p = createInitialProgress();
    expect(p.hammersRemaining).toBe(1);
    expect(p.shufflesRemaining).toBe(1);
    expect(p.starsTotal).toBe(0);
    expect(p.starChestProgress).toBe(0);
    expect(p.starChestsClaimed).toBe(0);
    expect(p.levelStars).toEqual({});
    expect(p.lastSpinDate).toBeNull();
    expect(p.spinsUsedToday).toBe(0);
  });

  it('awards 1-3 stars based on mistakes, applies Fever +25% Qi, and allows Star Chest claims at 15 stars', () => {
    let p = createInitialProgress();

    // 2 mistakes -> 1 star
    const r1 = applyLevelCompletion(p, {
      levelId: 1,
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 1,
      mistakes: 2,
      durationSec: 20,
    });
    expect(r1.starsEarned).toBe(1);
    expect(r1.newStarsGained).toBe(1);
    expect(r1.nextProgress.levelStars[1]).toBe(1);
    expect(r1.nextProgress.starsTotal).toBe(1);
    expect(r1.nextProgress.starChestProgress).toBe(1);

    // Replay level 1 with 0 mistakes + Fever -> 3 stars (newStarsGained = 2, starChestProgress += 3)
    const baseNoFever = calculateLevelReward({
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 3,
      isDaily: false,
      isBreakthrough: false,
      feverTriggered: false,
    });
    const r2 = applyLevelCompletion(r1.nextProgress, {
      levelId: 1,
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 3,
      mistakes: 0,
      feverTriggered: true,
      durationSec: 15,
    });
    expect(r2.starsEarned).toBe(3);
    expect(r2.newStarsGained).toBe(2);
    expect(r2.reward.qi).toBe(Math.round(baseNoFever.qi * 1.25));
    expect(r2.nextProgress.levelStars[1]).toBe(3);
    expect(r2.nextProgress.starsTotal).toBe(4);
    expect(r2.nextProgress.starChestProgress).toBe(4);

    // Replay with 1 mistake -> 2 stars (keeps best 3 in levelStars, still adds 2 to chest progress)
    const r3 = applyLevelCompletion(r2.nextProgress, {
      levelId: 1,
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 2,
      mistakes: 1,
      durationSec: 18,
    });
    expect(r3.starsEarned).toBe(2);
    expect(r3.newStarsGained).toBe(0);
    expect(r3.nextProgress.levelStars[1]).toBe(3);
    expect(r3.nextProgress.starChestProgress).toBe(6);

    // Cannot claim Star Chest below 15 stars
    p = { ...r3.nextProgress, starChestProgress: STAR_CHEST_COST - 1 };
    expect(claimStarChest(p).claimed).toBe(false);

    // Claiming at 18 stars leaves 3 remainder and grants +120 stones, +1 hint, +1 hammer, +1 shuffle
    const ready = { ...p, starChestProgress: STAR_CHEST_COST + 3 };
    const chest = claimStarChest(ready);
    expect(chest.claimed).toBe(true);
    expect(chest.spiritStones).toBe(STAR_CHEST_STONES);
    expect(chest.hints).toBe(1);
    expect(chest.hammers).toBe(1);
    expect(chest.shuffles).toBe(1);
    expect(chest.progress.starChestProgress).toBe(3);
    expect(chest.progress.starChestsClaimed).toBe(1);
    expect(chest.progress.spiritStones).toBe(ready.spiritStones + 120);
    expect(chest.progress.hintsRemaining).toBe(ready.hintsRemaining + 1);
    expect(chest.progress.hammersRemaining).toBe(ready.hammersRemaining + 1);
    expect(chest.progress.shufflesRemaining).toBe(ready.shufflesRemaining + 1);
  });

  it('enforces 1 free + 1 ad spin per day in Daily Alchemy Furnace and applies all 6 reward slots', () => {
    expect(ALCHEMY_REWARDS).toEqual([
      { kind: 'stones', amount: 45 },
      { kind: 'hint', amount: 1 },
      { kind: 'hammer', amount: 1 },
      { kind: 'stones', amount: 90 },
      { kind: 'shuffle', amount: 1 },
      { kind: 'freeze', amount: 1 },
    ]);

    const initial = createInitialProgress();
    const day1 = '2026-12-10';
    expect(canSpinAlchemyFree(initial, day1)).toBe(true);
    expect(canSpinAlchemyAd(initial, day1)).toBe(false);

    // Ad spin rejected before free spin
    expect(spinAlchemyFurnace(initial, day1, 2, true).spun).toBe(false);

    // Free spin slot 2 (+1 hammer)
    const spin1 = spinAlchemyFurnace(initial, day1, 2, false);
    expect(spin1.spun).toBe(true);
    expect(spin1.reward).toEqual({ kind: 'hammer', amount: 1 });
    expect(spin1.progress.hammersRemaining).toBe(initial.hammersRemaining + 1);
    expect(spin1.progress.spinsUsedToday).toBe(1);
    expect(canSpinAlchemyFree(spin1.progress, day1)).toBe(false);
    expect(canSpinAlchemyAd(spin1.progress, day1)).toBe(true);

    // Second free spin blocked
    expect(spinAlchemyFurnace(spin1.progress, day1, 0, false).spun).toBe(false);

    // Ad bonus spin slot 4 (+1 shuffle)
    const spin2 = spinAlchemyFurnace(spin1.progress, day1, 4, true);
    expect(spin2.spun).toBe(true);
    expect(spin2.reward).toEqual({ kind: 'shuffle', amount: 1 });
    expect(spin2.progress.shufflesRemaining).toBe(spin1.progress.shufflesRemaining + 1);
    expect(spin2.progress.spinsUsedToday).toBe(2);

    // 3rd spin on same day blocked
    expect(spinAlchemyFurnace(spin2.progress, day1, 3, true).spun).toBe(false);

    // Next day resets spinsUsedToday and awards stones/freeze cleanly
    const day2 = '2026-12-11';
    expect(canSpinAlchemyFree(spin2.progress, day2)).toBe(true);
    const spin3 = spinAlchemyFurnace(spin2.progress, day2, 3, false);
    expect(spin3.spun).toBe(true);
    expect(spin3.progress.spiritStones).toBe(spin2.progress.spiritStones + 90);
    expect(spin3.progress.spinsUsedToday).toBe(1);
    const spin4 = spinAlchemyFurnace(spin3.progress, day2, 5, true);
    expect(spin4.spun).toBe(true);
    expect(spin4.progress.streakFreezes).toBe(spin3.progress.streakFreezes + 1);
  });

  it('upgrades Passive Spirit Relics Lv0..5, enforces costs & max level, and applies Gourd Qi bonus in applyLevelCompletion', () => {
    const gourdDef = getRelicById('gourd');
    let p = { ...createInitialProgress(), spiritStones: 50 };

    // Insufficient stones fails without mutation
    const fail = upgradeRelic(p, 'gourd');
    expect(fail.ok).toBe(false);
    expect(fail.newLevel).toBe(0);
    expect(fail.cost).toBe(gourdDef.upgradeCosts[0]);
    expect(fail.nextProgress.spiritStones).toBe(50);

    // Upgrade Gourd from Lv0 -> Lv5 cleanly
    p = { ...p, spiritStones: 2000 };
    for (let lvl = 1; lvl <= MAX_RELIC_LEVEL; lvl++) {
      const expectedCost = gourdDef.upgradeCosts[lvl - 1];
      const stonesBefore = p.spiritStones;
      const res = upgradeRelic(p, 'gourd');
      expect(res.ok).toBe(true);
      expect(res.newLevel).toBe(lvl);
      expect(res.cost).toBe(expectedCost);
      expect(res.nextProgress.relics.gourd).toBe(lvl);
      expect(res.nextProgress.spiritStones).toBe(stonesBefore - expectedCost);
      p = res.nextProgress;
    }

    // Cannot upgrade beyond MAX_RELIC_LEVEL (5)
    const maxFail = upgradeRelic(p, 'gourd');
    expect(maxFail.ok).toBe(false);
    expect(maxFail.newLevel).toBe(5);
    expect(maxFail.cost).toBe(0);

    // Verify getRelicBonuses and +30% Qi multiplier at Gourd Lv5 in applyLevelCompletion
    const bonuses = getRelicBonuses({ gourd: 5, compass: 3, bell: 4 });
    expect(bonuses).toEqual({
      feverChargeMult: 1.4,
      qiBonusMult: 1.3,
      comboWindowBonusMs: 1300,
      extraFreeUndos: 1,
      bossShieldCharges: 2,
      countdownGraceMoves: 1,
    });

    const baseReward = calculateLevelReward({
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 2,
      isDaily: false,
      isBreakthrough: false,
    });
    const completionWithGourd5 = applyLevelCompletion(p, {
      levelId: 1,
      tilesCleared: 10,
      maxCombo: 4,
      heartsLeft: 2,
      durationSec: 20,
    });
    expect(completionWithGourd5.reward.qi).toBe(Math.round(baseReward.qi * 1.3));
  });
});

describe('sanitizePlayerName & renamePlayerOnce', () => {
  it('sanitizes HTML angle brackets, control chars, whitespace, and length limits safely', () => {
    expect(PLAYER_NAME_MIN_LEN).toBe(2);
    expect(PLAYER_NAME_MAX_LEN).toBe(18);

    expect(sanitizePlayerName('  Hàn   Lập  ')).toBe('Hàn Lập');
    expect(sanitizePlayerName('<Lâm>   Phong\u0000\u0007')).toBe('Lâm Phong');
    expect(sanitizePlayerName('12345678901234567890123')).toBe('123456789012345678');

    // Empty, whitespace-only, single-char, HTML-only, and control-only inputs fail cleanly
    expect(sanitizePlayerName('')).toBeNull();
    expect(sanitizePlayerName('   \t\n  ')).toBeNull();
    expect(sanitizePlayerName('A')).toBeNull();
    expect(sanitizePlayerName('<<<>>>')).toBeNull();
    expect(sanitizePlayerName('< >')).toBeNull();
    expect(sanitizePlayerName('\u0000\u0001\u001f')).toBeNull();
  });

  it('allows renaming once, blocks invalid names, and rejects a second rename with already_changed', () => {
    const initial = createInitialProgress('vi');

    const bad = renamePlayerOnce(initial, '<<<>>>');
    expect(bad.ok).toBe(false);
    expect(bad.reason).toBe('invalid_name');
    expect(bad.playerName).toBeNull();
    expect(bad.nextProgress.hasChangedName).toBe(false);
    expect(bad.nextProgress.playerName).toBeNull();

    const ok = renamePlayerOnce(initial, '  <Tiêu>   Viêm  ');
    expect(ok.ok).toBe(true);
    expect(ok.reason).toBeUndefined();
    expect(ok.playerName).toBe('Tiêu Viêm');
    expect(ok.nextProgress.playerName).toBe('Tiêu Viêm');
    expect(ok.nextProgress.hasChangedName).toBe(true);
    // Original progress remains unmutated
    expect(initial.playerName).toBeNull();
    expect(initial.hasChangedName).toBe(false);

    const second = renamePlayerOnce(ok.nextProgress, 'Hàn Lập');
    expect(second.ok).toBe(false);
    expect(second.reason).toBe('already_changed');
    expect(second.playerName).toBe('Tiêu Viêm');
    expect(second.nextProgress.playerName).toBe('Tiêu Viêm');
    expect(second.nextProgress.hasChangedName).toBe(true);
  });
});
