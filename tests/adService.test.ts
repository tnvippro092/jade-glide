import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockAdMob = vi.hoisted(() => ({
  initialize: vi.fn<() => Promise<void>>(),
  showBanner: vi.fn<() => Promise<void>>(),
  hideBanner: vi.fn<() => Promise<void>>(),
  prepareRewardVideoAd: vi.fn<() => Promise<{ adUnitId: string }>>(),
  showRewardVideoAd: vi.fn<() => Promise<{ type: string; amount: number }>>(),
  prepareInterstitial: vi.fn<() => Promise<{ adUnitId: string }>>(),
  showInterstitial: vi.fn<() => Promise<void>>(),
  requestConsentInfo: vi.fn<() => Promise<{ status: string; isConsentFormAvailable?: boolean }>>(),
  showConsentForm: vi.fn<() => Promise<{ status: string }>>(),
}));

vi.mock('@capacitor-community/admob', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@capacitor-community/admob')>();
  return {
    ...actual,
    AdMob: mockAdMob,
  };
});

import {
  AdService,
  EARLY_INTERSTITIAL_COOLDOWN_MS,
  EARLY_INTERSTITIAL_END_LEVEL,
  EARLY_MIN_LEVELS_BETWEEN_ADS,
  GOOGLE_TEST_AD_UNITS,
  INTERSTITIAL_COOLDOWN_MS,
  MIN_INTERSTITIAL_LEVEL,
  MIN_LEVELS_BETWEEN_ADS,
  REWARDED_GRACE_MS,
  parseTestDeviceIds,
  type RewardedPlacement,
} from '../src/core/ads/AdService';

describe('AdService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAdMob.initialize.mockResolvedValue(undefined);
    mockAdMob.showBanner.mockResolvedValue(undefined);
    mockAdMob.hideBanner.mockResolvedValue(undefined);
    mockAdMob.prepareRewardVideoAd.mockResolvedValue({ adUnitId: GOOGLE_TEST_AD_UNITS.rewarded });
    mockAdMob.showRewardVideoAd.mockResolvedValue({ type: 'qi', amount: 1 });
    mockAdMob.prepareInterstitial.mockResolvedValue({
      adUnitId: GOOGLE_TEST_AD_UNITS.interstitial,
    });
    mockAdMob.showInterstitial.mockResolvedValue(undefined);
    mockAdMob.requestConsentInfo.mockResolvedValue({ status: 'NOT_REQUIRED' });
    mockAdMob.showConsentForm.mockResolvedValue({ status: 'OBTAINED' });
  });
  it('defaults to official Google Test Ad Unit IDs', () => {
    const ads = new AdService();
    expect(ads.adUnits).toEqual(GOOGLE_TEST_AD_UNITS);
    expect(GOOGLE_TEST_AD_UNITS.banner).toBe('ca-app-pub-3940256099942544/6300978111');
    expect(GOOGLE_TEST_AD_UNITS.interstitial).toBe('ca-app-pub-3940256099942544/1033173712');
    expect(GOOGLE_TEST_AD_UNITS.rewarded).toBe('ca-app-pub-3940256099942544/5224354917');
  });

  it('enforces 0% interstitials on Levels 1 through 5 (honeymoon onboarding)', () => {
    expect(MIN_INTERSTITIAL_LEVEL).toBe(6);
    const ads = new AdService();
    for (const levelId of [1, 2, 3, 4, 5]) {
      expect(
        ads.canShowInterstitial({
          levelId,
          levelsSinceLastAd: 10,
          nowMs: 500_000,
          isBreakthroughContext: false,
        }),
      ).toBe(false);
    }
  });

  it('strictly forbids interstitials before or during Breakthrough and Boss contexts (Review Focus #3)', () => {
    const ads = new AdService();
    expect(
      ads.canShowInterstitial({
        levelId: 12,
        levelsSinceLastAd: 5,
        nowMs: 500_000,
        isBreakthroughContext: true,
      }),
    ).toBe(false);

    const shown = ads.maybeShowInterstitial({
      levelId: 12,
      levelsSinceLastAd: 5,
      nowMs: 500_000,
      isBreakthroughContext: true,
    });
    expect(shown).toBe(false);
    expect(ads.getLastInterstitialMs()).toBeNull();

    // Boss victory / Boss stage context: 0% interstitials even on L20 with many levels elapsed
    expect(
      ads.canShowInterstitial({
        levelId: 20,
        levelsSinceLastAd: 10,
        nowMs: 500_000,
        isBreakthroughContext: false,
        isBossContext: true,
      }),
    ).toBe(false);
    expect(
      ads.maybeShowInterstitial({
        levelId: 20,
        levelsSinceLastAd: 10,
        nowMs: 500_000,
        isBreakthroughContext: false,
        isBossContext: true,
      }),
    ).toBe(false);
    expect(ads.getSessionAdStats().interstitialsShown).toBe(0);
  });

  it('blocks interstitials on first restart and enforces gentle pacing on L6-L14 (4 levels / 120s)', () => {
    expect(EARLY_INTERSTITIAL_END_LEVEL).toBe(14);
    expect(EARLY_MIN_LEVELS_BETWEEN_ADS).toBe(4);
    expect(EARLY_INTERSTITIAL_COOLDOWN_MS).toBe(120_000);

    const ads = new AdService({ isNative: () => false });
    expect(
      ads.canShowInterstitial({
        levelId: 8,
        levelsSinceLastAd: 4,
        nowMs: 500_000,
        isBreakthroughContext: false,
        isFirstRestart: true,
      }),
    ).toBe(false);

    // On L6-L14, 3 levels since last ad is NOT enough (requires 4)
    expect(
      ads.canShowInterstitial({
        levelId: 6,
        levelsSinceLastAd: 3,
        nowMs: 100_000,
        isBreakthroughContext: false,
      }),
    ).toBe(false);
    expect(
      ads.canShowInterstitial({
        levelId: 14,
        levelsSinceLastAd: 3,
        nowMs: 100_000,
        isBreakthroughContext: false,
      }),
    ).toBe(false);

    // 4 levels on L6 allows first interstitial
    expect(
      ads.maybeShowInterstitial({
        levelId: 6,
        levelsSinceLastAd: 4,
        nowMs: 100_000,
        isBreakthroughContext: false,
      }),
    ).toBe(true);
    expect(ads.getLastInterstitialMs()).toBe(100_000);

    // On L10 (early range), 119,999ms later is blocked by 120s cooldown
    expect(
      ads.canShowInterstitial({
        levelId: 10,
        levelsSinceLastAd: 4,
        nowMs: 219_999,
        isBreakthroughContext: false,
      }),
    ).toBe(false);

    // Exactly 120,000ms later on L10 is allowed
    expect(
      ads.maybeShowInterstitial({
        levelId: 10,
        levelsSinceLastAd: 4,
        nowMs: 220_000,
        isBreakthroughContext: false,
      }),
    ).toBe(true);
    expect(ads.getSessionAdStats().interstitialsShown).toBe(2);
  });

  it('applies standard pacing on L15+ (>= 3 levels, >= 90_000ms cooldown)', () => {
    expect(MIN_LEVELS_BETWEEN_ADS).toBe(3);
    expect(INTERSTITIAL_COOLDOWN_MS).toBe(90_000);

    const ads = new AdService({ isNative: () => false });

    // Fewer than 3 levels on L15 is blocked
    expect(
      ads.canShowInterstitial({
        levelId: 15,
        levelsSinceLastAd: 2,
        nowMs: 100_000,
        isBreakthroughContext: false,
      }),
    ).toBe(false);

    // First eligible interstitial at level 15 with 3 levels
    const first = ads.maybeShowInterstitial({
      levelId: 15,
      levelsSinceLastAd: 3,
      nowMs: 100_000,
      isBreakthroughContext: false,
    });
    expect(first).toBe(true);
    expect(ads.getLastInterstitialMs()).toBe(100_000);

    // 89,999ms later: blocked by 90s cooldown even with >= 3 levels
    expect(
      ads.canShowInterstitial({
        levelId: 18,
        levelsSinceLastAd: 3,
        nowMs: 189_999,
        isBreakthroughContext: false,
      }),
    ).toBe(false);
    expect(
      ads.maybeShowInterstitial({
        levelId: 18,
        levelsSinceLastAd: 3,
        nowMs: 189_999,
        isBreakthroughContext: false,
      }),
    ).toBe(false);

    // Rapid restart at +10,000ms: still blocked
    expect(
      ads.maybeShowInterstitial({
        levelId: 18,
        levelsSinceLastAd: 3,
        nowMs: 110_000,
        isBreakthroughContext: false,
      }),
    ).toBe(false);

    // Exactly 90,000ms later: allowed
    expect(
      ads.canShowInterstitial({
        levelId: 18,
        levelsSinceLastAd: 3,
        nowMs: 190_000,
        isBreakthroughContext: false,
      }),
    ).toBe(true);
    expect(
      ads.maybeShowInterstitial({
        levelId: 18,
        levelsSinceLastAd: 3,
        nowMs: 190_000,
        isBreakthroughContext: false,
      }),
    ).toBe(true);
    expect(ads.getLastInterstitialMs()).toBe(190_000);
    expect(ads.getSessionAdStats().interstitialsShown).toBe(2);
  });

  it('enforces 75s post-Rewarded grace period and tracks session ad stats accurately', async () => {
    expect(REWARDED_GRACE_MS).toBe(75_000);
    const ads = new AdService({ isNative: () => false });
    expect(ads.getLastRewardedMs()).toBeNull();
    expect(ads.getSessionAdStats()).toEqual({ interstitialsShown: 0, rewardedCompleted: 0 });

    ads.recordRewardedCompleted(200_000);
    expect(ads.getLastRewardedMs()).toBe(200_000);
    expect(ads.getSessionAdStats()).toEqual({ interstitialsShown: 0, rewardedCompleted: 1 });

    // Within 75,000ms after Rewarded Ad: blocked even on L25 with 10 levels elapsed
    expect(
      ads.canShowInterstitial({
        levelId: 25,
        levelsSinceLastAd: 10,
        nowMs: 274_999,
        isBreakthroughContext: false,
      }),
    ).toBe(false);

    // Exactly 75,000ms later: allowed
    expect(
      ads.maybeShowInterstitial({
        levelId: 25,
        levelsSinceLastAd: 10,
        nowMs: 275_000,
        isBreakthroughContext: false,
      }),
    ).toBe(true);
    expect(ads.getSessionAdStats()).toEqual({ interstitialsShown: 1, rewardedCompleted: 1 });

    // showRewarded automatically calls recordRewardedCompleted when rewarded === true (and NOT when false)
    let allowReward = false;
    const webAds = new AdService({
      isNative: () => false,
      webRewardedHandler: async () => ({ rewarded: allowReward }),
    });
    expect(await webAds.showRewarded('hint')).toEqual({ rewarded: false });
    expect(webAds.getLastRewardedMs()).toBeNull();
    expect(webAds.getSessionAdStats().rewardedCompleted).toBe(0);

    allowReward = true;
    expect(await webAds.showRewarded('hint')).toEqual({ rewarded: true });
    expect(webAds.getLastRewardedMs()).not.toBeNull();
    expect(webAds.getSessionAdStats().rewardedCompleted).toBe(1);
  });

  it('handles all rewarded placements in web mock mode and custom web overlay handler', async () => {
    const placements: RewardedPlacement[] = [
      'hint',
      'undo',
      'revive',
      'double_qi',
      'streak_freeze',
    ];

    const defaultWebAds = new AdService({ isNative: () => false });
    for (const placement of placements) {
      const res = await defaultWebAds.showRewarded(placement);
      expect(res).toEqual({ rewarded: true });
    }

    const handler = vi.fn(async (placement: RewardedPlacement) => ({
      rewarded: placement !== 'revive',
    }));
    const customWebAds = new AdService({
      isNative: () => false,
      webRewardedHandler: handler,
    });
    expect(await customWebAds.showRewarded('double_qi')).toEqual({ rewarded: true });
    expect(await customWebAds.showRewarded('revive')).toEqual({ rewarded: false });
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('supports banner toggle and UMP consent check safely on web', async () => {
    const ads = new AdService({ isNative: () => false });
    await expect(ads.requestConsentIfNeeded()).resolves.toBeUndefined();
    await expect(ads.showBanner()).resolves.toBeUndefined();
    expect(ads.isBannerVisible()).toBe(true);
    await expect(ads.hideBanner()).resolves.toBeUndefined();
    expect(ads.isBannerVisible()).toBe(false);
  });

  it('awaits a single in-flight AdMob.initialize across concurrent native calls and retries after failure', async () => {
    let resolveInit!: () => void;
    let initSettled = false;
    mockAdMob.initialize.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveInit = () => {
            initSettled = true;
            resolve();
          };
        }),
    );

    const events: string[] = [];
    mockAdMob.showBanner.mockImplementation(async () => {
      events.push(`showBanner:initSettled=${initSettled}`);
    });
    mockAdMob.prepareRewardVideoAd.mockImplementation(async () => {
      events.push(`prepareRewarded:initSettled=${initSettled}`);
      return { adUnitId: GOOGLE_TEST_AD_UNITS.rewarded };
    });

    const nativeAds = new AdService({ isNative: () => true });

    const bannerPromise = nativeAds.showBanner();
    const rewardedPromise = nativeAds.showRewarded('hint');

    // Neither AdMob action should fire while AdMob.initialize is still in flight
    await Promise.resolve();
    expect(mockAdMob.initialize).toHaveBeenCalledTimes(1);
    expect(mockAdMob.showBanner).not.toHaveBeenCalled();
    expect(mockAdMob.prepareRewardVideoAd).not.toHaveBeenCalled();

    resolveInit();
    const [, rewardResult] = await Promise.all([bannerPromise, rewardedPromise]);

    expect(rewardResult).toEqual({ rewarded: true });
    expect(events).toEqual([
      'showBanner:initSettled=true',
      'prepareRewarded:initSettled=true',
    ]);

    // If initialize rejects, initPromise must reset so subsequent calls can retry
    const retryAds = new AdService({ isNative: () => true });
    mockAdMob.initialize
      .mockRejectedValueOnce(new Error('init failed'))
      .mockResolvedValueOnce(undefined);

    const failedReward = await retryAds.showRewarded('undo');
    expect(failedReward).toEqual({ rewarded: false });
    expect(mockAdMob.prepareRewardVideoAd).toHaveBeenCalledTimes(1); // still from first instance

    const retriedReward = await retryAds.showRewarded('undo');
    expect(retriedReward).toEqual({ rewarded: true });
    expect(mockAdMob.initialize).toHaveBeenCalledTimes(3);
    expect(mockAdMob.prepareRewardVideoAd).toHaveBeenCalledTimes(2);
  });

  it('sets initializeForTesting to true when only banner uses a Google test ad unit ID', async () => {
    const bannerTestAds = new AdService({
      isNative: () => true,
      adUnits: {
        banner: GOOGLE_TEST_AD_UNITS.banner,
        interstitial: 'ca-app-pub-1111111111111111/2222222222',
        rewarded: 'ca-app-pub-1111111111111111/3333333333',
      },
    });

    await bannerTestAds.showBanner();
    expect(mockAdMob.initialize).toHaveBeenCalledWith(
      expect.objectContaining({
        initializeForTesting: true,
      }),
    );

    mockAdMob.initialize.mockClear();

    const prodAds = new AdService({
      isNative: () => true,
      adUnits: {
        banner: 'ca-app-pub-1111111111111111/1111111111',
        interstitial: 'ca-app-pub-1111111111111111/2222222222',
        rewarded: 'ca-app-pub-1111111111111111/3333333333',
      },
    });

    await prodAds.showBanner();
    expect(mockAdMob.initialize).toHaveBeenCalledWith(
      expect.objectContaining({
        initializeForTesting: false,
      }),
    );
    expect(mockAdMob.showBanner).toHaveBeenCalledWith(
      expect.objectContaining({
        adId: 'ca-app-pub-1111111111111111/1111111111',
        isTesting: false,
      }),
    );
  });

  it('passes testingDevices to AdMob.initialize and enables safe test mode even with production Ad Unit IDs', async () => {
    expect(parseTestDeviceIds(' 33BE2250B43518CCDA7DE426D04EE231 , , ABC123, 33BE2250B43518CCDA7DE426D04EE231 ')).toEqual([
      '33BE2250B43518CCDA7DE426D04EE231',
      'ABC123',
    ]);
    expect(parseTestDeviceIds(undefined)).toEqual([]);

    const testDeviceAds = new AdService({
      isNative: () => true,
      adUnits: {
        banner: 'ca-app-pub-1111111111111111/1111111111',
        interstitial: 'ca-app-pub-1111111111111111/2222222222',
        rewarded: 'ca-app-pub-1111111111111111/3333333333',
      },
      testingDevices: [' 33BE2250B43518CCDA7DE426D04EE231 ', '33BE2250B43518CCDA7DE426D04EE231'],
    });

    expect(testDeviceAds.isTestMode()).toBe(true);
    await testDeviceAds.showBanner();
    await testDeviceAds.showRewarded('hint');
    testDeviceAds.maybeShowInterstitial({
      levelId: 15,
      levelsSinceLastAd: 4,
      nowMs: Date.now() + REWARDED_GRACE_MS + 10_000,
      isBreakthroughContext: false,
    });
    await Promise.resolve();

    expect(mockAdMob.initialize).toHaveBeenCalledWith(
      expect.objectContaining({
        initializeForTesting: true,
        testingDevices: ['33BE2250B43518CCDA7DE426D04EE231'],
      }),
    );
    expect(mockAdMob.showBanner).toHaveBeenCalledWith(
      expect.objectContaining({
        adId: 'ca-app-pub-1111111111111111/1111111111',
        isTesting: true,
      }),
    );
    expect(mockAdMob.prepareRewardVideoAd).toHaveBeenCalledWith(
      expect.objectContaining({
        adId: 'ca-app-pub-1111111111111111/3333333333',
        isTesting: true,
      }),
    );
    expect(mockAdMob.prepareInterstitial).toHaveBeenCalledWith(
      expect.objectContaining({
        adId: 'ca-app-pub-1111111111111111/2222222222',
        isTesting: true,
      }),
    );
  });
});
