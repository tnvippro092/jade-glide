import type {
  BossArchetype,
  DragonEvolutionStage,
  MascotMood,
  RealmId,
  RelicId,
} from '../game/types';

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

const RELIC_SPRITE_BY_ID: Readonly<Record<RelicId, string>> = {
  gourd: 'gourd',
  compass: 'compass',
  bell: 'bell',
};

/**
 * Render one of the 12 hand-painted RGBA studio game icons from public/assets/studio/icons/.
 */
export function renderStudioIcon(id: StudioIconId, className = 'studio-icon'): string {
  const cls = className ? `studio-icon-img ${className}` : 'studio-icon-img';
  return `<img class="${cls}" src="./assets/studio/icons/${id}.png" alt="" aria-hidden="true" draggable="false" decoding="async" />`;
}

/**
 * Render Tiểu Ngọc Long across 3 Evolution Stages:
 * - Stage 1 (Realms 0..3): 6 expressive RGBA mood keyframes
 * - Stage 2 (Realms 4..7): Thanh Vân Linh Long (evo_stage2.png) with live mood animations
 * - Stage 3 (Realms 8..11): Cửu Thiên Thần Long (evo_stage3.png) with golden sovereign aura & mood animations
 */
export function renderDragonMascot(
  mood: MascotMood,
  className = 'dragon-sprite-stage',
  evolutionStage: DragonEvolutionStage = 1,
): string {
  const spriteSrc =
    evolutionStage === 3
      ? './assets/studio/dragon/evo_stage3.png'
      : evolutionStage === 2
        ? './assets/studio/dragon/evo_stage2.png'
        : `./assets/studio/dragon/${DRAGON_SPRITE_BY_MOOD[mood] ?? 'idle'}.png`;
  const evoClass =
    evolutionStage === 3 ? ' evo-stage-3' : evolutionStage === 2 ? ' evo-stage-2' : '';
  const extraClass =
    className && className !== 'dragon-sprite-stage' ? ` ${className}` : '';
  return `
    <div class="dragon-sprite-stage mood-${mood}${evoClass}${extraClass}" aria-hidden="true">
      <span class="dragon-aura-ring"></span>
      <img
        class="dragon-sprite-img"
        src="${spriteSrc}"
        alt=""
        draggable="false"
        decoding="async"
      />
    </div>
  `;
}

/**
 * Render one of the 4 carved Realm Tier Crests from public/assets/studio/crests/:
 * - Realms 0..2 -> crest_1.png
 * - Realms 3..5 -> crest_2.png
 * - Realms 6..8 -> crest_3.png
 * - Realms 9..11 -> crest_4.png
 */
export function renderRealmCrest(realmId: RealmId, className = ''): string {
  const crestTier = realmId >= 9 ? 4 : realmId >= 6 ? 3 : realmId >= 3 ? 2 : 1;
  const cls = className ? `realm-crest-img ${className}` : 'realm-crest-img';
  return `<img class="${cls}" src="./assets/studio/crests/crest_${crestTier}.png" alt="" aria-hidden="true" draggable="false" decoding="async" />`;
}

/**
 * Render one of the 3 Passive Spirit Relic sprites (gourd | compass | bell)
 * from public/assets/studio/relics/.
 */
export function renderRelicIcon(relicId: RelicId, className = ''): string {
  const sprite = RELIC_SPRITE_BY_ID[relicId] ?? 'gourd';
  const cls = className ? `relic-sprite ${className}` : 'relic-sprite';
  return `<img class="${cls}" src="./assets/studio/relics/${sprite}.png" alt="" aria-hidden="true" draggable="false" decoding="async" />`;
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
