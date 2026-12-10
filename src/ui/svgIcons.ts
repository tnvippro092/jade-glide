import type { MascotMood } from '../game/types';

let svgIdSeq = 0;
function uid(prefix: string): string {
  svgIdSeq = (svgIdSeq + 1) % 100_000;
  return `${prefix}-${svgIdSeq}`;
}

/**
 * Render bespoke Tiểu Ngọc Long (Baby Celadon Spirit Dragon) SVG artwork
 * in one of four live emotional moods: idle | happy | ecstatic | worried.
 */
export function renderDragonSvg(mood: MascotMood, className = 'dragon-svg'): string {
  const bodyGrad = uid('drg-body');
  const hornGrad = uid('drg-horn');
  const bellyGrad = uid('drg-belly');
  const plumeGrad = uid('drg-plume');

  let eyesAndBrows = '';
  let mouth = '';
  let extras = '';

  if (mood === 'happy') {
    eyesAndBrows = `
      <path d="M27 36 Q32 30 37 36" fill="none" stroke="#162623" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M47 36 Q52 30 57 36" fill="none" stroke="#162623" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse cx="26" cy="41" rx="3.8" ry="2.2" fill="#E69A8D" opacity="0.72"/>
      <ellipse cx="58" cy="41" rx="3.8" ry="2.2" fill="#E69A8D" opacity="0.72"/>
    `;
    mouth = `<path d="M36 44 Q42 50 48 44" fill="none" stroke="#162623" stroke-width="2.2" stroke-linecap="round"/>`;
    extras = `
      <path d="M64 18 L66 13 L68 18 L73 20 L68 22 L66 27 L64 22 L59 20 Z" fill="#E5C17B" opacity="0.9"/>
    `;
  } else if (mood === 'ecstatic') {
    eyesAndBrows = `
      <circle cx="32" cy="35" r="4.6" fill="#162623"/>
      <circle cx="52" cy="35" r="4.6" fill="#162623"/>
      <path d="M32 31.2 L33.1 33.9 L35.8 35 L33.1 36.1 L32 38.8 L30.9 36.1 L28.2 35 L30.9 33.9 Z" fill="#F8E49E"/>
      <path d="M52 31.2 L53.1 33.9 L55.8 35 L53.1 36.1 L52 38.8 L50.9 36.1 L48.2 35 L50.9 33.9 Z" fill="#F8E49E"/>
      <ellipse cx="25" cy="41" rx="4.2" ry="2.4" fill="#E69A8D" opacity="0.82"/>
      <ellipse cx="59" cy="41" rx="4.2" ry="2.4" fill="#E69A8D" opacity="0.82"/>
    `;
    mouth = `
      <path d="M36 43 Q42 52 48 43 Z" fill="#D97E6B" stroke="#162623" stroke-width="1.8" stroke-linejoin="round"/>
    `;
    extras = `
      <path d="M16 18 L18 13 L20 18 L25 20 L20 22 L18 27 L16 22 L11 20 Z" fill="#E5C17B"/>
      <path d="M66 14 L68 9 L70 14 L75 16 L70 18 L68 23 L66 18 L61 16 Z" fill="#E5C17B"/>
      <circle cx="72" cy="32" r="2.2" fill="#F4D584"/>
    `;
  } else if (mood === 'worried') {
    eyesAndBrows = `
      <path d="M26 29 Q32 27 36 30" fill="none" stroke="#162623" stroke-width="2" stroke-linecap="round"/>
      <path d="M58 29 Q52 27 48 30" fill="none" stroke="#162623" stroke-width="2" stroke-linecap="round"/>
      <circle cx="32" cy="36" r="4.5" fill="#162623"/>
      <circle cx="52" cy="36" r="4.5" fill="#162623"/>
      <circle cx="33.4" cy="34.2" r="1.7" fill="#FFFFFF"/>
      <circle cx="53.4" cy="34.2" r="1.7" fill="#FFFFFF"/>
      <circle cx="30.6" cy="37.6" r="0.9" fill="#FFFFFF" opacity="0.8"/>
      <circle cx="50.6" cy="37.6" r="0.9" fill="#FFFFFF" opacity="0.8"/>
    `;
    mouth = `<path d="M37 46 Q42 42.5 47 46" fill="none" stroke="#162623" stroke-width="2.1" stroke-linecap="round"/>`;
    extras = `
      <path d="M63 26 C63 26 67 31 67 34 A4 4 0 1 1 59 34 C59 31 63 26 63 26 Z" fill="#9BD1EA" stroke="#4D88A8" stroke-width="1.2"/>
    `;
  } else {
    // idle
    eyesAndBrows = `
      <circle cx="32" cy="35.5" r="4.3" fill="#162623"/>
      <circle cx="52" cy="35.5" r="4.3" fill="#162623"/>
      <circle cx="33.5" cy="33.8" r="1.6" fill="#FFFFFF"/>
      <circle cx="53.5" cy="33.8" r="1.6" fill="#FFFFFF"/>
      <ellipse cx="26" cy="41" rx="3.2" ry="1.8" fill="#E69A8D" opacity="0.52"/>
      <ellipse cx="58" cy="41" rx="3.2" ry="1.8" fill="#E69A8D" opacity="0.52"/>
    `;
    mouth = `<path d="M38 44 Q42 47.2 46 44" fill="none" stroke="#162623" stroke-width="2" stroke-linecap="round"/>`;
  }

  return `
    <svg class="${className}" viewBox="0 0 88 88" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${bodyGrad}" x1="18" y1="14" x2="66" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#84C8AF"/>
          <stop offset="55%" stop-color="#4B947C"/>
          <stop offset="100%" stop-color="#2E6B58"/>
        </linearGradient>
        <linearGradient id="${hornGrad}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#F2D78C"/>
          <stop offset="100%" stop-color="#B98B3E"/>
        </linearGradient>
        <linearGradient id="${bellyGrad}" x1="42" y1="48" x2="42" y2="77" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FAF8EE"/>
          <stop offset="100%" stop-color="#DCE8DF"/>
        </linearGradient>
        <linearGradient id="${plumeGrad}" x1="68" y1="44" x2="78" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#F5D98E"/>
          <stop offset="100%" stop-color="#87C9B0"/>
        </linearGradient>
      </defs>

      <!-- Ground soft shadow -->
      <ellipse cx="43" cy="79" rx="22" ry="5" fill="#162623" opacity="0.14"/>

      <!-- Curled tail + spirit flame tip -->
      <path d="M56 68 C68 69 75 62 74 52 C73 48 69 49 69 53 C69 58 64 62 56 62 Z" fill="url(#${bodyGrad})" stroke="#265446" stroke-width="1.6"/>
      <path d="M73 53 C77 49 80 43 75 37 C72 41 68 43 68 48 C68 51 70 53 73 53 Z" fill="url(#${plumeGrad})" stroke="#B98B3E" stroke-width="1.2"/>

      <!-- Small celadon wing -->
      <path d="M57 52 C66 47 71 53 66 60 C62 63 58 61 56 58 Z" fill="#6BB39B" stroke="#265446" stroke-width="1.5"/>
      <path d="M58 55 L64 53" stroke="#DDF1E8" stroke-width="1.2" stroke-linecap="round"/>

      <!-- Plump body -->
      <ellipse cx="42" cy="61" rx="17" ry="16" fill="url(#${bodyGrad})" stroke="#265446" stroke-width="1.8"/>
      <!-- Ivory belly scales -->
      <ellipse cx="42" cy="63" rx="10.5" ry="12" fill="url(#${bellyGrad})"/>
      <path d="M35 58 Q42 60.5 49 58 M34 64 Q42 66.5 50 64 M36 70 Q42 72 48 70" stroke="#B7CBBF" stroke-width="1.3" fill="none" stroke-linecap="round"/>

      <!-- Little front paws -->
      <ellipse cx="29" cy="62" rx="4.5" ry="3.8" fill="#66B298" stroke="#265446" stroke-width="1.5"/>
      <ellipse cx="55" cy="62" rx="4.5" ry="3.8" fill="#66B298" stroke="#265446" stroke-width="1.5"/>
      <!-- Seated hind feet -->
      <ellipse cx="31" cy="75" rx="6.5" ry="4" fill="#59A389" stroke="#265446" stroke-width="1.6"/>
      <ellipse cx="53" cy="75" rx="6.5" ry="4" fill="#59A389" stroke="#265446" stroke-width="1.6"/>

      <!-- Rounded celadon ears -->
      <path d="M23 29 C16 26 15 34 21 37 Z" fill="#5CA88F" stroke="#265446" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M61 29 C68 26 69 34 63 37 Z" fill="#5CA88F" stroke="#265446" stroke-width="1.5" stroke-linejoin="round"/>

      <!-- Brushed antique-gold horns -->
      <path d="M30 21 C26 14 27 8 31 9 C33 12 34 16 34 21 Z" fill="url(#${hornGrad})" stroke="#7C5B21" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M54 21 C58 14 57 8 53 9 C51 12 50 16 50 21 Z" fill="url(#${hornGrad})" stroke="#7C5B21" stroke-width="1.4" stroke-linejoin="round"/>

      <!-- Cute head -->
      <ellipse cx="42" cy="35" rx="21" ry="17.5" fill="url(#${bodyGrad})" stroke="#265446" stroke-width="1.8"/>
      <!-- Subtle porcelain highlight on forehead -->
      <ellipse cx="36" cy="24.5" rx="7" ry="3" fill="#BFE7D7" opacity="0.45"/>
      <!-- Little jade forehead crest -->
      <circle cx="42" cy="21" r="2.6" fill="#F2D78C" stroke="#7C5B21" stroke-width="1.1"/>

      ${eyesAndBrows}
      ${mouth}
      ${extras}
    </svg>
  `;
}

/** Đan Hỏa (Spirit Spark) lantern flame icon resting in a golden dish. */
export function renderSparkFlameSvg(lit: boolean): string {
  const gradId = uid('spark-flame');
  if (!lit) {
    return `
      <svg class="icon-svg spark-svg is-out" viewBox="0 0 28 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M14 5 C11 10 8 14 8 18.5 A6 6 0 0 0 20 18.5 C20 14 17 10 14 5 Z" fill="#DCE5DF" stroke="#8FA59D" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M6 25.5 Q14 28.5 22 25.5" stroke="#B6A581" stroke-width="2.2" stroke-linecap="round"/>
      </svg>
    `;
  }
  return `
    <svg class="icon-svg spark-svg is-lit" viewBox="0 0 28 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="14" y1="3" x2="14" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFF5CE"/>
          <stop offset="48%" stop-color="#F1B74E"/>
          <stop offset="100%" stop-color="#D57331"/>
        </linearGradient>
      </defs>
      <path d="M14 3.5 C10.5 9.5 7 13.5 7 18.5 A7 7 0 0 0 21 18.5 C21 13.5 17.5 9.5 14 3.5 Z" fill="url(#${gradId})" stroke="#A56924" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M14 11 C12 14.5 11 16.5 11 18.8 A3 3 0 0 0 17 18.8 C17 16.5 16 14.5 14 11 Z" fill="#FFF9E3"/>
      <path d="M6 25.5 Q14 28.8 22 25.5" stroke="#C59B52" stroke-width="2.2" stroke-linecap="round"/>
    </svg>
  `;
}

/** Streak flame icon for top porcelain bar. */
export function renderStreakFlameSvg(): string {
  const gradId = uid('streak-flame');
  return `
    <svg class="icon-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="12" y1="2" x2="12" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#F7DC88"/>
          <stop offset="55%" stop-color="#E2933C"/>
          <stop offset="100%" stop-color="#C45D35"/>
        </linearGradient>
      </defs>
      <path d="M12.5 2.5 C9 7 6.5 10.5 6.5 14.5 A5.5 5.5 0 0 0 17.5 14.5 C17.5 11 15.8 8.2 14.2 6.2 C13.8 8.2 12.8 9.2 11.7 9.6 C12.5 7.4 12.8 4.8 12.5 2.5 Z" fill="url(#${gradId})" stroke="#9C5723" stroke-width="1.3" stroke-linejoin="round"/>
    </svg>
  `;
}

/** Phù Hộ Mệnh (Streak Freeze) sky-glaze jade talisman shield icon. */
export function renderFreezeShieldSvg(): string {
  const gradId = uid('freeze-shield');
  return `
    <svg class="icon-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="12" y1="2.5" x2="12" y2="21.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#BBE1F4"/>
          <stop offset="100%" stop-color="#5C93B8"/>
        </linearGradient>
      </defs>
      <path d="M12 2.6 L19.2 5.6 V11.4 C19.2 16 16 19.6 12 21.4 C8 19.6 4.8 16 4.8 11.4 V5.6 L12 2.6 Z" fill="url(#${gradId})" stroke="#C59B52" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M12 7 V16 M8.3 9.2 L15.7 13.8 M15.7 9.2 L8.3 13.8" stroke="#F9FBFA" stroke-width="1.5" stroke-linecap="round"/>
    </svg>
  `;
}

/** Hexagonal faceted celadon-jade Spirit Stone (Linh Thạch) icon. */
export function renderSpiritStoneSvg(): string {
  const gradId = uid('gem-jade');
  return `
    <svg class="icon-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="5" y1="3" x2="19" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#9CD7BE"/>
          <stop offset="50%" stop-color="#4B947C"/>
          <stop offset="100%" stop-color="#296652"/>
        </linearGradient>
      </defs>
      <polygon points="12,2.2 19.2,6.8 19.2,17.2 12,21.8 4.8,17.2 4.8,6.8" fill="url(#${gradId})" stroke="#1E4B3C" stroke-width="1.4" stroke-linejoin="round"/>
      <polygon points="12,5.6 16,8.4 16,15.6 12,18.4 8,15.6 8,8.4" fill="#CBECE0" opacity="0.45"/>
      <path d="M12 2.2 V5.6 M19.2 6.8 L16 8.4 M19.2 17.2 L16 15.6 M12 21.8 V18.4 M4.8 17.2 L8 15.6 M4.8 6.8 L8 8.4" stroke="#E8F6F0" stroke-width="1.1"/>
    </svg>
  `;
}

/** Rương Cơ Duyên (Milestone Chest) SVG in locked | ready | claimed state. */
export function renderChestSvg(state: 'locked' | 'ready' | 'claimed'): string {
  const lidColor = state === 'locked' ? '#9CB0A8' : '#4B947C';
  const trimColor = state === 'locked' ? '#B9B29E' : '#C59B52';
  const bodyColor = state === 'locked' ? '#7E948C' : '#377762';

  if (state === 'claimed') {
    return `
      <svg class="chest-svg is-claimed" viewBox="0 0 48 44" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <ellipse cx="24" cy="39" rx="16" ry="3.2" fill="#162623" opacity="0.14"/>
        <path d="M10 15 C10 10 16 7 24 7 C32 7 38 10 38 15 L36 20 L12 20 Z" fill="#599F87" stroke="#C59B52" stroke-width="1.8" transform="rotate(-12 12 20)"/>
        <rect x="9" y="20" width="30" height="17" rx="4" fill="#3C7E68" stroke="#C59B52" stroke-width="2"/>
        <path d="M18 20 V37 M30 20 V37" stroke="#E5C17B" stroke-width="2"/>
        <circle cx="24" cy="24" r="3" fill="#F2D78C" stroke="#8F6A29" stroke-width="1.2"/>
      </svg>
    `;
  }

  return `
    <svg class="chest-svg is-${state}" viewBox="0 0 48 44" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <ellipse cx="24" cy="39" rx="16" ry="3.2" fill="#162623" opacity="0.16"/>
      <path d="M9 21 C9 12 15 8 24 8 C33 8 39 12 39 21 Z" fill="${lidColor}" stroke="${trimColor}" stroke-width="2"/>
      <rect x="9" y="20" width="30" height="17" rx="4" fill="${bodyColor}" stroke="${trimColor}" stroke-width="2"/>
      <path d="M9 21 H39 M18 9.5 V37 M30 9.5 V37" stroke="${trimColor}" stroke-width="2"/>
      <rect x="20.5" y="18.5" width="7" height="8" rx="2" fill="#F4D88F" stroke="#8A6526" stroke-width="1.3"/>
      <circle cx="24" cy="22.5" r="1.2" fill="#5A3F12"/>
      ${
        state === 'ready'
          ? '<path d="M8 10 L9.5 6 L11 10 L15 11.5 L11 13 L9.5 17 L8 13 L4 11.5 Z" fill="#E5C17B"/>'
          : ''
      }
    </svg>
  `;
}

/** Sunlit Breakthrough Gate (Cổng Độ Kiếp) archway illustration inspired by Concept Plate 1. */
export function renderBreakthroughGateSvg(): string {
  const skyArch = uid('gate-arch');
  return `
    <svg class="gate-svg" viewBox="0 0 180 124" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${skyArch}" x1="90" y1="36" x2="90" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FDF5DA"/>
          <stop offset="100%" stop-color="#CBE3D9"/>
        </linearGradient>
      </defs>
      <!-- Steps base -->
      <polygon points="44,116 136,116 128,106 52,106" fill="#E4EBE7" stroke="#B7C8C0" stroke-width="1.4"/>
      <polygon points="52,106 128,106 122,98 58,98" fill="#F2F6F4" stroke="#B7C8C0" stroke-width="1.2"/>

      <!-- Left & right stone pillars -->
      <rect x="44" y="48" width="22" height="58" rx="3" fill="#F3F6F4" stroke="#C59B52" stroke-width="1.8"/>
      <rect x="114" y="48" width="22" height="58" rx="3" fill="#F3F6F4" stroke="#C59B52" stroke-width="1.8"/>
      <rect x="49" y="56" width="12" height="42" rx="2" fill="#E1EAE5"/>
      <rect x="119" y="56" width="12" height="42" rx="2" fill="#E1EAE5"/>

      <!-- Radiant doorway void -->
      <path d="M66 106 V66 A24 24 0 0 1 114 66 V106 Z" fill="url(#${skyArch})" stroke="#C59B52" stroke-width="2"/>

      <!-- Side eaves -->
      <path d="M26 52 Q38 50 48 44 L48 54 H30 Z" fill="#5A9F88" stroke="#C59B52" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M154 52 Q142 50 132 44 L132 54 H150 Z" fill="#5A9F88" stroke="#C59B52" stroke-width="1.5" stroke-linejoin="round"/>

      <!-- Main curved Xianxia celadon & gold tiled roof -->
      <path d="M32 40 Q90 31 148 40 L138 50 H42 Z" fill="#4B947C" stroke="#C59B52" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M48 24 Q90 14 132 24 L144 36 Q90 27 36 36 Z" fill="#E2B967" stroke="#9B742E" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M72 15 Q90 9 108 15 L104 22 H76 Z" fill="#589D86" stroke="#C59B52" stroke-width="1.4"/>
      <circle cx="90" cy="11" r="4" fill="#F4D788" stroke="#9B742E" stroke-width="1.3"/>

      <!-- Center plaque -->
      <rect x="78" y="34" width="24" height="14" rx="3" fill="#F9FBFA" stroke="#C59B52" stroke-width="1.6"/>
      <circle cx="90" cy="41" r="3" fill="#4B947C"/>
    </svg>
  `;
}

/** Carved celadon jade hexagonal knot medallion button (Tiên Đồ toggle). */
export function renderRealmMedallionSvg(): string {
  return `
    <svg class="medallion-svg" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="22" cy="22" r="20" fill="#8CC1AE" stroke="#5D9B84" stroke-width="2"/>
      <circle cx="22" cy="22" r="16.5" fill="#A5D2C1" stroke="#EFF7F3" stroke-width="1.2"/>
      <path d="M22 9 V15 M22 29 V35 M9 22 H15 M29 22 H35" stroke="#2D6A56" stroke-width="2.2" stroke-linecap="round"/>
      <polygon points="22,13 30,17.5 30,26.5 22,31 14,26.5 14,17.5" fill="none" stroke="#2D6A56" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="22" cy="22" r="3.4" fill="#E5C17B" stroke="#2D6A56" stroke-width="1.4"/>
    </svg>
  `;
}

/** Ceramic Undo seal icon (Hồi Niệm). */
export function renderUndoSvg(): string {
  return `
    <svg class="seal-icon-svg" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M9 11 H18.5 A5.5 5.5 0 0 1 18.5 22 H12" stroke="#C59B52" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M12.5 7 L8 11 L12.5 15" stroke="#C59B52" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
}

/** Ceramic Hint seal icon (Thiên Nhãn — Enlightened Eye). */
export function renderHintSvg(): string {
  return `
    <svg class="seal-icon-svg" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M4.5 14 C7.5 9 10.8 7 14 7 C17.2 7 20.5 9 23.5 14 C20.5 19 17.2 21 14 21 C10.8 21 7.5 19 4.5 14 Z" stroke="#C59B52" stroke-width="2.1" stroke-linejoin="round"/>
      <circle cx="14" cy="14" r="3.4" fill="#4B947C" stroke="#C59B52" stroke-width="1.5"/>
      <circle cx="14" cy="14" r="1.2" fill="#FFF7DC"/>
      <path d="M14 3.5 V5 M8.5 4.8 L9.5 6.2 M19.5 4.8 L18.5 6.2" stroke="#C59B52" stroke-width="1.6" stroke-linecap="round"/>
    </svg>
  `;
}

/** Ceramic Restart seal icon (Tái Trận). */
export function renderRestartSvg(): string {
  return `
    <svg class="seal-icon-svg" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M20.5 11.5 A7.2 7.2 0 1 0 21 17" stroke="#C59B52" stroke-width="2.3" stroke-linecap="round"/>
      <path d="M17.5 11.8 H22 V7.3" stroke="#C59B52" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
}

/** Settings gear icon. */
export function renderSettingsSvg(): string {
  return `
    <svg class="icon-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" stroke="#2D6A56" stroke-width="1.8"/>
      <path d="M12 3.5 L13.4 5.5 A6.8 6.8 0 0 1 15.8 6.5 L18.1 5.9 L19.4 8.2 L17.7 9.9 A6.8 6.8 0 0 1 17.7 14.1 L19.4 15.8 L18.1 18.1 L15.8 17.5 A6.8 6.8 0 0 1 13.4 18.5 L12 20.5 L10.6 18.5 A6.8 6.8 0 0 1 8.2 17.5 L5.9 18.1 L4.6 15.8 L6.3 14.1 A6.8 6.8 0 0 1 6.3 9.9 L4.6 8.2 L5.9 5.9 L8.2 6.5 A6.8 6.8 0 0 1 10.6 5.5 Z" stroke="#2D6A56" stroke-width="1.7" stroke-linejoin="round"/>
    </svg>
  `;
}

/** Musical note icon for background music toggle (with diagonal slash when muted). */
export function renderMusicSvg(enabled: boolean): string {
  const noteStroke = enabled ? '#2D6A56' : '#7A8E88';
  const noteFill = enabled ? '#4B947C' : '#A9B9B3';
  const slash = enabled
    ? ''
    : `
      <path d="M4.2 4.2 L19.8 19.8" stroke="#F9FBFA" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M4.2 4.2 L19.8 19.8" stroke="#B84330" stroke-width="2" stroke-linecap="round"/>
    `;
  return `
    <svg class="icon-svg music-svg${enabled ? '' : ' is-muted'}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <g opacity="${enabled ? '1' : '0.62'}">
        <path d="M9.5 16.8 V6.6 L18.5 4.8 V14.8" stroke="${noteStroke}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M9.5 9.8 L18.5 8" stroke="${noteStroke}" stroke-width="1.7" stroke-linecap="round"/>
        <ellipse cx="7.2" cy="17.2" rx="2.6" ry="2" fill="${noteFill}" stroke="${noteStroke}" stroke-width="1.5"/>
        <ellipse cx="16.2" cy="15.2" rx="2.6" ry="2" fill="${noteFill}" stroke="${noteStroke}" stroke-width="1.5"/>
      </g>
      ${slash}
    </svg>
  `;
}

/** Checkmark SVG for completed stepping stones and achievements. */
export function renderCheckSvg(): string {
  return `
    <svg class="icon-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M5.5 12.5 L10 17 L18.5 7.5" stroke="#FFFDF6" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
}

/** Lock SVG for future stepping stones & locked armory items. */
export function renderLockSvg(): string {
  return `
    <svg class="icon-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="6" y="10.5" width="12" height="9" rx="2.5" fill="#E3EAE6" stroke="#7A9088" stroke-width="1.7"/>
      <path d="M8.5 10.5 V7.8 A3.5 3.5 0 0 1 15.5 7.8 V10.5" stroke="#7A9088" stroke-width="1.7" stroke-linecap="round"/>
      <circle cx="12" cy="15" r="1.2" fill="#7A9088"/>
    </svg>
  `;
}

/** Play triangle SVG for chunky warm-gold CTA. */
export function renderPlaySvg(): string {
  return `
    <svg class="icon-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M7.5 5.2 L18.8 12 L7.5 18.8 Z" fill="#FFFDF6" stroke="#8C6220" stroke-width="1.4" stroke-linejoin="round"/>
    </svg>
  `;
}

/** Daily Challenge sun-cloud seal icon. */
export function renderDailySvg(): string {
  return `
    <svg class="icon-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="12" cy="12" r="4.8" fill="#F2CD77" stroke="#A67A30" stroke-width="1.5"/>
      <path d="M12 3 V5.2 M12 18.8 V21 M3 12 H5.2 M18.8 12 H21 M5.6 5.6 L7.2 7.2 M16.8 16.8 L18.4 18.4 M18.4 5.6 L16.8 7.2 M7.2 16.8 L5.6 18.4" stroke="#C59B52" stroke-width="1.7" stroke-linecap="round"/>
    </svg>
  `;
}

/** Armory scroll / pavilion treasury icon. */
export function renderArmorySvg(): string {
  return `
    <svg class="icon-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" fill="#DCEBE4" stroke="#4B947C" stroke-width="1.7" stroke-linejoin="round"/>
      <circle cx="12" cy="12" r="3.4" fill="#E5C17B" stroke="#9B722E" stroke-width="1.4"/>
    </svg>
  `;
}

/** Breakthrough lightning/star crest icon. */
export function renderBreakthroughCrestSvg(): string {
  return `
    <svg class="icon-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M12 2.5 L14.6 9.4 L21.5 12 L14.6 14.6 L12 21.5 L9.4 14.6 L2.5 12 L9.4 9.4 Z" fill="#F4D688" stroke="#9F7429" stroke-width="1.4" stroke-linejoin="round"/>
    </svg>
  `;
}

/** Close X icon for modals. */
export function renderCloseSvg(): string {
  return `
    <svg class="icon-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M7 7 L17 17 M17 7 L7 17" stroke="#2D4A42" stroke-width="2.1" stroke-linecap="round"/>
    </svg>
  `;
}

/** Antique gold & celadon trophy/scroll crest icon for Thiên Bảng (Weekly League). */
export function svgLeaderboardIcon(): string {
  const goldGrad = uid('lb-gold');
  const jadeGrad = uid('lb-jade');
  return `
    <svg class="icon-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${goldGrad}" x1="5" y1="3" x2="19" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#F7DC88"/>
          <stop offset="55%" stop-color="#D4A14E"/>
          <stop offset="100%" stop-color="#9A6D22"/>
        </linearGradient>
        <linearGradient id="${jadeGrad}" x1="12" y1="6" x2="12" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#87CCB4"/>
          <stop offset="100%" stop-color="#2D6A56"/>
        </linearGradient>
      </defs>
      <path d="M6.5 4.5 H17.5 V10.2 C17.5 13.6 15.1 16 12 16 C8.9 16 6.5 13.6 6.5 10.2 Z" fill="url(#${goldGrad})" stroke="#7A571A" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M6.5 6.2 H4.4 C3.6 6.2 3.2 7 3.4 7.8 C3.8 9.6 5 10.8 6.6 11" stroke="#B68939" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M17.5 6.2 H19.6 C20.4 6.2 20.8 7 20.6 7.8 C20.2 9.6 19 10.8 17.4 11" stroke="#B68939" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M12 16 V18.8 M8.2 20.8 H15.8 L14.8 18.8 H9.2 Z" fill="url(#${goldGrad})" stroke="#7A571A" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
      <polygon points="12,7.2 14.3,9.9 12,12.6 9.7,9.9" fill="url(#${jadeGrad})" stroke="#FFF7DC" stroke-width="0.9" stroke-linejoin="round"/>
    </svg>
  `;
}

/** Stylized obsidian & amber Spirit Guardian crest icon for the Boss HP gauge. */
export function svgBossCrestIcon(): string {
  const obsGrad = uid('boss-obs');
  const ambGrad = uid('boss-amb');
  return `
    <svg class="icon-svg boss-crest-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${obsGrad}" x1="12" y1="3" x2="12" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#4A5257"/>
          <stop offset="100%" stop-color="#192322"/>
        </linearGradient>
        <linearGradient id="${ambGrad}" x1="12" y1="8" x2="12" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFE7A1"/>
          <stop offset="52%" stop-color="#E6833A"/>
          <stop offset="100%" stop-color="#A83A27"/>
        </linearGradient>
      </defs>
      <path d="M5.5 4.2 L8.8 8.2 L12 6.8 L15.2 8.2 L18.5 4.2 C19.4 7.4 19 10.6 17.5 13.6 L12 20.4 L6.5 13.6 C5 10.6 4.6 7.4 5.5 4.2 Z" fill="url(#${obsGrad})" stroke="#C59B52" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M8.3 11.4 L10.8 12.6 L8.8 13.8 Z" fill="#F6C86E"/>
      <path d="M15.7 11.4 L13.2 12.6 L15.2 13.8 Z" fill="#F6C86E"/>
      <polygon points="12,9.2 13.8,12.4 12,16.4 10.2,12.4" fill="url(#${ambGrad})" stroke="#FFEBB8" stroke-width="0.7" stroke-linejoin="round"/>
    </svg>
  `;
}

/** Mini gold/silver/bronze crest icon for Top 1-3 on Thiên Bảng. */
export function svgCrownIcon(rank: 1 | 2 | 3 = 1): string {
  const crownGrad = uid('crown-fill');
  const palettes: Record<1 | 2 | 3, { top: string; bot: string; stroke: string; gem: string }> = {
    1: { top: '#FCE597', bot: '#C59B52', stroke: '#865F19', gem: '#4B947C' },
    2: { top: '#F5F8FA', bot: '#98AAB3', stroke: '#556770', gem: '#5C93B8' },
    3: { top: '#F0C59B', bot: '#A86B3B', stroke: '#6E3F1C', gem: '#D97E3E' },
  };
  const pal = palettes[rank];
  return `
    <svg class="icon-svg crown-svg is-rank-${rank}" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${crownGrad}" x1="10" y1="4" x2="10" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${pal.top}"/>
          <stop offset="100%" stop-color="${pal.bot}"/>
        </linearGradient>
      </defs>
      <path d="M3 14.5 L4.2 7.2 L7.6 10.3 L10 4.8 L12.4 10.3 L15.8 7.2 L17 14.5 Z" fill="url(#${crownGrad})" stroke="${pal.stroke}" stroke-width="1.3" stroke-linejoin="round"/>
      <rect x="3.5" y="14.6" width="13" height="2.2" rx="1" fill="url(#${crownGrad})" stroke="${pal.stroke}" stroke-width="1.1"/>
      <circle cx="10" cy="11.2" r="1.4" fill="${pal.gem}" stroke="#FFFDF6" stroke-width="0.7"/>
    </svg>
  `;
}
