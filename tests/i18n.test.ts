import { describe, it, expect } from 'vitest';
import { SUPPORTED_LOCALES, type Locale } from '../src/game/types';
import {
  LOCALE_OPTIONS,
  STRINGS,
  detectLocale,
  isSupportedLocale,
  t,
} from '../src/core/i18n/i18n';

const REQUIRED_NEW_KEYS = [
  'hud.fever',
  'hud.feverActive',
  'hud.hammer',
  'hud.hammerPrompt',
  'hud.cancelHammer',
  'hud.shuffle',
  'path.starChest',
  'path.starChestProgress',
  'path.starChestReady',
  'path.alchemySpin',
  'starChest.title',
  'starChest.subtitle',
  'starChest.claim',
  'starChest.notReady',
  'starChest.rewardToast',
  'alchemy.title',
  'alchemy.subtitle',
  'alchemy.freeSpin',
  'alchemy.adSpin',
  'alchemy.doneToday',
  'alchemy.wonToast',
  'alchemy.rewardStones',
  'alchemy.rewardHint',
  'alchemy.rewardHammer',
  'alchemy.rewardShuffle',
  'alchemy.rewardFreeze',
  'boss.tiger',
  'boss.phoenix',
  'boss.dragon',
  'victory.starsEarned',
  'ad.mockPlacementHammer',
  'ad.mockPlacementShuffle',
  'ad.mockPlacementAlchemySpin',
  'mechanic.mirror',
  'mechanic.doubleFrost',
] as const;

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{(\w+)\}/g) ?? [];
  return [...matches].sort();
}

describe('i18n 12-locale catalog', () => {
  it('exposes LOCALE_OPTIONS covering all 12 SUPPORTED_LOCALES with unique codes', () => {
    expect(LOCALE_OPTIONS).toHaveLength(12);
    expect(LOCALE_OPTIONS.map((opt) => opt.id)).toEqual([...SUPPORTED_LOCALES]);

    const shortCodes = new Set<string>();
    for (const option of LOCALE_OPTIONS) {
      expect(option.nativeName.trim().length).toBeGreaterThan(0);
      expect(option.shortCode.trim().length).toBeGreaterThan(0);
      expect(/\p{Extended_Pictographic}/u.test(option.nativeName)).toBe(false);
      expect(/\p{Extended_Pictographic}/u.test(option.shortCode)).toBe(false);
      shortCodes.add(option.shortCode);
    }
    expect(shortCodes.size).toBe(SUPPORTED_LOCALES.length);
  });

  it('validates locales via isSupportedLocale type guard', () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(isSupportedLocale(locale)).toBe(true);
    }
    expect(isSupportedLocale('zh')).toBe(false);
    expect(isSupportedLocale('ru')).toBe(false);
    expect(isSupportedLocale('')).toBe(false);
    expect(isSupportedLocale(null)).toBe(false);
    expect(isSupportedLocale(undefined)).toBe(false);
    expect(isSupportedLocale(42)).toBe(false);
  });

  it('maintains 100% key parity across all 12 locales with non-empty values', () => {
    const enKeys = Object.keys(STRINGS.en).sort();
    const viKeys = Object.keys(STRINGS.vi).sort();

    expect(viKeys).toEqual(enKeys);

    for (const key of REQUIRED_NEW_KEYS) {
      expect(enKeys).toContain(key);
    }

    for (const locale of SUPPORTED_LOCALES) {
      const dict = STRINGS[locale];
      expect(dict, `Missing dictionary for locale ${locale}`).toBeDefined();
      const keys = Object.keys(dict).sort();
      expect(keys, `Key mismatch for locale ${locale}`).toEqual(enKeys);

      for (const key of enKeys) {
        expect(
          dict[key]?.trim().length,
          `Empty translation for ${locale}.${key}`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it('preserves every {placeholder} from English across all 12 locales', () => {
    const enDict = STRINGS.en;
    for (const key of Object.keys(enDict)) {
      const expectedPlaceholders = extractPlaceholders(enDict[key]);
      for (const locale of SUPPORTED_LOCALES) {
        const actualPlaceholders = extractPlaceholders(STRINGS[locale][key]);
        expect(
          actualPlaceholders,
          `Placeholder mismatch in ${locale}.${key}`,
        ).toEqual(expectedPlaceholders);
      }
    }
  });

  it('enforces concise mobile text-fit limits on Armory tabs and Home dock labels across all 12 locales', () => {
    const armoryTabKeys = [
      'armory.tabRelics',
      'armory.tabTrails',
      'armory.tabThemes',
      'armory.tabAchievements',
    ] as const;

    const homeDockKeys = [
      'path.leaderboard',
      'path.dailyCompact',
      'path.dailyDoneCompact',
      'path.alchemySpin',
      'path.armory',
    ] as const;

    for (const locale of SUPPORTED_LOCALES) {
      for (const key of armoryTabKeys) {
        const value = STRINGS[locale][key];
        expect(
          value.length,
          `Armory tab ${locale}.${key} ("${value}") exceeds 12-char mobile text-fit cap`,
        ).toBeLessThanOrEqual(12);
      }

      for (const key of homeDockKeys) {
        const value = STRINGS[locale][key];
        expect(
          value.length,
          `Home dock ${locale}.${key} ("${value}") exceeds 12-char mobile text-fit cap`,
        ).toBeLessThanOrEqual(12);
      }
    }
  });

  it('contains zero leading/trailing whitespace or double spaces in any translation string', () => {
    for (const locale of SUPPORTED_LOCALES) {
      for (const [key, value] of Object.entries(STRINGS[locale])) {
        expect(
          value,
          `Leading or trailing whitespace in ${locale}.${key}: "${value}"`,
        ).toBe(value.trim());
        expect(
          value.includes('  '),
          `Double space found in ${locale}.${key}: "${value}"`,
        ).toBe(false);
      }
    }
  });

  it('contains zero raw Unicode pictograph emojis in any translation string', () => {
    const emojiPattern = /\p{Extended_Pictographic}/u;
    for (const locale of SUPPORTED_LOCALES) {
      for (const [key, value] of Object.entries(STRINGS[locale])) {
        expect(
          emojiPattern.test(value),
          `Unexpected emoji in ${locale}.${key}: "${value}"`,
        ).toBe(false);
      }
    }
  });

  it('detectLocale maps all 12 language prefixes and regional variants accurately', () => {
    const cases: Array<[string, Locale]> = [
      ['vi', 'vi'],
      ['vi-VN', 'vi'],
      ['VI_vn', 'vi'],
      ['en', 'en'],
      ['en-US', 'en'],
      ['en-GB', 'en'],
      ['es', 'es'],
      ['es-ES', 'es'],
      ['es-MX', 'es'],
      ['es-419', 'es'],
      ['pt', 'pt'],
      ['pt-BR', 'pt'],
      ['pt-PT', 'pt'],
      ['ja', 'ja'],
      ['ja-JP', 'ja'],
      ['ko', 'ko'],
      ['ko-KR', 'ko'],
      ['zh', 'zh-Hans'],
      ['zh-CN', 'zh-Hans'],
      ['zh-SG', 'zh-Hans'],
      ['zh-Hans', 'zh-Hans'],
      ['zh-Hans-CN', 'zh-Hans'],
      ['zh_CN', 'zh-Hans'],
      ['zh-TW', 'zh-Hant'],
      ['zh-HK', 'zh-Hant'],
      ['zh-MO', 'zh-Hant'],
      ['zh-Hant', 'zh-Hant'],
      ['zh-Hant-TW', 'zh-Hant'],
      ['zh_TW', 'zh-Hant'],
      ['fr', 'fr'],
      ['fr-FR', 'fr'],
      ['fr-CA', 'fr'],
      ['de', 'de'],
      ['de-DE', 'de'],
      ['de-AT', 'de'],
      ['th', 'th'],
      ['th-TH', 'th'],
      ['id', 'id'],
      ['id-ID', 'id'],
      ['in', 'id'],
      ['in-ID', 'id'],
      ['in_ID', 'id'],
      ['ru-RU', 'en'],
      ['ar-SA', 'en'],
      ['', 'en'],
    ];

    for (const [input, expected] of cases) {
      expect(detectLocale(input), `detectLocale("${input}")`).toBe(expected);
    }
  });

  it('interpolates variables and preserves fallback behavior in t()', () => {
    expect(t('vi', 'path.starChestProgress', { current: 9, target: 15 })).toBe('9/15 Sao');
    expect(t('en', 'path.starChestProgress', { current: 9, target: 15 })).toBe('9/15 Stars');
    expect(t('ja', 'victory.starsEarned', { stars: 3 })).toBe('星 3/3');
    expect(t('zh-Hant', 'starChest.notReady', { remaining: 4 })).toBe('還需 4 顆星');
    expect(t('de', 'alchemy.wonToast', { reward: '+1 Jadehammer' })).toBe('Gebrannt: +1 Jadehammer');
    expect(t('en', 'unknown.key')).toBe('unknown.key');
  });
});
