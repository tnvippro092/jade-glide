import type { RewardedPlacement } from '../core/ads/AdService';
import { t } from '../core/i18n/i18n';
import { ACHIEVEMENTS, REALMS, STREAK_FREEZE_COST, THEMES, TRAILS, getRealmById, getThemeById } from '../game/catalog';
import { type LevelCompletionResult, getCultivationBarRatio } from '../game/cultivation';
import { getLeagueTierById } from '../game/leaderboard';
import { ThreeGameRenderer } from '../game/renderer3d';
import { COMBO_WINDOW_MS, GameSession, type SessionEvent, getTodayIsoDate } from '../game/session';
import type { AchievementId, BoardState, LeagueTierId, Locale, PlayerProgress, ThemeId, TrailId } from '../game/types';
import {
  renderArmorySvg,
  renderBreakthroughCrestSvg,
  renderBreakthroughGateSvg,
  renderCheckSvg,
  renderChestSvg,
  renderCloseSvg,
  renderDailySvg,
  renderDragonSvg,
  renderFreezeShieldSvg,
  renderHintSvg,
  renderLockSvg,
  renderPlaySvg,
  renderRealmMedallionSvg,
  renderRestartSvg,
  renderSettingsSvg,
  renderSparkFlameSvg,
  renderSpiritStoneSvg,
  renderStreakFlameSvg,
  renderUndoSvg,
  svgBossCrestIcon,
  svgCrownIcon,
  svgLeaderboardIcon,
} from './svgIcons';

type ViewMode = 'home' | 'game';
type ArmoryTab = 'trails' | 'themes' | 'achievements';
type ModalKind =
  | null
  | 'victory'
  | 'breakthrough'
  | 'defeat'
  | 'armory'
  | 'leaderboard'
  | 'settings'
  | 'streak'
  | 'mock_ad';

interface MockAdState {
  placement: RewardedPlacement;
  elapsedMs: number;
  durationMs: number;
  ready: boolean;
  resolve: (result: { rewarded: boolean }) => void;
}

const PATH_STEP_Y = 86;
const PATH_GATE_OFFSET_Y = 148;
const PATH_BOTTOM_PAD = 72;
const MOCK_AD_DURATION_MS = 1200;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSubTierLabel(locale: Locale, subTier: 0 | 1 | 2): string {
  return t(locale, `path.subTier${subTier}`);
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
    case 'revive':
      return 'ad.mockPlacementRevive';
    case 'double_qi':
      return 'ad.mockPlacementDoubleQi';
    case 'streak_freeze':
      return 'ad.mockPlacementStreakFreeze';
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
 * the Tiên Đồ Ascension Path, full-bleed Three.js 3D altar, live HUD, Armory, and Modals.
 */
export class AppShell {
  private readonly root: HTMLElement;
  private readonly session: GameSession;
  private readonly renderer: ThreeGameRenderer;

  private shellEl!: HTMLElement;
  private webglStageEl!: HTMLElement;
  private homeScreenEl!: HTMLElement;
  private gameScreenEl!: HTMLElement;
  private bossSkipOverlayEl!: HTMLElement;
  private modalBackdropEl!: HTMLElement;
  private toastEl!: HTMLElement;

  private activeView: ViewMode = 'home';
  private activeModal: ModalKind = null;
  private returnModalAfterAd: ModalKind = null;
  private armoryTab: ArmoryTab = 'trails';
  private pendingWinModal: LevelCompletionResult | null = null;
  private bossFinaleInProgress = false;
  private displayedBossHpPct = 100;
  private mockAdState: MockAdState | null = null;
  private toastMessage: string | null = null;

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

  constructor(root: HTMLElement, session: GameSession, renderer?: ThreeGameRenderer) {
    this.root = root;
    this.session = session;
    this.renderer = renderer ?? new ThreeGameRenderer();
  }

  async mount(): Promise<void> {
    this.destroyed = false;
    this.buildBaseDom();
    this.session.syncWeeklyRollover();
    this.applyThemeVariables(this.session.getProgress().equippedTheme);

    this.session.ads.setWebRewardedHandler((placement) => this.openMockAdModal(placement));
    this.unsubSession = this.session.subscribe((event) => this.handleSessionEvent(event));

    this.displayedBossHpPct = this.computeBossHpPct(this.session.getState());
    this.renderHome();
    this.renderGameHud();
    this.renderModal();
    this.syncVisibility();
    this.scrollActiveNodeIntoView();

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
    this.renderer.setBossHpRatio(this.computeBossHpRatio(state));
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
          <section class="home-screen" aria-label="${escapeHtml(t(locale, 'path.title'))}"></section>
          <section class="game-screen is-hidden" aria-label="${escapeHtml(t(locale, 'app.title'))}"></section>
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
        this.pendingWinModal = null;
        this.bossFinaleInProgress = false;
        this.hideBossSkipOverlay();
        if (this.rendererReady) {
          this.renderer.skipBossFinale();
        }
        this.activeModal = null;
        this.activeView = 'home';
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
      case 'open-leaderboard': {
        this.session.syncWeeklyRollover();
        this.activeModal = 'leaderboard';
        this.renderModal();
        this.scrollPlayerRankIntoView();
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
        this.armoryTab = (data.tab as ArmoryTab) || 'trails';
        this.activeModal = 'armory';
        this.renderModal();
        break;
      }
      case 'armory-tab': {
        const tab = data.tab as ArmoryTab;
        if (tab === 'trails' || tab === 'themes' || tab === 'achievements') {
          this.armoryTab = tab;
          this.renderModal();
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
        break;
      }
      case 'toggle-haptics': {
        this.session.toggleHaptics();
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
        this.displayedBossHpPct = this.computeBossHpPct(state);
        if (this.rendererReady) {
          this.renderer.loadBoard(event.levelDef.board, {
            tutorialHintTileId: event.levelDef.tutorialHintTileId,
            isBreakthroughTrial: Boolean(event.levelDef.isBreakthroughTrial),
            isBossStage: state.isBossStage,
          });
          this.renderer.setBossHpRatio(this.computeBossHpRatio(state));
          this.renderer.setComboAura(0);
        }
        this.renderGameHud();
        break;
      }
      case 'tile_cleared': {
        const state = this.session.getState();
        const hpRatio = this.computeBossHpRatio(state);
        const triggerSwordClash = state.isBossStage || event.combo >= 4;

        if (event.usedPortalId !== null) {
          this.session.audio.playPortalWarp();
        }
        if (event.lightningStrikeIds.length > 0) {
          this.session.audio.playLightningZap();
        }
        if (triggerSwordClash) {
          this.session.audio.playSwordClash();
        }

        if (this.rendererReady) {
          this.renderer.showHintHighlight(null);
          this.renderer.animateTileExit(
            event.tileId,
            event.dir,
            () => {
              this.session.completeTileAnimation(event.tileId);
            },
            {
              usedPortalId: event.usedPortalId,
              triggerSwordClash,
            },
          );
          if (event.lightningStrikeIds.length > 0) {
            this.renderer.animateLightningArc(event.tileId, event.lightningStrikeIds);
          }
          if (event.outcome.thawedIds.length > 0) {
            this.renderer.animateFrostShatter(event.outcome.thawedIds);
          }
          this.renderer.syncFrozenCounters(state.board);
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
      case 'tile_frozen_tap': {
        if (this.rendererReady) {
          this.renderer.animateFrozenClink(event.tileId);
        }
        break;
      }
      case 'tile_seal_tap': {
        this.renderGameHud();
        break;
      }
      case 'tile_animation_completed': {
        this.maybePresentPendingWinModal();
        break;
      }
      case 'undo': {
        const state = this.session.getState();
        this.displayedBossHpPct = this.computeBossHpPct(state);
        if (this.rendererReady) {
          this.renderer.loadBoard(event.board, {
            isBreakthroughTrial: state.isBreakthroughTrial,
            isBossStage: state.isBossStage,
          });
          this.renderer.setBossHpRatio(this.computeBossHpRatio(state));
          this.renderer.setComboAura(0);
        }
        this.renderGameHud();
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
      case 'deadlocked': {
        if (this.rendererReady) {
          this.renderer.setComboAura(0);
        }
        this.renderGameHud();
        break;
      }
      case 'level_won': {
        const state = this.session.getState();
        this.pendingWinModal = event.result;
        const isBossOrBreakthrough = state.isBossStage || event.result.breakthroughCompleted;

        if (isBossOrBreakthrough) {
          this.session.audio.playBossDefeat();
        }
        if (this.rendererReady && event.result.breakthroughCompleted) {
          this.renderer.playBreakthroughVfx();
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
      case 'double_qi_claimed':
      case 'progress_changed': {
        this.renderHome();
        this.renderGameHud();
        this.renderModal();
        break;
      }
    }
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
      // Give the Breakthrough 3D Light Pillar + spinning emblem a brief moment to shine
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
    }
  }

  private startTickLoop(): void {
    const step = (nowMs: number): void => {
      if (this.destroyed) {
        return;
      }
      this.rafId = requestAnimationFrame(step);

      const dtMs = Math.min(100, Math.max(0, nowMs - this.lastFrameMs));
      this.lastFrameMs = nowMs;

      if (this.activeView === 'game' && this.activeModal === null) {
        const prevCombo = this.session.getComboState();
        this.session.tick(dtMs);
        const nextCombo = this.session.getComboState();

        // Update lightweight combo bar width directly without re-rendering full HUD
        if (nextCombo.combo > 0 || (prevCombo.combo > 0 && nextCombo.combo === 0)) {
          const fill = this.gameScreenEl.querySelector<HTMLElement>('.combo-bar-fill');
          if (fill) {
            const pct =
              nextCombo.combo > 0
                ? Math.max(0, Math.min(100, (nextCombo.comboRemainingMs / COMBO_WINDOW_MS) * 100))
                : 0;
            fill.style.width = `${pct}%`;
          }
        }
      }
    };
    this.rafId = requestAnimationFrame(step);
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

  private showToast(message: string): void {
    this.toastMessage = message;
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastTimer = null;
      this.toastMessage = null;
      this.toastEl.hidden = true;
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
        const discClass = isCompleted ? 'is-completed' : isActive ? 'is-active' : 'is-locked';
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

        const isChest = level % 5 === 0;
        const placeRight = xPct < 50;
        const dragonPlaceRight = isChest ? !placeRight : placeRight;
        const dragonHtml = isActive
          ? `<div class="path-dragon-perch ${dragonPlaceRight ? 'is-flipped' : ''}">${renderDragonSvg('happy')}</div>`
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
              class="btn-reset path-chest-btn tactile ${!placeRight ? 'is-left' : ''} ${chestState === 'ready' ? 'is-ready' : ''}"
              ${chestAction}
              ${chestState !== 'ready' ? 'disabled' : ''}
              title="${escapeHtml(t(locale, 'chest.level', { level }))}"
              aria-label="${escapeHtml(t(locale, 'chest.level', { level }))}"
            >
              ${renderChestSvg(chestState)}
            </button>
          `;
        }

        return `
          <div class="path-node-wrap" style="left: ${xPct.toFixed(2)}%; top: ${yPx.toFixed(1)}px;">
            ${dragonHtml}
            <button
              type="button"
              class="btn-reset path-disc tactile ${discClass}"
              ${actionAttr}
              ${!clickable ? 'disabled' : ''}
              aria-label="${escapeHtml(t(locale, 'hud.level', { level }))}"
            >
              ${inner}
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

    this.homeScreenEl.innerHTML = `
      <div class="mist-layer"></div>

      <header class="home-top-bar">
        <div class="porcelain-pill-group">
          <button
            type="button"
            class="btn-reset stat-chip tactile"
            data-action="open-streak"
            aria-label="${escapeHtml(t(locale, 'streak.title'))}"
          >
            ${renderStreakFlameSvg()}
            <span>${progress.dailyStreak}</span>
          </button>
          <span class="stat-divider" aria-hidden="true"></span>
          <button
            type="button"
            class="btn-reset stat-chip tactile"
            data-action="open-streak"
            aria-label="${escapeHtml(t(locale, 'streak.freezeName'))}"
          >
            ${renderFreezeShieldSvg()}
            <span>${progress.streakFreezes}</span>
          </button>
          <span class="stat-divider" aria-hidden="true"></span>
          <button
            type="button"
            class="btn-reset stat-chip tactile"
            data-action="open-armory"
            data-tab="trails"
            aria-label="${escapeHtml(t(locale, 'hud.spiritStones'))}"
          >
            ${renderSpiritStoneSvg()}
            <span>${progress.spiritStones}</span>
          </button>
        </div>

        <button
          type="button"
          class="btn-reset gear-btn tactile"
          data-action="open-settings"
          aria-label="${escapeHtml(t(locale, 'hud.settings'))}"
        >
          ${renderSettingsSvg()}
        </button>
      </header>

      <div class="realm-header-card">
        <div class="realm-title-row">
          <h1 class="realm-name">${escapeHtml(realmName)}</h1>
          <span class="realm-subtier">${escapeHtml(subTierText)}${escapeHtml(ascensionText)}</span>
        </div>
        <div class="realm-qi-track" role="progressbar" aria-valuenow="${qiPct}" aria-valuemin="0" aria-valuemax="100">
          <div class="realm-qi-fill" style="width: ${qiPct}%"></div>
        </div>
      </div>

      <div class="path-scroll">
        <div class="path-canvas" style="height: ${canvasHeight}px;">
          <svg class="path-road-svg" viewBox="0 0 100 ${canvasHeight}" preserveAspectRatio="none" aria-hidden="true">
            <path d="${pathD}" fill="none" stroke="#C7C1B2" stroke-width="22" stroke-linecap="round" vector-effect="non-scaling-stroke" />
            <path d="${pathD}" fill="none" stroke="#F4EFE3" stroke-width="15" stroke-linecap="round" vector-effect="non-scaling-stroke" />
            <path d="${pathD}" fill="none" stroke="#C59B52" stroke-width="1.6" stroke-dasharray="5 6" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity="0.65" />
          </svg>

          <div class="breakthrough-gate-wrap">
            ${renderBreakthroughGateSvg()}
            <span class="gate-caption">${escapeHtml(t(locale, 'path.breakthroughGate'))}</span>
          </div>

          ${nodesHtml}
        </div>
      </div>

      <div class="home-cta-dock">
        <div class="home-secondary-row">
          <button type="button" class="btn-reset porcelain-action-btn tactile ${dailyDone ? 'is-done' : ''}" data-action="play-daily">
            ${renderDailySvg()}
            <span class="action-btn-label">${escapeHtml(t(locale, dailyDone ? 'path.dailyDoneCompact' : 'path.dailyCompact'))}</span>
          </button>
          <button
            type="button"
            class="btn-reset porcelain-action-btn tactile ${hasLeagueReward ? 'has-notify' : ''}"
            data-action="open-leaderboard"
          >
            ${svgLeaderboardIcon()}
            <span class="action-btn-label">${escapeHtml(t(locale, 'path.leaderboard'))}</span>
            ${hasLeagueReward ? '<span class="pill-notify-dot" aria-hidden="true"></span>' : ''}
          </button>
          <button type="button" class="btn-reset porcelain-action-btn tactile" data-action="open-armory" data-tab="trails">
            ${renderArmorySvg()}
            <span class="action-btn-label">${escapeHtml(t(locale, 'path.armory'))}</span>
          </button>
        </div>

        <button
          type="button"
          class="btn-reset hero-play-btn tactile ${progress.pendingBreakthrough ? 'is-breakthrough' : ''}"
          data-action="play-current"
        >
          ${progress.pendingBreakthrough ? renderBreakthroughCrestSvg() : renderPlaySvg()}
          <span>${escapeHtml(ctaLabel)}</span>
        </button>
      </div>
    `;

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
    const realm = getRealmById(progress.realmId);
    const realmName = locale === 'vi' ? realm.nameVi : realm.nameEn;
    const qiPct = Math.round(getCultivationBarRatio(progress) * 100);

    const stageLabel = state.levelDef.isDaily
      ? t(locale, 'hud.dailyBadge')
      : state.isBreakthroughTrial
        ? `${t(locale, 'hud.level', { level: state.levelDef.id })} · ${t(locale, 'hud.breakthroughBadge')}`
        : state.isBossStage
          ? `${t(locale, 'hud.level', { level: state.levelDef.id })} · ${t(locale, 'hud.bossStageBadge')}`
          : t(locale, 'hud.level', { level: state.levelDef.id });

    const stageClass = state.levelDef.isDaily
      ? 'is-daily'
      : state.isBreakthroughTrial
        ? 'is-breakthrough'
        : state.isBossStage
          ? 'is-boss'
          : '';

    const totalArrows = Math.max(1, countArrowTiles(state.levelDef.board));
    const remainingArrows = countArrowTiles(state.board);
    const bossHpPct = this.computeBossHpPct(state);
    const startBossHpPct = this.displayedBossHpPct;

    const bossGaugeHtml = state.isBossStage
      ? `
        <div
          class="boss-gauge-bar"
          role="progressbar"
          aria-label="${escapeHtml(t(locale, 'hud.bossLabel'))}"
          aria-valuenow="${bossHpPct}"
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <div class="boss-gauge-crest">${svgBossCrestIcon()}</div>
          <div class="boss-gauge-content">
            <div class="boss-gauge-head">
              <span class="boss-gauge-name">${escapeHtml(t(locale, 'hud.bossLabel'))}</span>
              <span class="boss-gauge-count">${remainingArrows}/${totalArrows}</span>
            </div>
            <div class="boss-hp-track">
              <div class="boss-hp-fill" style="width: ${startBossHpPct}%"></div>
            </div>
          </div>
        </div>
      `
      : '';

    const sparksHtml = Array.from({ length: state.maxHearts }, (_, i) =>
      renderSparkFlameSvg(i < state.hearts),
    ).join('');

    const praiseHtml = state.lastPraise
      ? `<div class="praise-pill tier-${state.lastPraise.tier}">${escapeHtml(t(locale, state.lastPraise.key))}</div>`
      : '';

    const comboPct = Math.max(0, Math.min(100, (state.comboRemainingMs / 3500) * 100));
    const comboVisible = state.combo > 0;

    const undoIsDeadlocked = state.status === 'deadlocked';
    const undoBadge = undoIsDeadlocked
      ? t(locale, 'hud.free')
      : state.freeUndosLeft > 0
        ? String(state.freeUndosLeft)
        : t(locale, 'hud.adTag');
    const undoBadgeClass = undoIsDeadlocked || state.freeUndosLeft > 0 ? '' : 'is-ad';

    const hintBadge = progress.hintsRemaining > 0 ? String(progress.hintsRemaining) : t(locale, 'hud.adTag');
    const hintBadgeClass = progress.hintsRemaining > 0 ? '' : 'is-ad';

    const deadlockBannerHtml =
      state.status === 'deadlocked'
        ? `
          <div class="deadlock-banner" role="alert">
            <h2 class="deadlock-title">${escapeHtml(t(locale, 'banner.deadlockTitle'))}</h2>
            <p class="deadlock-body">${escapeHtml(t(locale, 'banner.deadlockBody'))}</p>
            <div class="deadlock-actions">
              <button
                type="button"
                class="btn-reset modal-btn modal-btn-primary tactile"
                data-action="undo"
                ${state.undoStackDepth === 0 ? 'disabled' : ''}
              >
                ${escapeHtml(t(locale, 'hud.deadlockUndo'))}
              </button>
              <button type="button" class="btn-reset modal-btn modal-btn-secondary tactile" data-action="restart">
                ${escapeHtml(t(locale, 'hud.restart'))}
              </button>
            </div>
          </div>
        `
        : '';

    this.gameScreenEl.innerHTML = `
      <header class="game-top-hud">
        <div class="hud-row">
          <button
            type="button"
            class="btn-reset medallion-btn tactile"
            data-action="go-home"
            aria-label="${escapeHtml(t(locale, 'hud.ascensionPath'))}"
            title="${escapeHtml(t(locale, 'hud.ascensionPath'))}"
          >
            ${renderRealmMedallionSvg()}
          </button>

          <div class="qi-vessel-wrap">
            <div class="qi-vessel" role="progressbar" aria-valuenow="${qiPct}" aria-valuemin="0" aria-valuemax="100">
              <div class="qi-vessel-track">
                <div class="qi-vessel-fill" style="width: ${qiPct}%"></div>
              </div>
            </div>
            <div class="qi-meta-row">
              <span class="stage-badge ${stageClass}">${escapeHtml(stageLabel)}</span>
              ${
                state.isBossStage || state.isBreakthroughTrial
                  ? ''
                  : `<span aria-hidden="true">·</span><span>${escapeHtml(realmName)}</span>`
              }
            </div>
          </div>

          <div class="hud-right-group">
            <div class="sparks-tray" aria-label="${escapeHtml(t(locale, 'hud.hearts'))}">
              ${sparksHtml}
            </div>
            <button
              type="button"
              class="btn-reset gear-btn tactile"
              data-action="open-settings"
              aria-label="${escapeHtml(t(locale, 'hud.settings'))}"
            >
              ${renderSettingsSvg()}
            </button>
          </div>
        </div>

        <div class="praise-ribbon">${praiseHtml}</div>
        ${bossGaugeHtml}
      </header>

      <div class="game-middle-spacer">
        <div class="companion-hud-row">
          <div class="companion-bubble" aria-label="Tiểu Ngọc Long">
            ${renderDragonSvg(state.mascotMood, `dragon-svg mood-${state.mascotMood}`)}
          </div>
          <div class="combo-meter-pill ${comboVisible ? '' : 'is-hidden'}">
            <span class="combo-text">${escapeHtml(t(locale, 'hud.combo', { combo: state.combo }))}</span>
            <div class="combo-bar-track">
              <div class="combo-bar-fill" style="width: ${comboPct}%"></div>
            </div>
          </div>
        </div>
      </div>

      ${deadlockBannerHtml}

      <div class="phap-bao-dock">
        <div class="seal-item">
          <button
            type="button"
            class="btn-reset seal-btn tactile ${undoIsDeadlocked ? 'is-pulse' : ''}"
            data-action="undo"
            ${state.undoStackDepth === 0 || (state.status !== 'playing' && state.status !== 'deadlocked') ? 'disabled' : ''}
            aria-label="${escapeHtml(t(locale, 'hud.undo'))}"
          >
            ${renderUndoSvg()}
            <span class="seal-badge ${undoBadgeClass}">${escapeHtml(undoBadge)}</span>
          </button>
          <span class="seal-label">${escapeHtml(t(locale, 'hud.undo'))}</span>
        </div>

        <div class="seal-item">
          <button
            type="button"
            class="btn-reset seal-btn tactile ${state.hintPulseActive ? 'is-pulse' : ''}"
            data-action="hint"
            ${state.status !== 'playing' ? 'disabled' : ''}
            aria-label="${escapeHtml(t(locale, 'hud.hint'))}"
          >
            ${renderHintSvg()}
            <span class="seal-badge ${hintBadgeClass}">${escapeHtml(hintBadge)}</span>
          </button>
          <span class="seal-label">${escapeHtml(t(locale, 'hud.hint'))}</span>
        </div>

        <div class="seal-item">
          <button
            type="button"
            class="btn-reset seal-btn tactile"
            data-action="restart"
            ${state.status === 'won' ? 'disabled' : ''}
            aria-label="${escapeHtml(t(locale, 'hud.restart'))}"
          >
            ${renderRestartSvg()}
          </button>
          <span class="seal-label">${escapeHtml(t(locale, 'hud.restart'))}</span>
        </div>
      </div>
    `;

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
  }

  private renderModal(): void {
    if (this.activeModal === null) {
      this.modalBackdropEl.classList.add('is-hidden');
      this.modalBackdropEl.innerHTML = '';
      return;
    }

    const state = this.session.getState();
    const progress = this.session.getProgress();
    const locale = progress.locale;

    let cardHtml = '';

    if (this.activeModal === 'victory' || this.activeModal === 'breakthrough') {
      const result = state.lastReward;
      const isBt = this.activeModal === 'breakthrough';
      const realm = getRealmById(progress.realmId);
      const realmName = locale === 'vi' ? realm.nameVi : realm.nameEn;
      const theme = getThemeById(realm.themeId);
      const themeName = locale === 'vi' ? theme.nameVi : theme.nameEn;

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
        ? `<button type="button" class="btn-reset modal-btn modal-btn-gold tactile" data-action="double-qi">${escapeHtml(t(locale, 'victory.doubleQi'))}</button>`
        : `<button type="button" class="btn-reset modal-btn modal-btn-secondary" disabled>${escapeHtml(t(locale, 'victory.doubleQiClaimed'))}</button>`;

      const primaryCtaLabel = isBt
        ? t(locale, 'breakthrough.continue')
        : progress.pendingBreakthrough
          ? t(locale, 'victory.breakthroughReady')
          : t(locale, 'victory.nextLevel');

      const lbDelta = state.lastLeaderboardDelta;
      const rankChipHtml = lbDelta
        ? `<span class="reward-chip is-league">${svgLeaderboardIcon()} ${escapeHtml(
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
        <div class="modal-card ${isBt ? 'is-breakthrough' : ''}">
          <div class="modal-header">
            <h2 class="modal-title">${escapeHtml(title)}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="go-home" aria-label="${escapeHtml(t(locale, 'armory.close'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="modal-center-hero">
              ${renderDragonSvg('ecstatic', 'dragon-svg modal-dragon')}
              <p class="modal-subtitle">${escapeHtml(subtitle)}</p>
            </div>
            <div class="reward-strip">
              ${
                result
                  ? `<span class="reward-chip">${escapeHtml(t(locale, 'victory.qiGained', { qi: result.reward.qi }))}</span>
                     <span class="reward-chip is-gold">${renderSpiritStoneSvg()} ${escapeHtml(t(locale, 'victory.stonesGained', { stones: result.reward.spiritStones }))}</span>`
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
            <button type="button" class="btn-reset modal-btn modal-btn-primary tactile" data-action="next-level">
              ${escapeHtml(primaryCtaLabel)}
            </button>
            <button type="button" class="btn-reset modal-btn modal-btn-secondary tactile" data-action="go-home">
              ${escapeHtml(t(locale, 'victory.returnPath'))}
            </button>
          </div>
        </div>
      `;
    } else if (this.activeModal === 'defeat') {
      cardHtml = `
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="modal-title">${escapeHtml(t(locale, 'defeat.title'))}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="go-home" aria-label="${escapeHtml(t(locale, 'armory.close'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="modal-center-hero">
              ${renderDragonSvg('worried', 'dragon-svg modal-dragon')}
              <p class="modal-subtitle">${escapeHtml(t(locale, 'defeat.subtitle'))}</p>
            </div>
            <button type="button" class="btn-reset modal-btn modal-btn-gold tactile" data-action="revive-ad">
              ${renderSparkFlameSvg(true)}
              <span>${escapeHtml(t(locale, 'defeat.reviveAd'))}</span>
            </button>
            <button type="button" class="btn-reset modal-btn modal-btn-primary tactile" data-action="restart">
              ${escapeHtml(t(locale, 'defeat.retry'))}
            </button>
            <button type="button" class="btn-reset modal-btn modal-btn-secondary tactile" data-action="go-home">
              ${escapeHtml(t(locale, 'defeat.returnPath'))}
            </button>
          </div>
        </div>
      `;
    } else if (this.activeModal === 'armory') {
      let tabContentHtml = '';
      if (this.armoryTab === 'trails') {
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
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="modal-title">${escapeHtml(t(locale, 'armory.title'))}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="close-modal" aria-label="${escapeHtml(t(locale, 'armory.close'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="reward-strip">
              <span class="reward-chip">${renderSpiritStoneSvg()} ${progress.spiritStones} ${escapeHtml(t(locale, 'hud.spiritStones'))}</span>
            </div>
            <div class="armory-tabs" role="tablist">
              <button type="button" class="btn-reset armory-tab-btn ${this.armoryTab === 'achievements' ? 'is-active' : ''}" data-action="armory-tab" data-tab="achievements">
                ${escapeHtml(t(locale, 'armory.tabAchievements'))}
              </button>
              <button type="button" class="btn-reset armory-tab-btn ${this.armoryTab === 'themes' ? 'is-active' : ''}" data-action="armory-tab" data-tab="themes">
                ${escapeHtml(t(locale, 'armory.tabThemes'))}
              </button>
              <button type="button" class="btn-reset armory-tab-btn ${this.armoryTab === 'trails' ? 'is-active' : ''}" data-action="armory-tab" data-tab="trails">
                ${escapeHtml(t(locale, 'armory.tabTrails'))}
              </button>
            </div>
            <div class="armory-list">
              ${tabContentHtml}
            </div>
          </div>
        </div>
      `;
    } else if (this.activeModal === 'leaderboard') {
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
              ${svgLeaderboardIcon()}
              <span>${escapeHtml(t(locale, 'league.rewardTitle'))}</span>
            </div>
            <p class="league-reward-desc">${escapeHtml(bannerText)}</p>
            <button type="button" class="btn-reset modal-btn modal-btn-gold tactile" data-action="claim-weekly-reward">
              ${renderSpiritStoneSvg()}
              <span>${escapeHtml(t(locale, 'league.claimReward'))}</span>
            </button>
          </div>
        `;
      }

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
          const displayName = row.isPlayer ? t(locale, 'league.youTag') : row.name;
          const rowClasses = [
            'league-row',
            row.rank <= 3 ? 'is-top3' : '',
            row.isPlayer ? 'is-player' : '',
          ]
            .filter(Boolean)
            .join(' ');
          const formattedScore = row.score.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US');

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
            pts: snapshot.pointsToTop5.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US'),
          });

      const nativeBtnHtml = this.session.leaderboard.isAvailable()
        ? `<button type="button" class="btn-reset modal-btn modal-btn-secondary tactile" data-action="open-native-leaderboard">${escapeHtml(t(locale, 'league.nativeBtn'))}</button>`
        : '';

      cardHtml = `
        <div class="modal-card is-league">
          <div class="modal-header">
            <h2 class="modal-title">${escapeHtml(t(locale, 'league.title'))}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="close-modal" aria-label="${escapeHtml(t(locale, 'league.close'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="league-summary">
              <div class="league-summary-top">
                <div class="league-tier-title">
                  ${svgLeaderboardIcon()}
                  <span>${escapeHtml(tierName)} · ${escapeHtml(t(locale, 'league.weekTag', { week: weekNum }))}</span>
                </div>
                <span class="league-countdown-pill">${escapeHtml(countdownText)}</span>
              </div>
              <div class="league-summary-sub">
                <span class="league-rank-pill">${escapeHtml(t(locale, 'league.rankPill', { rank: snapshot.playerRank }))}</span>
                <span class="league-status-text ${snapshot.inPromotionZone ? 'is-promo' : ''}">${escapeHtml(rankStatusText)}</span>
              </div>
            </div>
            ${rewardCardHtml}
            <div class="league-list">
              ${rowsHtml}
            </div>
            ${nativeBtnHtml}
          </div>
        </div>
      `;
    } else if (this.activeModal === 'streak') {
      const canBuy = progress.spiritStones >= STREAK_FREEZE_COST;
      cardHtml = `
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="modal-title">${escapeHtml(t(locale, 'streak.title'))}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="close-modal" aria-label="${escapeHtml(t(locale, 'armory.close'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="modal-center-hero">
              <div class="reward-strip">
                <span class="reward-chip is-gold">${renderStreakFlameSvg()} ${escapeHtml(t(locale, 'hud.streakDays', { days: progress.dailyStreak }))}</span>
                <span class="reward-chip">${renderFreezeShieldSvg()} ${escapeHtml(t(locale, 'streak.freezeCount', { count: progress.streakFreezes }))}</span>
              </div>
              <p class="modal-subtitle">${escapeHtml(t(locale, 'streak.freezeDesc'))}</p>
            </div>
            <button
              type="button"
              class="btn-reset modal-btn modal-btn-primary tactile"
              data-action="buy-freeze-stones"
              ${!canBuy ? 'disabled' : ''}
            >
              ${renderSpiritStoneSvg()}
              <span>${escapeHtml(t(locale, 'streak.buyFreeze', { cost: STREAK_FREEZE_COST }))}</span>
            </button>
            <button type="button" class="btn-reset modal-btn modal-btn-gold tactile" data-action="watch-freeze-ad">
              ${renderFreezeShieldSvg()}
              <span>${escapeHtml(t(locale, 'streak.watchFreezeAd'))}</span>
            </button>
          </div>
        </div>
      `;
    } else if (this.activeModal === 'settings') {
      cardHtml = `
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="modal-title">${escapeHtml(t(locale, 'settings.title'))}</h2>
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
              <span class="settings-label">${escapeHtml(t(locale, 'settings.haptics'))}</span>
              <button type="button" class="btn-reset settings-toggle-btn tactile ${progress.hapticsEnabled ? 'is-on' : ''}" data-action="toggle-haptics">
                ${escapeHtml(t(locale, progress.hapticsEnabled ? 'settings.on' : 'settings.off'))}
              </button>
            </div>
            <div class="settings-row">
              <span class="settings-label">${escapeHtml(t(locale, 'settings.language'))}</span>
              <button type="button" class="btn-reset settings-toggle-btn is-on tactile" data-action="toggle-locale">
                ${escapeHtml(t(locale, locale === 'vi' ? 'settings.localeVi' : 'settings.localeEn'))}
              </button>
            </div>
            <button type="button" class="btn-reset modal-btn modal-btn-secondary tactile" data-action="close-modal">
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
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="modal-title">${escapeHtml(t(locale, 'ad.mockTitle'))}</h2>
            <button type="button" class="btn-reset modal-close-btn tactile" data-action="cancel-mock-ad" aria-label="${escapeHtml(t(locale, 'ad.mockCancel'))}">
              ${renderCloseSvg()}
            </button>
          </div>
          <div class="modal-body">
            <div class="modal-center-hero">
              ${renderDragonSvg(this.mockAdState.ready ? 'ecstatic' : 'idle', 'dragon-svg modal-dragon')}
              <p class="modal-subtitle">${escapeHtml(rewardLine)}</p>
              <p class="modal-subtitle">
                ${escapeHtml(
                  this.mockAdState.ready
                    ? t(locale, 'ad.mockReady')
                    : t(locale, 'ad.mockBody', { seconds: secs }),
                )}
              </p>
            </div>
            <div class="ad-progress-track">
              <div class="ad-progress-fill" style="width: ${pct}%"></div>
            </div>
            <button
              type="button"
              class="btn-reset modal-btn modal-btn-gold tactile"
              data-action="claim-mock-ad"
              ${!this.mockAdState.ready ? 'disabled' : ''}
            >
              ${escapeHtml(t(locale, 'ad.mockClaim'))}
            </button>
            <button type="button" class="btn-reset modal-btn modal-btn-secondary tactile" data-action="cancel-mock-ad">
              ${escapeHtml(t(locale, 'ad.mockCancel'))}
            </button>
          </div>
        </div>
      `;
    }

    this.modalBackdropEl.classList.remove('is-hidden');
    this.modalBackdropEl.innerHTML = cardHtml;
  }
}
