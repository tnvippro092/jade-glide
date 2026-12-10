import React, { useId } from 'react';
import { interpolate } from 'remotion';

/** Canonical Celadon Porcelain & Imperial Jade design tokens. */
export const PALETTE = {
  mist: '#EDF2EF',
  mistDeep: '#D5E3DC',
  cream: '#F9FBFA',
  jade: '#4B947C',
  jadeLight: '#84C8AF',
  jadeDeep: '#2E6B58',
  gold: '#C59B52',
  goldLight: '#F2D78C',
  goldDeep: '#8A6526',
  azure: '#5C93B8',
  azureLight: '#9BD1EA',
  violet: '#8E6D98',
  ink: '#162623',
  slate: '#2F3437',
  mutedText: '#4B635B',
} as const;

export const FONTS = {
  display: '"Noto Serif", "Playfair Display", Georgia, "Times New Roman", serif',
  sans: '"Be Vietnam Pro", "Inter", "Segoe UI", system-ui, sans-serif',
} as const;

export interface RealmBadgeSpec {
  id: number;
  nameVi: string;
  nameEn: string;
  accentHex: string;
}

export const REALM_SPECS: readonly RealmBadgeSpec[] = [
  { id: 0, nameVi: 'Luyện Khí', nameEn: 'Qi Gathering', accentHex: '#4B947C' },
  { id: 1, nameVi: 'Trúc Cơ', nameEn: 'Foundation', accentHex: '#5C93B8' },
  { id: 2, nameVi: 'Kim Đan', nameEn: 'Golden Core', accentHex: '#C59B52' },
  { id: 3, nameVi: 'Nguyên Anh', nameEn: 'Nascent Soul', accentHex: '#8E6D98' },
  { id: 4, nameVi: 'Hóa Thần', nameEn: 'Spirit Severing', accentHex: '#B85D5B' },
  { id: 5, nameVi: 'Luyện Hư', nameEn: 'Void Refining', accentHex: '#5B6496' },
  { id: 6, nameVi: 'Đại Thừa', nameEn: 'Mahayana', accentHex: '#7A9892' },
  { id: 7, nameVi: 'Phi Thăng', nameEn: 'Ascension', accentHex: '#D4A14E' },
] as const;

export const PRAISE_TIERS = [
  { tier: 1, labelVi: 'Tinh Tế', labelEn: 'Crisp', accent: '#4B947C' },
  { tier: 2, labelVi: 'Mỹ Diệu', labelEn: 'Radiant', accent: '#5C93B8' },
  { tier: 3, labelVi: 'Kinh Diễm', labelEn: 'Sublime', accent: '#8E6D98' },
  { tier: 4, labelVi: 'VÔ SONG!', labelEn: 'ASCENDANT!', accent: '#C59B52' },
] as const;

export type TileDirection = 'up' | 'right' | 'down' | 'left';
export type TileTone = 'jade' | 'azure' | 'gold' | 'violet';

const DIRECTION_DEG: Record<TileDirection, number> = {
  up: 0,
  right: 90,
  down: 180,
  left: 270,
};

const TONE_COLORS: Record<TileTone, { top: string; mid: string; rim: string; lip: string }> = {
  jade: { top: '#7EC4AA', mid: '#4B947C', rim: '#2A6351', lip: '#204D3F' },
  azure: { top: '#8ABCE0', mid: '#5C93B8', rim: '#386382', lip: '#284961' },
  gold: { top: '#F0CF82', mid: '#C59B52', rim: '#8E692A', lip: '#694C1C' },
  violet: { top: '#B495BF', mid: '#8E6D98', rim: '#61466A', lip: '#483350' },
};

/** Beveled octagonal celadon tile with raised brushed antique-gold double chevron. */
export const OctagonalJadeTile: React.FC<{
  size: number;
  direction?: TileDirection;
  tone?: TileTone;
  frozen?: boolean;
  sealed?: boolean;
  highlight?: boolean;
  style?: React.CSSProperties;
}> = ({
  size,
  direction = 'up',
  tone = 'jade',
  frozen = false,
  sealed = false,
  highlight = false,
  style,
}) => {
  const rawId = useId().replace(/:/g, '');
  const gradFace = `tile-face-${rawId}`;
  const gradGold = `tile-gold-${rawId}`;
  const gradIce = `tile-ice-${rawId}`;
  const colors = TONE_COLORS[tone];
  const angle = DIRECTION_DEG[direction];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      style={{ overflow: 'visible', ...style }}
    >
      <defs>
        <linearGradient id={gradFace} x1="18" y1="12" x2="102" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={sealed ? '#464C50' : colors.top} />
          <stop offset="55%" stopColor={sealed ? '#2F3437' : colors.mid} />
          <stop offset="100%" stopColor={sealed ? '#1D2124' : colors.rim} />
        </linearGradient>
        <linearGradient id={gradGold} x1="60" y1="22" x2="60" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF5D1" />
          <stop offset="42%" stopColor="#F2D78C" />
          <stop offset="100%" stopColor="#B88735" />
        </linearGradient>
        <linearGradient id={gradIce} x1="20" y1="14" x2="100" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EBF8FF" stopOpacity="0.82" />
          <stop offset="55%" stopColor="#9BD1EA" stopOpacity="0.62" />
          <stop offset="100%" stopColor="#5C93B8" stopOpacity="0.72" />
        </linearGradient>
      </defs>

      {/* Soft ground shadow */}
      <polygon
        points="38,17 82,17 109,44 109,88 82,115 38,115 11,88 11,44"
        fill="#162623"
        opacity={0.18}
      />

      {/* Extruded stoneware lower lip */}
      <polygon
        points="36,16 84,16 108,40 108,86 84,110 36,110 12,86 12,40"
        fill={sealed ? '#181B1D' : colors.lip}
      />

      {/* Main octagonal porcelain body */}
      <polygon
        points="36,10 84,10 108,34 108,80 84,104 36,104 12,80 12,34"
        fill={`url(#${gradFace})`}
        stroke={highlight ? PALETTE.goldLight : PALETTE.gold}
        strokeWidth={highlight ? 3.2 : 2.1}
        strokeLinejoin="round"
      />

      {/* Inner recessed porcelain bevel */}
      <polygon
        points="39,17 81,17 101,37 101,77 81,97 39,97 19,77 19,37"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity={0.32}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />

      {/* Brushed antique-gold double chevron */}
      {sealed ? (
        <g>
          <path d="M24 38 L96 76 M96 38 L24 76" stroke={PALETTE.gold} strokeWidth={5} strokeLinecap="round" />
          <circle cx="60" cy="57" r="10" fill="#2F3437" stroke={PALETTE.goldLight} strokeWidth={2.5} />
        </g>
      ) : (
        <g transform={`rotate(${angle} 60 57)`}>
          <path
            d="M36 53 L60 28 L84 53 L76 59 L60 42 L44 59 Z"
            fill={`url(#${gradGold})`}
            stroke={PALETTE.goldDeep}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
          <path
            d="M36 74 L60 49 L84 74 L76 80 L60 63 L44 80 Z"
            fill={`url(#${gradGold})`}
            stroke={PALETTE.goldDeep}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Optional IceShell crystal prism */}
      {frozen && (
        <g>
          <polygon
            points="36,10 84,10 108,34 108,80 84,104 36,104 12,80 12,34"
            fill={`url(#${gradIce})`}
            stroke="#E5F6FF"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <path d="M26 30 L56 54 L94 26 M32 82 L60 58 L88 86" stroke="#FFFFFF" strokeOpacity={0.78} strokeWidth={1.8} strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

/** Tiểu Ngọc Long (Celadon Spirit Dragon) emblem matching src/ui/svgIcons.ts. */
export const TieuNgocLongMark: React.FC<{
  size: number;
  mood?: 'happy' | 'ecstatic';
  style?: React.CSSProperties;
}> = ({ size, mood = 'happy', style }) => {
  const rawId = useId().replace(/:/g, '');
  const bodyGrad = `drg-body-${rawId}`;
  const hornGrad = `drg-horn-${rawId}`;
  const bellyGrad = `drg-belly-${rawId}`;

  return (
    <svg width={size} height={size} viewBox="0 0 88 88" fill="none" style={style}>
      <defs>
        <linearGradient id={bodyGrad} x1="18" y1="14" x2="66" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#84C8AF" />
          <stop offset="55%" stopColor="#4B947C" />
          <stop offset="100%" stopColor="#2E6B58" />
        </linearGradient>
        <linearGradient id={hornGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F2D78C" />
          <stop offset="100%" stopColor="#B98B3E" />
        </linearGradient>
        <linearGradient id={bellyGrad} x1="42" y1="48" x2="42" y2="77" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FAF8EE" />
          <stop offset="100%" stopColor="#DCE8DF" />
        </linearGradient>
      </defs>

      <ellipse cx="43" cy="79" rx="22" ry="5" fill="#162623" opacity="0.14" />
      <path d="M56 68 C68 69 75 62 74 52 C73 48 69 49 69 53 C69 58 64 62 56 62 Z" fill={`url(#${bodyGrad})`} stroke="#265446" strokeWidth="1.6" />
      <path d="M73 53 C77 49 80 43 75 37 C72 41 68 43 68 48 C68 51 70 53 73 53 Z" fill="#F5D98E" stroke="#B98B3E" strokeWidth="1.2" />
      <path d="M57 52 C66 47 71 53 66 60 C62 63 58 61 56 58 Z" fill="#6BB39B" stroke="#265446" strokeWidth="1.5" />
      <ellipse cx="42" cy="61" rx="17" ry="16" fill={`url(#${bodyGrad})`} stroke="#265446" strokeWidth="1.8" />
      <ellipse cx="42" cy="63" rx="10.5" ry="12" fill={`url(#${bellyGrad})`} />
      <path d="M35 58 Q42 60.5 49 58 M34 64 Q42 66.5 50 64 M36 70 Q42 72 48 70" stroke="#B7CBBF" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <ellipse cx="29" cy="62" rx="4.5" ry="3.8" fill="#66B298" stroke="#265446" strokeWidth="1.5" />
      <ellipse cx="55" cy="62" rx="4.5" ry="3.8" fill="#66B298" stroke="#265446" strokeWidth="1.5" />
      <ellipse cx="31" cy="75" rx="6.5" ry="4" fill="#59A389" stroke="#265446" strokeWidth="1.6" />
      <ellipse cx="53" cy="75" rx="6.5" ry="4" fill="#59A389" stroke="#265446" strokeWidth="1.6" />
      <path d="M23 29 C16 26 15 34 21 37 Z" fill="#5CA88F" stroke="#265446" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M61 29 C68 26 69 34 63 37 Z" fill="#5CA88F" stroke="#265446" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M30 21 C26 14 27 8 31 9 C33 12 34 16 34 21 Z" fill={`url(#${hornGrad})`} stroke="#7C5B21" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M54 21 C58 14 57 8 53 9 C51 12 50 16 50 21 Z" fill={`url(#${hornGrad})`} stroke="#7C5B21" strokeWidth="1.4" strokeLinejoin="round" />
      <ellipse cx="42" cy="35" rx="21" ry="17.5" fill={`url(#${bodyGrad})`} stroke="#265446" strokeWidth="1.8" />
      <ellipse cx="36" cy="24.5" rx="7" ry="3" fill="#BFE7D7" opacity="0.45" />
      <circle cx="42" cy="21" r="2.6" fill="#F2D78C" stroke="#7C5B21" strokeWidth="1.1" />
      {mood === 'ecstatic' ? (
        <>
          <circle cx="32" cy="35" r="4.6" fill="#162623" />
          <circle cx="52" cy="35" r="4.6" fill="#162623" />
          <path d="M32 31.2 L33.1 33.9 L35.8 35 L33.1 36.1 L32 38.8 L30.9 36.1 L28.2 35 L30.9 33.9 Z" fill="#F8E49E" />
          <path d="M52 31.2 L53.1 33.9 L55.8 35 L53.1 36.1 L52 38.8 L50.9 36.1 L48.2 35 L50.9 33.9 Z" fill="#F8E49E" />
          <path d="M36 43 Q42 52 48 43 Z" fill="#D97E6B" stroke="#162623" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M16 18 L18 13 L20 18 L25 20 L20 22 L18 27 L16 22 L11 20 Z" fill="#E5C17B" />
          <path d="M66 14 L68 9 L70 14 L75 16 L70 18 L68 23 L66 18 L61 16 Z" fill="#E5C17B" />
        </>
      ) : (
        <>
          <path d="M27 36 Q32 30 37 36" fill="none" stroke="#162623" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M47 36 Q52 30 57 36" fill="none" stroke="#162623" strokeWidth="2.6" strokeLinecap="round" />
          <ellipse cx="26" cy="41" rx="3.8" ry="2.2" fill="#E69A8D" opacity="0.72" />
          <ellipse cx="58" cy="41" rx="3.8" ry="2.2" fill="#E69A8D" opacity="0.72" />
          <path d="M36 44 Q42 50 48 44" fill="none" stroke="#162623" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
};

/** Hexagonal lotus & jade medallion for any of the 8 Cultivation Realms. */
export const RealmBadgeEmblem: React.FC<{
  realm: RealmBadgeSpec;
  size: number;
  active?: boolean;
}> = ({ realm, size, active = false }) => {
  const petals = realm.id + 1;
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
      }}
    >
      <svg width={size} height={size} viewBox="0 0 80 80" fill="none">
        <polygon
          points="40,5 70,22 70,58 40,75 10,58 10,22"
          fill={active ? realm.accentHex : PALETTE.cream}
          stroke={PALETTE.gold}
          strokeWidth={active ? 3.2 : 2.2}
          strokeLinejoin="round"
        />
        <polygon
          points="40,12 63,25 63,55 40,68 17,55 17,25"
          fill={active ? '#FFFFFF22' : `${realm.accentHex}18`}
          stroke={realm.accentHex}
          strokeWidth={1.6}
        />
        {Array.from({ length: petals }).map((_, idx) => {
          const angle = (idx / petals) * Math.PI * 2 - Math.PI / 2;
          const cx = 40 + Math.cos(angle) * 14;
          const cy = 40 + Math.sin(angle) * 14;
          return (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={3.2}
              fill={active ? PALETTE.goldLight : realm.accentHex}
            />
          );
        })}
        <circle
          cx={40}
          cy={40}
          r={6.5}
          fill={active ? PALETTE.goldLight : realm.accentHex}
          stroke={PALETTE.goldDeep}
          strokeWidth={1.4}
        />
      </svg>
      <span
        style={{
          fontFamily: FONTS.sans,
          fontSize: Math.max(12, Math.round(size * 0.22)),
          fontWeight: 700,
          color: PALETTE.ink,
          letterSpacing: '0.02em',
          textAlign: 'center',
        }}
      >
        {realm.nameVi}
      </span>
    </div>
  );
};

/** Sunlit Celadon Porcelain misty backdrop with subtle parallax clouds. */
export const MistBackdrop: React.FC<{
  frame?: number;
  goldenBurst?: number;
}> = ({ frame = 0, goldenBurst = 0 }) => {
  const driftA = interpolate(frame, [0, 450], [-40, 50]);
  const driftB = interpolate(frame, [0, 450], [45, -45]);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: `radial-gradient(circle at 50% 24%, ${PALETTE.cream} 0%, ${PALETTE.mist} 48%, ${PALETTE.mistDeep} 100%)`,
        overflow: 'hidden',
      }}
    >
      {/* Subtle porcelain cloud ribbons */}
      <div
        style={{
          position: 'absolute',
          top: '10%',
          left: '-10%',
          width: '120%',
          height: '28%',
          borderRadius: '50%',
          background: 'radial-gradient(ellipse at center, rgba(249,251,250,0.75) 0%, rgba(249,251,250,0) 70%)',
          transform: `translateX(${driftA}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: '8%',
          left: '-15%',
          width: '130%',
          height: '34%',
          borderRadius: '50%',
          background: 'radial-gradient(ellipse at center, rgba(75,148,124,0.12) 0%, rgba(75,148,124,0) 72%)',
          transform: `translateX(${driftB}px)`,
        }}
      />
      {goldenBurst > 0 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(circle at 50% 45%, rgba(242,215,140,${0.65 * goldenBurst}) 0%, rgba(197,155,82,${0.25 * goldenBurst}) 40%, rgba(237,242,239,0) 75%)`,
          }}
        />
      )}
    </div>
  );
};

/** Hairline antique-gold editorial border with corner flourishes. */
export const AntiqueGoldFrame: React.FC<{ inset?: number }> = ({ inset = 28 }) => (
  <div
    style={{
      position: 'absolute',
      inset,
      border: `2px solid ${PALETTE.gold}`,
      borderRadius: 24,
      boxShadow: 'inset 0 0 0 6px rgba(249, 251, 250, 0.55)',
      pointerEvents: 'none',
    }}
  />
);

/** Crisp vector Google Play CTA pill without any emoji. */
export const GooglePlayBadge: React.FC<{
  label: string;
  sublabel?: string;
  scale?: number;
}> = ({ label, sublabel = 'GOOGLE PLAY', scale = 1 }) => (
  <div
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 18 * scale,
      padding: `${16 * scale}px ${32 * scale}px`,
      borderRadius: 999,
      background: `linear-gradient(135deg, ${PALETTE.ink} 0%, #203A34 100%)`,
      border: `2.5px solid ${PALETTE.gold}`,
      boxShadow: '0 14px 32px rgba(22, 38, 35, 0.22)',
    }}
  >
    <svg width={32 * scale} height={32 * scale} viewBox="0 0 28 28" fill="none">
      <polygon points="5,3 23,14 5,25" fill={PALETTE.goldLight} stroke={PALETTE.gold} strokeWidth={1.5} strokeLinejoin="round" />
      <polygon points="5,3 16,14 5,25" fill={PALETTE.jadeLight} opacity={0.75} />
    </svg>
    <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'left' }}>
      <span
        style={{
          fontFamily: FONTS.sans,
          fontSize: 13 * scale,
          fontWeight: 700,
          letterSpacing: '0.16em',
          color: PALETTE.goldLight,
        }}
      >
        {sublabel}
      </span>
      <span
        style={{
          fontFamily: FONTS.sans,
          fontSize: 22 * scale,
          fontWeight: 800,
          color: PALETTE.cream,
        }}
      >
        {label}
      </span>
    </div>
  </div>
);
