import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {
  AntiqueGoldFrame,
  FONTS,
  GooglePlayBadge,
  MistBackdrop,
  OctagonalJadeTile,
  PALETTE,
  PRAISE_TIERS,
  REALM_SPECS,
  RealmBadgeEmblem,
  TieuNgocLongMark,
  type TileDirection,
  type TileTone,
} from './CeladonKit';

interface PromoTileSpec {
  id: string;
  col: number;
  row: number;
  dir: TileDirection;
  tone: TileTone;
  launchFrame: number;
  frozen?: boolean;
  sealed?: boolean;
}

const PROMO_TILES: readonly PromoTileSpec[] = [
  { id: 'p1', col: 0, row: 0, dir: 'up', tone: 'jade', launchFrame: 16 },
  { id: 'p2', col: 1, row: 0, dir: 'up', tone: 'gold', launchFrame: 28 },
  { id: 'p3', col: 2, row: 0, dir: 'right', tone: 'azure', launchFrame: 40, frozen: true },
  { id: 'p4', col: 0, row: 1, dir: 'left', tone: 'violet', launchFrame: 52 },
  { id: 'p5', col: 1, row: 1, dir: 'right', tone: 'jade', launchFrame: 64 },
  { id: 'p6', col: 2, row: 1, dir: 'down', tone: 'gold', launchFrame: 76 },
  { id: 'p7', col: 0, row: 2, dir: 'down', tone: 'azure', launchFrame: 88 },
  { id: 'p8', col: 1, row: 2, dir: 'right', tone: 'jade', launchFrame: 98 },
  { id: 'p9', col: 2, row: 2, dir: 'up', tone: 'violet', launchFrame: 108, sealed: true },
];

const DIR_VECTOR: Record<TileDirection, [number, number]> = {
  up: [0, -1],
  right: [1, 0],
  down: [0, 1],
  left: [-1, 0],
};

/** Beat 1 (0..105): Widescreen Celadon Sanctuary Reveal */
const WidescreenHeroScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const slideLeft = spring({ frame, fps, config: { damping: 16, stiffness: 110 } });
  const altarScale = spring({ frame: frame - 8, fps, config: { damping: 14, stiffness: 120 } });
  const hoverY = Math.sin(frame * 0.08) * 10;

  return (
    <AbsoluteFill
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 120px',
      }}
    >
      {/* Left editorial copy */}
      <div
        style={{
          maxWidth: 880,
          opacity: slideLeft,
          transform: `translateX(${interpolate(slideLeft, [0, 1], [-60, 0])}px)`,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 14,
            padding: '10px 26px',
            borderRadius: 999,
            background: PALETTE.cream,
            border: `1.8px solid ${PALETTE.gold}`,
            marginBottom: 28,
          }}
        >
          <span
            style={{
              fontFamily: FONTS.sans,
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: '0.18em',
              color: PALETTE.jadeDeep,
            }}
          >
            THANH TỪ BÁT GIÁC • 3D PUZZLE TU TIÊN
          </span>
        </div>

        <h1
          style={{
            margin: 0,
            fontFamily: FONTS.display,
            fontSize: 106,
            lineHeight: 1.05,
            fontWeight: 800,
            color: PALETTE.ink,
          }}
        >
          Linh Tiễn <span style={{ color: PALETTE.jade }}>Đột Phá</span>
        </h1>
        <p
          style={{
            fontFamily: FONTS.sans,
            fontSize: 34,
            lineHeight: 1.45,
            color: PALETTE.mutedText,
            marginTop: 26,
            marginBottom: 38,
          }}
        >
          Chạm nhẹ để phóng Linh Tiễn ngọc bích, khai thông trận pháp bát giác và độ kiếp qua 8 cảnh giới.
        </p>

        <div style={{ display: 'flex', gap: 20 }}>
          {['Bát Giác Ngọc Khí', '8 Cảnh Giới', 'Chơi Offline'].map((pill) => (
            <div
              key={pill}
              style={{
                padding: '14px 28px',
                borderRadius: 16,
                background: 'rgba(249, 251, 250, 0.9)',
                border: `1.5px solid ${PALETTE.jade}`,
                fontFamily: FONTS.sans,
                fontSize: 24,
                fontWeight: 700,
                color: PALETTE.ink,
              }}
            >
              {pill}
            </div>
          ))}
        </div>
      </div>

      {/* Right sculptural altar cluster */}
      <div
        style={{
          position: 'relative',
          width: 640,
          height: 640,
          borderRadius: 48,
          background: 'rgba(249, 251, 250, 0.92)',
          border: `3px solid ${PALETTE.gold}`,
          boxShadow: '0 36px 80px rgba(22, 38, 35, 0.16)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          transform: `scale(${altarScale}) translateY(${hoverY}px)`,
        }}
      >
        <OctagonalJadeTile size={290} direction="up" tone="jade" highlight />
        <div style={{ position: 'absolute', bottom: 26, right: 28 }}>
          <TieuNgocLongMark size={165} mood="happy" />
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Beat 2 (105..245): Interactive Board Cascade + Praise Ladder */
const WidescreenGameplayScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const cellPitch = 185;
  const clearedCount = PROMO_TILES.filter((t) => frame >= t.launchFrame + 10).length;

  return (
    <AbsoluteFill
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 110px',
      }}
    >
      {/* Left 3x3 Board */}
      <div
        style={{
          position: 'relative',
          width: 650,
          height: 650,
          borderRadius: 44,
          background: 'linear-gradient(155deg, rgba(249,251,250,0.95) 0%, rgba(213,227,220,0.92) 100%)',
          border: `3px solid ${PALETTE.gold}`,
          boxShadow: '0 32px 72px rgba(22, 38, 35, 0.16)',
          transform: `scale(${enter})`,
        }}
      >
        {PROMO_TILES.map((tile) => {
          const baseX = 56 + tile.col * cellPitch;
          const baseY = 56 + tile.row * cellPitch;
          const [vx, vy] = DIR_VECTOR[tile.dir];
          const fly = interpolate(frame, [tile.launchFrame, tile.launchFrame + 24], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
            easing: Easing.in(Easing.cubic),
          });
          const tx = vx * fly * 780;
          const ty = vy * fly * 780;
          const opacity = interpolate(fly, [0.45, 1], [1, 0], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          const thawed = tile.frozen && frame >= tile.launchFrame - 6;
          const unsealed = tile.sealed && frame >= tile.launchFrame - 8;

          return (
            <div
              key={tile.id}
              style={{
                position: 'absolute',
                left: baseX,
                top: baseY,
                transform: `translate(${tx}px, ${ty}px)`,
                opacity,
              }}
            >
              <OctagonalJadeTile
                size={164}
                direction={tile.dir}
                tone={tile.tone}
                frozen={tile.frozen && !thawed}
                sealed={tile.sealed && !unsealed}
                highlight={frame >= tile.launchFrame - 8 && frame < tile.launchFrame + 8}
              />
            </div>
          );
        })}
      </div>

      {/* Right Praise Ladder & Qi Bar */}
      <div style={{ width: 920, display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontFamily: FONTS.display, fontSize: 58, color: PALETTE.ink }}>
            Liên Kích Tinh Tế — Tụ Linh Đột Phá
          </h2>
          <span
            style={{
              padding: '10px 24px',
              borderRadius: 999,
              background: PALETTE.jade,
              color: PALETTE.cream,
              fontFamily: FONTS.sans,
              fontSize: 26,
              fontWeight: 800,
            }}
          >
            x{Math.max(1, clearedCount)}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
          {PRAISE_TIERS.map((tier, idx) => {
            const tierIn = spring({
              frame: frame - (16 + idx * 20),
              fps,
              config: { damping: 12, stiffness: 140 },
            });
            const isTop = tier.tier === 4;
            return (
              <div
                key={tier.tier}
                style={{
                  opacity: tierIn,
                  transform: `scale(${tierIn})`,
                  padding: '26px 30px',
                  borderRadius: 24,
                  background: isTop
                    ? `linear-gradient(135deg, ${PALETTE.ink} 0%, #24473E 100%)`
                    : PALETTE.cream,
                  border: `2.5px solid ${isTop ? PALETTE.goldLight : tier.accent}`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span
                  style={{
                    fontFamily: FONTS.display,
                    fontSize: 44,
                    fontWeight: 800,
                    color: isTop ? PALETTE.goldLight : tier.accent,
                  }}
                >
                  {tier.labelVi}
                </span>
                <span
                  style={{
                    fontFamily: FONTS.sans,
                    fontSize: 24,
                    fontWeight: 700,
                    color: isTop ? PALETTE.cream : PALETTE.mutedText,
                  }}
                >
                  {tier.labelEn}
                </span>
              </div>
            );
          })}
        </div>

        <div
          style={{
            marginTop: 10,
            padding: '24px 30px',
            borderRadius: 24,
            background: PALETTE.cream,
            border: `2px solid ${PALETTE.gold}`,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontFamily: FONTS.sans,
              fontSize: 24,
              fontWeight: 700,
              color: PALETTE.ink,
              marginBottom: 12,
            }}
          >
            <span>THANH TỤ LINH (QI BAR)</span>
            <span style={{ color: PALETTE.goldDeep }}>ĐỘ KIẾP SẴN SÀNG</span>
          </div>
          <div style={{ height: 22, borderRadius: 999, background: '#DCE7E1', overflow: 'hidden' }}>
            <div
              style={{
                width: `${interpolate(frame, [0, 110], [20, 100], { extrapolateRight: 'clamp' })}%`,
                height: '100%',
                borderRadius: 999,
                background: `linear-gradient(90deg, ${PALETTE.jade} 0%, ${PALETTE.goldLight} 100%)`,
              }}
            />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Beat 3 (245..365): 8 Cultivation Realms Gallery & Breakthrough Pillar */
const WidescreenRealmsScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const headerIn = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: '0 96px' }}>
      <div style={{ textAlign: 'center', opacity: headerIn, marginBottom: 42 }}>
        <div
          style={{
            fontFamily: FONTS.sans,
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: '0.2em',
            color: PALETTE.goldDeep,
            marginBottom: 12,
          }}
        >
          CỔNG ĐỘ KIẾP • 8 CẢNH GIỚI TU TIÊN
        </div>
        <h2 style={{ margin: 0, fontFamily: FONTS.display, fontSize: 72, color: PALETTE.ink }}>
          Tiên Đồ Thăng Cảnh
        </h2>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(8, 1fr)',
          gap: 24,
          width: '100%',
          padding: '44px 36px',
          borderRadius: 36,
          background: 'rgba(249, 251, 250, 0.94)',
          border: `3px solid ${PALETTE.gold}`,
          boxShadow: '0 28px 64px rgba(22, 38, 35, 0.14)',
        }}
      >
        {REALM_SPECS.map((realm, idx) => {
          const itemSpring = spring({
            frame: frame - idx * 5,
            fps,
            config: { damping: 14, stiffness: 135 },
          });
          return (
            <div key={realm.id} style={{ transform: `scale(${itemSpring})`, opacity: itemSpring }}>
              <RealmBadgeEmblem realm={realm} size={136} active={idx === 7} />
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/** Beat 4 (365..450): Widescreen Google Play CTA End-Card */
const WidescreenEndCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cardIn = spring({ frame, fps, config: { damping: 15, stiffness: 120 } });

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: '0 120px' }}>
      <div
        style={{
          width: '100%',
          padding: '64px 80px',
          borderRadius: 42,
          background: PALETTE.cream,
          border: `3px solid ${PALETTE.gold}`,
          boxShadow: '0 32px 72px rgba(22, 38, 35, 0.18)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          transform: `scale(${cardIn})`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 36 }}>
          <OctagonalJadeTile size={180} direction="up" tone="jade" highlight />
          <div>
            <h2 style={{ margin: 0, fontFamily: FONTS.display, fontSize: 72, color: PALETTE.ink }}>
              Linh Tiễn Đột Phá
            </h2>
            <p style={{ fontFamily: FONTS.sans, fontSize: 30, color: PALETTE.mutedText, margin: '10px 0 0' }}>
              Jade Glide: Arrow Puzzle • Celadon Puzzle
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
          <TieuNgocLongMark size={150} mood="ecstatic" />
          <GooglePlayBadge label="Tải Miễn Phí" sublabel="GOOGLE PLAY STORE" scale={1.2} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const Promo16x9: React.FC = () => {
  const frame = useCurrentFrame();
  const goldenBurst = interpolate(frame, [240, 290, 365], [0, 0.9, 0.15], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <MistBackdrop frame={frame} goldenBurst={goldenBurst} />
      <AntiqueGoldFrame inset={26} />

      <Sequence from={0} durationInFrames={105}>
        <WidescreenHeroScene />
      </Sequence>
      <Sequence from={105} durationInFrames={140}>
        <WidescreenGameplayScene />
      </Sequence>
      <Sequence from={245} durationInFrames={120}>
        <WidescreenRealmsScene />
      </Sequence>
      <Sequence from={365} durationInFrames={85}>
        <WidescreenEndCard />
      </Sequence>
    </AbsoluteFill>
  );
};
