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

interface CascadeTileSpec {
  id: string;
  col: number;
  row: number;
  dir: TileDirection;
  tone: TileTone;
  launchFrame: number;
  frozen?: boolean;
}

const BOARD_TILES: readonly CascadeTileSpec[] = [
  { id: 't1', col: 0, row: 0, dir: 'up', tone: 'jade', launchFrame: 18 },
  { id: 't2', col: 1, row: 0, dir: 'right', tone: 'gold', launchFrame: 32 },
  { id: 't3', col: 2, row: 0, dir: 'up', tone: 'azure', launchFrame: 46, frozen: true },
  { id: 't4', col: 0, row: 1, dir: 'left', tone: 'violet', launchFrame: 60 },
  { id: 't5', col: 1, row: 1, dir: 'up', tone: 'jade', launchFrame: 72 },
  { id: 't6', col: 2, row: 1, dir: 'right', tone: 'gold', launchFrame: 84 },
  { id: 't7', col: 0, row: 2, dir: 'down', tone: 'azure', launchFrame: 96 },
  { id: 't8', col: 1, row: 2, dir: 'right', tone: 'jade', launchFrame: 106 },
  { id: 't9', col: 2, row: 2, dir: 'down', tone: 'violet', launchFrame: 116 },
];

const DIR_VECTOR: Record<TileDirection, [number, number]> = {
  up: [0, -1],
  right: [1, 0],
  down: [0, 1],
  left: [-1, 0],
};

/** Beat 1 (0..90): Misty Celadon Title Reveal */
const TitleRevealScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const emblemScale = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const titleIn = spring({ frame: frame - 10, fps, config: { damping: 16, stiffness: 110 } });
  const tileSpin = interpolate(frame, [0, 90], [-12, 10]);

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: '0 72px' }}>
      <div
        style={{
          transform: `scale(${emblemScale}) translateY(${interpolate(emblemScale, [0, 1], [40, 0])}px)`,
          marginBottom: 28,
        }}
      >
        <TieuNgocLongMark size={180} mood="happy" />
      </div>

      <div
        style={{
          opacity: titleIn,
          transform: `translateY(${interpolate(titleIn, [0, 1], [36, 0])}px)`,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            padding: '8px 26px',
            borderRadius: 999,
            background: 'rgba(249, 251, 250, 0.85)',
            border: `1.5px solid ${PALETTE.gold}`,
            fontFamily: FONTS.sans,
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: '0.18em',
            color: PALETTE.jadeDeep,
            marginBottom: 24,
          }}
        >
          THANH TỪ BÁT GIÁC
        </div>
        <h1
          style={{
            margin: 0,
            fontFamily: FONTS.display,
            fontSize: 92,
            lineHeight: 1.06,
            fontWeight: 800,
            color: PALETTE.ink,
            letterSpacing: '-0.02em',
          }}
        >
          Linh Tiễn
          <br />
          <span style={{ color: PALETTE.jade }}>Đột Phá</span>
        </h1>
        <p
          style={{
            marginTop: 24,
            fontFamily: FONTS.sans,
            fontSize: 32,
            fontWeight: 500,
            color: PALETTE.mutedText,
          }}
        >
          Rút Ngọc Bát Giác • Độ Kiếp Phi Thăng
        </p>
      </div>

      {/* Hero altar tile */}
      <div
        style={{
          marginTop: 64,
          padding: '44px 72px',
          borderRadius: 36,
          background: 'rgba(249, 251, 250, 0.88)',
          border: `2px solid ${PALETTE.gold}`,
          boxShadow: '0 28px 60px rgba(22, 38, 35, 0.14)',
          transform: `rotate(${tileSpin}deg) scale(${emblemScale})`,
        }}
      >
        <OctagonalJadeTile size={220} direction="up" tone="jade" highlight />
      </div>
    </AbsoluteFill>
  );
};

/** Beat 2 (90..215): Spring-Animated Jade Tile Launch Cascade */
const CascadeBoardScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const boardAppear = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const cellPitch = 210;
  const clearedCount = BOARD_TILES.filter((t) => frame >= t.launchFrame + 10).length;

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: '0 56px' }}>
      {/* Top HUD preview pill */}
      <div
        style={{
          position: 'absolute',
          top: 120,
          display: 'flex',
          alignItems: 'center',
          gap: 24,
          padding: '18px 36px',
          borderRadius: 999,
          background: PALETTE.cream,
          border: `2px solid ${PALETTE.gold}`,
          boxShadow: '0 14px 32px rgba(22, 38, 35, 0.1)',
          opacity: boardAppear,
        }}
      >
        <span style={{ fontFamily: FONTS.sans, fontSize: 28, fontWeight: 800, color: PALETTE.ink }}>
          KHAI THÔNG TRẬN PHÁP
        </span>
        <span
          style={{
            padding: '6px 18px',
            borderRadius: 999,
            background: PALETTE.jade,
            color: PALETTE.cream,
            fontFamily: FONTS.sans,
            fontSize: 24,
            fontWeight: 700,
          }}
        >
          Liên Kích x{Math.max(1, clearedCount)}
        </span>
      </div>

      {/* Isometric Altar Slab */}
      <div
        style={{
          position: 'relative',
          width: 760,
          height: 760,
          borderRadius: 48,
          background: 'linear-gradient(160deg, rgba(249,251,250,0.94) 0%, rgba(213,227,220,0.92) 100%)',
          border: `3px solid ${PALETTE.gold}`,
          boxShadow: '0 34px 72px rgba(22, 38, 35, 0.16)',
          transform: `scale(${boardAppear})`,
        }}
      >
        {BOARD_TILES.map((tile) => {
          const baseX = 70 + tile.col * cellPitch;
          const baseY = 70 + tile.row * cellPitch;
          const [vx, vy] = DIR_VECTOR[tile.dir];
          const flyProgress = interpolate(frame, [tile.launchFrame, tile.launchFrame + 24], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
            easing: Easing.in(Easing.cubic),
          });
          const prePulse =
            frame >= tile.launchFrame - 8 && frame < tile.launchFrame
              ? interpolate(frame, [tile.launchFrame - 8, tile.launchFrame], [1, 1.1])
              : 1;
          const tx = vx * flyProgress * 920;
          const ty = vy * flyProgress * 920;
          const opacity = interpolate(flyProgress, [0.45, 1], [1, 0], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          const thawed = tile.frozen && frame >= tile.launchFrame - 6;

          return (
            <div
              key={tile.id}
              style={{
                position: 'absolute',
                left: baseX,
                top: baseY,
                transform: `translate(${tx}px, ${ty}px) scale(${prePulse})`,
                opacity,
              }}
            >
              <OctagonalJadeTile
                size={185}
                direction={tile.dir}
                tone={tile.tone}
                frozen={tile.frozen && !thawed}
                highlight={frame >= tile.launchFrame - 8 && frame < tile.launchFrame + 6}
              />
            </div>
          );
        })}
      </div>

      {/* Bottom explanatory caption */}
      <div
        style={{
          position: 'absolute',
          bottom: 165,
          textAlign: 'center',
          opacity: boardAppear,
        }}
      >
        <div style={{ fontFamily: FONTS.display, fontSize: 46, fontWeight: 700, color: PALETTE.ink }}>
          Chạm Nhẹ — Phóng Linh Tiễn
        </div>
        <div style={{ fontFamily: FONTS.sans, fontSize: 28, color: PALETTE.mutedText, marginTop: 10 }}>
          Phá Băng Trụ • Xoay La Bàn • Giải Trận Cổ
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Beat 3 (215..315): 4-Tier Praise Escalation + Thanh Tụ Linh */
const PraiseEscalationScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const qiRatio = interpolate(frame, [0, 82], [0.22, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: '0 64px' }}>
      <div
        style={{
          fontFamily: FONTS.sans,
          fontSize: 26,
          fontWeight: 700,
          letterSpacing: '0.16em',
          color: PALETTE.jadeDeep,
          marginBottom: 26,
        }}
      >
        NHỊP ĐIỆU LIÊN KÍCH
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 26, width: '100%' }}>
        {PRAISE_TIERS.map((item, idx) => {
          const start = idx * 18;
          const pop = spring({ frame: frame - start, fps, config: { damping: 12, stiffness: 150 } });
          const isFinal = item.tier === 4;
          return (
            <div
              key={item.tier}
              style={{
                transform: `scale(${pop}) translateX(${interpolate(pop, [0, 1], [-80, 0])}px)`,
                opacity: pop,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: isFinal ? '34px 44px' : '26px 40px',
                borderRadius: 28,
                background: isFinal
                  ? `linear-gradient(135deg, ${PALETTE.ink} 0%, #24473E 100%)`
                  : PALETTE.cream,
                border: `2.5px solid ${isFinal ? PALETTE.goldLight : item.accent}`,
                boxShadow: '0 18px 42px rgba(22, 38, 35, 0.14)',
              }}
            >
              <span
                style={{
                  fontFamily: FONTS.display,
                  fontSize: isFinal ? 64 : 50,
                  fontWeight: 800,
                  color: isFinal ? PALETTE.goldLight : item.accent,
                }}
              >
                {item.labelVi}
              </span>
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 28,
                  fontWeight: 700,
                  color: isFinal ? PALETTE.cream : PALETTE.mutedText,
                }}
              >
                Combo x{item.tier * 2}
              </span>
            </div>
          );
        })}
      </div>

      {/* Thanh Tụ Linh */}
      <div
        style={{
          marginTop: 56,
          width: '100%',
          padding: '28px 34px',
          borderRadius: 28,
          background: PALETTE.cream,
          border: `2px solid ${PALETTE.gold}`,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontFamily: FONTS.sans,
            fontSize: 26,
            fontWeight: 700,
            color: PALETTE.ink,
            marginBottom: 14,
          }}
        >
          <span>THANH TỤ LINH</span>
          <span style={{ color: PALETTE.goldDeep }}>{Math.round(qiRatio * 100)}%</span>
        </div>
        <div
          style={{
            height: 28,
            borderRadius: 999,
            background: '#DCE7E1',
            overflow: 'hidden',
            border: '1px solid #B9CBC2',
          }}
        >
          <div
            style={{
              width: `${qiRatio * 100}%`,
              height: '100%',
              borderRadius: 999,
              background: `linear-gradient(90deg, ${PALETTE.jade} 0%, ${PALETTE.goldLight} 100%)`,
            }}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Beat 4 (315..390): Golden Breakthrough Light Pillar & 8 Cultivation Realms */
const BreakthroughScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const burst = spring({ frame, fps, config: { damping: 14, stiffness: 110 } });
  const pillarWidth = interpolate(burst, [0, 1], [60, 420]);

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: '0 48px' }}>
      {/* Golden Light Pillar */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          width: pillarWidth,
          background:
            'linear-gradient(90deg, rgba(242,215,140,0) 0%, rgba(242,215,140,0.48) 50%, rgba(242,215,140,0) 100%)',
        }}
      />

      <div style={{ textAlign: 'center', transform: `scale(${burst})`, zIndex: 2 }}>
        <div
          style={{
            fontFamily: FONTS.sans,
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: '0.2em',
            color: PALETTE.goldDeep,
            marginBottom: 14,
          }}
        >
          CỔNG ĐỘ KIẾP KHAI MỞ
        </div>
        <h2
          style={{
            margin: 0,
            fontFamily: FONTS.display,
            fontSize: 72,
            fontWeight: 800,
            color: PALETTE.ink,
          }}
        >
          Độ Kiếp Thành Công
        </h2>
        <p style={{ fontFamily: FONTS.sans, fontSize: 30, color: PALETTE.mutedText, marginTop: 14 }}>
          8 Cảnh Giới Tu Tiên — Từ Luyện Khí Tới Phi Thăng
        </p>
      </div>

      <div
        style={{
          marginTop: 54,
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 28,
          zIndex: 2,
          padding: '34px 28px',
          borderRadius: 34,
          background: 'rgba(249, 251, 250, 0.9)',
          border: `2px solid ${PALETTE.gold}`,
        }}
      >
        {REALM_SPECS.map((realm, idx) => {
          const itemSpring = spring({
            frame: frame - idx * 4,
            fps,
            config: { damping: 14, stiffness: 140 },
          });
          return (
            <div key={realm.id} style={{ transform: `scale(${itemSpring})`, opacity: itemSpring }}>
              <RealmBadgeEmblem realm={realm} size={118} active={idx === 7} />
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/** Beat 5 (390..450): Google Play CTA End-Card */
const EndCardScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cardIn = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const pulse = 1 + Math.sin(frame * 0.16) * 0.025;

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: '0 64px' }}>
      <div
        style={{
          width: '100%',
          padding: '64px 48px',
          borderRadius: 42,
          background: PALETTE.cream,
          border: `3px solid ${PALETTE.gold}`,
          boxShadow: '0 32px 72px rgba(22, 38, 35, 0.18)',
          textAlign: 'center',
          transform: `scale(${cardIn})`,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', gap: 28, alignItems: 'center', marginBottom: 32 }}>
          <OctagonalJadeTile size={156} direction="up" tone="jade" highlight />
          <TieuNgocLongMark size={156} mood="ecstatic" />
        </div>
        <h2
          style={{
            margin: 0,
            fontFamily: FONTS.display,
            fontSize: 74,
            fontWeight: 800,
            color: PALETTE.ink,
          }}
        >
          Linh Tiễn Đột Phá
        </h2>
        <p
          style={{
            fontFamily: FONTS.sans,
            fontSize: 30,
            color: PALETTE.mutedText,
            marginTop: 14,
            marginBottom: 44,
          }}
        >
          Thư Giãn • Trí Tuệ • Chơi Offline
        </p>
        <div style={{ transform: `scale(${pulse})` }}>
          <GooglePlayBadge label="Tải Miễn Phí Ngay" sublabel="CH PLAY ANDROID" scale={1.35} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const Trailer9x16: React.FC = () => {
  const frame = useCurrentFrame();
  const goldenBurst = interpolate(frame, [310, 345, 390], [0, 1, 0.2], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <MistBackdrop frame={frame} goldenBurst={goldenBurst} />
      <AntiqueGoldFrame inset={30} />

      <Sequence from={0} durationInFrames={90}>
        <TitleRevealScene />
      </Sequence>
      <Sequence from={90} durationInFrames={125}>
        <CascadeBoardScene />
      </Sequence>
      <Sequence from={215} durationInFrames={100}>
        <PraiseEscalationScene />
      </Sequence>
      <Sequence from={315} durationInFrames={75}>
        <BreakthroughScene />
      </Sequence>
      <Sequence from={390} durationInFrames={60}>
        <EndCardScene />
      </Sequence>
    </AbsoluteFill>
  );
};
