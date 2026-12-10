/** Cardinal movement / exit directions for board tiles. */
export type Direction = 'up' | 'down' | 'left' | 'right';

/** Clockwise ordered directions starting from 'up'. */
export const DIRECTIONS: readonly Direction[] = ['up', 'right', 'down', 'left'] as const;

/** Rotate a direction 90 degrees clockwise. */
export function rotateDirectionCW(dir: Direction): Direction {
  const index = DIRECTIONS.indexOf(dir);
  return DIRECTIONS[(index + 1) % DIRECTIONS.length];
}

/** Visual material color family for tiles, keys, and seals. */
export type TileColor = 'jade' | 'azure' | 'gold' | 'violet';

/** Tile archetype: directional arrow tile or immovable stone seal blocker. */
export type TileKind = 'arrow' | 'seal';

/** Immutable snapshot representation of a single tile on the puzzle board. */
export interface TileState {
  id: number;
  row: number;
  col: number;
  dir: Direction | null;
  color: TileColor;
  kind: TileKind;
  /** Remaining frost layers (0 = thawed, 1-2 = frozen). */
  frozen: number;
  /** Whether this tile rotates 90 degrees CW after each valid tile clear. */
  spinner: boolean;
  /** If set, exiting this tile shatters all seals matching this color. */
  keyColor?: TileColor | null;
  /** If kind === 'seal', the seal color matched by a key tile. */
  sealColor?: TileColor | null;
  /** Whether clearing this tile discharges Chain Lightning to double-thaw orthogonal neighbors. */
  lightning?: boolean;
  /** Song Liên Tiễn: partner tile ID that launches simultaneously iff both paths are clear. */
  linkedId?: number | null;
  /** Tâm Ma Đếm Ngược: moves remaining before exploding (-1 Heart) and resetting to 4. */
  countdown?: number | null;
  /** Huyền Thiết Giáp: 0 = unarmored, 1-2 = armor layers cracked only by orthogonal adjacent clears / Hammer / Lightning. */
  armor?: number;
  /** Thiên Kiếp Lôi Phù: temporary Boss counter-attack seal cleared by adjacent clear, Fever, or Hammer. */
  bossLocked?: boolean;
}

/** Linked twin portal pair occupying two distinct empty board cells. */
export interface PortalPair {
  id: number;
  a: { row: number; col: number };
  b: { row: number; col: number };
  color: TileColor;
}

/** Diagonal Jade Prism mirror orientation on an empty board cell. */
export type MirrorKind = '/' | '\\';

/** Jade Mirror Prism cell that reflects flying arrow exit rays by 90 degrees. */
export interface MirrorCell {
  id: number;
  row: number;
  col: number;
  kind: MirrorKind;
}

/** Complete grid state for an active or generated board. */
export interface BoardState {
  rows: number;
  cols: number;
  tiles: TileState[];
  /** Optional twin portals placed on empty cells that warp exit rays. */
  portals?: PortalPair[];
  /** Optional diagonal Jade Mirror Prisms placed on empty cells that reflect exit rays 90 deg. */
  mirrors?: MirrorCell[];
}

/** Deep-clone a BoardState so rule evaluations remain pure and immutable. */
export function cloneBoard(board: BoardState): BoardState {
  const cloned: BoardState = {
    rows: board.rows,
    cols: board.cols,
    tiles: board.tiles.map((tile) => ({ ...tile })),
  };
  if (board.portals) {
    cloned.portals = board.portals.map((portal) => ({
      ...portal,
      a: { ...portal.a },
      b: { ...portal.b },
    }));
  }
  if (board.mirrors) {
    cloned.mirrors = board.mirrors.map((mirror) => ({ ...mirror }));
  }
  return cloned;
}

/** Generated or handcrafted puzzle level definition. */
export interface LevelDefinition {
  id: number;
  seed: number;
  board: BoardState;
  tutorialHintTileId?: number;
  isDaily?: boolean;
  dailyDate?: string;
  isBreakthroughTrial?: boolean;
  isBossStage?: boolean;
}

/** Twelve major Xianxia cultivation realms (0 = Luyện Khí .. 11 = Chí Tôn Tiên Đế). */
export type RealmId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

/** Highest canonical realm ID (Chí Tôn Tiên Đế). */
export const MAX_REALM_ID: RealmId = 11;

/** Four cultivation sub-tiers per realm (0 = Sơ Kỳ, 1 = Trung Kỳ, 2 = Hậu Kỳ, 3 = Viên Mãn). */
export type SubTier = 0 | 1 | 2 | 3;

/** Highest sub-tier before triggering a realm Breakthrough Trial. */
export const MAX_SUB_TIER: SubTier = 3;

/** Three visual evolution stages of Tiểu Ngọc Long across the 12 Realms. */
export type DragonEvolutionStage = 1 | 2 | 3;

/** Three passive Spirit Relics (Pháp Bảo Bị Động) upgradable from Lv 0 to Lv 5. */
export type RelicId = 'gourd' | 'compass' | 'bell';

/** Upgrade level map (0 = not yet forged, 1..5 = active passive level) for Spirit Relics. */
export type RelicLevels = Record<RelicId, number>;

/** Eight unlockable realm visual themes. */
export type ThemeId =
  | 'jade'
  | 'azure'
  | 'gold'
  | 'violet'
  | 'crimson'
  | 'indigo'
  | 'celestial'
  | 'prismatic';

/** Six unlockable Spirit Arrow flight trail cosmetics. */
export type TrailId =
  | 'azure_dragon'
  | 'golden_thunder'
  | 'crimson_lotus'
  | 'starlight'
  | 'frost_crystal'
  | 'prismatic_aura';

/** Twelve unlockable player achievements. */
export type AchievementId =
  | 'perfect_5_streak'
  | 'combo_10'
  | 'speed_12s'
  | 'daily_3'
  | 'daily_7'
  | 'daily_14'
  | 'frost_master'
  | 'spinner_master'
  | 'seal_breaker'
  | 'realm_foundation'
  | 'realm_golden_core'
  | 'realm_ascension';

/** Supported UI locales (12 global CH Play markets). */
export const SUPPORTED_LOCALES = [
  'vi',
  'en',
  'es',
  'pt',
  'ja',
  'ko',
  'zh-Hans',
  'zh-Hant',
  'fr',
  'de',
  'th',
  'id',
] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

/** Emotional animation states for the Tiểu Ngọc Long companion mascot. */
export type MascotMood =
  | 'idle'
  | 'curious'
  | 'happy'
  | 'ecstatic'
  | 'fever'
  | 'ascend'
  | 'worried';

/** Escalating Spirit Guardian Boss archetype based on realm/stage tier. */
export type BossArchetype = 'tiger' | 'phoenix' | 'dragon';

/** Lifetime gameplay statistics tracked across runs. */
export interface PlayerStats {
  levelsCompleted: number;
  perfectClearsTotal: number;
  perfectStreak: number;
  bestPerfectStreak: number;
  maxComboEver: number;
  fastestClearSec: number | null;
  frozenThawedTotal: number;
  spinnersClearedTotal: number;
  sealsShatteredTotal: number;
  dailyCompletedTotal: number;
}

/** Weekly sect league tier (0 = Outer Sect .. 4 = Immortal Palace). */
export type LeagueTierId = 0 | 1 | 2 | 3 | 4;

/** Persistent weekly league ranking and pending promotion reward state. */
export interface WeeklyLeagueProgress {
  weekId: string;
  tierId: LeagueTierId;
  weeklyScore: number;
  bestRankThisWeek: number;
  pendingPromotionReward: {
    fromTier: LeagueTierId;
    toTier: LeagueTierId;
    rank: number;
    spiritStones: number;
    hints: number;
  } | null;
}

/** Persistent player save payload stored locally. */
export interface PlayerProgress {
  schemaVersion: number;
  highestLevel: number;
  qi: number;
  realmId: RealmId;
  subTier: SubTier;
  ascensionTier: number;
  pendingBreakthrough: boolean;
  spiritStones: number;
  hintsRemaining: number;
  hammersRemaining: number;
  shufflesRemaining: number;
  streakFreezes: number;
  starsTotal: number;
  starChestProgress: number;
  starChestsClaimed: number;
  levelStars: Record<number, number>;
  lastSpinDate: string | null;
  spinsUsedToday: number;
  claimedChestLevels: number[];
  dailyStreak: number;
  lastDailyDate: string | null;
  completedDailyDates: string[];
  unlockedThemes: ThemeId[];
  equippedTheme: ThemeId;
  unlockedTrails: TrailId[];
  equippedTrail: TrailId;
  unlockedAchievements: AchievementId[];
  relics: RelicLevels;
  /** Optional custom cultivator display name shown on the Weekly League leaderboard (editable once). */
  playerName: string | null;
  /** Whether the player has already used their one-time leaderboard rename. */
  hasChangedName: boolean;
  locale: Locale;
  soundEnabled: boolean;
  musicEnabled: boolean;
  hapticsEnabled: boolean;
  stats: PlayerStats;
  weeklyLeague?: WeeklyLeagueProgress;
}
