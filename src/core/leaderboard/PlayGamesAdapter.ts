import { Capacitor } from '@capacitor/core';
import type { LeagueTierId } from '../../game/types';

function readEnvLeaderboardId(key: string): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.[key] ?? '';
}

/** Env-configurable Google Play Games Services v2 leaderboard IDs per weekly league tier. */
export const GPGS_LEADERBOARD_IDS: Record<LeagueTierId, string> = {
  0: readEnvLeaderboardId('VITE_GPGS_LEADERBOARD_TIER_0'),
  1: readEnvLeaderboardId('VITE_GPGS_LEADERBOARD_TIER_1'),
  2: readEnvLeaderboardId('VITE_GPGS_LEADERBOARD_TIER_2'),
  3: readEnvLeaderboardId('VITE_GPGS_LEADERBOARD_TIER_3'),
  4: readEnvLeaderboardId('VITE_GPGS_LEADERBOARD_TIER_4'),
};

/** Optional Capacitor bridge contract for Google Play Games Services v2 native plugin. */
export interface PlayGamesPluginBridge {
  submitScore(options: { leaderboardId: string; score: number }): Promise<void>;
  showLeaderboard(options: { leaderboardId: string }): Promise<void>;
}

/** Platform-agnostic weekly leaderboard adapter interface. */
export interface LeaderboardAdapter {
  isAvailable(): boolean;
  submitWeeklyScore(score: number, tierId: LeagueTierId): Promise<boolean>;
  showNativeLeaderboard(tierId?: LeagueTierId): Promise<boolean>;
}

/** Optional configuration overrides for PlayGamesAdapter. */
export interface PlayGamesAdapterOptions {
  isNative?: () => boolean;
  leaderboardIds?: Partial<Record<LeagueTierId, string>>;
  bridge?: PlayGamesPluginBridge;
}

function resolveDefaultBridge(): PlayGamesPluginBridge | undefined {
  const plugins = (Capacitor as unknown as { Plugins?: Record<string, unknown> }).Plugins;
  const candidate = plugins?.PlayGamesServices as Partial<PlayGamesPluginBridge> | undefined;
  if (
    candidate &&
    typeof candidate.submitScore === 'function' &&
    typeof candidate.showLeaderboard === 'function'
  ) {
    return candidate as PlayGamesPluginBridge;
  }
  return undefined;
}

/**
 * Google Play Games Services v2 adapter for Capacitor Android builds.
 * Safely no-ops on web/desktop browsers while ready for native plugin wiring.
 */
export class PlayGamesAdapter implements LeaderboardAdapter {
  private readonly isNative: () => boolean;
  private readonly leaderboardIds: Record<LeagueTierId, string>;
  private readonly bridge?: PlayGamesPluginBridge;

  constructor(options: PlayGamesAdapterOptions = {}) {
    this.isNative = options.isNative ?? (() => Capacitor.isNativePlatform());
    this.leaderboardIds = {
      0: options.leaderboardIds?.[0] ?? GPGS_LEADERBOARD_IDS[0],
      1: options.leaderboardIds?.[1] ?? GPGS_LEADERBOARD_IDS[1],
      2: options.leaderboardIds?.[2] ?? GPGS_LEADERBOARD_IDS[2],
      3: options.leaderboardIds?.[3] ?? GPGS_LEADERBOARD_IDS[3],
      4: options.leaderboardIds?.[4] ?? GPGS_LEADERBOARD_IDS[4],
    };
    this.bridge = options.bridge ?? resolveDefaultBridge();
  }

  isAvailable(): boolean {
    if (!this.isNative()) {
      return false;
    }
    return Boolean(this.bridge || Capacitor.isPluginAvailable('PlayGamesServices'));
  }

  async submitWeeklyScore(score: number, tierId: LeagueTierId): Promise<boolean> {
    if (!this.isAvailable() || !this.bridge) {
      return false;
    }
    const leaderboardId = this.leaderboardIds[tierId];
    if (!leaderboardId || !Number.isFinite(score) || score < 0) {
      return false;
    }
    try {
      await this.bridge.submitScore({
        leaderboardId,
        score: Math.round(score),
      });
      return true;
    } catch {
      return false;
    }
  }

  async showNativeLeaderboard(tierId: LeagueTierId = 0): Promise<boolean> {
    if (!this.isAvailable() || !this.bridge) {
      return false;
    }
    const leaderboardId = this.leaderboardIds[tierId] || this.leaderboardIds[0];
    if (!leaderboardId) {
      return false;
    }
    try {
      await this.bridge.showLeaderboard({ leaderboardId });
      return true;
    } catch {
      return false;
    }
  }
}
