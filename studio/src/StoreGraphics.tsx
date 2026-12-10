import React from 'react';
import { AbsoluteFill } from 'remotion';
import {
  AntiqueGoldFrame,
  FONTS,
  MistBackdrop,
  OctagonalJadeTile,
  PALETTE,
  REALM_SPECS,
  TieuNgocLongMark,
} from './CeladonKit';

/**
 * 512x512 Google Play Store Launcher App Icon:
 * Sculptural celadon jade octagonal tile + brushed antique-gold double chevron + subtle mist glow.
 */
export const AppIcon512: React.FC = () => {
  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 36% 24%, #F9FBFA 0%, #DFECE5 54%, #BBD2C7 100%)',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      {/* Subtle porcelain aura */}
      <div
        style={{
          position: 'absolute',
          width: 410,
          height: 410,
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(242,215,140,0.42) 0%, rgba(75,148,124,0.12) 55%, rgba(255,255,255,0) 75%)',
        }}
      />

      {/* Hairline antique gold circular medallion ring */}
      <svg
        width={452}
        height={452}
        viewBox="0 0 452 452"
        fill="none"
        style={{ position: 'absolute' }}
      >
        <circle
          cx="226"
          cy="226"
          r="214"
          stroke={PALETTE.gold}
          strokeWidth="3"
          strokeOpacity="0.65"
        />
        <circle
          cx="226"
          cy="226"
          r="202"
          stroke={PALETTE.cream}
          strokeWidth="2"
          strokeOpacity="0.85"
        />
      </svg>

      {/* Center hero octagonal celadon tile */}
      <div style={{ transform: 'translateY(-4px)' }}>
        <OctagonalJadeTile size={356} direction="up" tone="jade" highlight />
      </div>
    </AbsoluteFill>
  );
};

/**
 * 1024x500 Google Play Feature Graphic:
 * Calligraphy-serif display title, octagonal jade altar cluster & Tiểu Ngọc Long mark.
 */
export const FeatureGraphic1024: React.FC = () => {
  return (
    <AbsoluteFill>
      <MistBackdrop frame={120} goldenBurst={0.22} />
      <AntiqueGoldFrame inset={16} />

      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 62px',
        }}
      >
        {/* Left: Editorial Calligraphy-Serif Title */}
        <div style={{ maxWidth: 500 }}>
          <div
            style={{
              display: 'inline-block',
              padding: '6px 18px',
              borderRadius: 999,
              background: 'rgba(249, 251, 250, 0.92)',
              border: `1.5px solid ${PALETTE.gold}`,
              fontFamily: FONTS.sans,
              fontSize: 13,
              fontWeight: 800,
              letterSpacing: '0.18em',
              color: PALETTE.jadeDeep,
              marginBottom: 16,
            }}
          >
            THANH TỪ BÁT GIÁC
          </div>

          <h1
            style={{
              margin: 0,
              fontFamily: FONTS.display,
              fontSize: 64,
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
              marginTop: 14,
              marginBottom: 22,
              fontFamily: FONTS.sans,
              fontSize: 20,
              fontWeight: 600,
              color: PALETTE.mutedText,
            }}
          >
            Jade Glide: Arrow Puzzle • 8 Cảnh Giới Tu Tiên
          </p>

          {/* 8 Realm color jewel dots */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {REALM_SPECS.map((realm) => (
              <div
                key={realm.id}
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 4,
                  transform: 'rotate(45deg)',
                  background: realm.accentHex,
                  border: `1.5px solid ${PALETTE.gold}`,
                }}
              />
            ))}
          </div>
        </div>

        {/* Right: Octagonal Jade Altar + Tiểu Ngọc Long */}
        <div
          style={{
            position: 'relative',
            width: 390,
            height: 360,
            borderRadius: 32,
            background: 'rgba(249, 251, 250, 0.9)',
            border: `2.5px solid ${PALETTE.gold}`,
            boxShadow: '0 24px 52px rgba(22, 38, 35, 0.16)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div style={{ position: 'absolute', left: 32, top: 44, transform: 'rotate(-8deg)' }}>
            <OctagonalJadeTile size={156} direction="right" tone="azure" frozen />
          </div>
          <div style={{ position: 'absolute', left: 108, top: 88, zIndex: 2 }}>
            <OctagonalJadeTile size={184} direction="up" tone="jade" highlight />
          </div>
          <div style={{ position: 'absolute', right: 20, top: 34, transform: 'rotate(10deg)' }}>
            <OctagonalJadeTile size={126} direction="down" tone="gold" />
          </div>
          <div style={{ position: 'absolute', right: 16, bottom: 14, zIndex: 3 }}>
            <TieuNgocLongMark size={136} mood="ecstatic" />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
