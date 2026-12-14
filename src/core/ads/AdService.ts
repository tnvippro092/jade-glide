import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPosition,
  BannerAdSize,
  MaxAdContentRating,
} from '@capacitor-community/admob';
import { crazyGamesBridge } from './CrazyGamesBridge';

/** Official Google AdMob test ad unit IDs used safely in development and web builds. */
export const GOOGLE_TEST_AD_UNITS = {
  banner: 'ca-app-pub-3940256099942544/6300978111',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
} as const;

/** Supported rewarded video ad placements. */
export type RewardedPlacement =
  | 'hint'
  | 'undo'
  | 'hammer'
  | 'shuffle'
  | 'alchemy_spin'
  | 'revive'
  | 'double_qi'
  | 'streak_freeze';

/** Context evaluated before deciding whether an interstitial ad may appear. */
export interface InterstitialContext {
  levelId: number;
  levelsSinceLastAd: number;
  nowMs: number;
  isBreakthroughContext: boolean;
  isBossContext?: boolean;
  isFirstRestart?: boolean;
}

/** Ad unit IDs for banner, interstitial, and rewarded placements. */
export interface AdUnitIds {
  banner: string;
  interstitial: string;
  rewarded: string;
}

/** Optional configuration overrides for AdService. */
export interface AdServiceOptions {
  adUnits?: Partial<AdUnitIds>;
  /** Hashed Android/iOS test device IDs from Logcat ("Use RequestConfiguration.Builder.setTestDeviceIds(...)"). */
  testingDevices?: string[];
  /** Force Google test mode even when production Ad Unit IDs are configured. */
  forceTestMode?: boolean;
  isNative?: () => boolean;
  webRewardedHandler?: (placement: RewardedPlacement) => Promise<{ rewarded: boolean }>;
}

/** Parse comma-separated test device IDs (e.g. from VITE_ADMOB_TEST_DEVICES) into a deduplicated list. */
export function parseTestDeviceIds(raw: unknown): string[] {
  if (typeof raw !== 'string') {
    return [];
  }
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (trimmed.length > 0) {
      seen.add(trimmed);
    }
  }
  return Array.from(seen);
}

export const MIN_INTERSTITIAL_LEVEL = 6;
export const EARLY_INTERSTITIAL_END_LEVEL = 14;
export const EARLY_MIN_LEVELS_BETWEEN_ADS = 4;
export const EARLY_INTERSTITIAL_COOLDOWN_MS = 120_000;
export const MIN_LEVELS_BETWEEN_ADS = 3;
export const INTERSTITIAL_COOLDOWN_MS = 90_000;
export const REWARDED_GRACE_MS = 75_000;

/**
 * Monetization and consent wrapper bridging Capacitor AdMob on native platforms
 * with deterministic mock behavior on web/desktop browsers.
 */
export class AdService {
  readonly adUnits: AdUnitIds;
  readonly testingDevices: readonly string[];
  readonly forceTestMode: boolean;
  private readonly isNative: () => boolean;
  private webRewardedHandler?: (placement: RewardedPlacement) => Promise<{ rewarded: boolean }>;
  private adAudioMuteHandler?: (muted: boolean) => void;
  private lastInterstitialMs: number | null = null;
  private lastRewardedMs: number | null = null;
  private interstitialsShown = 0;
  private rewardedCompleted = 0;
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private bannerVisible = false;

  constructor(options: AdServiceOptions = {}) {
    this.adUnits = {
      banner: options.adUnits?.banner ?? GOOGLE_TEST_AD_UNITS.banner,
      interstitial: options.adUnits?.interstitial ?? GOOGLE_TEST_AD_UNITS.interstitial,
      rewarded: options.adUnits?.rewarded ?? GOOGLE_TEST_AD_UNITS.rewarded,
    };
    this.testingDevices = Array.from(
      new Set(
        (options.testingDevices ?? [])
          .map((id) => id.trim())
          .filter((id) => id.length > 0),
      ),
    );
    this.forceTestMode = Boolean(options.forceTestMode);
    this.isNative = options.isNative ?? (() => Capacitor.isNativePlatform());
    this.webRewardedHandler = options.webRewardedHandler;
  }

  /** Whether AdMob is running in test mode (test units, registered test devices, or forced). */
  isTestMode(): boolean {
    return (
      this.forceTestMode ||
      this.testingDevices.length > 0 ||
      this.adUnits.banner === GOOGLE_TEST_AD_UNITS.banner ||
      this.adUnits.interstitial === GOOGLE_TEST_AD_UNITS.interstitial ||
      this.adUnits.rewarded === GOOGLE_TEST_AD_UNITS.rewarded
    );
  }

  private shouldUseTestingFor(unitType: keyof AdUnitIds): boolean {
    return (
      this.forceTestMode ||
      this.testingDevices.length > 0 ||
      this.adUnits[unitType] === GOOGLE_TEST_AD_UNITS[unitType]
    );
  }

  /** Register or replace the UI handler invoked for rewarded placements in web mock mode. */
  setWebRewardedHandler(
    handler?: (placement: RewardedPlacement) => Promise<{ rewarded: boolean }>,
  ): void {
    this.webRewardedHandler = handler;
  }

  /** Register an audio mute callback invoked while full-screen web portal ads or site-wide mute is active. */
  setAdAudioMuteHandler(handler?: (muted: boolean) => void): void {
    this.adAudioMuteHandler = handler;
    crazyGamesBridge.setMuteHandler(handler);
  }

  /** Initialize optional web portal SDK (e.g., CrazyGames SDK v3) when running on web. */
  async initWebPortalSdk(): Promise<void> {
    if (!this.isNative() && crazyGamesBridge.isAvailable()) {
      await crazyGamesBridge.init();
    }
  }

  /** Return the timestamp (ms) of the last shown interstitial, or null if none. */
  getLastInterstitialMs(): number | null {
    return this.lastInterstitialMs;
  }

  /** Return the timestamp (ms) of the last completed rewarded video ad, or null if none. */
  getLastRewardedMs(): number | null {
    return this.lastRewardedMs;
  }

  /** Record a completed rewarded video ad to enforce the post-rewarded interstitial grace period. */
  recordRewardedCompleted(nowMs = Date.now()): void {
    this.lastRewardedMs = nowMs;
    this.rewardedCompleted += 1;
  }

  /** Return session-level ad counters for telemetry and pacing diagnostics. */
  getSessionAdStats(): { interstitialsShown: number; rewardedCompleted: number } {
    return {
      interstitialsShown: this.interstitialsShown,
      rewardedCompleted: this.rewardedCompleted,
    };
  }

  /** Return whether the banner ad is currently requested as visible. */
  isBannerVisible(): boolean {
    return this.bannerVisible;
  }

  /** Request UMP user consent if required (EU/UK General Audience 13+, non-child-directed). */
  async requestConsentIfNeeded(): Promise<void> {
    if (!this.isNative()) {
      return;
    }
    try {
      const info = await AdMob.requestConsentInfo({
        tagForUnderAgeOfConsent: false,
      });
      if (info.status === AdmobConsentStatus.REQUIRED && info.isConsentFormAvailable) {
        await AdMob.showConsentForm();
      }
    } catch {
      // Consent lookup failures must not block gameplay startup.
    }
  }

  /** Check whether all pacing, level-gate, Boss, Rewarded grace, and Breakthrough safety rules allow an interstitial. */
  canShowInterstitial(ctx: InterstitialContext): boolean {
    if (ctx.levelId < MIN_INTERSTITIAL_LEVEL) {
      return false;
    }
    if (ctx.isBreakthroughContext) {
      return false;
    }
    if (ctx.isBossContext) {
      return false;
    }
    if (ctx.isFirstRestart) {
      return false;
    }
    if (
      this.lastRewardedMs !== null &&
      ctx.nowMs - this.lastRewardedMs < REWARDED_GRACE_MS
    ) {
      return false;
    }

    const isEarly = ctx.levelId <= EARLY_INTERSTITIAL_END_LEVEL;
    const minLevelsBetweenAds = isEarly
      ? EARLY_MIN_LEVELS_BETWEEN_ADS
      : MIN_LEVELS_BETWEEN_ADS;
    const cooldownMs = isEarly
      ? EARLY_INTERSTITIAL_COOLDOWN_MS
      : INTERSTITIAL_COOLDOWN_MS;

    if (ctx.levelsSinceLastAd < minLevelsBetweenAds) {
      return false;
    }
    if (
      this.lastInterstitialMs !== null &&
      ctx.nowMs - this.lastInterstitialMs < cooldownMs
    ) {
      return false;
    }
    return true;
  }

  /**
   * Show an interstitial if pacing rules allow, recording the timestamp and invoking AdMob on native.
   * Returns true if the interstitial was triggered, false otherwise.
   */
  maybeShowInterstitial(ctx: InterstitialContext): boolean {
    if (!this.canShowInterstitial(ctx)) {
      return false;
    }
    this.lastInterstitialMs = ctx.nowMs;
    this.interstitialsShown += 1;
    if (this.isNative()) {
      void this.triggerNativeInterstitial();
    } else if (crazyGamesBridge.isAvailable()) {
      void crazyGamesBridge.requestAd('midgame', this.adAudioMuteHandler);
    }
    return true;
  }

  /** Present a rewarded video placement via Capacitor AdMob on native, CrazyGames SDK, or web mock handler. */
  async showRewarded(placement: RewardedPlacement): Promise<{ rewarded: boolean }> {
    if (!this.isNative()) {
      if (crazyGamesBridge.isAvailable()) {
        const cgResult = await crazyGamesBridge.requestAd('rewarded', this.adAudioMuteHandler);
        if (cgResult.rewarded) {
          this.recordRewardedCompleted();
        }
        return cgResult;
      }
      const result = this.webRewardedHandler
        ? await this.webRewardedHandler(placement)
        : { rewarded: true };
      if (result.rewarded) {
        this.recordRewardedCompleted();
      }
      return result;
    }

    try {
      await this.ensureInitialized();
      await AdMob.prepareRewardVideoAd({
        adId: this.adUnits.rewarded,
        isTesting: this.shouldUseTestingFor('rewarded'),
      });
      const rewardItem = await AdMob.showRewardVideoAd();
      const rewarded = Boolean(rewardItem && rewardItem.amount > 0);
      if (rewarded) {
        this.recordRewardedCompleted();
      }
      return { rewarded };
    } catch {
      return { rewarded: false };
    }
  }

  /** Show the adaptive bottom banner ad. */
  async showBanner(): Promise<void> {
    this.bannerVisible = true;
    if (!this.isNative()) {
      return;
    }
    try {
      await this.ensureInitialized();
      await AdMob.showBanner({
        adId: this.adUnits.banner,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        isTesting: this.shouldUseTestingFor('banner'),
      });
    } catch {
      // Non-fatal on ad load failure.
    }
  }

  /** Hide the banner ad without losing visibility state safety. */
  async hideBanner(): Promise<void> {
    this.bannerVisible = false;
    if (!this.isNative()) {
      return;
    }
    try {
      await AdMob.hideBanner();
    } catch {
      // Non-fatal if banner was not active.
    }
  }

  private async ensureInitialized(): Promise<void> {
    if (this.initialized || !this.isNative()) {
      return;
    }
    if (!this.initPromise) {
      const initializeForTesting = this.isTestMode();
      this.initPromise = AdMob.initialize({
        initializeForTesting,
        ...(this.testingDevices.length > 0
          ? { testingDevices: [...this.testingDevices] }
          : {}),
        tagForChildDirectedTreatment: false,
        tagForUnderAgeOfConsent: false,
        maxAdContentRating: MaxAdContentRating.Teen,
      })
        .then(() => {
          this.initialized = true;
        })
        .catch((err) => {
          this.initPromise = null;
          throw err;
        });
    }
    await this.initPromise;
  }

  private async triggerNativeInterstitial(): Promise<void> {
    try {
      await this.ensureInitialized();
      await AdMob.prepareInterstitial({
        adId: this.adUnits.interstitial,
        isTesting: this.shouldUseTestingFor('interstitial'),
      });
      await AdMob.showInterstitial();
    } catch {
      // Non-fatal if native ad fails to load or present.
    }
  }
}
