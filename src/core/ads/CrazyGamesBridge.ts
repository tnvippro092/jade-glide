/**
 * Safe CrazyGames SDK v3 bridge for HTML5 web portal builds.
 * Supports init, loadingStart/Stop, gameplayStart/Stop, happytime, midgame/rewarded ads,
 * and site-wide settings muteAudio sync.
 * Completely dormant (zero-cost no-op) on Android/Capacitor, local tests, and non-CrazyGames hosts.
 */

export interface CrazyGamesAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

export interface CrazyGamesGameSettings {
  muteAudio?: boolean;
  disableChat?: boolean;
}

export interface CrazyGamesSdkV3 {
  init: () => Promise<void>;
  ad?: {
    requestAd: (type: 'midgame' | 'rewarded', callbacks?: CrazyGamesAdCallbacks) => void;
  };
  game?: {
    loadingStart?: () => void;
    loadingStop?: () => void;
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
    settings?: CrazyGamesGameSettings;
    addSettingsChangeListener?: (listener: (settings: CrazyGamesGameSettings) => void) => void;
    removeSettingsChangeListener?: (listener: (settings: CrazyGamesGameSettings) => void) => void;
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
  private loadingStarted = false;
  private siteMuted = false;
  private adMuted = false;
  private muteHandler?: (muted: boolean) => void;
  private settingsListenerBound = false;

  /** Returns true only when the CrazyGames SDK v3 script is loaded on window. */
  isAvailable(): boolean {
    return getSdk() !== null;
  }

  /** Whether CrazyGames site-wide settings or an active ad currently requests muted audio. */
  isAudioMutedByPortal(): boolean {
    return this.siteMuted || this.adMuted;
  }

  /** Register audio mute callback synced with both ads and CrazyGames settings.muteAudio. */
  setMuteHandler(handler?: (muted: boolean) => void): void {
    this.muteHandler = handler;
    if (handler && this.isAudioMutedByPortal()) {
      handler(true);
    }
  }

  private emitMuteState(): void {
    this.muteHandler?.(this.siteMuted || this.adMuted);
  }

  /** Initialize CrazyGames SDK v3 safely (idempotent) and bind muteAudio settings listener. */
  async init(): Promise<void> {
    const sdk = getSdk();
    if (!sdk || this.initialized) {
      return;
    }
    if (!this.initPromise) {
      this.initPromise = Promise.resolve(sdk.init())
        .then(() => {
          this.initialized = true;
          this.bindSettingsListener(sdk);
        })
        .catch(() => {
          this.initPromise = null;
        });
    }
    await this.initPromise;
  }

  private bindSettingsListener(sdk: CrazyGamesSdkV3): void {
    if (this.settingsListenerBound) {
      return;
    }
    this.settingsListenerBound = true;
    try {
      if (typeof sdk.game?.settings?.muteAudio === 'boolean') {
        this.siteMuted = sdk.game.settings.muteAudio;
        this.emitMuteState();
      }
      sdk.game?.addSettingsChangeListener?.((newSettings) => {
        if (typeof newSettings?.muteAudio === 'boolean') {
          this.siteMuted = newSettings.muteAudio;
          this.emitMuteState();
        }
      });
    } catch {
      // Non-fatal SDK settings query failure.
    }
  }

  /** Signal CrazyGames that initial asset loading has started. */
  loadingStart(): void {
    const sdk = getSdk();
    if (!sdk || !this.initialized || this.loadingStarted) {
      return;
    }
    this.loadingStarted = true;
    try {
      sdk.game?.loadingStart?.();
    } catch {
      // Non-fatal.
    }
  }

  /** Signal CrazyGames that initial loading is complete and the game is interactive. */
  loadingStop(): void {
    const sdk = getSdk();
    if (!sdk || !this.initialized || !this.loadingStarted) {
      return;
    }
    this.loadingStarted = false;
    try {
      sdk.game?.loadingStop?.();
    } catch {
      // Non-fatal.
    }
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
        this.adMuted = false;
        this.emitMuteState();
        onMuteChange?.(this.siteMuted);
        if (wasPlaying) {
          this.setGameplayActive(true);
        }
        resolve({ rewarded });
      };

      try {
        sdk.ad!.requestAd(type, {
          adStarted: () => {
            this.adMuted = true;
            this.emitMuteState();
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
