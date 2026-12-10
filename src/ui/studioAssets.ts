import type { BossArchetype, MascotMood } from '../game/types';

export type StudioIconId =
  | 'heart'
  | 'stone'
  | 'star'
  | 'hint'
  | 'undo'
  | 'hammer'
  | 'shuffle'
  | 'chest'
  | 'furnace'
  | 'crown'
  | 'shield'
  | 'fever';

const DRAGON_SPRITE_BY_MOOD: Readonly<Record<MascotMood, string>> = {
  idle: 'idle',
  curious: 'curious',
  happy: 'cheer',
  ecstatic: 'cheer',
  fever: 'fever',
  ascend: 'ascend',
  worried: 'encourage',
};

const BOSS_SPRITE_BY_ARCHETYPE: Readonly<Record<BossArchetype, string>> = {
  tiger: 'tiger',
  phoenix: 'phoenix',
  dragon: 'dragon',
};

/**
 * Render one of the 12 hand-painted RGBA studio game icons from public/assets/studio/icons/.
 */
export function renderStudioIcon(id: StudioIconId, className = 'studio-icon'): string {
  const cls = className ? `studio-icon-img ${className}` : 'studio-icon-img';
  return `<img class="${cls}" src="./assets/studio/icons/${id}.png" alt="" aria-hidden="true" draggable="false" decoding="async" />`;
}

/**
 * Render Tiểu Ngọc Long using the 6 sliced RGBA studio keyframes mapped across all 7 MascotMood states,
 * wrapped in an animated CSS Squash-and-Stretch stage.
 */
export function renderDragonMascot(mood: MascotMood, className = ''): string {
  const sprite = DRAGON_SPRITE_BY_MOOD[mood] ?? 'idle';
  const extraClass = className ? ` ${className}` : '';
  return `
    <div class="dragon-sprite-stage mood-${mood}${extraClass}" aria-hidden="true">
      <span class="dragon-aura-ring"></span>
      <img
        class="dragon-sprite-img"
        src="./assets/studio/dragon/${sprite}.png"
        alt=""
        draggable="false"
        decoding="async"
      />
    </div>
  `;
}

/**
 * Render one of the 3 Spirit Guardian Boss portraits (tiger | phoenix | dragon)
 * from public/assets/studio/bosses/.
 */
export function renderBossPortrait(archetype: BossArchetype, className = ''): string {
  const sprite = BOSS_SPRITE_BY_ARCHETYPE[archetype] ?? 'tiger';
  const extraClass = className ? ` ${className}` : '';
  return `<img class="studio-boss-portrait${extraClass}" src="./assets/studio/bosses/${sprite}.png" alt="" aria-hidden="true" draggable="false" decoding="async" />`;
}
