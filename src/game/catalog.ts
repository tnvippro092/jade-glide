import type {
  AchievementId,
  DragonEvolutionStage,
  RealmId,
  RelicId,
  RelicLevels,
  ThemeId,
  TileColor,
  TrailId,
} from './types';

/** Definition of one major Xianxia cultivation realm. */
export interface RealmDef {
  id: RealmId;
  nameVi: string;
  nameEn: string;
  themeId: ThemeId;
  qiPerSubTier: number;
  accentHex: string;
  accentColor: number;
}

/** Definition of an unlockable realm visual theme (UI CSS + Three.js hex colors). */
export interface ThemeDef {
  id: ThemeId;
  nameVi: string;
  nameEn: string;
  skyTopCss: string;
  skyBottomCss: string;
  fogHex: number;
  altarStoneHex: number;
  trimGoldHex: number;
  accentCss: string;
  tileColors: Record<TileColor, number>;
}

/** Definition of an unlockable Spirit Arrow flight trail cosmetic. */
export interface TrailDef {
  id: TrailId;
  nameVi: string;
  nameEn: string;
  cost: number;
  primaryHex: number;
  secondaryHex: number;
  cssPreview: string;
}

/** Definition of one of the 12 unlockable player achievements. */
export interface AchievementDef {
  id: AchievementId;
  nameVi: string;
  nameEn: string;
  descVi: string;
  descEn: string;
  target: number;
  spiritStoneReward: number;
}

/** Spirit Stone price for one Phù Hộ Mệnh (Streak Freeze). */
export const STREAK_FREEZE_COST = 120;

/** Twelve major Xianxia cultivation realms from Luyện Khí (0) to Chí Tôn Tiên Đế (11). */
export const REALMS: readonly RealmDef[] = [
  {
    id: 0,
    nameVi: 'Luyện Khí',
    nameEn: 'Qi Gathering',
    themeId: 'jade',
    qiPerSubTier: 140,
    accentHex: '#4B947C',
    accentColor: 0x4b947c,
  },
  {
    id: 1,
    nameVi: 'Trúc Cơ',
    nameEn: 'Foundation',
    themeId: 'azure',
    qiPerSubTier: 210,
    accentHex: '#5C93B8',
    accentColor: 0x5c93b8,
  },
  {
    id: 2,
    nameVi: 'Kim Đan',
    nameEn: 'Golden Core',
    themeId: 'gold',
    qiPerSubTier: 300,
    accentHex: '#C59B52',
    accentColor: 0xc59b52,
  },
  {
    id: 3,
    nameVi: 'Nguyên Anh',
    nameEn: 'Nascent Soul',
    themeId: 'violet',
    qiPerSubTier: 420,
    accentHex: '#8E6D98',
    accentColor: 0x8e6d98,
  },
  {
    id: 4,
    nameVi: 'Hóa Thần',
    nameEn: 'Spirit Severing',
    themeId: 'crimson',
    qiPerSubTier: 560,
    accentHex: '#B85D5B',
    accentColor: 0xb85d5b,
  },
  {
    id: 5,
    nameVi: 'Luyện Hư',
    nameEn: 'Void Refining',
    themeId: 'indigo',
    qiPerSubTier: 720,
    accentHex: '#5B6496',
    accentColor: 0x5b6496,
  },
  {
    id: 6,
    nameVi: 'Hợp Thể',
    nameEn: 'Body Integration',
    themeId: 'celestial',
    qiPerSubTier: 920,
    accentHex: '#5E8E85',
    accentColor: 0x5e8e85,
  },
  {
    id: 7,
    nameVi: 'Đại Thừa',
    nameEn: 'Mahayana',
    themeId: 'prismatic',
    qiPerSubTier: 1150,
    accentHex: '#C89948',
    accentColor: 0xc89948,
  },
  {
    id: 8,
    nameVi: 'Độ Kiếp',
    nameEn: 'Tribulation',
    themeId: 'crimson',
    qiPerSubTier: 1450,
    accentHex: '#C6553E',
    accentColor: 0xc6553e,
  },
  {
    id: 9,
    nameVi: 'Địa Tiên',
    nameEn: 'Earth Immortal',
    themeId: 'jade',
    qiPerSubTier: 1800,
    accentHex: '#2E7D63',
    accentColor: 0x2e7d63,
  },
  {
    id: 10,
    nameVi: 'Kim Tiên',
    nameEn: 'Golden Immortal',
    themeId: 'gold',
    qiPerSubTier: 2250,
    accentHex: '#D8A23C',
    accentColor: 0xd8a23c,
  },
  {
    id: 11,
    nameVi: 'Chí Tôn Tiên Đế',
    nameEn: 'Immortal Sovereign',
    themeId: 'prismatic',
    qiPerSubTier: 2800,
    accentHex: '#D4942A',
    accentColor: 0xd4942a,
  },
] as const;

/** Passive Spirit Relic (Pháp Bảo Bị Động) definition. */
export interface RelicDef {
  id: RelicId;
  maxLevel: number;
  upgradeCosts: readonly number[];
}

/** Max level for each Spirit Relic. */
export const MAX_RELIC_LEVEL = 5;

/** Three upgradable Passive Spirit Relics granting live gameplay bonuses. */
export const RELICS: readonly RelicDef[] = [
  { id: 'gourd', maxLevel: MAX_RELIC_LEVEL, upgradeCosts: [60, 120, 200, 320, 480] },
  { id: 'compass', maxLevel: MAX_RELIC_LEVEL, upgradeCosts: [60, 120, 200, 320, 480] },
  { id: 'bell', maxLevel: MAX_RELIC_LEVEL, upgradeCosts: [80, 150, 240, 360, 520] },
] as const;

/** Aggregated active passive bonuses derived from a player's Spirit Relic levels. */
export interface RelicBonuses {
  feverChargeMult: number;
  qiBonusMult: number;
  comboWindowBonusMs: number;
  extraFreeUndos: number;
  bossShieldCharges: number;
  countdownGraceMoves: number;
}

/** Resolve live passive bonuses from the player's Spirit Relic levels (Lv 0..5). */
export function getRelicBonuses(relics?: Partial<RelicLevels>): RelicBonuses {
  const gourd = Math.max(0, Math.min(MAX_RELIC_LEVEL, Math.floor(relics?.gourd ?? 0)));
  const compass = Math.max(0, Math.min(MAX_RELIC_LEVEL, Math.floor(relics?.compass ?? 0)));
  const bell = Math.max(0, Math.min(MAX_RELIC_LEVEL, Math.floor(relics?.bell ?? 0)));

  const feverTable = [1, 1.12, 1.2, 1.28, 1.34, 1.4];
  const qiTable = [1, 1.08, 1.14, 1.2, 1.25, 1.3];
  const comboMsTable = [0, 500, 900, 1300, 1700, 2000];

  return {
    feverChargeMult: feverTable[gourd],
    qiBonusMult: qiTable[gourd],
    comboWindowBonusMs: comboMsTable[compass],
    extraFreeUndos: compass >= 3 ? 1 : 0,
    bossShieldCharges: bell === 0 ? 0 : bell >= 4 ? 2 : 1,
    countdownGraceMoves: bell >= 4 ? 1 : 0,
  };
}

/** Determine Tiểu Ngọc Long's visual evolution stage from current RealmId (0..11). */
export function getDragonEvolutionStage(realmId: RealmId): DragonEvolutionStage {
  if (realmId >= 8) return 3;
  if (realmId >= 4) return 2;
  return 1;
}

/** Look up a Spirit Relic definition by ID. */
export function getRelicById(id: RelicId): RelicDef {
  return RELICS.find((r) => r.id === id) ?? RELICS[0];
}

/** Eight realm visual themes crafted in sunlit Celadon Porcelain & mineral glaze palettes. */
export const THEMES: readonly ThemeDef[] = [
  {
    id: 'jade',
    nameVi: 'Sương Ngọc Thanh Từ',
    nameEn: 'Celadon Sanctuary',
    skyTopCss: '#EDF2EF',
    skyBottomCss: '#D9E6E0',
    fogHex: 0xdfe9e4,
    altarStoneHex: 0xd3ded7,
    trimGoldHex: 0xc59b52,
    accentCss: '#4B947C',
    tileColors: {
      jade: 0x4b947c,
      gold: 0xd4a14e,
      azure: 0x5c93b8,
      violet: 0x8e6d98,
    },
  },
  {
    id: 'azure',
    nameVi: 'Thiên Thanh Vân Hải',
    nameEn: 'Azure Cloud Sea',
    skyTopCss: '#EBF2F7',
    skyBottomCss: '#D2E2EE',
    fogHex: 0xd8e6f0,
    altarStoneHex: 0xcfdbe4,
    trimGoldHex: 0xc59b52,
    accentCss: '#5C93B8',
    tileColors: {
      jade: 0x4b8f84,
      gold: 0xd4a14e,
      azure: 0x4e85ab,
      violet: 0x7e6d9a,
    },
  },
  {
    id: 'gold',
    nameVi: 'Kim Đan Triều Dương',
    nameEn: 'Golden Core Dawn',
    skyTopCss: '#F6F1E6',
    skyBottomCss: '#EAE0CC',
    fogHex: 0xefe7d6,
    altarStoneHex: 0xe0d6c2,
    trimGoldHex: 0xb98a3e,
    accentCss: '#C59B52',
    tileColors: {
      jade: 0x518c74,
      gold: 0xc99642,
      azure: 0x5b89a8,
      violet: 0x8a6a8d,
    },
  },
  {
    id: 'violet',
    nameVi: 'Tử Hà Linh Sơn',
    nameEn: 'Amethyst Spirit Peak',
    skyTopCss: '#F1EDF4',
    skyBottomCss: '#DFD6E8',
    fogHex: 0xe6dfed,
    altarStoneHex: 0xd8d0e0,
    trimGoldHex: 0xc59b52,
    accentCss: '#8E6D98',
    tileColors: {
      jade: 0x4c8d7b,
      gold: 0xcfa050,
      azure: 0x5f8ab0,
      violet: 0x836190,
    },
  },
  {
    id: 'crimson',
    nameVi: 'Chu Sa Đan Đỉnh',
    nameEn: 'Cinnabar Furnace',
    skyTopCss: '#F6ECEA',
    skyBottomCss: '#EAD6D1',
    fogHex: 0xeee0dc,
    altarStoneHex: 0xded0cc,
    trimGoldHex: 0xc59b52,
    accentCss: '#B85D5B',
    tileColors: {
      jade: 0x4e8a77,
      gold: 0xd19b4a,
      azure: 0x5a85a4,
      violet: 0x995d6a,
    },
  },
  {
    id: 'indigo',
    nameVi: 'Huyền Lam Tinh Túc',
    nameEn: 'Indigo Astral Pavilion',
    skyTopCss: '#EAEDF4',
    skyBottomCss: '#D3DAE8',
    fogHex: 0xdce1ed,
    altarStoneHex: 0xcdd4e2,
    trimGoldHex: 0xc59b52,
    accentCss: '#5B6496',
    tileColors: {
      jade: 0x488978,
      gold: 0xd09e4e,
      azure: 0x527fa6,
      violet: 0x6f689c,
    },
  },
  {
    id: 'celestial',
    nameVi: 'Bạch Ngọc Dao Đài',
    nameEn: 'White Jade Terrace',
    skyTopCss: '#F4F6F4',
    skyBottomCss: '#E2E9E5',
    fogHex: 0xe9efec,
    altarStoneHex: 0xe4e9e6,
    trimGoldHex: 0xc59b52,
    accentCss: '#7A9892',
    tileColors: {
      jade: 0x569682,
      gold: 0xd6a756,
      azure: 0x6799ba,
      violet: 0x94769c,
    },
  },
  {
    id: 'prismatic',
    nameVi: 'Cửu Sắc Tiên Giới',
    nameEn: 'Immortal Sanctuary',
    skyTopCss: '#F5F2EA',
    skyBottomCss: '#DCE8E2',
    fogHex: 0xe8eee9,
    altarStoneHex: 0xe1e5df,
    trimGoldHex: 0xcfa34f,
    accentCss: '#D4A14E',
    tileColors: {
      jade: 0x4b947c,
      gold: 0xd4a14e,
      azure: 0x5c93b8,
      violet: 0x8e6d98,
    },
  },
] as const;

/** Six Spirit Arrow flight trail cosmetics purchasable in the Armory. */
export const TRAILS: readonly TrailDef[] = [
  {
    id: 'azure_dragon',
    nameVi: 'Thanh Long',
    nameEn: 'Azure Dragon',
    cost: 0,
    primaryHex: 0x4b947c,
    secondaryHex: 0xa7d7c5,
    cssPreview: 'linear-gradient(90deg, #4B947C, #A7D7C5)',
  },
  {
    id: 'golden_thunder',
    nameVi: 'Kim Lôi',
    nameEn: 'Golden Thunder',
    cost: 150,
    primaryHex: 0xd4a14e,
    secondaryHex: 0xf4e3b2,
    cssPreview: 'linear-gradient(90deg, #C59B52, #F4E3B2)',
  },
  {
    id: 'crimson_lotus',
    nameVi: 'Hồng Liên',
    nameEn: 'Crimson Lotus',
    cost: 250,
    primaryHex: 0xb85d5b,
    secondaryHex: 0xebc2bd,
    cssPreview: 'linear-gradient(90deg, #B85D5B, #EBC2BD)',
  },
  {
    id: 'starlight',
    nameVi: 'Tinh Quang',
    nameEn: 'Starlight',
    cost: 400,
    primaryHex: 0x5c93b8,
    secondaryHex: 0xdceaf5,
    cssPreview: 'linear-gradient(90deg, #5C93B8, #DCEAF5)',
  },
  {
    id: 'frost_crystal',
    nameVi: 'Băng Phách',
    nameEn: 'Frost Crystal',
    cost: 600,
    primaryHex: 0x7cb5d2,
    secondaryHex: 0xeef7fb,
    cssPreview: 'linear-gradient(90deg, #7CB5D2, #EEF7FB)',
  },
  {
    id: 'prismatic_aura',
    nameVi: 'Cửu Sắc',
    nameEn: 'Prismatic Aura',
    cost: 1000,
    primaryHex: 0xc59b52,
    secondaryHex: 0x8e6d98,
    cssPreview: 'linear-gradient(90deg, #4B947C, #D4A14E, #5C93B8, #8E6D98)',
  },
] as const;

/** Twelve unlockable player achievements with Spirit Stone rewards. */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'perfect_5_streak',
    nameVi: 'Bách Phát Bách Trúng',
    nameEn: 'Unbroken Precision',
    descVi: 'Đạt 5 màn Toàn Mỹ (3/3 Đan Hỏa) liên tiếp.',
    descEn: 'Achieve 5 consecutive Perfect Clears (3/3 hearts).',
    target: 5,
    spiritStoneReward: 100,
  },
  {
    id: 'combo_10',
    nameVi: 'Liên Kích Vô Song',
    nameEn: 'Peerless Flow',
    descVi: 'Đạt chuỗi Combo x10 trong một màn chơi.',
    descEn: 'Reach a x10 Combo streak in a single level.',
    target: 10,
    spiritStoneReward: 80,
  },
  {
    id: 'speed_12s',
    nameVi: 'Tốc Chiến Lưu Quang',
    nameEn: 'Swift As Light',
    descVi: 'Hoàn thành một màn chơi trong vòng 12 giây.',
    descEn: 'Clear any level within 12 seconds.',
    target: 12,
    spiritStoneReward: 80,
  },
  {
    id: 'daily_3',
    nameVi: 'Nhập Môn Kiên Trì',
    nameEn: 'Steady Disciple',
    descVi: 'Duy trì Chuỗi Tu Luyện 3 ngày liên tiếp.',
    descEn: 'Maintain a 3-day Daily Challenge streak.',
    target: 3,
    spiritStoneReward: 90,
  },
  {
    id: 'daily_7',
    nameVi: 'Thất Nhật Thanh Tu',
    nameEn: 'Seven-Day Vigil',
    descVi: 'Duy trì Chuỗi Tu Luyện 7 ngày liên tiếp.',
    descEn: 'Maintain a 7-day Daily Challenge streak.',
    target: 7,
    spiritStoneReward: 150,
  },
  {
    id: 'daily_14',
    nameVi: 'Đạo Tâm Kiên Định',
    nameEn: 'Unwavering Dao',
    descVi: 'Duy trì Chuỗi Tu Luyện 14 ngày liên tiếp.',
    descEn: 'Maintain a 14-day Daily Challenge streak.',
    target: 14,
    spiritStoneReward: 300,
  },
  {
    id: 'frost_master',
    nameVi: 'Phá Băng Sư',
    nameEn: 'Frost Breaker',
    descVi: 'Giải băng tổng cộng 25 phiến Huyền Băng.',
    descEn: 'Thaw 25 frozen tiles in total.',
    target: 25,
    spiritStoneReward: 90,
  },
  {
    id: 'spinner_master',
    nameVi: 'Định Trận Sư',
    nameEn: 'Compass Master',
    descVi: 'Thu phục tổng cộng 25 phiến La Bàn Xoay.',
    descEn: 'Clear 25 spinner tiles in total.',
    target: 25,
    spiritStoneReward: 90,
  },
  {
    id: 'seal_breaker',
    nameVi: 'Phá Ấn Sư',
    nameEn: 'Seal Shatterer',
    descVi: 'Phá vỡ tổng cộng 15 Bia Phong Ấn.',
    descEn: 'Shatter 15 stone seals in total.',
    target: 15,
    spiritStoneReward: 100,
  },
  {
    id: 'realm_foundation',
    nameVi: 'Trúc Cơ Đắc Đạo',
    nameEn: 'Foundation Built',
    descVi: 'Đột phá lên cảnh giới Trúc Cơ.',
    descEn: 'Ascend to the Foundation realm.',
    target: 1,
    spiritStoneReward: 120,
  },
  {
    id: 'realm_golden_core',
    nameVi: 'Kim Đan Đại Thành',
    nameEn: 'Golden Core Formed',
    descVi: 'Đột phá lên cảnh giới Kim Đan.',
    descEn: 'Ascend to the Golden Core realm.',
    target: 2,
    spiritStoneReward: 200,
  },
  {
    id: 'realm_ascension',
    nameVi: 'Phi Thăng Thành Tiên',
    nameEn: 'Immortal Ascension',
    descVi: 'Đột phá lên cảnh giới tối cao Chí Tôn Tiên Đế.',
    descEn: 'Reach the pinnacle Immortal Sovereign realm.',
    target: 11,
    spiritStoneReward: 500,
  },
] as const;

/** Look up a realm definition by its ID (clamped safely to 0..11). */
export function getRealmById(id: RealmId): RealmDef {
  return REALMS[id] ?? REALMS[REALMS.length - 1];
}

/** Look up a theme definition by its ID. */
export function getThemeById(id: ThemeId): ThemeDef {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}

/** Look up a trail definition by its ID. */
export function getTrailById(id: TrailId): TrailDef | undefined {
  return TRAILS.find((trail) => trail.id === id);
}
