import type { RewardedPlacement } from '../core/ads/AdService';
import { crazyGamesBridge } from '../core/ads/CrazyGamesBridge';
import { LOCALE_OPTIONS, t } from '../core/i18n/i18n';
import {
  ACHIEVEMENTS,
  MAX_RELIC_LEVEL,
  REALMS,
  RELICS,
  STREAK_FREEZE_COST,
  THEMES,
  TRAILS,
  getDragonEvolutionStage,
  getRealmById,
  getRelicBonuses,
  getThemeById,
} from '../game/catalog';
import {
  ALCHEMY_REWARDS,
  type AlchemyReward,
  type LevelCompletionResult,
  STAR_CHEST_COST,
  STAR_CHEST_STONES,
  getCultivationBarRatio,
} from '../game/cultivation';
import { getLevelDifficultyTier } from '../game/generator';
import { getLeagueTierById } from '../game/leaderboard';
import { ThreeGameRenderer } from '../game/renderer3d';
import {
  FEVER_DURATION_MS,
  GameSession,
  type SessionEvent,
  getBossArchetypeForLevel,
  getTodayIsoDate,
} from '../game/session';
import {
  MAX_REALM_ID,
  MAX_SUB_TIER,
  SUPPORTED_LOCALES,
  type AchievementId,
  type BoardState,
  type BossArchetype,
  type Direction,
  type LeagueTierId,
  type Locale,
  type PlayerProgress,
  type RelicId,
  type SubTier,
  type ThemeId,
  type TrailId,
  cloneBoard,
} from '../game/types';
import {
  type StudioIconId,
  renderBossPortrait,
  renderDragonMascot,
  renderRealmCrest,
  renderRelicIcon,
  renderStudioIcon,
} from './studioAssets';
import {
  renderBreakthroughCrestSvg,
  renderBreakthroughGateSvg,
  renderCheckSvg,
  renderCloseSvg,
  renderDailySvg,
  renderLockSvg,
  renderMusicSvg,
  renderPlaySvg,
  renderRealmMedallionSvg,
  renderRestartSvg,
  renderSettingsSvg,
  renderStreakFlameSvg,
  svgCrownIcon,
} from './svgIcons';

type ViewMode = 'home' | 'game';
type ArmoryTab = 'relics' | 'trails' | 'themes' | 'achievements';
type ToastTone = 'default' | 'gold' | 'danger';
type ModalKind =
  | null
  | 'victory'
  | 'breakthrough'
  | 'defeat'
  | 'armory'
  | 'leaderboard'
  | 'realms'
  | 'settings'
  | 'streak'
  | 'star_chest'
  | 'alchemy'
  | 'mock_ad';

interface MockAdState {
  placement: RewardedPlacement;
  elapsedMs: number;
  durationMs: number;
  ready: boolean;
  resolve: (result: { rewarded: boolean }) => void;
}

const PATH_STEP_Y = 88;
const PATH_GATE_OFFSET_Y = 148;
const PATH_BOTTOM_PAD = 72;
const MOCK_AD_DURATION_MS = 1200;
const ALCHEMY_SPIN_TIMESTAMPS_MS = [0, 55, 110, 170, 235, 305, 385, 475, 575, 685, 800, 900] as const;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function withEagerImg(html: string): string {
  return html.replace(/<img\b(?![^>]*\bloading=)/g, '<img loading="eager"');
}

function getSubTierLabel(locale: Locale, subTier: SubTier): string {
  return t(locale, `path.subTier${subTier}`);
}

function formatRelicDescription(locale: Locale, relicId: RelicId, currentLevel: number): string {
  const targetLevel = Math.min(
    MAX_RELIC_LEVEL,
    currentLevel < MAX_RELIC_LEVEL ? currentLevel + 1 : MAX_RELIC_LEVEL,
  );
  const bonuses = getRelicBonuses({ [relicId]: targetLevel });
  if (relicId === 'gourd') {
    return t(locale, 'relic.gourd.desc', {
      fever: Math.round((bonuses.feverChargeMult - 1) * 100),
      qi: Math.round((bonuses.qiBonusMult - 1) * 100),
    });
  }
  if (relicId === 'compass') {
    return t(locale, 'relic.compass.desc', {
      sec: (bonuses.comboWindowBonusMs / 1000).toFixed(1),
    });
  }
  return t(locale, 'relic.bell.desc', {
    shields: Math.max(1, bonuses.bossShieldCharges),
  });
}

function renderChevronRightSvg(): string {
  return `
    <svg class="realm-cue-chevron" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M4.2 2.4 L7.8 6 L4.2 9.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
}

function countArrowTiles(board: BoardState): number {
  let count = 0;
  for (const tile of board.tiles) {
    if (tile.kind === 'arrow') {
      count += 1;
    }
  }
  return count;
}

function formatWeekNumber(weekId: string): string {
  const match = /-W(\d{2})$/i.exec(weekId);
  return match ? String(Number(match[1])) : weekId;
}

function formatRemainingDaysHours(timeRemainingMs: number): { d: number; h: number } {
  const totalHours = Math.max(0, Math.floor(timeRemainingMs / 3_600_000));
  return {
    d: Math.floor(totalHours / 24),
    h: totalHours % 24,
  };
}

function getPlacementRewardKey(placement: RewardedPlacement): string {
  switch (placement) {
    case 'hint':
      return 'ad.mockPlacementHint';
    case 'undo':
      return 'ad.mockPlacementUndo';
    case 'hammer':
      return 'ad.mockPlacementHammer';
    case 'shuffle':
      return 'ad.mockPlacementShuffle';
    case 'alchemy_spin':
      return 'ad.mockPlacementAlchemySpin';
    case 'revive':
      return 'ad.mockPlacementRevive';
    case 'double_qi':
      return 'ad.mockPlacementDoubleQi';
    case 'streak_freeze':
      return 'ad.mockPlacementStreakFreeze';
  }
}

function getAlchemyRewardIcon(kind: AlchemyReward['kind']): StudioIconId {
  switch (kind) {
    case 'stones':
      return 'stone';
    case 'hint':
      return 'hint';
    case 'hammer':
      return 'hammer';
    case 'shuffle':
      return 'shuffle';
    case 'freeze':
      return 'shield';
  }
}

function formatAlchemyReward(locale: Locale, reward: AlchemyReward): string {
  switch (reward.kind) {
    case 'stones':
      return t(locale, 'alchemy.rewardStones', { amount: reward.amount });
    case 'hint':
      return t(locale, 'alchemy.rewardHint', { amount: reward.amount });
    case 'hammer':
      return t(locale, 'alchemy.rewardHammer', { amount: reward.amount });
    case 'shuffle':
      return t(locale, 'alchemy.rewardShuffle', { amount: reward.amount });
    case 'freeze':
      return t(locale, 'alchemy.rewardFreeze', { amount: reward.amount });
  }
}

function formatAchievementCounter(id: AchievementId, target: number, progress: PlayerProgress): string {
  switch (id) {
    case 'perfect_5_streak':
      return `${Math.min(target, progress.stats.bestPerfectStreak)}/${target}`;
    case 'combo_10':
      return `${Math.min(target, progress.stats.maxComboEver)}/${target}`;
    case 'speed_12s':
      return progress.stats.fastestClearSec !== null
        ? `${progress.stats.fastestClearSec.toFixed(1)}s / ${target}s`
        : `0 / ${target}s`;
    case 'daily_3':
    case 'daily_7':
    case 'daily_14':
      return `${Math.min(target, progress.dailyStreak)}/${target}`;
    case 'frost_master':
      return `${Math.min(target, progress.stats.frozenThawedTotal)}/${target}`;
    case 'spinner_master':
      return `${Math.min(target, progress.stats.spinnersClearedTotal)}/${target}`;
    case 'seal_breaker':
      return `${Math.min(target, progress.stats.sealsShatteredTotal)}/${target}`;
    case 'realm_foundation':
    case 'realm_golden_core':
    case 'realm_ascension': {
      const current = progress.ascensionTier > 0 ? target : Math.min(target, progress.realmId);
      return `${current}/${target}`;
    }
  }
}

/**
 * Full mobile portrait Celadon Porcelain & Imperial Jade UI Shell orchestrating
 * the Tiên Đồ Ascension Path, full-bleed Three.js 3D altar, carved 9-slice HUD,
 * painted RGBA studio sprites, Fever Overdrive, Hammer/Shuffle controls,
 * Star Mastery Chest, Daily Alchemy Furnace, 12-Language Picker, and Armory.
 */
export class AppShell {
  private readonly root: HTMLElement;
  private readonly session: GameSession;
  private readonly renderer: ThreeGameRenderer;

  private shellEl!: HTMLElement;
  private webglStageEl!: HTMLElement;
  private homeScreenEl!: HTMLElement;
  private gameScreenEl!: HTMLElement;
  private gameHudLayerEl!: HTMLElement;
  private roamingBossStageEl!: HTMLElement;
  private bossSkipOverlayEl!: HTMLElement;
  private modalBackdropEl!: HTMLElement;
  private toastEl!: HTMLElement;

  private roamingBossActorEl: HTMLElement | null = null;
  private roamingBossSpriteWrapEl: HTMLElement | null = null;
  private roamingBossHpFillEl: HTMLElement | null = null;
  private roamingBossArchetype: BossArchetype | null = null;
  private cachedBossStageW = 0;
  private cachedBossStageH = 0;
  private comboBarFillEl: HTMLElement | null = null;
  private feverBarFillEl: HTMLElement | null = null;
  private lastAppliedComboPct = -1;
  private lastAppliedFeverPct = -1;
  private bossRoamTimeSec = 0;
  private bossPrevXNorm = 0.5;
  private bossSmoothedVx = 0;
  private bossFacing: 1 | -1 = 1;
  private bossRecoilX = 0;
  private bossRecoilY = 0;
  private bossStrikeStartMs: number | null = null;
  private bossDefeated = false;
  private bossHitTimer: number | null = null;
  private bossStrikeTimer: number | null = null;

  private activeView: ViewMode = 'home';
  private activeModal: ModalKind = null;
  private returnModalAfterAd: ModalKind = null;
  private armoryTab: ArmoryTab = 'relics';
  private onboardingHintDismissed = false;
  private pendingWinModal: LevelCompletionResult | null = null;
  private lastRenderedBoard: BoardState | null = null;
  private bossFinaleInProgress = false;
  private displayedBossHpPct = 100;
  private mockAdState: MockAdState | null = null;
  private toastMessage: string | null = null;

  private alchemySpinning = false;
  private alchemyHighlightIdx: number | null = null;
  private alchemyWinnerIdx: number | null = null;
  private alchemySpinTimers: number[] = [];

  private unsubSession: (() => void) | null = null;
  private unsubRendererTap: (() => void) | null = null;
  private rendererReady = false;
  private destroyed = false;

  private rafId: number | null = null;
  private bossHpRafId: number | null = null;
  private lastFrameMs = 0;
  private winModalTimer: number | null = null;
  private toastTimer: number | null = null;
  private mockAdInterval: number | null = null;

  private readonly handleFirstInteraction = (): void => {
    window.removeEventListener('pointerdown', this.handleFirstInteraction);
    window.removeEventListener('keydown', this.handleFirstInteraction);
    this.session.music.unlock();
    if (crazyGamesBridge.isAudioMutedByPortal()) {
      this.session.music.setPaused(true);
      this.session.audio.setEnabled(false);
    }
  };

  private readonly handleVisibilityChange = (): void => {
    this.session.music.setPaused(document.hidden || crazyGamesBridge.isAudioMutedByPortal());
    if (this.destroyed) {
      return;
    }
    if (document.hidden) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    } else if (this.rafId === null) {
      this.lastFrameMs = performance.now();
      this.startTickLoop();
    }
  };

  private readonly handleWindowResize = (): void => {
    this.invalidateBossStageMetrics();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.destroyed || event.defaultPrevented) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const code = event.code;

    // Prevent accidental outer-page scrolling on CrazyGames with Space/Arrow keys during play
    if (
      this.activeView === 'game' &&
      this.activeModal === null &&
      (code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight')
    ) {
      event.preventDefault();
    }

    if (event.repeat) {
      return;
    }

    if (code === 'Escape') {
      if (this.activeModal !== null) {
        event.preventDefault();
        if (this.activeModal === 'mock_ad') {
          void this.handleUiAction('cancel-mock-ad', {});
        } else if (
          this.activeModal === 'victory' ||
          this.activeModal === 'breakthrough' ||
          this.activeModal === 'defeat'
        ) {
          void this.handleUiAction('go-home', {});
        } else {
          void this.handleUiAction('close-modal', {});
        }
        return;
      }
      if (this.bossFinaleInProgress) {
        event.preventDefault();
        void this.handleUiAction('skip-boss-finale', {});
        return;
      }
      if (this.activeView === 'game' && this.session.getState().hammerMode) {
        event.preventDefault();
        void this.handleUiAction('toggle-hammer', {});
      }
      return;
    }

    if (code === 'KeyM') {
      event.preventDefault();
      void this.handleUiAction('toggle-music', {});
      return;
    }

    if (code === 'Space' || code === 'Enter') {
      if (this.bossFinaleInProgress) {
        event.preventDefault();
        void this.handleUiAction('skip-boss-finale', {});
        return;
      }
      if (this.activeModal === 'victory' || this.activeModal === 'breakthrough') {
        event.preventDefault();
        void this.handleUiAction('next-level', {});
        return;
      }
      if (this.activeModal === 'defeat') {
        event.preventDefault();
        void this.handleUiAction('restart', {});
        return;
      }
      if (this.activeModal === null && this.activeView === 'home') {
        if (!(target instanceof HTMLButtonElement) || target.dataset.action === 'play-current') {
          event.preventDefault();
          void this.handleUiAction('play-current', {});
        }
      }
      return;
    }

    if (this.activeView !== 'game' || this.activeModal !== null || this.bossFinaleInProgress) {
      return;
    }

    const state = this.session.getState();
    const isInteractable = state.status === 'playing' || state.status === 'deadlocked';

    switch (code) {
      case 'KeyR': {
        if (state.status !== 'won') {
          event.preventDefault();
          void this.handleUiAction('restart', {});
        }
        break;
      }
      case 'KeyZ': {
        if (state.undoStackDepth > 0 && isInteractable) {
          event.preventDefault();
          void this.handleUiAction('undo', {});
        }
        break;
      }
      case 'KeyH': {
        if (state.status === 'playing') {
          event.preventDefault();
          void this.handleUiAction('hint', {});
        }
        break;
      }
      case 'Digit1':
      case 'Numpad1': {
        if (isInteractable) {
          event.preventDefault();
          void this.handleUiAction('toggle-hammer', {});
        }
        break;
      }
      case 'Digit2':
      case 'Numpad2': {
        if (isInteractable) {
          event.preventDefault();
          void this.handleUiAction('shuffle', {});
        }
        break;
      }
    }
  };

  private readonly handleRootSubmit = (event: SubmitEvent): void => {
    const form = (event.target as HTMLElement | null)?.closest<HTMLFormElement>(
      'form[data-action="submit-rename"]',
    );
    if (!form) {
      return;
    }
    event.preventDefault();
    const input = form.querySelector<HTMLInputElement>('input[name="playerName"]');
    const val = input?.value ?? '';
    const res = this.session.renamePlayerOnce(val);
    const locale = this.session.getProgress().locale;
    if (res.ok) {
      this.showToast(
        t(locale, 'league.renameSuccess', { name: res.playerName ?? '' }),
        'gold',
      );
      if (this.activeModal === 'leaderboard') {
        this.renderModal();
        this.scrollPlayerRankIntoView();
      }
    } else if (res.reason === 'already_changed') {
      this.showToast(t(locale, 'league.renameAlreadyUsed'));
    } else {
      this.showToast(t(locale, 'league.renameInvalid'), 'danger');
      input?.focus();
    }
  };

  constructor(root: HTMLElement, session: GameSession, renderer?: ThreeGameRenderer) {
    this.root = root;
    this.session = session;
    this.renderer = renderer ?? new ThreeGameRenderer();
  }

  async mount(): Promise<void> {
    this.destroyed = false;
    const initialProgress = this.session.getProgress();
    const isFreshPlayer =
      initialProgress.stats.levelsCompleted === 0 &&
      initialProgress.highestLevel === 1 &&
      !initialProgress.pendingBreakthrough;
    this.activeView = isFreshPlayer ? 'game' : 'home';
    this.onboardingHintDismissed = !isFreshPlayer;

    document.documentElement.lang = initialProgress.locale;
    this.buildBaseDom();
    this.session.syncWeeklyRollover();
    this.applyThemeVariables(initialProgress.equippedTheme);

    this.session.ads.setWebRewardedHandler((placement) => this.openMockAdModal(placement));
    this.session.ads.setAdAudioMuteHandler((muted) => {
      this.session.music.setPaused(muted || document.hidden);
      this.session.audio.setEnabled(!muted && this.session.getProgress().soundEnabled);
    });
    this.unsubSession = this.session.subscribe((event) => this.handleSessionEvent(event));

    window.addEventListener('pointerdown', this.handleFirstInteraction, { once: true, passive: true });
    window.addEventListener('keydown', this.handleFirstInteraction, { once: true });
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('resize', this.handleWindowResize, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    const portalMuted = crazyGamesBridge.isAudioMutedByPortal();
    this.session.music.setPaused(document.hidden || portalMuted);
    if (portalMuted) {
      this.session.audio.setEnabled(false);
    }

    const initialState = this.session.getState();
    if (this.activeView === 'home') {
      this.session.setMusicContext('home');
    } else {
      this.session.setMusicContext(
        initialState.isBossStage || initialState.isBreakthroughTrial ? 'boss' : 'stage',
        initialState.levelDef.id,
      );
    }

    this.displayedBossHpPct = this.computeBossHpPct(initialState);
    this.renderHome();
    this.renderGameHud();
    this.syncRoamingBoss(initialState, true);
    this.renderModal();
    this.syncVisibility();
    if (this.activeView === 'home') {
      this.scrollActiveNodeIntoView();
    }

    this.lastFrameMs = performance.now();
    this.startTickLoop();

    await this.renderer.init(this.webglStageEl);
    if (this.destroyed) {
      return;
    }
    this.rendererReady = true;
    const progress = this.session.getProgress();
    const state = this.session.getState();
    this.renderer.setTheme(progress.equippedTheme);
    this.renderer.setTrail(progress.equippedTrail);
    this.renderer.loadBoard(state.board, {
      tutorialHintTileId: state.levelDef.tutorialHintTileId,
      isBreakthroughTrial: state.isBreakthroughTrial,
      isBossStage: state.isBossStage,
    });
    this.lastRenderedBoard = cloneBoard(state.board);
    this.renderer.syncBoardBadges(state.board);
    this.renderer.setBossHpRatio(this.computeBossHpRatio(state));
    this.renderer.setFeverMode(state.feverActive);
    this.renderer.setHammerMode(state.hammerMode);
    this.unsubRendererTap = this.renderer.onTileTap((tileId) => {
      if (this.activeView !== 'game' || this.activeModal !== null) {
        return;
      }
      this.session.tapTile(tileId);
    });
  }

  destroy(): void {
    this.destroyed = true;
    this.bossFinaleInProgress = false;
    this.clearAlchemySpinTimers();
    this.resetRoamingBossReactions();
    window.removeEventListener('pointerdown', this.handleFirstInteraction);
    window.removeEventListener('keydown', this.handleFirstInteraction);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('resize', this.handleWindowResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.root.removeEventListener('submit', this.handleRootSubmit);
    this.session.ads.setAdAudioMuteHandler(undefined);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.bossHpRafId !== null) {
      cancelAnimationFrame(this.bossHpRafId);
      this.bossHpRafId = null;
    }
    if (this.winModalTimer !== null) {
      window.clearTimeout(this.winModalTimer);
      this.winModalTimer = null;
    }
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.mockAdInterval !== null) {
      window.clearInterval(this.mockAdInterval);
      this.mockAdInterval = null;
    }
    if (this.mockAdState) {
      this.mockAdState.resolve({ rewarded: false });
      this.mockAdState = null;
    }
    this.roamingBossActorEl = null;
    this.roamingBossSpriteWrapEl = null;
    this.roamingBossHpFillEl = null;
    this.roamingBossArchetype = null;
    this.cachedBossStageW = 0;
    this.cachedBossStageH = 0;
    this.comboBarFillEl = null;
    this.feverBarFillEl = null;
    this.lastAppliedComboPct = -1;
    this.lastAppliedFeverPct = -1;
    this.unsubSession?.();
    this.unsubSession = null;
    this.unsubRendererTap?.();
    this.unsubRendererTap = null;
    this.renderer.destroy();
    this.root.innerHTML = '';
  }

  private buildBaseDom(): void {
    const locale = this.session.getProgress().locale;
    this.root.innerHTML = `
      <div class="app-shell">
        <div class="webgl-stage"></div>
        <div class="ui-frame">
          <section class="home-screen ${this.activeView === 'home' ? '' : 'is-hidden'}" aria-label="${escapeHtml(t(locale, 'path.title'))}"></section>
          <section class="game-screen ${this.activeView === 'game' ? '' : 'is-hidden'}" aria-label="${escapeHtml(t(locale, 'app.title'))}">
            <div class="game-hud-layer"></div>
            <div class="roaming-boss-stage is-hidden" aria-hidden="true"></div>
          </section>
          <footer class="admob-banner-dock" aria-label="Advertisement">
            <span class="admob-banner-inner">AdMob Adaptive Banner · 50dp Safe Zone</span>
          </footer>
        </div>
        <div
          class="boss-skip-overlay is-hidden"
          data-action="skip-boss-finale"
          role="button"
          tabindex="0"
          aria-label="${escapeHtml(t(locale, 'boss.skipFinale'))}"
        >
          <span class="boss-skip-pill">${escapeHtml(t(locale, 'boss.skipFinale'))}</span>
        </div>
        <div class="toast-banner" hidden></div>
        <div class="modal-backdrop is-hidden" role="dialog" aria-modal="true"></div>
      </div>
    `;

    this.shellEl = this.root.querySelector('.app-shell')!;
    this.webglStageEl = this.root.querySelector('.webgl-stage')!;
    this.homeScreenEl = this.root.querySelector('.home-screen')!;
    this.gameScreenEl = this.root.querySelector('.game-screen')!;
    this.gameHudLayerEl = this.gameScreenEl.querySelector('.game-hud-layer')!;
    this.roamingBossStageEl = this.gameScreenEl.querySelector('.roaming-boss-stage')!;
    this.bossSkipOverlayEl = this.root.querySelector('.boss-skip-overlay')!;
    this.modalBackdropEl = this.root.querySelector('.modal-backdrop')!;
    this.toastEl = this.root.querySelector('.toast-banner')!;

    this.bindRootDelegatedEvents();
  }

  private bindRootDelegatedEvents(): void {
    this.shellEl.addEventListener('click', (event) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
      if (!target) {
        return;
      }
      const action = target.dataset.action;
      if (!action) {
        return;
      }
      void this.handleUiAction(action, target.dataset);
    });

    this.bossSkipOverlayEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        void this.handleUiAction('skip-boss-finale', this.bossSkipOverlayEl.dataset);
      }
    });

    this.root.removeEventListener('submit', this.handleRootSubmit);
    this.root.addEventListener('submit', this.handleRootSubmit);
  }

  private async handleUiAction(action: string, data: DOMStringMap): Promise<void> {
    switch (action) {
      case 'play-current': {
        this.session.startLevel(this.session.getProgress().highestLevel);
        this.activeView = 'game';
        this.activeModal = null;
        this.syncVisibility();
        this.renderGameHud();
        this.renderModal();
        break;
      }
      case 'play-level': {
        const lvl = Number(data.level);
        if (Number.isFinite(lvl) && lvl >= 1 && lvl <= this.session.getProgress().highestLevel) {
          this.session.startLevel(lvl);
          this.activeView = 'game';
          this.activeModal = null;
          this.syncVisibility();
          this.renderGameHud();
          this.renderModal();
        }
        break;
      }
      case 'play-daily': {
        this.session.startDailyChallenge();
        this.activeView = 'game';
        this.activeModal = null;
        this.syncVisibility();
        this.renderGameHud();
        this.renderModal();
        break;
      }
      case 'go-home': {
        this.clearWinTimer();
        this.clearAlchemySpinTimers();
        this.pendingWinModal = null;
        this.bossFinaleInProgress = false;
        this.hideBossSkipOverlay();
        if (this.rendererReady) {
          this.renderer.skipBossFinale();
          this.renderer.setFeverMode(false);
          this.renderer.setHammerMode(false);
        }
        this.activeModal = null;
        this.activeView = 'home';
        this.resetRoamingBossReactions();
        this.session.setMusicContext('home');
        this.session.syncWeeklyRollover();
        this.syncVisibility();
        this.renderHome();
        this.renderModal();
        this.scrollActiveNodeIntoView();
        break;
      }
      case 'claim-chest': {
        const milestone = Number(data.milestone);
        if (Number.isFinite(milestone)) {
          this.session.claimChest(milestone);
        }
        break;
      }
      case 'open-star-chest': {
        this.activeModal = 'star_chest';
        this.renderModal();
        break;
      }
      case 'claim-star-chest': {
        this.session.claimStarChest();
        break;
      }
      case 'open-alchemy': {
        this.clearAlchemySpinTimers();
        this.alchemySpinning = false;
        this.alchemyHighlightIdx = null;
        this.alchemyWinnerIdx = null;
        this.activeModal = 'alchemy';
        this.renderModal();
        break;
      }
      case 'spin-alchemy': {
        if (this.alchemySpinning) {
          return;
        }
        await this.session.spinAlchemyFurnace();
        break;
      }
      case 'open-leaderboard': {
        this.session.syncWeeklyRollover();
        this.activeModal = 'leaderboard';
        this.renderModal();
        this.scrollPlayerRankIntoView();
        break;
      }
      case 'open-realms': {
        this.activeModal = 'realms';
        this.renderModal();
        this.scrollCurrentRealmIntoView();
        break;
      }
      case 'claim-weekly-reward': {
        const res = this.session.claimWeeklyReward();
        if (res.ok) {
          const locale = this.session.getProgress().locale;
          this.showToast(
            t(locale, 'league.rewardClaimedToast', {
              stones: res.spiritStonesAwarded,
              hints: res.hintsAwarded,
            }),
          );
          this.scrollPlayerRankIntoView();
        }
        break;
      }
      case 'open-native-leaderboard': {
        const tierId = this.session.getProgress().weeklyLeague?.tierId ?? 0;
        void this.session.leaderboard.showNativeLeaderboard(tierId);
        break;
      }
      case 'skip-boss-finale': {
        this.hideBossSkipOverlay();
        if (this.rendererReady) {
          this.renderer.skipBossFinale();
        } else {
          this.bossFinaleInProgress = false;
          this.maybePresentPendingWinModal(true);
        }
        break;
      }
      case 'open-armory': {
        const requestedTab = data.tab as ArmoryTab | undefined;
        this.armoryTab =
          requestedTab === 'relics' ||
          requestedTab === 'trails' ||
          requestedTab === 'themes' ||
          requestedTab === 'achievements'
            ? requestedTab
            : 'relics';
        this.activeModal = 'armory';
        this.renderModal();
        break;
      }
      case 'armory-tab': {
        const tab = data.tab as ArmoryTab;
        if (
          tab === 'relics' ||
          tab === 'trails' ||
          tab === 'themes' ||
          tab === 'achievements'
        ) {
          this.armoryTab = tab;
          this.renderModal();
        }
        break;
      }
      case 'upgrade-relic': {
        const relicId = data.relicId as RelicId | undefined;
        if (relicId === 'gourd' || relicId === 'compass' || relicId === 'bell') {
          const res = this.session.upgradeRelic(relicId);
          if (!res.ok && res.cost > 0) {
            this.showToast(t(this.session.getProgress().locale, 'armory.insufficient'));
          }
        }
        break;
      }
      case 'equip-theme': {
        const themeId = data.themeId as ThemeId | undefined;
        if (themeId) {
          this.session.equipTheme(themeId);
        }
        break;
      }
      case 'buy-equip-trail': {
        const trailId = data.trailId as TrailId | undefined;
        if (trailId) {
          this.session.buyOrEquipTrail(trailId);
        }
        break;
      }
      case 'open-settings': {
        this.activeModal = 'settings';
        this.renderModal();
        break;
      }
      case 'open-streak': {
        this.activeModal = 'streak';
        this.renderModal();
        break;
      }
      case 'buy-freeze-stones': {
        const ok = this.session.buyStreakFreezeWithStones();
        if (!ok) {
          this.showToast(t(this.session.getProgress().locale, 'armory.insufficient'));
        }
        break;
      }
      case 'watch-freeze-ad': {
        await this.session.earnStreakFreezeWithAd();
        break;
      }
      case 'toggle-sound': {
        this.session.toggleSound();
        if (crazyGamesBridge.isAudioMutedByPortal()) {
          this.session.audio.setEnabled(false);
        }
        break;
      }
      case 'toggle-music': {
        const next = !this.session.getProgress().musicEnabled;
        this.session.setMusicEnabled(next);
        if (next) {
          this.session.music.unlock();
        }
        if (crazyGamesBridge.isAudioMutedByPortal()) {
          this.session.music.setPaused(true);
        }
        break;
      }
      case 'toggle-haptics': {
        this.session.toggleHaptics();
        break;
      }
      case 'select-locale': {
        const rawLocale = data.locale as Locale | undefined;
        if (rawLocale && SUPPORTED_LOCALES.includes(rawLocale)) {
          this.session.setLocale(rawLocale);
          document.documentElement.lang = rawLocale;
          this.renderHome();
          this.renderGameHud();
          this.renderModal();
        }
        break;
      }
      case 'toggle-locale': {
        const nextLocale = this.session.toggleLocale();
        document.documentElement.lang = nextLocale;
        this.renderHome();
        this.renderGameHud();
        this.renderModal();
        break;
      }
      case 'close-modal': {
        if (this.activeModal === 'mock_ad' && this.mockAdState) {
          this.finishMockAd(false);
        } else {
          this.clearAlchemySpinTimers();
          this.alchemySpinning = false;
          this.activeModal = null;
          this.renderModal();
        }
        break;
      }
      case 'undo': {
        await this.session.useUndo();
        break;
      }
      case 'hint': {
        await this.session.useHint();
        break;
      }
      case 'toggle-hammer': {
        await this.session.toggleHammerMode();
        break;
      }
      case 'shuffle': {
        await this.session.useShuffle();
        break;
      }
      case 'restart': {
        this.clearWinTimer();
        this.pendingWinModal = null;
        this.bossFinaleInProgress = false;
        this.hideBossSkipOverlay();
        if (this.rendererReady) {
          this.renderer.skipBossFinale();
        }
        this.activeModal = null;
        this.renderModal();
        await this.session.restartLevel();
        break;
      }
      case 'revive-ad': {
        await this.session.reviveWithAd();
        break;
      }
      case 'double-qi': {
        await this.session.claimDoubleQi();
        break;
      }
      case 'next-level': {
        this.clearWinTimer();
        this.pendingWinModal = null;
        this.activeModal = null;
        this.renderModal();
        this.session.advanceToNextLevel();
        break;
      }
      case 'claim-mock-ad': {
        if (this.mockAdState?.ready) {
          this.finishMockAd(true);
        }
        break;
      }
      case 'cancel-mock-ad': {
        this.finishMockAd(false);
        break;
      }
    }
  }

  private handleSessionEvent(event: SessionEvent): void {
    switch (event.type) {
      case 'level_started': {
        this.clearWinTimer();
        this.pendingWinModal = null;
        this.bossFinaleInProgress = false;
        this.hideBossSkipOverlay();
        const state = this.session.getState();
        this.lastRenderedBoard = cloneBoard(event.levelDef.board);
        this.displayedBossHpPct = this.computeBossHpPct(state);
        if (this.rendererReady) {
          this.renderer.setFeverMode(false);
          this.renderer.setHammerMode(false);
          this.renderer.loadBoard(event.levelDef.board, {
            tutorialHintTileId: event.levelDef.tutorialHintTileId,
            isBreakthroughTrial: Boolean(event.levelDef.isBreakthroughTrial),
            isBossStage: state.isBossStage,
          });
          this.renderer.syncBoardBadges(event.levelDef.board);
          this.renderer.setBossHpRatio(this.computeBossHpRatio(state));
          this.renderer.setComboAura(0);
        }
        this.renderGameHud();
        this.syncRoamingBoss(state, true);
        break;
      }
      case 'tile_cleared': {
        if (!this.onboardingHintDismissed) {
          this.onboardingHintDismissed = true;
        }
        const state = this.session.getState();
        const locale = this.session.getProgress().locale;
        const hpRatio = this.computeBossHpRatio(state);
        const triggerSwordClash = state.isBossStage || event.combo >= 4;
        const prevPartner =
          event.outcome.linkedClearedId !== null
            ? this.lastRenderedBoard?.tiles.find(
                (tile) => tile.id === event.outcome.linkedClearedId,
              )
            : undefined;
        const partnerDir: Direction = prevPartner?.dir ?? event.dir;
        this.lastRenderedBoard = cloneBoard(state.board);

        if (event.usedPortalId !== null) {
          this.session.audio.playPortalWarp();
        }
        if (event.lightningStrikeIds.length > 0) {
          this.session.audio.playLightningZap();
        }
        if (triggerSwordClash) {
          this.session.audio.playSwordClash();
        }

        const clearedRow = event.clearedRows.length > 0;
        const clearedCol = event.clearedCols.length > 0;
        if (clearedRow && clearedCol) {
          this.showToast(t(locale, 'feedback.crossDance'), 'gold');
        } else if (clearedRow) {
          this.showToast(t(locale, 'feedback.koiDance'), 'gold');
        } else if (clearedCol) {
          this.showToast(t(locale, 'feedback.swordDance'), 'gold');
        } else if (event.outcome.linkedClearedId !== null) {
          this.showToast(t(locale, 'feedback.twinLaunch'), 'gold');
        } else if (event.outcome.armorCrackedIds.length > 0) {
          this.showToast(t(locale, 'feedback.armorCracked'));
        }

        if (this.rendererReady) {
          this.renderer.showHintHighlight(null);
          if (clearedRow) {
            this.renderer.playRowKoiDance(event.clearedRows);
          }
          if (clearedCol) {
            this.renderer.playColSwordDance(event.clearedCols);
          }
          this.renderer.animateTileExit(
            event.tileId,
            event.dir,
            () => {
              this.session.completeTileAnimation(event.tileId);
            },
            {
              usedPortalId: event.usedPortalId,
              rayWaypoints: event.outcome.rayWaypoints,
              feverActive: state.feverActive,
              triggerSwordClash,
            },
          );
          if (event.outcome.linkedClearedId !== null) {
            this.renderer.animateTileExit(
              event.outcome.linkedClearedId,
              partnerDir,
              () => {},
              {
                rayWaypoints: event.outcome.linkedRayWaypoints,
                feverActive: state.feverActive,
                triggerSwordClash,
              },
            );
          }
          if (event.lightningStrikeIds.length > 0) {
            this.renderer.animateLightningArc(event.tileId, event.lightningStrikeIds);
          }
          if (event.outcome.thawedIds.length > 0) {
            this.renderer.animateFrostShatter(event.outcome.thawedIds);
          }
          if (event.outcome.armorCrackedIds.length > 0) {
            this.renderer.animateArmorCrack(event.outcome.armorCrackedIds, state.board);
          }
          this.renderer.syncFrozenCounters(state.board);
          this.renderer.syncBoardBadges(state.board);
          if (event.outcome.shatteredSealIds.length > 0) {
            this.renderer.animateSealShatter(event.outcome.shatteredSealIds);
          }
          if (event.outcome.rotatedSpinnerIds.length > 0) {
            this.renderer.animateSpinnerRotations(
              event.outcome.rotatedSpinnerIds,
              state.board,
            );
          }
          this.renderer.setBossHpRatio(hpRatio);
          this.renderer.setComboAura(event.combo);
        } else {
          this.session.completeTileAnimation(event.tileId);
        }
        this.renderGameHud();
        if (state.isBossStage || state.isBreakthroughTrial) {
          this.triggerRoamingBossHit(this.computeBossHpPct(state));
        }
        break;
      }
      case 'tile_blocked': {
        if (this.rendererReady) {
          this.renderer.animateTileBounce(event.tileId, event.dir);
          this.renderer.setComboAura(0);
        }
        this.renderGameHud();
        break;
      }
      case 'tile_frozen_tap':
      case 'tile_armored_tap':
      case 'tile_boss_locked_tap': {
        if (this.rendererReady) {
          this.renderer.animateFrozenClink(event.tileId);
        }
        this.renderGameHud();
        break;
      }
      case 'tile_seal_tap': {
        this.renderGameHud();
        break;
      }
      case 'countdown_exploded': {
        const state = this.session.getState();
        this.lastRenderedBoard = cloneBoard(state.board);
        if (this.rendererReady) {
          this.renderer.animateCountdownExplosion(event.tileIds);
          this.renderer.syncBoardBadges(state.board);
        }
        this.showToast(t(this.session.getProgress().locale, 'feedback.countdownExploded'), 'danger');
        this.renderGameHud();
        break;
      }
      case 'boss_counter_strike': {
        this.lastRenderedBoard = cloneBoard(event.board);
        if (this.rendererReady) {
          this.renderer.animateBossCounterStrike(event.lockedTileId, event.board);
          this.renderer.syncBoardBadges(event.board);
        }
        this.showToast(t(this.session.getProgress().locale, 'boss.counterStrike'), 'danger');
        this.renderGameHud();
        this.triggerRoamingBossStrike();
        break;
      }
      case 'boss_strike_blocked': {
        this.showToast(t(this.session.getProgress().locale, 'boss.bellBlocked'), 'gold');
        this.renderGameHud();
        break;
      }
      case 'boss_stunned': {
        this.lastRenderedBoard = cloneBoard(event.board);
        if (this.rendererReady) {
          this.renderer.animateBossStunned(event.unlockedIds, event.board);
          this.renderer.syncBoardBadges(event.board);
        }
        this.showToast(t(this.session.getProgress().locale, 'boss.stunnedToast'), 'gold');
        this.renderGameHud();
        break;
      }
      case 'relic_upgraded': {
        const locale = this.session.getProgress().locale;
        const name = t(locale, `relic.${event.relicId}.name`);
        this.showToast(
          t(locale, 'relic.upgradedToast', { name, level: event.newLevel }),
          'gold',
        );
        this.renderHome();
        this.renderModal();
        break;
      }
      case 'tile_animation_completed': {
        this.maybePresentPendingWinModal();
        break;
      }
      case 'undo': {
        const state = this.session.getState();
        this.lastRenderedBoard = cloneBoard(event.board);
        this.displayedBossHpPct = this.computeBossHpPct(state);
        if (this.rendererReady) {
          this.renderer.setHammerMode(state.hammerMode);
          this.renderer.setFeverMode(state.feverActive);
          this.renderer.loadBoard(event.board, {
            isBreakthroughTrial: state.isBreakthroughTrial,
            isBossStage: state.isBossStage,
          });
          this.renderer.syncBoardBadges(event.board);
          this.renderer.setBossHpRatio(this.computeBossHpRatio(state));
          this.renderer.setComboAura(0);
        }
        this.renderGameHud();
        this.syncRoamingBoss(state, true);
        break;
      }
      case 'hint_shown': {
        if (this.rendererReady) {
          this.renderer.showHintHighlight(event.tileId);
        }
        this.renderGameHud();
        break;
      }
      case 'hint_pulse':
      case 'combo_expired': {
        if (event.type === 'combo_expired' && this.rendererReady) {
          this.renderer.setComboAura(0);
        }
        this.renderGameHud();
        break;
      }
      case 'fever_started': {
        if (this.rendererReady) {
          this.renderer.setFeverMode(true);
        }
        this.renderGameHud();
        break;
      }
      case 'fever_ended': {
        if (this.rendererReady) {
          this.renderer.setFeverMode(false);
        }
        this.renderGameHud();
        break;
      }
      case 'hammer_mode_changed': {
        if (this.rendererReady) {
          this.renderer.setHammerMode(event.active);
        }
        this.renderGameHud();
        break;
      }
      case 'hammer_used': {
        const state = this.session.getState();
        this.lastRenderedBoard = cloneBoard(event.board);
        if (this.rendererReady) {
          this.renderer.showHintHighlight(null);
          this.renderer.animateHammerImpact(event.tileId, event.action, event.board);
          this.renderer.syncBoardBadges(event.board);
          this.renderer.setBossHpRatio(this.computeBossHpRatio(state));
        }
        this.renderGameHud();
        if (state.isBossStage || state.isBreakthroughTrial) {
          this.triggerRoamingBossHit(this.computeBossHpPct(state));
        }
        break;
      }
      case 'board_shuffled': {
        const state = this.session.getState();
        this.lastRenderedBoard = cloneBoard(event.board);
        if (this.rendererReady) {
          this.renderer.showHintHighlight(null);
          this.renderer.animateBoardShuffle(event.board, event.changedTileIds);
          this.renderer.syncBoardBadges(event.board);
          this.renderer.setBossHpRatio(this.computeBossHpRatio(state));
        }
        this.renderGameHud();
        break;
      }
      case 'star_chest_claimed': {
        const locale = this.session.getProgress().locale;
        this.showToast(
          t(locale, 'starChest.rewardToast', {
            stones: event.stones,
            hints: event.hints,
            hammers: event.hammers,
            shuffles: event.shuffles,
          }),
        );
        this.renderHome();
        this.renderGameHud();
        this.renderModal();
        break;
      }
      case 'alchemy_spun': {
        this.playAlchemySpinAnimation(event.slotIndex, event.reward);
        break;
      }
      case 'deadlocked': {
        if (this.rendererReady) {
          this.renderer.setComboAura(0);
        }
        this.renderGameHud();
        break;
      }
      case 'level_won': {
        crazyGamesBridge.setGameplayActive(false);
        crazyGamesBridge.happytime();
        const state = this.session.getState();
        this.pendingWinModal = event.result;
        const isBossOrBreakthrough = state.isBossStage || event.result.breakthroughCompleted;

        if (isBossOrBreakthrough) {
          this.session.audio.playBossDefeat();
          this.triggerRoamingBossDefeat();
        }
        if (this.rendererReady) {
          this.renderer.setFeverMode(false);
          this.renderer.setHammerMode(false);
          if (event.result.breakthroughCompleted) {
            this.renderer.playBreakthroughVfx();
          }
        }
        this.renderHome();
        this.renderGameHud();
        if (!this.rendererReady) {
          this.bossFinaleInProgress = false;
          this.hideBossSkipOverlay();
          this.maybePresentPendingWinModal(true);
        } else if (isBossOrBreakthrough) {
          this.clearWinTimer();
          this.bossFinaleInProgress = true;
          this.showBossSkipOverlay();
          this.winModalTimer = window.setTimeout(() => {
            this.winModalTimer = null;
            this.renderer.skipBossFinale();
            if (this.bossFinaleInProgress) {
              this.bossFinaleInProgress = false;
              this.hideBossSkipOverlay();
              this.maybePresentPendingWinModal(true);
            }
          }, 2500);
          this.renderer.playBossDefeatFinale(() => {
            this.clearWinTimer();
            this.bossFinaleInProgress = false;
            this.hideBossSkipOverlay();
            this.maybePresentPendingWinModal(true);
          });
        } else {
          this.clearWinTimer();
          this.winModalTimer = window.setTimeout(() => {
            this.winModalTimer = null;
            this.maybePresentPendingWinModal(true);
          }, 520);
        }
        break;
      }
      case 'level_lost': {
        this.activeModal = 'defeat';
        this.renderGameHud();
        this.renderModal();
        break;
      }
      case 'revived': {
        this.returnModalAfterAd = null;
        if (this.activeModal === 'defeat' || this.activeModal === null) {
          this.activeModal = null;
        }
        this.renderGameHud();
        this.renderModal();
        break;
      }
      case 'theme_changed': {
        this.applyThemeVariables(event.themeId);
        if (this.rendererReady) {
          this.renderer.setTheme(event.themeId);
        }
        this.renderHome();
        this.renderModal();
        break;
      }
      case 'trail_changed': {
        if (this.rendererReady) {
          this.renderer.setTrail(event.trailId);
        }
        this.renderModal();
        break;
      }
      case 'chest_claimed': {
        const locale = this.session.getProgress().locale;
        this.showToast(
          t(locale, 'path.chestClaimedToast', {
            stones: event.result.spiritStonesAwarded,
            hints: event.result.hintsAwarded,
          }),
        );
        this.renderHome();
        break;
      }
      case 'player_renamed': {
        if (this.activeModal === 'leaderboard') {
          this.renderModal();
          this.scrollPlayerRankIntoView();
        }
        break;
      }
      case 'double_qi_claimed':
      case 'progress_changed': {
        this.renderHome();
        this.renderGameHud();
        if (!(this.activeModal === 'alchemy' && this.alchemySpinning)) {
          this.renderModal();
        }
        break;
      }
    }
  }

  private clearAlchemySpinTimers(): void {
    for (const timerId of this.alchemySpinTimers) {
      window.clearTimeout(timerId);
    }
    this.alchemySpinTimers = [];
  }

  private playAlchemySpinAnimation(targetSlot: number, reward: AlchemyReward): void {
    this.clearAlchemySpinTimers();
    const totalSlots = ALCHEMY_REWARDS.length;
    const steps = ALCHEMY_SPIN_TIMESTAMPS_MS.length;
    const startOffset = (targetSlot - (steps - 1) % totalSlots + totalSlots * 3) % totalSlots;

    this.alchemySpinning = true;
    this.alchemyWinnerIdx = null;
    this.alchemyHighlightIdx = startOffset;

    if (this.activeModal === 'alchemy') {
      this.renderModal();
    }

    ALCHEMY_SPIN_TIMESTAMPS_MS.forEach((delayMs, stepIdx) => {
      const slotIdx = (startOffset + stepIdx) % totalSlots;
      const isFinal = stepIdx === steps - 1;
      const timerId = window.setTimeout(() => {
        if (this.destroyed) {
          return;
        }
        this.alchemyHighlightIdx = slotIdx;
        if (isFinal) {
          this.alchemySpinning = false;
          this.alchemyWinnerIdx = targetSlot;
          const locale = this.session.getProgress().locale;
          this.showToast(
            t(locale, 'alchemy.wonToast', {
              reward: formatAlchemyReward(locale, reward),
            }),
          );
          this.renderHome();
          if (this.activeModal === 'alchemy') {
            this.renderModal();
          }
          return;
        }
        this.updateAlchemyHighlightDom(slotIdx);
      }, delayMs);
      this.alchemySpinTimers.push(timerId);
    });
  }

  private updateAlchemyHighlightDom(activeSlotIdx: number): void {
    if (this.activeModal !== 'alchemy') {
      return;
    }
    const slots = this.modalBackdropEl.querySelectorAll<HTMLElement>('.alchemy-slot');
    slots.forEach((slotEl) => {
      const idx = Number(slotEl.dataset.slotIndex);
      slotEl.classList.toggle('is-highlighted', idx === activeSlotIdx);
    });
  }

  private maybePresentPendingWinModal(forceNow = false): void {
    if (!this.pendingWinModal || this.session.getState().status !== 'won') {
      return;
    }
    if (this.bossFinaleInProgress && !forceNow) {
      return;
    }
    const result = this.pendingWinModal;
    if (result.breakthroughCompleted && !forceNow) {
      this.clearWinTimer();
      this.winModalTimer = window.setTimeout(() => {
        this.winModalTimer = null;
        this.maybePresentPendingWinModal(true);
      }, 650);
      return;
    }
    this.clearWinTimer();
    this.bossFinaleInProgress = false;
    this.hideBossSkipOverlay();
    this.pendingWinModal = null;
    this.activeModal = result.breakthroughCompleted ? 'breakthrough' : 'victory';
    this.renderGameHud();
    this.renderModal();
  }

  private computeBossHpRatio(state = this.session.getState()): number {
    const totalArrows = Math.max(1, countArrowTiles(state.levelDef.board));
    const remainingArrows = countArrowTiles(state.board);
    return Math.max(0, Math.min(1, remainingArrows / totalArrows));
  }

  private computeBossHpPct(state = this.session.getState()): number {
    return Math.round(this.computeBossHpRatio(state) * 100);
  }

  private showBossSkipOverlay(): void {
    const locale = this.session.getProgress().locale;
    const label = t(locale, 'boss.skipFinale');
    this.bossSkipOverlayEl.setAttribute('aria-label', label);
    const pill = this.bossSkipOverlayEl.querySelector('.boss-skip-pill');
    if (pill) {
      pill.textContent = label;
    }
    this.bossSkipOverlayEl.classList.remove('is-hidden');
  }

  private hideBossSkipOverlay(): void {
    this.bossSkipOverlayEl.classList.add('is-hidden');
  }

  private scrollPlayerRankIntoView(): void {
    requestAnimationFrame(() => {
      const listEl = this.modalBackdropEl.querySelector<HTMLElement>('.league-list');
      const playerRow = this.modalBackdropEl.querySelector<HTMLElement>('.league-row.is-player');
      if (listEl && playerRow) {
        const listRect = listEl.getBoundingClientRect();
        const rowRect = playerRow.getBoundingClientRect();
        if (listRect.height > 0 && rowRect.height > 0) {
          const offset = rowRect.top - listRect.top + listEl.scrollTop;
          listEl.scrollTop = Math.max(0, offset - listEl.clientHeight * 0.5 + rowRect.height * 0.5);
        } else {
          listEl.scrollTop = Math.max(0, playerRow.offsetTop - listEl.clientHeight * 0.5);
        }
      }
    });
  }

  private scrollCurrentRealmIntoView(): void {
    requestAnimationFrame(() => {
      const listEl = this.modalBackdropEl.querySelector<HTMLElement>('.realm-ladder-list');
      const currentItem = this.modalBackdropEl.querySelector<HTMLElement>(
        '.realm-ladder-item.is-current',
      );
      if (listEl && currentItem) {
        const listRect = listEl.getBoundingClientRect();
        const itemRect = currentItem.getBoundingClientRect();
        if (listRect.height > 0 && itemRect.height > 0) {
          const offset = itemRect.top - listRect.top + listEl.scrollTop;
          listEl.scrollTop = Math.max(
            0,
            offset - listEl.clientHeight * 0.5 + itemRect.height * 0.5,
          );
        } else {
          listEl.scrollTop = Math.max(0, currentItem.offsetTop - listEl.clientHeight * 0.5);
        }
      }
    });
  }

  private clearWinTimer(): void {
    if (this.winModalTimer !== null) {
      window.clearTimeout(this.winModalTimer);
      this.winModalTimer = null;
    }
  }

  private applyThemeVariables(themeId: ThemeId): void {
    const theme = getThemeById(themeId);
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--theme-top', theme.skyTopCss);
    rootStyle.setProperty('--theme-bottom', theme.skyBottomCss);
    rootStyle.setProperty('--theme-accent', theme.accentCss);
  }

  private syncVisibility(): void {
    if (this.activeView === 'home') {
      this.homeScreenEl.classList.remove('is-hidden');
      this.gameScreenEl.classList.add('is-hidden');
      this.webglStageEl.classList.add('is-dimmed');
    } else {
      this.homeScreenEl.classList.add('is-hidden');
      this.gameScreenEl.classList.remove('is-hidden');
      this.webglStageEl.classList.remove('is-dimmed');
      this.invalidateBossStageMetrics();
      if (this.roamingBossActorEl && !this.bossDefeated) {
        this.updateRoamingBossFrame(0, performance.now(), this.session.getState().bossStunnedMoves > 0);
      }
    }
    crazyGamesBridge.setGameplayActive(this.activeView === 'game' && this.activeModal === null);
  }

  private invalidateBossStageMetrics(): void {
    this.cachedBossStageW = 0;
    this.cachedBossStageH = 0;
  }

  private startTickLoop(): void {
    if (this.destroyed || this.rafId !== null || document.hidden) {
      return;
    }
    const step = (nowMs: number): void => {
      if (this.destroyed || document.hidden) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(step);

      const dtMs = Math.min(100, Math.max(0, nowMs - this.lastFrameMs));
      this.lastFrameMs = nowMs;

      if (this.activeView === 'game' && this.activeModal === null) {
        const prevCombo = this.session.getComboState();
        this.session.tick(dtMs);
        const nextCombo = this.session.getComboState();
        const liveState = this.session.getState();

        // Update lightweight combo bar width directly without re-rendering full HUD (skip < 0.2% deltas)
        if (nextCombo.combo > 0 || (prevCombo.combo > 0 && nextCombo.combo === 0)) {
          const fill = this.comboBarFillEl;
          if (fill) {
            const comboWindowMs = Math.max(1, liveState.comboWindowMs);
            const pct =
              nextCombo.combo > 0
                ? Math.max(0, Math.min(100, (nextCombo.comboRemainingMs / comboWindowMs) * 100))
                : 0;
            if (
              this.lastAppliedComboPct < 0 ||
              Math.abs(pct - this.lastAppliedComboPct) >= 0.2 ||
              (pct === 0 && this.lastAppliedComboPct !== 0)
            ) {
              fill.style.width = `${pct.toFixed(1)}%`;
              this.lastAppliedComboPct = pct;
            }
          }
        }

        // Update live Overdrive Fever drain smoothly during active Fever (skip < 0.2% deltas)
        if (liveState.feverActive) {
          const feverFill = this.feverBarFillEl;
          if (feverFill) {
            const pct = Math.max(
              0,
              Math.min(100, (liveState.feverRemainingMs / FEVER_DURATION_MS) * 100),
            );
            if (
              this.lastAppliedFeverPct < 0 ||
              Math.abs(pct - this.lastAppliedFeverPct) >= 0.2 ||
              (pct === 0 && this.lastAppliedFeverPct !== 0)
            ) {
              feverFill.style.width = `${pct.toFixed(1)}%`;
              this.lastAppliedFeverPct = pct;
            }
          }
        }

        // Smooth 60 FPS continuous roaming boss flight (direct GPU transform updates, zero HUD re-renders)
        if (this.roamingBossActorEl && !this.bossDefeated) {
          this.updateRoamingBossFrame(dtMs, nowMs, liveState.bossStunnedMoves > 0);
        }
      }
    };
    this.rafId = requestAnimationFrame(step);
  }

  private resetRoamingBossReactions(): void {
    if (this.bossHitTimer !== null) {
      window.clearTimeout(this.bossHitTimer);
      this.bossHitTimer = null;
    }
    if (this.bossStrikeTimer !== null) {
      window.clearTimeout(this.bossStrikeTimer);
      this.bossStrikeTimer = null;
    }
    this.bossStrikeStartMs = null;
    this.bossDefeated = false;
    this.bossRecoilX = 0;
    this.bossRecoilY = 0;
    if (this.roamingBossActorEl) {
      this.roamingBossActorEl.classList.remove('is-hit', 'is-striking', 'is-defeated', 'is-stunned');
    }
  }

  private syncRoamingBoss(state = this.session.getState(), resetMotion = false): void {
    const showBoss = state.isBossStage || state.isBreakthroughTrial;
    if (!showBoss) {
      this.resetRoamingBossReactions();
      this.roamingBossStageEl.classList.add('is-hidden');
      this.roamingBossStageEl.innerHTML = '';
      this.roamingBossActorEl = null;
      this.roamingBossSpriteWrapEl = null;
      this.roamingBossHpFillEl = null;
      this.roamingBossArchetype = null;
      return;
    }

    const hpPct = this.computeBossHpPct(state);
    this.roamingBossStageEl.classList.remove('is-hidden');

    const needsMount =
      !this.roamingBossActorEl || this.roamingBossArchetype !== state.bossArchetype || resetMotion;

    if (needsMount) {
      this.resetRoamingBossReactions();
      this.roamingBossArchetype = state.bossArchetype;
      this.roamingBossStageEl.innerHTML = withEagerImg(`
        <div class="roaming-boss-actor archetype-${state.bossArchetype}">
          <div class="roaming-boss-body">
            <span class="roaming-boss-aura archetype-${state.bossArchetype}" aria-hidden="true"></span>
            <div class="roaming-boss-sprite-wrap">
              ${renderBossPortrait(state.bossArchetype, 'roaming-boss-sprite')}
            </div>
            <div class="roaming-boss-slash" aria-hidden="true">
              <span class="slash-blade slash-blade-a"></span>
              <span class="slash-blade slash-blade-b"></span>
            </div>
            <div class="roaming-boss-stun-stars" aria-hidden="true">
              <span class="stun-star star-1"></span>
              <span class="stun-star star-2"></span>
              <span class="stun-star star-3"></span>
            </div>
          </div>
          <div class="roaming-boss-hp-bar">
            <div class="roaming-boss-hp-fill" style="width: ${hpPct}%"></div>
          </div>
        </div>
      `);
      this.roamingBossActorEl = this.roamingBossStageEl.querySelector<HTMLElement>(
        '.roaming-boss-actor',
      );
      this.roamingBossSpriteWrapEl = this.roamingBossStageEl.querySelector<HTMLElement>(
        '.roaming-boss-sprite-wrap',
      );
      this.roamingBossHpFillEl = this.roamingBossStageEl.querySelector<HTMLElement>(
        '.roaming-boss-hp-fill',
      );
      this.bossRoamTimeSec = 0.6;
      this.bossPrevXNorm = 0.5;
      this.bossSmoothedVx = 0.25;
      this.bossFacing = 1;
      this.invalidateBossStageMetrics();
      this.updateRoamingBossFrame(0, performance.now(), state.bossStunnedMoves > 0);
    }

    if (this.roamingBossActorEl) {
      this.roamingBossActorEl.classList.toggle(
        'is-stunned',
        state.bossStunnedMoves > 0 && !this.bossDefeated,
      );
    }
    if (this.roamingBossHpFillEl && !this.bossDefeated) {
      this.roamingBossHpFillEl.style.width = `${hpPct}%`;
    }
  }

  private updateRoamingBossFrame(dtMs: number, nowMs: number, isStunned: boolean): void {
    const actorEl = this.roamingBossActorEl;
    if (!actorEl) {
      return;
    }

    const dtSec = Math.max(0, dtMs) / 1000;
    const archetypeSpeed =
      this.roamingBossArchetype === 'phoenix'
        ? 1.12
        : this.roamingBossArchetype === 'dragon'
          ? 0.92
          : 1.0;
    const speedScale = isStunned ? 0.28 : archetypeSpeed;
    this.bossRoamTimeSec += dtSec * speedScale;

    const t = this.bossRoamTimeSec;
    // Parametric Lissajous figure-8 spanning 10%..90% width and 17%..72% height (never clipped behind HUD/dock)
    let xNorm = 0.5 + 0.35 * Math.sin(t * 0.78) + 0.05 * Math.cos(t * 1.56);
    let yNorm = 0.445 + 0.215 * Math.sin(t * 1.56 + 0.45) - 0.06 * Math.cos(t * 0.78);

    // Dramatic swoop toward center during boss counter-strike (700ms)
    if (this.bossStrikeStartMs !== null) {
      const elapsed = nowMs - this.bossStrikeStartMs;
      if (elapsed >= 700) {
        this.bossStrikeStartMs = null;
      } else {
        const pull = Math.sin((elapsed / 700) * Math.PI) * 0.72;
        xNorm = xNorm + (0.5 - xNorm) * pull;
        yNorm = yNorm + (0.44 - yNorm) * pull;
      }
    }

    // Decay knockback recoil smoothly
    if (Math.abs(this.bossRecoilX) > 0.1 || Math.abs(this.bossRecoilY) > 0.1) {
      const decay = Math.exp(-dtSec * 14);
      this.bossRecoilX *= decay;
      this.bossRecoilY *= decay;
    } else {
      this.bossRecoilX = 0;
      this.bossRecoilY = 0;
    }

    if (dtSec > 0.0005) {
      const rawVx = (xNorm - this.bossPrevXNorm) / dtSec;
      this.bossSmoothedVx += (rawVx - this.bossSmoothedVx) * Math.min(1, dtSec * 9);
    }
    this.bossPrevXNorm = xNorm;

    if (Math.abs(this.bossSmoothedVx) > 0.025) {
      this.bossFacing = this.bossSmoothedVx >= 0 ? 1 : -1;
    }

    if (this.cachedBossStageW <= 0 || this.cachedBossStageH <= 0) {
      this.cachedBossStageW = this.roamingBossStageEl.clientWidth || this.gameScreenEl.clientWidth || 390;
      this.cachedBossStageH = this.roamingBossStageEl.clientHeight || this.gameScreenEl.clientHeight || 760;
    }
    const stageW = this.cachedBossStageW;
    const stageH = this.cachedBossStageH;
    const halfActor = 54;
    const minY = Math.max(halfActor + 6, stageH * 0.17);
    const maxY = Math.min(stageH - halfActor - 12, stageH * 0.72);

    const xPx = Math.max(halfActor, Math.min(stageW - halfActor, xNorm * stageW + this.bossRecoilX));
    const yPx = Math.max(minY, Math.min(maxY, yNorm * stageH + this.bossRecoilY));

    actorEl.style.transform = `translate3d(${(xPx - halfActor).toFixed(1)}px, ${(yPx - halfActor).toFixed(1)}px, 0)`;

    if (this.roamingBossSpriteWrapEl) {
      const tiltDeg = Math.max(-12, Math.min(12, this.bossSmoothedVx * 14));
      const bobPx = Math.sin(t * 4.4) * 4.5;
      this.roamingBossSpriteWrapEl.style.transform = `translate3d(0, ${bobPx.toFixed(2)}px, 0) rotate(${tiltDeg.toFixed(2)}deg) scaleX(${this.bossFacing})`;
    }
  }

  private triggerRoamingBossHit(hpPct: number): void {
    const actorEl = this.roamingBossActorEl;
    if (!actorEl || this.bossDefeated) {
      return;
    }
    if (this.roamingBossHpFillEl) {
      this.roamingBossHpFillEl.style.width = `${hpPct}%`;
    }
    this.bossRecoilX = -this.bossFacing * 14;
    this.bossRecoilY = -10;

    actorEl.classList.remove('is-hit');
    void actorEl.offsetWidth;
    actorEl.classList.add('is-hit');

    if (this.bossHitTimer !== null) {
      window.clearTimeout(this.bossHitTimer);
    }
    this.bossHitTimer = window.setTimeout(() => {
      this.bossHitTimer = null;
      this.roamingBossActorEl?.classList.remove('is-hit');
    }, 260);
  }

  private triggerRoamingBossStrike(): void {
    const actorEl = this.roamingBossActorEl;
    if (!actorEl || this.bossDefeated) {
      return;
    }
    this.bossStrikeStartMs = performance.now();
    actorEl.classList.remove('is-striking');
    void actorEl.offsetWidth;
    actorEl.classList.add('is-striking');

    if (this.bossStrikeTimer !== null) {
      window.clearTimeout(this.bossStrikeTimer);
    }
    this.bossStrikeTimer = window.setTimeout(() => {
      this.bossStrikeTimer = null;
      this.bossStrikeStartMs = null;
      this.roamingBossActorEl?.classList.remove('is-striking');
    }, 700);
  }

  private triggerRoamingBossDefeat(): void {
    const actorEl = this.roamingBossActorEl;
    if (!actorEl) {
      return;
    }
    this.bossDefeated = true;
    this.bossStrikeStartMs = null;
    if (this.bossHitTimer !== null) {
      window.clearTimeout(this.bossHitTimer);
      this.bossHitTimer = null;
    }
    if (this.bossStrikeTimer !== null) {
      window.clearTimeout(this.bossStrikeTimer);
      this.bossStrikeTimer = null;
    }
    if (this.roamingBossHpFillEl) {
      this.roamingBossHpFillEl.style.width = '0%';
    }
    actorEl.classList.remove('is-hit', 'is-striking', 'is-stunned');
    actorEl.classList.add('is-defeated');
  }

  private scrollActiveNodeIntoView(): void {
    requestAnimationFrame(() => {
      const scrollWrap = this.homeScreenEl.querySelector<HTMLElement>('.path-scroll');
      const activeDisc = this.homeScreenEl.querySelector<HTMLElement>('.path-disc.is-active');
      const activeWrap = activeDisc?.closest<HTMLElement>('.path-node-wrap');
      if (scrollWrap && activeWrap) {
        const scrollRect = scrollWrap.getBoundingClientRect();
        const nodeRect = activeWrap.getBoundingClientRect();
        if (scrollRect.height > 0 && nodeRect.height > 0) {
          const offsetFromContentTop = nodeRect.top - scrollRect.top + scrollWrap.scrollTop;
          scrollWrap.scrollTop = Math.max(
            0,
            offsetFromContentTop - scrollWrap.clientHeight * 0.56 + nodeRect.height * 0.5,
          );
        } else {
          scrollWrap.scrollTop = Math.max(
            0,
            activeWrap.offsetTop - scrollWrap.clientHeight * 0.56,
          );
        }
      }
    });
  }

  private showToast(message: string, tone: ToastTone = 'default'): void {
    this.toastMessage = message;
    this.toastEl.textContent = message;
    this.toastEl.classList.toggle('is-gold', tone === 'gold');
    this.toastEl.classList.toggle('is-danger', tone === 'danger');
    this.toastEl.hidden = false;
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastTimer = null;
      this.toastMessage = null;
      this.toastEl.hidden = true;
      this.toastEl.classList.remove('is-gold', 'is-danger');
    }, 2600);
  }

  private openMockAdModal(placement: RewardedPlacement): Promise<{ rewarded: boolean }> {
    if (this.mockAdState) {
      this.finishMockAd(false);
    }
    return new Promise<{ rewarded: boolean }>((resolve) => {
      this.returnModalAfterAd = this.activeModal !== 'mock_ad' ? this.activeModal : null;
      this.mockAdState = {
        placement,
        elapsedMs: 0,
        durationMs: MOCK_AD_DURATION_MS,
        ready: false,
        resolve,
      };
      this.activeModal = 'mock_ad';
      this.renderModal();

      if (this.mockAdInterval !== null) {
        window.clearInterval(this.mockAdInterval);
      }
      this.mockAdInterval = window.setInterval(() => {
        if (!this.mockAdState) {
          return;
        }
        this.mockAdState.elapsedMs = Math.min(
          this.mockAdState.durationMs,
          this.mockAdState.elapsedMs + 60,
        );
        if (this.mockAdState.elapsedMs >= this.mockAdState.durationMs && !this.mockAdState.ready) {
          this.mockAdState.ready = true;
          if (this.mockAdInterval !== null) {
            window.clearInterval(this.mockAdInterval);
            this.mockAdInterval = null;
          }
          this.renderModal();
        } else {
          const fill = this.modalBackdropEl.querySelector<HTMLElement>('.ad-progress-fill');
          if (fill) {
            fill.style.width = `${(this.mockAdState.elapsedMs / this.mockAdState.durationMs) * 100}%`;
          }
        }
      }, 60);
    });
  }

  private finishMockAd(rewarded: boolean): void {
    if (this.mockAdInterval !== null) {
      window.clearInterval(this.mockAdInterval);
      this.mockAdInterval = null;
    }
    const state = this.mockAdState;
    this.mockAdState = null;
    const resumeModal = this.returnModalAfterAd;
    this.returnModalAfterAd = null;
    if (this.activeModal === 'mock_ad') {
      this.activeModal = resumeModal;
      this.renderModal();
    }
    state?.resolve({ rewarded });
  }

  private renderHome(): void {
    const prevScrollTop = this.homeScreenEl.querySelector<HTMLElement>('.path-scroll')?.scrollTop;
    const progress = this.session.getProgress();
    const locale = progress.locale;
    const evoStage = getDragonEvolutionStage(progress.realmId);
    const realm = getRealmById(progress.realmId);
    const realmName = locale === 'vi' ? realm.nameVi : realm.nameEn;
    const subTierText = progress.pendingBreakthrough
      ? t(locale, 'path.readyForBreakthrough')
      : getSubTierLabel(locale, progress.subTier);
    const ascensionText =
      progress.ascensionTier > 0
        ? ` · ${t(locale, 'path.ascensionTier', { tier: progress.ascensionTier })}`
        : '';
    const qiPct = Math.round(getCultivationBarRatio(progress) * 100);
    const todayStr = getTodayIsoDate();
    const dailyDone = progress.completedDailyDates.includes(todayStr);

    const starChestReady = progress.starChestProgress >= STAR_CHEST_COST;
    const starChestPct = Math.min(100, Math.round((progress.starChestProgress / STAR_CHEST_COST) * 100));
    const starChestStatusLabel = starChestReady
      ? t(locale, 'path.starChestReady')
      : t(locale, 'path.starChestProgress', {
          current: progress.starChestProgress,
          target: STAR_CHEST_COST,
        });
    const hasFreeAlchemy = this.session.canSpinAlchemyFree(todayStr);

    const totalNodes = Math.max(20, Math.ceil((progress.highestLevel + 8) / 5) * 5);
    const canvasHeight =
      PATH_GATE_OFFSET_Y + (totalNodes - 1) * PATH_STEP_Y + PATH_BOTTOM_PAD;

    const coords: Array<{ level: number; xPct: number; yPx: number }> = [];
    for (let lvl = 1; lvl <= totalNodes; lvl += 1) {
      const yPx = PATH_GATE_OFFSET_Y + (totalNodes - lvl) * PATH_STEP_Y;
      const xPct = 50 + Math.sin((lvl - 1) * 0.92) * 26;
      coords.push({ level: lvl, xPct, yPx });
    }

    // Build smooth S-curve SVG path connecting level 1 -> totalNodes -> Breakthrough Gate
    const topCoord = coords[coords.length - 1];
    let pathD = `M ${coords[0].xPct.toFixed(2)} ${coords[0].yPx.toFixed(1)}`;
    for (let i = 1; i < coords.length; i += 1) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const midY = (prev.yPx + curr.yPx) * 0.5;
      pathD += ` C ${prev.xPct.toFixed(2)} ${midY.toFixed(1)}, ${curr.xPct.toFixed(2)} ${midY.toFixed(1)}, ${curr.xPct.toFixed(2)} ${curr.yPx.toFixed(1)}`;
    }
    const gateY = 98;
    const gateMidY = (topCoord.yPx + gateY) * 0.5;
    pathD += ` C ${topCoord.xPct.toFixed(2)} ${gateMidY.toFixed(1)}, 50 ${gateMidY.toFixed(1)}, 50 ${gateY}`;

    const nodesHtml = coords
      .map(({ level, xPct, yPx }) => {
        const isCompleted = level < progress.highestLevel;
        const isActive = level === progress.highestLevel;
        const isBossNode = level % 10 === 0;
        const diffTier = getLevelDifficultyTier(level);
        const isHardNode = !isCompleted && !isBossNode && diffTier === 'hard';
        const discClass = [
          isCompleted ? 'is-completed' : isActive ? 'is-active' : 'is-locked',
          isBossNode ? 'is-boss-node' : '',
          isHardNode ? 'is-hard-node' : '',
        ]
          .filter(Boolean)
          .join(' ');

        const inner = isCompleted
          ? renderCheckSvg()
          : isActive
            ? `<span>${level}</span>`
            : `${renderLockSvg()}`;
        const clickable = isCompleted || isActive;
        const actionAttr = isActive
          ? 'data-action="play-current"'
          : isCompleted
            ? `data-action="play-level" data-level="${level}"`
            : '';

        const earnedStars = progress.levelStars[level] ?? 0;
        const nodeStarsHtml =
          isCompleted && earnedStars > 0
            ? `<div class="path-node-stars" aria-hidden="true">${Array.from({ length: 3 }, (_, idx) =>
                renderStudioIcon('star', `node-mini-star ${idx < earnedStars ? 'is-lit' : 'is-dim'}`),
              ).join('')}</div>`
            : '';

        const isChest = level % 5 === 0;
        const placeRight = xPct < 50;
        const dragonPlaceRight = isChest ? !placeRight : placeRight;
        const dragonHtml = isActive
          ? `<div class="path-dragon-perch ${dragonPlaceRight ? 'is-flipped' : ''}">${renderDragonMascot('happy', 'path-dragon-sprite', evoStage)}</div>`
          : '';

        const bossBadgeHtml =
          isBossNode && !isActive
            ? `<div class="path-boss-badge ${placeRight ? 'is-left' : ''}" title="${escapeHtml(t(locale, `boss.${getBossArchetypeForLevel(level)}`))}">
                ${renderBossPortrait(getBossArchetypeForLevel(level), 'path-boss-portrait')}
              </div>`
            : '';

        let chestHtml = '';
        if (isChest) {
          const claimed = progress.claimedChestLevels.includes(level);
          const unlocked = progress.highestLevel > level;
          const chestState = claimed ? 'claimed' : unlocked ? 'ready' : 'locked';
          const chestAction =
            unlocked && !claimed
              ? `data-action="claim-chest" data-milestone="${level}"`
              : '';
          chestHtml = `
            <button
              type="button"
              class="btn-reset path-chest-btn tactile ${!placeRight ? 'is-left' : ''} is-${chestState}"
              ${chestAction}
              ${chestState !== 'ready' ? 'disabled' : ''}
              title="${escapeHtml(t(locale, 'chest.level', { level }))}"
              aria-label="${escapeHtml(t(locale, 'chest.level', { level }))}"
            >
              ${renderStudioIcon('chest', `path-chest-sprite is-${chestState}`)}
            </button>
          `;
        }

        return `
          <div class="path-node-wrap" style="left: ${xPct.toFixed(2)}%; top: ${yPx.toFixed(1)}px;">
            ${dragonHtml}
            ${bossBadgeHtml}
            <button
              type="button"
              class="btn-reset path-disc tactile ${discClass}"
              ${actionAttr}
              ${!clickable ? 'disabled' : ''}
              aria-label="${escapeHtml(t(locale, 'hud.level', { level }))}"
            >
              ${inner}
              ${nodeStarsHtml}
              <span class="path-node-label">${escapeHtml(t(locale, 'hud.level', { level }))}</span>
            </button>
            ${chestHtml}
          </div>
        `;
      })
      .join('');

    const ctaLabel = progress.pendingBreakthrough
      ? t(locale, 'path.playBreakthrough')
      : t(locale, 'path.playLevel', { level: progress.highestLevel });
    const hasLeagueReward = Boolean(progress.weeklyLeague?.pendingPromotionReward);

    this.homeScreenEl.innerHTML = withEagerImg(`
      <div class="mist-layer"></div>

      <header class="home-top-bar">
        <div class="porcelain-pill-group">
          <button
            type="button"
            class="btn-reset stat-chip tactile"
            data-action="open-armory"
            data-tab="relics"
            aria-label="${escapeHtml(t(locale, 'hud.spiritStones'))}"
          >
            ${renderStudioIcon('stone', 'hud-mini-icon')}
            <span>${progress.spiritStones}</span>
          </button>
          <span class="stat-divider" aria-hidden="true"></span>
          <button
            type="button"
            class="btn-reset stat-chip tactile"
            data-action="open-streak"
            aria-label="${escapeHtml(t(locale, 'streak.freezeName'))}"
          >
            ${renderStudioIcon('shield', 'hud-mini-icon')}
            <span>${progress.streakFreezes}</span>
          </button>
          <span class="stat-divider" aria-hidden="true"></span>
          <button
            type="button"
            class="btn-reset stat-chip tactile"
            data-action="open-star-chest"
            aria-label="${escapeHtml(t(locale, 'path.starChest'))}"
          >
            ${renderStudioIcon('star', 'hud-mini-icon')}
            <span>${progress.starsTotal}</span>
          </button>
        </div>

        <div class="home-top-actions">
          <button
            type="button"
            class="btn-reset music-toggle-btn tactile ${progress.musicEnabled ? '' : 'is-muted'}"
            data-action="toggle-music"
            aria-label="${escapeHtml(t(locale, 'hud.music'))}"
            aria-pressed="${progress.musicEnabled ? 'true' : 'false'}"
            title="${escapeHtml(t(locale, 'hud.music'))} (M)"
          >
            ${renderMusicSvg(progress.musicEnabled)}
          </button>
          <button
            type="button"
            class="btn-reset gear-btn tactile"
            data-action="open-settings"
            aria-label="${escapeHtml(t(locale, 'hud.settings'))}"
          >
            ${renderSettingsSvg()}
          </button>
        </div>
      </header>

      <div class="home-dashboard">
        <div class="home-left-col">
          <button
            type="button"
            class="btn-reset realm-header-card realm-banner-plaque tactile"
            data-action="open-realms"
            aria-label="${escapeHtml(t(locale, 'realms.title'))}"
          >
            <div class="home-hero-dragon-slot" aria-hidden="true">
              ${renderDragonMascot(progress.pendingBreakthrough ? 'ascend' : 'happy', 'home-hero-dragon-sprite', evoStage)}
            </div>
            <div class="realm-card-content">
              <div class="realm-title-row">
                <h1 class="realm-name game-title-sculpted">${escapeHtml(realmName)}</h1>
                <span class="realm-subtier">${escapeHtml(subTierText)}${escapeHtml(ascensionText)}</span>
              </div>
              <div class="realm-qi-track" role="progressbar" aria-valuenow="${qiPct}" aria-valuemin="0" aria-valuemax="100">
                <div class="realm-qi-fill" style="width: ${qiPct}%"></div>
              </div>
              <div class="realm-meta-row">
                <span class="realm-qi-counter">${progress.qi} / ${realm.qiPerSubTier}</span>
                <span class="realm-tap-cue">
                  <span>${escapeHtml(t(locale, 'path.tapRealms'))}</span>
                  ${renderChevronRightSvg()}
                </span>
              </div>
            </div>
          </button>

          <button
            type="button"
            class="btn-reset star-chest-bar tactile ${starChestReady ? 'is-ready' : ''}"
            data-action="open-star-chest"
            aria-label="${escapeHtml(t(locale, 'path.starChest'))}"
          >
            <div class="star-chest-icon-wrap">
              ${renderStudioIcon('chest', 'star-chest-bar-img')}
            </div>
            <div class="star-chest-bar-body">
              <div class="star-chest-bar-head">
                <span class="star-chest-bar-title">${escapeHtml(t(locale, 'path.starChest'))}</span>
                <span class="star-chest-bar-status ${starChestReady ? 'is-ready' : ''}">${escapeHtml(starChestStatusLabel)}</span>
              </div>
              <div class="star-chest-track" role="progressbar" aria-valuenow="${starChestPct}" aria-valuemin="0" aria-valuemax="100">
                <div class="star-chest-fill" style="width: ${starChestPct}%"></div>
              </div>
            </div>
          </button>

          <div class="home-cta-dock">
            <div class="home-secondary-row">
              <button type="button" class="btn-reset porcelain-action-btn tactile ${dailyDone ? 'is-done' : ''}" data-action="play-daily">
                ${renderDailySvg()}
                <span class="action-btn-label">${escapeHtml(t(locale, dailyDone ? 'path.dailyDoneCompact' : 'path.dailyCompact'))}</span>
              </button>
              <button
                type="button"
                class="btn-reset porcelain-action-btn tactile ${hasFreeAlchemy ? 'has-notify' : ''}"
                data-action="open-alchemy"
              >
                ${renderStudioIcon('furnace', 'dock-studio-icon')}
                <span class="action-btn-label">${escapeHtml(t(locale, 'path.alchemySpin'))}</span>
                ${hasFreeAlchemy ? '<span class="pill-notify-dot" aria-hidden="true"></span>' : ''}
              </button>
              <button
                type="button"
                class="btn-reset porcelain-action-btn tactile ${hasLeagueReward ? 'has-notify' : ''}"
                data-action="open-leaderboard"
              >
                ${renderStudioIcon('crown', 'dock-studio-icon')}
                <span class="action-btn-label">${escapeHtml(t(locale, 'path.leaderboard'))}</span>
                ${hasLeagueReward ? '<span class="pill-notify-dot" aria-hidden="true"></span>' : ''}
              </button>
              <button type="button" class="btn-reset porcelain-action-btn tactile" data-action="open-armory" data-tab="relics">
                ${renderStudioIcon('fever', 'dock-studio-icon')}
                <span class="action-btn-label">${escapeHtml(t(locale, 'path.armory'))}</span>
              </button>
            </div>

            <button
              type="button"
              class="btn-reset hero-play-btn game-btn-gold tactile ${progress.pendingBreakthrough ? 'is-breakthrough' : ''}"
              data-action="play-current"
            >
              ${progress.pendingBreakthrough ? renderBreakthroughCrestSvg() : renderPlaySvg()}
              <span class="hero-play-label">${escapeHtml(ctaLabel)}</span>
            </button>
          </div>
        </div>

        <div class="home-right-col">
          <div class="path-scroll">
            <div class="path-canvas" style="height: ${canvasHeight}px;">
              <svg class="path-road-svg" viewBox="0 0 100 ${canvasHeight}" preserveAspectRatio="none" aria-hidden="true">
                <path d="${pathD}" fill="none" stroke="#C7C1B2" stroke-width="22" stroke-linecap="round" vector-effect="non-scaling-stroke" />
                <path d="${pathD}" fill="none" stroke="#F4EFE3" stroke-width="15" stroke-linecap="round" vector-effect="non-scaling-stroke" />
                <path d="${pathD}" fill="none" stroke="#C59B52" stroke-width="1.6" stroke-dasharray="5 6" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity="0.65" />
              </svg>

              <button
                type="button"
                class="btn-reset breakthrough-gate-wrap tactile"
                data-action="open-realms"
                aria-label="${escapeHtml(t(locale, 'realms.title'))}"
              >
                ${renderBreakthroughGateSvg()}
                <span class="gate-caption">${escapeHtml(t(locale, 'path.breakthroughGate'))}</span>
              </button>

              ${nodesHtml}
            </div>
          </div>
        </div>
      </div>
    `);

    if (prevScrollTop !== undefined) {
      const nextScroll = this.homeScreenEl.querySelector<HTMLElement>('.path-scroll');
      if (nextScroll) {
        nextScroll.scrollTop = prevScrollTop;
      }
    }
  }

  private renderGameHud(): void {
    const state = this.session.getState();
    const progress = this.session.getProgress();
    const locale = progress.locale;
    const evoStage = getDragonEvolutionStage(progress.realmId);

    const diffTier =
      !state.levelDef.isDaily && !state.isBreakthroughTrial && !state.isBossStage
        ? getLevelDifficultyTier(state.levelDef.id)
        : 'normal';

    const baseStageLabel = t(locale, 'hud.level', { level: state.levelDef.id });
    const stageLabel = state.levelDef.isDaily
      ? t(locale, 'hud.dailyBadge')
      : state.isBreakthroughTrial
        ? `${baseStageLabel} · ${t(locale, 'hud.breakthroughBadge')}`
        : state.isBossStage
          ? `${baseStageLabel} · ${t(locale, 'hud.bossStageBadge')}`
          : diffTier === 'super_hard'
            ? `${baseStageLabel} · ${t(locale, 'hud.superHardStage')}`
            : diffTier === 'hard'
              ? `${baseStageLabel} · ${t(locale, 'hud.hardStage')}`
              : baseStageLabel;

    const stageClass = state.levelDef.isDaily
      ? 'is-daily'
      : state.isBreakthroughTrial
        ? 'is-breakthrough'
        : state.isBossStage
          ? 'is-boss'
          : diffTier === 'super_hard'
            ? 'is-super-hard'
            : diffTier === 'hard'
              ? 'is-hard'
              : '';

    const totalArrows = Math.max(1, countArrowTiles(state.levelDef.board));
    const remainingArrows = countArrowTiles(state.board);
    const bossHpPct = this.computeBossHpPct(state);
    const startBossHpPct = this.displayedBossHpPct;
    const bossName = t(locale, `boss.${state.bossArchetype}`);

    const bossStrikePillHtml =
      state.bossStunnedMoves > 0
        ? `<span class="boss-strike-pill is-stunned">${escapeHtml(t(locale, 'boss.stunnedTag', { moves: state.bossStunnedMoves }))}</span>`
        : state.bossMovesUntilStrike > 0
          ? `<span class="boss-strike-pill ${state.bossMovesUntilStrike <= 1 ? 'is-urgent' : ''}">${escapeHtml(t(locale, 'boss.strikeIn', { moves: state.bossMovesUntilStrike }))}</span>`
          : '';

    const bossGaugeHtml = state.isBossStage
      ? `
        <div
          class="boss-gauge-bar"
          role="progressbar"
          aria-label="${escapeHtml(bossName)}"
          aria-valuenow="${bossHpPct}"
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <div class="boss-gauge-crest">
            ${renderBossPortrait(state.bossArchetype, 'boss-hud-portrait')}
          </div>
          <div class="boss-gauge-content">
            <div class="boss-gauge-head">
              <span class="boss-gauge-name">${escapeHtml(bossName)}</span>
              <span class="boss-gauge-meta">
                ${bossStrikePillHtml}
                <span class="boss-gauge-count">${remainingArrows}/${totalArrows}</span>
              </span>
            </div>
            <div class="boss-hp-track">
              <div class="boss-hp-fill" style="width: ${startBossHpPct}%"></div>
            </div>
          </div>
        </div>
      `
      : '';

    const feverPct = state.feverActive
      ? Math.max(0, Math.min(100, (state.feverRemainingMs / FEVER_DURATION_MS) * 100))
      : Math.max(0, Math.min(100, state.feverCharge));
    const feverLabel = state.feverActive
      ? t(locale, 'hud.feverActive')
      : `${t(locale, 'hud.fever')} ${Math.round(state.feverCharge)}%`;

    const praiseHtml = state.lastPraise
      ? `<div class="praise-pill praise-callout tier-${state.lastPraise.tier}">${escapeHtml(t(locale, state.lastPraise.key))}</div>`
      : '';

    const comboPct = Math.max(
      0,
      Math.min(100, (state.comboRemainingMs / Math.max(1, state.comboWindowMs)) * 100),
    );
    const comboVisible = state.combo > 0;

    const hintBadge = progress.hintsRemaining > 0 ? String(progress.hintsRemaining) : t(locale, 'hud.adTag');
    const hintBadgeClass = progress.hintsRemaining > 0 ? '' : 'is-ad';

    const undoIsDeadlocked = state.status === 'deadlocked';
    const undoBadge = undoIsDeadlocked
      ? t(locale, 'hud.free')
      : state.freeUndosLeft > 0
        ? String(state.freeUndosLeft)
        : t(locale, 'hud.adTag');
    const undoBadgeClass = undoIsDeadlocked || state.freeUndosLeft > 0 ? '' : 'is-ad';

    const hammerBadge = progress.hammersRemaining > 0 ? String(progress.hammersRemaining) : t(locale, 'hud.adTag');
    const hammerBadgeClass = progress.hammersRemaining > 0 ? '' : 'is-ad';

    const shuffleBadge = progress.shufflesRemaining > 0 ? String(progress.shufflesRemaining) : t(locale, 'hud.adTag');
    const shuffleBadgeClass = progress.shufflesRemaining > 0 ? '' : 'is-ad';

    const hammerBannerHtml = state.hammerMode
      ? `
        <div class="hammer-armed-banner" role="status">
          ${renderStudioIcon('hammer', 'hammer-banner-icon')}
          <span class="hammer-banner-text">${escapeHtml(t(locale, 'hud.hammerPrompt'))}</span>
          <button type="button" class="btn-reset hammer-cancel-btn game-btn-vermilion tactile" data-action="toggle-hammer">
            ${escapeHtml(t(locale, 'hud.cancelHammer'))}
          </button>
        </div>
      `
      : '';

    const deadlockBannerHtml =
      state.status === 'deadlocked'
        ? `
          <div class="deadlock-banner game-modal-card" role="alert">
            <h2 class="deadlock-title game-title-sculpted">${escapeHtml(t(locale, 'banner.deadlockTitle'))}</h2>
            <p class="deadlock-body">${escapeHtml(t(locale, 'banner.deadlockBody'))}</p>
            <div class="deadlock-actions">
              <button
                type="button"
                class="btn-reset modal-btn game-btn-jade tactile"
                data-action="undo"
                ${state.undoStackDepth === 0 ? 'disabled' : ''}
              >
                ${escapeHtml(t(locale, 'hud.deadlockUndo'))}
              </button>
              <button type="button" class="btn-reset modal-btn game-btn-gold tactile" data-action="shuffle">
                ${escapeHtml(t(locale, 'hud.shuffle'))}
              </button>
              <button type="button" class="btn-reset modal-btn game-btn-porcelain tactile" data-action="restart">
                ${escapeHtml(t(locale, 'hud.restart'))}
              </button>
            </div>
          </div>
        `
        : '';

    const isInteractable = state.status === 'playing' || state.status === 'deadlocked';
    const realm = getRealmById(progress.realmId);
    const realmName = locale === 'vi' ? realm.nameVi : realm.nameEn;
    const subTierText = progress.pendingBreakthrough
      ? t(locale, 'path.readyForBreakthrough')
      : getSubTierLabel(locale, progress.subTier);
    const qiPct = Math.round(getCultivationBarRatio(progress) * 100);
    const todayIso = getTodayIsoDate();
    const hasFreeAlchemy = this.session.canSpinAlchemyFree(todayIso);
    const hasLeagueReward = Boolean(progress.weeklyLeague?.pendingPromotionReward);

    const showOnboardingCue =
      !this.onboardingHintDismissed &&
      state.levelDef.id === 1 &&
      !state.levelDef.isDaily &&
      state.tilesCleared === 0 &&
      state.status === 'playing';
    const onboardingCueHtml = showOnboardingCue
      ? `
        <div class="onboarding-cue-pill" role="status">
          <span class="onboarding-cue-dot" aria-hidden="true"></span>
          <span class="onboarding-cue-text">${escapeHtml(t(locale, 'hud.onboardingCue'))}</span>
        </div>
      `
      : '';

    const desktopSidebarHtml = `
      <aside class="desktop-sanctuary-sidebar" aria-label="${escapeHtml(t(locale, 'path.title'))}">
        <button
          type="button"
          class="btn-reset sidebar-realm-head tactile"
          data-action="open-realms"
          aria-label="${escapeHtml(t(locale, 'realms.title'))}"
        >
          <div class="sidebar-dragon-wrap" aria-hidden="true">
            ${renderDragonMascot(state.mascotMood, 'sidebar-dragon-sprite', evoStage)}
          </div>
          <div class="sidebar-realm-meta">
            <span class="sidebar-realm-name game-title-sculpted">${escapeHtml(realmName)}</span>
            <span class="sidebar-realm-subtier">${escapeHtml(subTierText)}</span>
            <div class="sidebar-qi-track" role="progressbar" aria-valuenow="${qiPct}" aria-valuemin="0" aria-valuemax="100">
              <div class="sidebar-qi-fill" style="width: ${qiPct}%"></div>
            </div>
          </div>
        </button>

        <div class="sidebar-stone-strip">
          ${renderStudioIcon('stone', 'sidebar-stone-icon')}
          <span class="sidebar-stone-val">${progress.spiritStones}</span>
          <span class="sidebar-stone-label">${escapeHtml(t(locale, 'hud.spiritStones'))}</span>
        </div>

        <nav class="sidebar-nav-list" aria-label="${escapeHtml(t(locale, 'path.title'))}">
          <button
            type="button"
            class="btn-reset sidebar-nav-btn tactile"
            data-action="open-realms"
          >
            ${renderRealmCrest(progress.realmId, 'sidebar-nav-crest')}
            <span class="sidebar-nav-label">${escapeHtml(t(locale, 'path.tapRealms'))}</span>
          </button>
          <button
            type="button"
            class="btn-reset sidebar-nav-btn tactile"
            data-action="open-armory"
            data-tab="relics"
          >
            ${renderStudioIcon('fever', 'sidebar-nav-icon')}
            <span class="sidebar-nav-label">${escapeHtml(t(locale, 'path.armory'))}</span>
          </button>
          <button
            type="button"
            class="btn-reset sidebar-nav-btn tactile ${hasLeagueReward ? 'has-notify' : ''}"
            data-action="open-leaderboard"
          >
            ${renderStudioIcon('crown', 'sidebar-nav-icon')}
            <span class="sidebar-nav-label">${escapeHtml(t(locale, 'path.leaderboard'))}</span>
            ${hasLeagueReward ? '<span class="pill-notify-dot" aria-hidden="true"></span>' : ''}
          </button>
          <button
            type="button"
            class="btn-reset sidebar-nav-btn tactile ${hasFreeAlchemy ? 'has-notify' : ''}"
            data-action="open-alchemy"
          >
            ${renderStudioIcon('furnace', 'sidebar-nav-icon')}
            <span class="sidebar-nav-label">${escapeHtml(t(locale, 'path.alchemySpin'))}</span>
            ${hasFreeAlchemy ? '<span class="pill-notify-dot" aria-hidden="true"></span>' : ''}
          </button>
        </nav>
      </aside>
    `;

    this.gameHudLayerEl.innerHTML = withEagerImg(`
      <div class="fever-screen-vignette ${state.feverActive ? 'is-active' : ''}" aria-hidden="true"></div>

      <header class="game-top-hud">
        <div class="hud-plaque">
          <div class="hud-left-cluster">
            <button
              type="button"
              class="btn-reset hud-corner-btn tactile"
              data-action="go-home"
              aria-label="${escapeHtml(t(locale, 'hud.ascensionPath'))}"
              title="${escapeHtml(t(locale, 'hud.ascensionPath'))}"
            >
              ${renderRealmMedallionSvg()}
            </button>

            <div class="hearts-gem-pill ${state.hearts <= 1 ? 'is-low' : ''}" aria-label="${escapeHtml(t(locale, 'hud.hearts'))}">
              ${renderStudioIcon('heart', 'heart-gem-icon')}
              <span class="hearts-gem-count">${state.hearts}</span>
            </div>
          </div>

          <div class="stage-ribbon-center">
            <div class="stage-ribbon-text ${stageClass}">${escapeHtml(stageLabel)}</div>
            <div
              class="fever-bar-wrap ${state.feverActive ? 'is-active' : ''}"
              role="progressbar"
              aria-label="${escapeHtml(t(locale, 'hud.fever'))}"
              aria-valuenow="${Math.round(feverPct)}"
              aria-valuemin="0"
              aria-valuemax="100"
            >
              ${renderStudioIcon('fever', 'fever-sword-icon')}
              <div class="fever-bar-track">
                <div class="fever-bar-fill" style="width: ${feverPct}%"></div>
              </div>
              <span class="fever-bar-tag">${escapeHtml(feverLabel)}</span>
            </div>
          </div>

          <div class="hud-right-cluster">
            <button
              type="button"
              class="btn-reset hud-utility-btn tactile"
              data-action="restart"
              ${state.status === 'won' ? 'disabled' : ''}
              aria-label="${escapeHtml(t(locale, 'hud.restart'))}"
              title="${escapeHtml(t(locale, 'hud.restart'))} (R)"
            >
              ${renderRestartSvg()}
            </button>
            <button
              type="button"
              class="btn-reset hud-utility-btn music-toggle-btn tactile ${progress.musicEnabled ? '' : 'is-muted'}"
              data-action="toggle-music"
              aria-label="${escapeHtml(t(locale, 'hud.music'))}"
              aria-pressed="${progress.musicEnabled ? 'true' : 'false'}"
              title="${escapeHtml(t(locale, 'hud.music'))} (M)"
            >
              ${renderMusicSvg(progress.musicEnabled)}
            </button>
            <button
              type="button"
              class="btn-reset hud-utility-btn tactile"
              data-action="open-settings"
              aria-label="${escapeHtml(t(locale, 'hud.settings'))}"
              title="${escapeHtml(t(locale, 'hud.settings'))}"
            >
              ${renderSettingsSvg()}
            </button>
          </div>
        </div>

        ${bossGaugeHtml}
        ${onboardingCueHtml}
      </header>

      ${desktopSidebarHtml}

      <div class="hud-status-row playfield-top-overlay ${state.isBossStage ? 'has-boss' : ''}">
        <div class="dragon-perch-slot" aria-label="Tiểu Ngọc Long">
          ${renderDragonMascot(state.mascotMood, 'hud-dragon-sprite', evoStage)}
        </div>
        <div class="praise-combo-stack">
          <div class="praise-ribbon">${praiseHtml}</div>
          <div class="combo-meter-pill ${comboVisible ? '' : 'is-hidden'}">
            <span class="combo-text">${escapeHtml(t(locale, 'hud.combo', { combo: state.combo }))}</span>
            <div class="combo-bar-track">
              <div class="combo-bar-fill" style="width: ${comboPct}%"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="game-middle-spacer"></div>

      ${hammerBannerHtml}
      ${deadlockBannerHtml}

      <div class="phap-bao-dock game-bottom-dock">
        <div class="seal-item">
          <button
            type="button"
            class="btn-reset tool-btn-3d tactile ${state.hintPulseActive ? 'is-pulse' : ''}"
            data-action="hint"
            ${state.status !== 'playing' ? 'disabled' : ''}
            aria-label="${escapeHtml(t(locale, 'hud.hint'))}"
            title="${escapeHtml(t(locale, 'hud.hint'))} (H)"
          >
            ${renderStudioIcon('hint', 'tool-icon-img')}
            <span class="seal-badge ${hintBadgeClass}">${escapeHtml(hintBadge)}</span>
            <kbd class="kbd-badge" aria-hidden="true">H</kbd>
          </button>
          <span class="seal-label">${escapeHtml(t(locale, 'hud.hint'))}</span>
        </div>

        <div class="seal-item">
          <button
            type="button"
            class="btn-reset tool-btn-3d tactile ${undoIsDeadlocked ? 'is-pulse' : ''}"
            data-action="undo"
            ${state.undoStackDepth === 0 || !isInteractable ? 'disabled' : ''}
            aria-label="${escapeHtml(t(locale, 'hud.undo'))}"
            title="${escapeHtml(t(locale, 'hud.undo'))} (Z)"
          >
            ${renderStudioIcon('undo', 'tool-icon-img')}
            <span class="seal-badge ${undoBadgeClass}">${escapeHtml(undoBadge)}</span>
            <kbd class="kbd-badge" aria-hidden="true">Z</kbd>
          </button>
          <span class="seal-label">${escapeHtml(t(locale, 'hud.undo'))}</span>
        </div>

        <div class="seal-item">
          <button
            type="button"
            class="btn-reset tool-btn-3d tactile ${state.hammerMode ? 'is-armed' : ''}"
            data-action="toggle-hammer"
            ${!isInteractable ? 'disabled' : ''}
            aria-label="${escapeHtml(t(locale, 'hud.hammer'))}"
            aria-pressed="${state.hammerMode ? 'true' : 'false'}"
            title="${escapeHtml(t(locale, 'hud.hammer'))} (1)"
          >
            ${renderStudioIcon('hammer', 'tool-icon-img')}
            <span class="seal-badge ${hammerBadgeClass}">${escapeHtml(hammerBadge)}</span>
            <kbd class="kbd-badge" aria-hidden="true">1</kbd>
          </button>
          <span class="seal-label">${escapeHtml(t(locale, 'hud.hammer'))}</span>
        </div>

        <div class="seal-item">
          <button
            type="button"
            class="btn-reset tool-btn-3d tactile"
            data-action="shuffle"
            ${!isInteractable ? 'disabled' : ''}
            aria-label="${escapeHtml(t(locale, 'hud.shuffle'))}"
            title="${escapeHtml(t(locale, 'hud.shuffle'))} (2)"
          >
            ${renderStudioIcon('shuffle', 'tool-icon-img')}
            <span class="seal-badge ${shuffleBadgeClass}">${escapeHtml(shuffleBadge)}</span>
            <kbd class="kbd-badge" aria-hidden="true">2</kbd>
          </button>
          <span class="seal-label">${escapeHtml(t(locale, 'hud.shuffle'))}</span>
        </div>
      </div>
    `);

    this.comboBarFillEl = this.gameHudLayerEl.querySelector<HTMLElement>('.combo-bar-fill');
    this.feverBarFillEl = this.gameHudLayerEl.querySelector<HTMLElement>('.fever-bar-fill');
    this.lastAppliedComboPct = comboPct;
    this.lastAppliedFeverPct = feverPct;

    if (state.isBossStage) {
      if (this.bossHpRafId !== null) {
        cancelAnimationFrame(this.bossHpRafId);
        this.bossHpRafId = null;
      }
      if (startBossHpPct !== bossHpPct) {
        this.bossHpRafId = requestAnimationFrame(() => {
          this.bossHpRafId = null;
          this.displayedBossHpPct = bossHpPct;
          const fill = this.gameScreenEl.querySelector<HTMLElement>('.boss-hp-fill');
          if (fill) {
            fill.style.width = `${bossHpPct}%`;
          }
        });
      } else {
        this.displayedBossHpPct = bossHpPct;
      }
    }

    this.syncRoamingBoss(state, false);
  }

  private renderModal(): void {
    crazyGamesBridge.setGameplayActive(this.activeView === 'game' && this.activeModal === null);
    if (this.activeModal === null) {
      this.modalBackdropEl.classList.add('is-hidden');
      this.modalBackdropEl.innerHTML = '';
      return;
    }

    const state = this.session.getState();
    const progress = this.session.getProgress();
    const locale = progress.locale;
    const evoStage = getDragonEvolutionStage(progress.realmId);

    let cardHtml = '';

    if (this.activeModal === 'victory' || this.activeModal === 'breakthrough') {
      const result = state.lastReward;
      const isBt = this.activeModal === 'breakthrough';
      const realm = getRealmById(progress.realmId);
      const realmName = locale === 'vi' ? realm.nameVi : realm.nameEn;
      const theme = getThemeById(realm.themeId);
      const themeName = locale === 'vi' ? theme.nameVi : theme.nameEn;
      const starsEarned = result?.starsEarned ?? state.starsPreview;

      const title = isBt
        ? t(locale, 'breakthrough.title')
        : state.levelDef.isDaily
          ? t(locale, 'victory.dailyTitle')
          : t(locale, 'victory.title', { level: state.levelDef.id });

      const subtitle = isBt
        ? progress.ascensionTier > 0
          ? t(locale, 'breakthrough.ascensionPlus', { tier: progress.ascensionTier })
          : t(locale, 'breakthrough.subtitle', { realm: realmName })
        : result?.reward.isPerfect
          ? t(locale, 'victory.perfect')
          : `${realmName} · ${getSubTierLabel(locale, progress.subTier)}`;

      const starsCrestHtml = `
        <div class="victory-stars-crest" aria-label="${escapeHtml(t(locale, 'victory.starsEarned', { stars: starsEarned }))}">
          ${Array.from({ length: 3 }, (_, idx) => {
            const lit = idx < starsEarned;
            const centerClass = idx === 1 ? 'is-center' : '';
            return renderStudioIcon('star', `victory-star-img ${centerClass} ${lit ? 'is-lit' : 'is-dim'}`);
          }).join('')}
        </div>
      `;

      const achievementsHtml =
        result && result.unlockedAchievements.length > 0
          ? result.unlockedAchievements
              .map((achId) => {
                const def = ACHIEVEMENTS.find((a) => a.id === achId);
                if (!def) return '';
                const name = locale === 'vi' ? def.nameVi : def.nameEn;
                return `<div class="reward-chip is-gold">${escapeHtml(t(locale, 'victory.achievementUnlocked', { name }))}</div>`;
              })
              .join('')
          : '';

      const doubleBtnHtml = state.canClaimDoubleQi
        ? `<button type="button" class="btn-reset modal-btn game-btn-jade tactile" data-action="double-qi">${escapeHtml(t(locale, 'victory.doubleQi'))}</button>`
        : `<button type="button" class="btn-reset modal-btn game-btn-porcelain" disabled>${escapeHtml(t(locale, 'victory.doubleQiClaimed'))}</button>`;

      const primaryCtaLabel = isBt
        ? t(locale, 'breakthrough.continue')
        : progress.pendingBreakthrough
          ? t(locale, 'victory.breakthroughReady')
          : t(locale, 'victory.nextLevel');

      const lbDelta = state.lastLeaderboardDelta;
      const rankChipHtml = lbDelta
        ? `<span class="reward-chip is-league">${renderStudioIcon('crown', 'chip-studio-icon')} ${escapeHtml(
            lbDelta.rankDelta > 0
              ? t(locale, 'victory.rankUp', {
                  score: lbDelta.scoreGain,
                  rank: lbDelta.newRank,
                  delta: lbDelta.rankDelta,
                })
              : t(locale, 'victory.rankSame', {
                  score: lbDelta.scoreGain,
                  rank: lbDelta.newRank,
                }),
          )}</span>`
        : '';

      cardHtml = `
        <div class="modal-card game-modal-card ${isBt ? 'is-breakthrough' : ''}">
          <div class="modal-header">
            <h2 class="modal-title game-title-sculpted">${escapeHtml(title)}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="go-home" aria-label="${escapeHtml(t(locale, 'armory.close'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="modal-center-hero">
              ${starsCrestHtml}
              ${renderDragonMascot(isBt ? 'ascend' : 'ecstatic', 'modal-dragon-sprite', evoStage)}
              <p class="modal-subtitle">${escapeHtml(subtitle)}</p>
            </div>
            <div class="reward-strip">
              ${
                result
                  ? `<span class="reward-chip">${escapeHtml(t(locale, 'victory.qiGained', { qi: result.reward.qi }))}</span>
                     <span class="reward-chip is-gold">${renderStudioIcon('stone', 'chip-studio-icon')} ${escapeHtml(t(locale, 'victory.stonesGained', { stones: result.reward.spiritStones }))}</span>`
                  : ''
              }
              ${rankChipHtml}
              ${
                isBt
                  ? `<span class="reward-chip">${escapeHtml(t(locale, 'breakthrough.themeUnlocked', { theme: themeName }))}</span>
                     <span class="reward-chip is-gold">${escapeHtml(t(locale, 'breakthrough.hintBonus'))}</span>`
                  : ''
              }
              ${achievementsHtml}
            </div>
            ${doubleBtnHtml}
            <button type="button" class="btn-reset modal-btn game-btn-gold tactile" data-action="next-level">
              ${escapeHtml(primaryCtaLabel)}
            </button>
            <button type="button" class="btn-reset modal-btn game-btn-porcelain tactile" data-action="go-home">
              ${escapeHtml(t(locale, 'victory.returnPath'))}
            </button>
          </div>
        </div>
      `;
    } else if (this.activeModal === 'defeat') {
      cardHtml = `
        <div class="modal-card game-modal-card">
          <div class="modal-header">
            <h2 class="modal-title game-title-sculpted">${escapeHtml(t(locale, 'defeat.title'))}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="go-home" aria-label="${escapeHtml(t(locale, 'armory.close'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="modal-center-hero">
              ${renderDragonMascot('worried', 'modal-dragon-sprite', evoStage)}
              <p class="modal-subtitle">${escapeHtml(t(locale, 'defeat.subtitle'))}</p>
              <p class="modal-fair-hint">${escapeHtml(t(locale, 'ad.fairRewardHint'))}</p>
            </div>
            <button type="button" class="btn-reset modal-btn game-btn-gold tactile" data-action="revive-ad">
              ${renderStudioIcon('heart', 'chip-studio-icon')}
              <span>${escapeHtml(t(locale, 'defeat.reviveAd'))}</span>
            </button>
            <button type="button" class="btn-reset modal-btn game-btn-jade tactile" data-action="restart">
              ${escapeHtml(t(locale, 'defeat.retry'))}
            </button>
            <button type="button" class="btn-reset modal-btn game-btn-porcelain tactile" data-action="go-home">
              ${escapeHtml(t(locale, 'defeat.returnPath'))}
            </button>
          </div>
        </div>
      `;
    } else if (this.activeModal === 'star_chest') {
      const ready = progress.starChestProgress >= STAR_CHEST_COST;
      const remaining = Math.max(0, STAR_CHEST_COST - progress.starChestProgress);
      const pct = Math.min(100, Math.round((progress.starChestProgress / STAR_CHEST_COST) * 100));

      cardHtml = `
        <div class="modal-card game-modal-card">
          <div class="modal-header">
            <h2 class="modal-title game-title-sculpted">${escapeHtml(t(locale, 'starChest.title'))}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="close-modal" aria-label="${escapeHtml(t(locale, 'armory.close'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="modal-center-hero">
              <div class="star-chest-hero ${ready ? 'is-ready' : ''}">
                ${renderStudioIcon('chest', 'star-chest-hero-img')}
              </div>
              <p class="modal-subtitle">${escapeHtml(t(locale, 'starChest.subtitle'))}</p>
            </div>

            <div class="star-chest-meter-panel">
              <div class="star-chest-meter-head">
                <span class="star-chest-meter-label">
                  ${renderStudioIcon('star', 'chip-studio-icon')}
                  ${escapeHtml(t(locale, 'path.starChestProgress', { current: progress.starChestProgress, target: STAR_CHEST_COST }))}
                </span>
                <span class="star-chest-meter-pct">${pct}%</span>
              </div>
              <div class="star-chest-track is-large" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
                <div class="star-chest-fill" style="width: ${pct}%"></div>
              </div>
            </div>

            <div class="star-chest-rewards-grid">
              <div class="chest-reward-slot">
                ${renderStudioIcon('stone', 'chest-reward-icon')}
                <span class="chest-reward-val">+${STAR_CHEST_STONES}</span>
              </div>
              <div class="chest-reward-slot">
                ${renderStudioIcon('hammer', 'chest-reward-icon')}
                <span class="chest-reward-val">+1</span>
              </div>
              <div class="chest-reward-slot">
                ${renderStudioIcon('shuffle', 'chest-reward-icon')}
                <span class="chest-reward-val">+1</span>
              </div>
              <div class="chest-reward-slot">
                ${renderStudioIcon('hint', 'chest-reward-icon')}
                <span class="chest-reward-val">+1</span>
              </div>
            </div>

            <button
              type="button"
              class="btn-reset modal-btn ${ready ? 'game-btn-gold' : 'game-btn-porcelain'} tactile"
              data-action="claim-star-chest"
              ${!ready ? 'disabled' : ''}
            >
              ${renderStudioIcon('chest', 'chip-studio-icon')}
              <span>${escapeHtml(ready ? t(locale, 'starChest.claim') : t(locale, 'starChest.notReady', { remaining }))}</span>
            </button>
          </div>
        </div>
      `;
    } else if (this.activeModal === 'alchemy') {
      const todayIso = getTodayIsoDate();
      const canFree = this.session.canSpinAlchemyFree(todayIso);
      const canAd = !canFree && this.session.canSpinAlchemyAd(todayIso);

      const slotsHtml = ALCHEMY_REWARDS.map((reward, idx) => {
        const isHighlighted = this.alchemyHighlightIdx === idx;
        const isWinner = !this.alchemySpinning && this.alchemyWinnerIdx === idx;
        const slotClasses = [
          'alchemy-slot',
          isHighlighted ? 'is-highlighted' : '',
          isWinner ? 'is-winner' : '',
        ]
          .filter(Boolean)
          .join(' ');
        return `
          <div class="${slotClasses}" data-slot-index="${idx}">
            ${renderStudioIcon(getAlchemyRewardIcon(reward.kind), 'alchemy-slot-icon')}
            <span class="alchemy-slot-label">${escapeHtml(formatAlchemyReward(locale, reward))}</span>
          </div>
        `;
      }).join('');

      let actionBtnHtml = '';
      if (this.alchemySpinning) {
        actionBtnHtml = `
          <button type="button" class="btn-reset modal-btn game-btn-gold" disabled>
            ${renderStudioIcon('furnace', 'chip-studio-icon')}
            <span>${escapeHtml(t(locale, 'alchemy.title'))}...</span>
          </button>
        `;
      } else if (canFree) {
        actionBtnHtml = `
          <button type="button" class="btn-reset modal-btn game-btn-gold tactile" data-action="spin-alchemy">
            ${renderStudioIcon('furnace', 'chip-studio-icon')}
            <span>${escapeHtml(t(locale, 'alchemy.freeSpin'))}</span>
          </button>
        `;
      } else if (canAd) {
        actionBtnHtml = `
          <button type="button" class="btn-reset modal-btn game-btn-jade tactile" data-action="spin-alchemy">
            ${renderStudioIcon('furnace', 'chip-studio-icon')}
            <span>${escapeHtml(t(locale, 'alchemy.adSpin'))}</span>
          </button>
        `;
      } else {
        actionBtnHtml = `
          <button type="button" class="btn-reset modal-btn game-btn-porcelain" disabled>
            <span>${escapeHtml(t(locale, 'alchemy.doneToday'))}</span>
          </button>
        `;
      }

      cardHtml = `
        <div class="modal-card game-modal-card">
          <div class="modal-header">
            <h2 class="modal-title game-title-sculpted">${escapeHtml(t(locale, 'alchemy.title'))}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="close-modal" aria-label="${escapeHtml(t(locale, 'armory.close'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="modal-center-hero">
              <div class="alchemy-furnace-stage ${this.alchemySpinning ? 'is-spinning' : ''}">
                ${renderStudioIcon('furnace', 'alchemy-furnace-img')}
              </div>
              <p class="modal-subtitle">${escapeHtml(t(locale, 'alchemy.subtitle'))}</p>
            </div>
            <div class="alchemy-slots-grid">
              ${slotsHtml}
            </div>
            ${actionBtnHtml}
          </div>
        </div>
      `;
    } else if (this.activeModal === 'armory') {
      let tabContentHtml = '';
      if (this.armoryTab === 'relics') {
        tabContentHtml = RELICS.map((relic) => {
          const level = Math.max(
            0,
            Math.min(MAX_RELIC_LEVEL, Math.floor(progress.relics?.[relic.id] ?? 0)),
          );
          const isMaxed = level >= MAX_RELIC_LEVEL;
          const cost = isMaxed ? 0 : (relic.upgradeCosts[level] ?? 0);
          const canAfford = !isMaxed && progress.spiritStones >= cost;
          const name = t(locale, `relic.${relic.id}.name`);
          const desc = formatRelicDescription(locale, relic.id, level);
          const levelTag = t(locale, 'relic.levelTag', { level });
          const btnLabel = isMaxed
            ? t(locale, 'relic.maxLevel')
            : level === 0
              ? t(locale, 'relic.forge', { cost })
              : t(locale, 'relic.upgrade', { cost });

          const pipsHtml = Array.from({ length: MAX_RELIC_LEVEL }, (_, idx) => {
            return `<span class="relic-pip ${idx < level ? 'is-filled' : ''}" aria-hidden="true"></span>`;
          }).join('');

          const btnClass = isMaxed
            ? 'relic-upgrade-btn is-maxed'
            : `relic-upgrade-btn game-btn-gold tactile ${!canAfford ? 'is-unaffordable' : ''}`;

          return `
            <div class="relic-card ${level > 0 ? 'is-forged' : ''} ${isMaxed ? 'is-maxed' : ''}">
              <div class="relic-sprite-wrap">
                ${renderRelicIcon(relic.id)}
              </div>
              <div class="relic-body">
                <div class="relic-head">
                  <span class="relic-name">${escapeHtml(name)}</span>
                  <span class="relic-level-tag">${escapeHtml(levelTag)}</span>
                </div>
                <div class="relic-desc">${escapeHtml(desc)}</div>
                <div class="relic-footer">
                  <div class="relic-pips" aria-label="${escapeHtml(levelTag)}">
                    ${pipsHtml}
                  </div>
                  <button
                    type="button"
                    class="btn-reset ${btnClass}"
                    data-action="upgrade-relic"
                    data-relic-id="${relic.id}"
                    ${isMaxed || !canAfford ? 'disabled' : ''}
                  >
                    ${!isMaxed ? renderStudioIcon('stone', 'relic-cost-icon') : ''}
                    <span>${escapeHtml(btnLabel)}</span>
                  </button>
                </div>
              </div>
            </div>
          `;
        }).join('');
      } else if (this.armoryTab === 'trails') {
        tabContentHtml = TRAILS.map((trail) => {
          const owned = progress.unlockedTrails.includes(trail.id);
          const equipped = progress.equippedTrail === trail.id;
          const canBuy = progress.spiritStones >= trail.cost;
          const name = locale === 'vi' ? trail.nameVi : trail.nameEn;
          const btnLabel = equipped
            ? t(locale, 'armory.equipped')
            : owned
              ? t(locale, 'armory.equip')
              : t(locale, 'armory.buy', { cost: trail.cost });

          return `
            <div class="armory-row ${equipped ? 'is-equipped' : ''}">
              <span class="trail-swatch" style="background: ${trail.cssPreview};"></span>
              <div class="armory-info">
                <div class="armory-name">${escapeHtml(name)}</div>
              </div>
              <button
                type="button"
                class="btn-reset armory-action-btn tactile ${equipped ? 'is-equipped' : !owned && !canBuy ? 'is-locked' : ''}"
                data-action="buy-equip-trail"
                data-trail-id="${trail.id}"
                ${equipped || (!owned && !canBuy) ? 'disabled' : ''}
              >
                ${escapeHtml(btnLabel)}
              </button>
            </div>
          `;
        }).join('');
      } else if (this.armoryTab === 'themes') {
        tabContentHtml = THEMES.map((theme, idx) => {
          const unlocked = progress.unlockedThemes.includes(theme.id);
          const equipped = progress.equippedTheme === theme.id;
          const name = locale === 'vi' ? theme.nameVi : theme.nameEn;
          const realmDef = REALMS[idx];
          const realmLabel = realmDef ? (locale === 'vi' ? realmDef.nameVi : realmDef.nameEn) : '';
          const btnLabel = equipped
            ? t(locale, 'armory.equipped')
            : unlocked
              ? t(locale, 'armory.equip')
              : t(locale, 'armory.locked');

          return `
            <div class="armory-row ${equipped ? 'is-equipped' : ''}">
              <div class="theme-swatch-pair" aria-hidden="true">
                <span class="theme-dot" style="background: ${theme.skyTopCss};"></span>
                <span class="theme-dot" style="background: ${theme.accentCss};"></span>
              </div>
              <div class="armory-info">
                <div class="armory-name">${escapeHtml(name)}</div>
                <div class="armory-desc">${escapeHtml(realmLabel)}</div>
              </div>
              <button
                type="button"
                class="btn-reset armory-action-btn tactile ${equipped ? 'is-equipped' : !unlocked ? 'is-locked' : ''}"
                data-action="equip-theme"
                data-theme-id="${theme.id}"
                ${equipped || !unlocked ? 'disabled' : ''}
              >
                ${escapeHtml(btnLabel)}
              </button>
            </div>
          `;
        }).join('');
      } else {
        tabContentHtml = ACHIEVEMENTS.map((ach) => {
          const unlocked = progress.unlockedAchievements.includes(ach.id);
          const name = locale === 'vi' ? ach.nameVi : ach.nameEn;
          const desc = locale === 'vi' ? ach.descVi : ach.descEn;
          const counter = formatAchievementCounter(ach.id, ach.target, progress);
          return `
            <div class="armory-row ${unlocked ? 'is-equipped' : ''}">
              <div class="armory-info">
                <div class="armory-name">${escapeHtml(name)}</div>
                <div class="armory-desc">${escapeHtml(desc)}</div>
              </div>
              <span class="armory-action-btn ${unlocked ? 'is-equipped' : 'is-locked'}">
                ${escapeHtml(unlocked ? t(locale, 'armory.claimed') : counter)}
              </span>
            </div>
          `;
        }).join('');
      }

      cardHtml = `
        <div class="modal-card game-modal-card">
          <div class="modal-header">
            <h2 class="modal-title game-title-sculpted">${escapeHtml(t(locale, 'armory.title'))}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="close-modal" aria-label="${escapeHtml(t(locale, 'armory.close'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="reward-strip">
              <span class="reward-chip is-gold">${renderStudioIcon('stone', 'chip-studio-icon')} ${progress.spiritStones} ${escapeHtml(t(locale, 'hud.spiritStones'))}</span>
            </div>
            <div class="armory-tabs" role="tablist">
              <button type="button" class="btn-reset armory-tab-btn ${this.armoryTab === 'relics' ? 'is-active' : ''}" data-action="armory-tab" data-tab="relics">
                ${escapeHtml(t(locale, 'armory.tabRelics'))}
              </button>
              <button type="button" class="btn-reset armory-tab-btn ${this.armoryTab === 'trails' ? 'is-active' : ''}" data-action="armory-tab" data-tab="trails">
                ${escapeHtml(t(locale, 'armory.tabTrails'))}
              </button>
              <button type="button" class="btn-reset armory-tab-btn ${this.armoryTab === 'themes' ? 'is-active' : ''}" data-action="armory-tab" data-tab="themes">
                ${escapeHtml(t(locale, 'armory.tabThemes'))}
              </button>
              <button type="button" class="btn-reset armory-tab-btn ${this.armoryTab === 'achievements' ? 'is-active' : ''}" data-action="armory-tab" data-tab="achievements">
                ${escapeHtml(t(locale, 'armory.tabAchievements'))}
              </button>
            </div>
            <div class="armory-list">
              ${tabContentHtml}
            </div>
          </div>
        </div>
      `;
    } else if (this.activeModal === 'leaderboard') {
      cardHtml = this.renderLeaderboardModal(progress, locale);
    } else if (this.activeModal === 'realms') {
      cardHtml = this.renderRealmsModal(progress, locale);
    } else if (this.activeModal === 'streak') {
      const canBuy = progress.spiritStones >= STREAK_FREEZE_COST;
      cardHtml = `
        <div class="modal-card game-modal-card">
          <div class="modal-header">
            <h2 class="modal-title game-title-sculpted">${escapeHtml(t(locale, 'streak.title'))}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="close-modal" aria-label="${escapeHtml(t(locale, 'armory.close'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="modal-center-hero">
              <div class="reward-strip">
                <span class="reward-chip is-gold">${renderStreakFlameSvg()} ${escapeHtml(t(locale, 'hud.streakDays', { days: progress.dailyStreak }))}</span>
                <span class="reward-chip">${renderStudioIcon('shield', 'chip-studio-icon')} ${escapeHtml(t(locale, 'streak.freezeCount', { count: progress.streakFreezes }))}</span>
              </div>
              <p class="modal-subtitle">${escapeHtml(t(locale, 'streak.freezeDesc'))}</p>
            </div>
            <button
              type="button"
              class="btn-reset modal-btn game-btn-jade tactile"
              data-action="buy-freeze-stones"
              ${!canBuy ? 'disabled' : ''}
            >
              ${renderStudioIcon('stone', 'chip-studio-icon')}
              <span>${escapeHtml(t(locale, 'streak.buyFreeze', { cost: STREAK_FREEZE_COST }))}</span>
            </button>
            <button type="button" class="btn-reset modal-btn game-btn-gold tactile" data-action="watch-freeze-ad">
              ${renderStudioIcon('shield', 'chip-studio-icon')}
              <span>${escapeHtml(t(locale, 'streak.watchFreezeAd'))}</span>
            </button>
          </div>
        </div>
      `;
    } else if (this.activeModal === 'settings') {
      const localeGridHtml = LOCALE_OPTIONS.map((opt) => {
        const selected = opt.id === locale;
        return `
          <button
            type="button"
            class="btn-reset locale-option-btn tactile ${selected ? 'is-selected' : ''}"
            data-action="select-locale"
            data-locale="${opt.id}"
            aria-pressed="${selected ? 'true' : 'false'}"
          >
            <span class="locale-native-name">${escapeHtml(opt.nativeName)}</span>
          </button>
        `;
      }).join('');

      cardHtml = `
        <div class="modal-card game-modal-card">
          <div class="modal-header">
            <h2 class="modal-title game-title-sculpted">${escapeHtml(t(locale, 'settings.title'))}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="close-modal" aria-label="${escapeHtml(t(locale, 'settings.close'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="settings-row">
              <span class="settings-label">${escapeHtml(t(locale, 'settings.sound'))}</span>
              <button type="button" class="btn-reset settings-toggle-btn tactile ${progress.soundEnabled ? 'is-on' : ''}" data-action="toggle-sound">
                ${escapeHtml(t(locale, progress.soundEnabled ? 'settings.on' : 'settings.off'))}
              </button>
            </div>
            <div class="settings-row">
              <span class="settings-label">${escapeHtml(t(locale, 'settings.music'))}</span>
              <button type="button" class="btn-reset settings-toggle-btn tactile ${progress.musicEnabled ? 'is-on' : ''}" data-action="toggle-music">
                ${escapeHtml(t(locale, progress.musicEnabled ? 'settings.on' : 'settings.off'))}
              </button>
            </div>
            <div class="settings-row">
              <span class="settings-label">${escapeHtml(t(locale, 'settings.haptics'))}</span>
              <button type="button" class="btn-reset settings-toggle-btn tactile ${progress.hapticsEnabled ? 'is-on' : ''}" data-action="toggle-haptics">
                ${escapeHtml(t(locale, progress.hapticsEnabled ? 'settings.on' : 'settings.off'))}
              </button>
            </div>
            <div class="settings-locale-section">
              <span class="settings-label">${escapeHtml(t(locale, 'settings.language'))}</span>
              <div class="locale-grid" role="group" aria-label="${escapeHtml(t(locale, 'settings.language'))}">
                ${localeGridHtml}
              </div>
            </div>
            <button type="button" class="btn-reset modal-btn game-btn-porcelain tactile" data-action="close-modal">
              ${escapeHtml(t(locale, 'settings.close'))}
            </button>
          </div>
        </div>
      `;
    } else if (this.activeModal === 'mock_ad' && this.mockAdState) {
      const secs = Math.max(
        1,
        Math.ceil((this.mockAdState.durationMs - this.mockAdState.elapsedMs) / 1000),
      );
      const pct = Math.min(100, (this.mockAdState.elapsedMs / this.mockAdState.durationMs) * 100);
      const rewardLine = t(locale, getPlacementRewardKey(this.mockAdState.placement));

      cardHtml = `
        <div class="modal-card game-modal-card">
          <div class="modal-header">
            <h2 class="modal-title game-title-sculpted">${escapeHtml(t(locale, 'ad.mockTitle'))}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="cancel-mock-ad" aria-label="${escapeHtml(t(locale, 'ad.mockCancel'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="modal-center-hero">
              ${renderDragonMascot(this.mockAdState.ready ? 'ecstatic' : 'idle', 'modal-dragon-sprite', evoStage)}
              <p class="modal-subtitle">${escapeHtml(rewardLine)}</p>
              <p class="modal-subtitle">
                ${escapeHtml(
                  this.mockAdState.ready
                    ? t(locale, 'ad.mockReady')
                    : t(locale, 'ad.mockBody', { seconds: secs }),
                )}
              </p>
              <p class="modal-fair-hint">${escapeHtml(t(locale, 'ad.fairRewardHint'))}</p>
            </div>
            <div class="ad-progress-track">
              <div class="ad-progress-fill" style="width: ${pct}%"></div>
            </div>
            <button
              type="button"
              class="btn-reset modal-btn game-btn-gold tactile"
              data-action="claim-mock-ad"
              ${!this.mockAdState.ready ? 'disabled' : ''}
            >
              ${escapeHtml(t(locale, 'ad.mockClaim'))}
            </button>
            <button type="button" class="btn-reset modal-btn game-btn-porcelain tactile" data-action="cancel-mock-ad">
              ${escapeHtml(t(locale, 'ad.mockCancel'))}
            </button>
          </div>
        </div>
      `;
    }

    this.modalBackdropEl.classList.remove('is-hidden');
    this.modalBackdropEl.innerHTML = withEagerImg(cardHtml);
  }

  private renderLeaderboardModal(progress: PlayerProgress, locale: Locale): string {
    const snapshot = this.session.getWeeklyBracket();
    const tierName = locale === 'vi' ? snapshot.tier.nameVi : snapshot.tier.nameEn;
    const weekNum = formatWeekNumber(snapshot.weekId);
    const { d, h } = formatRemainingDaysHours(snapshot.timeRemainingMs);
    const countdownText = t(locale, 'league.countdown', { d, h });

    const pending = snapshot.pendingPromotionReward;
    let rewardCardHtml = '';
    if (pending) {
      const toTierDef = getLeagueTierById(pending.toTier);
      const toTierName = locale === 'vi' ? toTierDef.nameVi : toTierDef.nameEn;
      const bannerText =
        pending.fromTier === 4 && pending.toTier === 4
          ? t(locale, 'league.rewardChampionBanner', {
              rank: pending.rank,
              tier: toTierName,
              stones: pending.spiritStones,
              hints: pending.hints,
            })
          : t(locale, 'league.rewardBanner', {
              rank: pending.rank,
              tier: toTierName,
              stones: pending.spiritStones,
              hints: pending.hints,
            });
      rewardCardHtml = `
        <div class="league-reward-card">
          <div class="league-reward-head">
            ${renderStudioIcon('crown', 'chip-studio-icon')}
            <span>${escapeHtml(t(locale, 'league.rewardTitle'))}</span>
          </div>
          <p class="league-reward-desc">${escapeHtml(bannerText)}</p>
          <button type="button" class="btn-reset modal-btn game-btn-gold tactile" data-action="claim-weekly-reward">
            ${renderStudioIcon('stone', 'chip-studio-icon')}
            <span>${escapeHtml(t(locale, 'league.claimReward'))}</span>
          </button>
        </div>
      `;
    }

    const customPlayerName = progress.playerName?.trim();
    const renameBannerHtml = !progress.hasChangedName
      ? `
        <div class="league-rename-card">
          <div class="league-rename-title">${escapeHtml(t(locale, 'league.renameTitle'))}</div>
          <form class="league-rename-form" data-action="submit-rename">
            <input
              type="text"
              class="league-rename-input"
              name="playerName"
              maxlength="18"
              autocomplete="off"
              placeholder="${escapeHtml(t(locale, 'league.renamePlaceholder'))}"
              aria-label="${escapeHtml(t(locale, 'league.renameTitle'))}"
            />
            <button type="submit" class="btn-reset league-rename-btn game-btn-gold tactile">
              ${escapeHtml(t(locale, 'league.renameSubmit'))}
            </button>
          </form>
        </div>
      `
      : `
        <div class="league-rename-sealed">
          <span class="league-rename-sealed-icon" aria-hidden="true">${renderCheckSvg()}</span>
          <span class="league-rename-sealed-text">${escapeHtml(
            t(locale, 'league.renameLocked', {
              name: customPlayerName && customPlayerName.length > 0 ? customPlayerName : t(locale, 'league.youTag'),
            }),
          )}</span>
        </div>
      `;

    const promoDividerLabel =
      snapshot.tierId < 4
        ? (() => {
            const nextTier = getLeagueTierById((snapshot.tierId + 1) as LeagueTierId);
            const nextTierName = locale === 'vi' ? nextTier.nameVi : nextTier.nameEn;
            return t(locale, 'league.promoZone', {
              tier: nextTierName,
              stones: snapshot.tier.promotionReward.spiritStones,
              hints: snapshot.tier.promotionReward.hints,
            });
          })()
        : t(locale, 'league.championZone', {
            tier: tierName,
            stones: snapshot.tier.promotionReward.spiritStones,
            hints: snapshot.tier.promotionReward.hints,
          });

    const rowsHtml = snapshot.participants
      .map((row) => {
        const realmDef = getRealmById(row.realmId);
        const realmLabel = locale === 'vi' ? realmDef.nameVi : realmDef.nameEn;
        const rankCellHtml =
          row.rank <= 3
            ? `${svgCrownIcon(row.rank as 1 | 2 | 3)}<span class="league-rank-num is-top3">#${row.rank}</span>`
            : `<span class="league-rank-num ${row.inPromotionZone ? 'is-promo' : ''}">#${row.rank}</span>`;
        const displayName = row.isPlayer
          ? customPlayerName && customPlayerName.length > 0
            ? customPlayerName
            : t(locale, 'league.youTag')
          : row.name;
        const rowClasses = [
          'league-row',
          row.rank <= 3 ? 'is-top3' : '',
          row.isPlayer ? 'is-player' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const formattedScore = row.score.toLocaleString(locale);

        const dividerHtml =
          row.rank === 5
            ? `<div class="league-promo-divider">${escapeHtml(promoDividerLabel)}</div>`
            : '';

        return `
          <div class="${rowClasses}">
            <div class="league-rank-cell">${rankCellHtml}</div>
            <div class="league-player-meta">
              <span class="league-player-name">${escapeHtml(displayName)}</span>
              <span class="league-player-realm">${escapeHtml(realmLabel)}</span>
            </div>
            <div class="league-score-val">${escapeHtml(t(locale, 'league.scoreUnit', { score: formattedScore }))}</div>
          </div>
          ${dividerHtml}
        `;
      })
      .join('');

    const rankStatusText = snapshot.inPromotionZone
      ? t(locale, 'league.inPromoTag')
      : t(locale, 'league.pointsToTop5', {
          pts: snapshot.pointsToTop5.toLocaleString(locale),
        });

    const nativeBtnHtml = this.session.leaderboard.isAvailable()
      ? `<button type="button" class="btn-reset modal-btn game-btn-porcelain tactile" data-action="open-native-leaderboard">${escapeHtml(t(locale, 'league.nativeBtn'))}</button>`
      : '';

    return `
      <div class="modal-card game-modal-card is-league">
        <div class="modal-header">
          <h2 class="modal-title game-title-sculpted">${escapeHtml(t(locale, 'league.title'))}</h2>
          <button type="button" class="btn-reset modal-close-btn tactile" data-action="close-modal" aria-label="${escapeHtml(t(locale, 'league.close'))}">
            ${renderCloseSvg()}
          </button>
        </div>
        <div class="modal-body">
          <div class="league-summary">
            <div class="league-summary-top">
              <div class="league-tier-title">
                ${renderStudioIcon('crown', 'chip-studio-icon')}
                <span class="league-tier-label">
                  <span class="league-tier-name">${escapeHtml(tierName)}</span>
                  <span class="league-week-nowrap">· ${escapeHtml(t(locale, 'league.weekTag', { week: weekNum }))}</span>
                </span>
              </div>
              <span class="league-countdown-pill">${escapeHtml(countdownText)}</span>
            </div>
            <div class="league-summary-sub">
              <span class="league-rank-pill">${escapeHtml(t(locale, 'league.rankPill', { rank: snapshot.playerRank }))}</span>
              <span class="league-status-text ${snapshot.inPromotionZone ? 'is-promo' : ''}">${escapeHtml(rankStatusText)}</span>
            </div>
          </div>
          ${rewardCardHtml}
          ${renameBannerHtml}
          <div class="league-list">
            ${rowsHtml}
          </div>
          ${nativeBtnHtml}
        </div>
      </div>
    `;
  }

  private renderRealmsModal(progress: PlayerProgress, locale: Locale): string {
    const realmLabel = (r: (typeof REALMS)[number]): string =>
      locale === 'vi' ? r.nameVi : r.nameEn;

    const currentRealm = getRealmById(progress.realmId);
    const currentRealmName = realmLabel(currentRealm);
    const currentSubTierLabel = getSubTierLabel(locale, progress.subTier);
    const evoStage = getDragonEvolutionStage(progress.realmId);
    const evoTitle = t(locale, `dragon.evo${evoStage}`);
    const qiPct = Math.round(getCultivationBarRatio(progress) * 100);

    const ascensionPillHtml =
      progress.ascensionTier > 0
        ? `<span class="realm-ascension-pill">${escapeHtml(t(locale, 'path.ascensionTier', { tier: progress.ascensionTier }))}</span>`
        : '';

    let nextMilestoneText = '';
    if (progress.pendingBreakthrough) {
      if (progress.realmId < MAX_REALM_ID) {
        nextMilestoneText = t(locale, 'realms.readyBreakthrough', {
          realm: realmLabel(REALMS[progress.realmId + 1]),
        });
      } else {
        nextMilestoneText = t(locale, 'realms.readyInfinite', {
          tier: progress.ascensionTier + 1,
        });
      }
    } else if (progress.subTier < MAX_SUB_TIER) {
      const remaining = Math.max(1, currentRealm.qiPerSubTier - progress.qi);
      nextMilestoneText = t(locale, 'realms.nextSubTier', {
        qi: remaining,
        tier: getSubTierLabel(locale, (progress.subTier + 1) as SubTier),
      });
    } else {
      const remaining = Math.max(1, currentRealm.qiPerSubTier - progress.qi);
      const nextRealmName =
        progress.realmId < MAX_REALM_ID
          ? realmLabel(REALMS[progress.realmId + 1])
          : t(locale, 'path.ascensionTier', { tier: progress.ascensionTier + 1 });
      nextMilestoneText = t(locale, 'realms.nextRealm', {
        qi: remaining,
        realm: nextRealmName,
      });
    }

    const ladderItemsHtml = REALMS.map((r) => {
      const theme = getThemeById(r.themeId);
      const themeName = locale === 'vi' ? theme.nameVi : theme.nameEn;
      const isCurrent =
        (r.id === progress.realmId && progress.ascensionTier === 0) ||
        (r.id === MAX_REALM_ID && progress.ascensionTier > 0);
      const isCompleted = !isCurrent && (r.id < progress.realmId || progress.ascensionTier > 0);

      const stateClass = isCurrent ? 'is-current' : isCompleted ? 'is-completed' : 'is-locked';

      const statusBadgeHtml = isCurrent
        ? `<span class="realm-status-badge is-current">${escapeHtml(t(locale, 'realms.youAreHere'))}</span>`
        : isCompleted
          ? `<span class="realm-status-badge is-completed">${renderCheckSvg()}<span>${escapeHtml(t(locale, 'realms.completed'))}</span></span>`
          : `<span class="realm-status-badge is-locked">${renderLockSvg()}<span>${escapeHtml(t(locale, 'realms.locked'))}</span></span>`;

      const subTierPipsHtml = ([0, 1, 2, 3] as const)
        .map((tierIdx) => {
          const tierLabel = getSubTierLabel(locale, tierIdx);
          if (isCompleted) {
            return `<span class="realm-pip is-done">${escapeHtml(tierLabel)}</span>`;
          }
          if (isCurrent) {
            const done = progress.pendingBreakthrough || tierIdx < progress.subTier;
            const active = !progress.pendingBreakthrough && tierIdx === progress.subTier;
            const pipClass = done ? 'is-done' : active ? 'is-active' : 'is-future';
            return `<span class="realm-pip ${pipClass}">${escapeHtml(tierLabel)}</span>`;
          }
          return `<span class="realm-pip is-future">${escapeHtml(tierLabel)}</span>`;
        })
        .join('');

      const inlineProgressHtml = isCurrent
        ? `
          <div class="realm-ladder-inline-qi">
            <div class="realm-qi-track is-compact" role="progressbar" aria-valuenow="${qiPct}" aria-valuemin="0" aria-valuemax="100">
              <div class="realm-qi-fill" style="width: ${qiPct}%"></div>
            </div>
            <span class="realm-ladder-qi-exact">${progress.qi}/${r.qiPerSubTier}</span>
          </div>
        `
        : '';

      return `
        <div class="realm-ladder-item ${stateClass}" role="listitem" style="--realm-accent: ${r.accentHex};">
          <div class="realm-ladder-medallion-col">
            ${renderRealmCrest(r.id)}
            <span class="realm-ladder-index">${r.id + 1}</span>
          </div>
          <div class="realm-ladder-content">
            <div class="realm-ladder-head">
              <div class="realm-ladder-names">
                <span class="realm-ladder-title">${escapeHtml(realmLabel(r))}</span>
                <span class="realm-ladder-theme">${escapeHtml(themeName)}</span>
              </div>
              ${statusBadgeHtml}
            </div>
            <div class="realm-ladder-foot">
              <div class="realm-pips-row">${subTierPipsHtml}</div>
              <span class="realm-ladder-rate">${escapeHtml(t(locale, 'realms.qiPerTier', { qi: r.qiPerSubTier }))}</span>
            </div>
            ${inlineProgressHtml}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="modal-card game-modal-card is-realms">
        <div class="modal-header">
          <div class="realm-modal-header-text">
            <h2 class="modal-title game-title-sculpted">${escapeHtml(t(locale, 'realms.title'))}</h2>
            <p class="realm-modal-subtitle">${escapeHtml(t(locale, 'realms.subtitle'))}</p>
          </div>
          <button type="button" class="btn-reset modal-close-btn tactile" data-action="close-modal" aria-label="${escapeHtml(t(locale, 'settings.close'))}">
            ${renderCloseSvg()}
          </button>
        </div>
        <div class="modal-body realm-modal-body">
          <div class="realm-standing-banner ${progress.pendingBreakthrough ? 'is-ready' : ''}">
            <div class="realm-standing-dragon-wrap">
              ${renderDragonMascot(progress.pendingBreakthrough ? 'ascend' : 'happy', 'realm-modal-dragon', evoStage)}
            </div>
            <div class="realm-standing-info">
              <div class="realm-standing-top">
                <span class="realm-standing-name game-title-sculpted">${escapeHtml(currentRealmName)}</span>
                <span class="realm-standing-subtier">${escapeHtml(currentSubTierLabel)}</span>
                ${ascensionPillHtml}
              </div>
              <div class="realm-evo-title-row">
                <span class="realm-evo-badge evo-stage-${evoStage}">${escapeHtml(evoTitle)}</span>
              </div>
              <div class="realm-standing-bar-row">
                <div class="realm-qi-track is-standing" role="progressbar" aria-valuenow="${qiPct}" aria-valuemin="0" aria-valuemax="100">
                  <div class="realm-qi-fill" style="width: ${qiPct}%"></div>
                </div>
                <span class="realm-standing-qi-num">${progress.qi} / ${currentRealm.qiPerSubTier}</span>
              </div>
              <div class="realm-milestone-callout ${progress.pendingBreakthrough ? 'is-ready' : ''}">
                ${escapeHtml(nextMilestoneText)}
              </div>
            </div>
          </div>

          <div class="realm-ladder-list" role="list">
            ${ladderItemsHtml}
          </div>

          <div class="realm-infinite-note">
            ${renderBreakthroughCrestSvg()}
            <span>${escapeHtml(t(locale, 'realms.infiniteNote'))}</span>
          </div>
        </div>
      </div>
    `;
  }
}
