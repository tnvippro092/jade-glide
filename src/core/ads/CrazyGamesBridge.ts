/**
 * Safe CrazyGames SDK v3 bridge for HTML5 web portal builds.
 * Completely dormant (zero-cost no-op) on Android/Capacitor, local tests, and non-CrazyGames hosts.
 */

export interface CrazyGamesAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

export interface CrazyGamesSdkV3 {
  init: () => Promise<void>;
  ad?: {
    requestAd: (type: 'midgame' | 'rewarded', callbacks?: CrazyGamesAdCallbacks) => void;
  };
  game?: {
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
  };
}

interface CrazyGamesWindow extends Window {
  CrazyGames?: {
    SDK?: CrazyGamesSdkV3;
  };
}

function getSdk(): CrazyGamesSdkV3 | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const sdk = (window as CrazyGamesWindow).CrazyGames?.SDK;
  return sdk ?? null;
}

class CrazyGamesBridgeImpl {
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private gameplayActive = false;

  /** Returns true only when the CrazyGames SDK v3 script is loaded on window. */
  isAvailable(): boolean {
    return getSdk() !== null;
  }

  /** Initialize CrazyGames SDK v3 safely (idempotent). */
  async init(): Promise<void> {
    const sdk = getSdk();
    if (!sdk || this.initialized) {
      return;
    }
    if (!this.initPromise) {
      this.initPromise = Promise.resolve(sdk.init())
        .then(() => {
          this.initialized = true;
        })
        .catch(() => {
          this.initPromise = null;
        });
    }
    await this.initPromise;
  }

  /** Keep CrazyGames gameplayStart/gameplayStop events strictly paired without duplicates. */
  setGameplayActive(active: boolean): void {
    const sdk = getSdk();
    if (!sdk || !this.initialized || active === this.gameplayActive) {
      return;
    }
    this.gameplayActive = active;
    try {
      if (active) {
        sdk.game?.gameplayStart?.();
      } else {
        sdk.game?.gameplayStop?.();
      }
    } catch {
      // Non-fatal SDK telemetry failure.
    }
  }

  /** Fire CrazyGames celebration event on stage victory or breakthrough. */
  happytime(): void {
    const sdk = getSdk();
    if (!sdk || !this.initialized) {
      return;
    }
    try {
      sdk.game?.happytime?.();
    } catch {
      // Non-fatal SDK celebration failure.
    }
  }

  /** Request a CrazyGames midgame or rewarded ad with automatic audio mute/unmute lifecycle. */
  async requestAd(
    type: 'midgame' | 'rewarded',
    onMuteChange?: (muted: boolean) => void,
  ): Promise<{ rewarded: boolean }> {
    const sdk = getSdk();
    if (!sdk?.ad?.requestAd) {
      return { rewarded: false };
    }
    await this.init();
    const wasPlaying = this.gameplayActive;
    if (wasPlaying) {
      this.setGameplayActive(false);
    }

    return new Promise<{ rewarded: boolean }>((resolve) => {
      let settled = false;
      const finish = (rewarded: boolean): void => {
        if (settled) {
          return;
        }
        settled = true;
        onMuteChange?.(false);
        if (wasPlaying) {
          this.setGameplayActive(true);
        }
        resolve({ rewarded });
      };

      try {
        sdk.ad!.requestAd(type, {
          adStarted: () => {
            onMuteChange?.(true);
          },
          adFinished: () => {
            finish(true);
          },
          adError: () => {
            finish(false);
          },
        });
      } catch {
        finish(false);
      }
    });
  }
}

export const crazyGamesBridge = new CrazyGamesBridgeImpl();
