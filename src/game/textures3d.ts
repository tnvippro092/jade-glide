import * as THREE from 'three';
import type { ThemeDef } from './catalog';
import type { ThemeId, TileColor } from './types';

export interface SkyPalette {
  zenithHex: number;
  horizonHex: number;
  lowerMistHex: number;
  sunHex: number;
  mistTintHex: number;
  fogHex: number;
  sunDir: readonly [number, number, number];
}

const SKY_PALETTES: Record<ThemeId, SkyPalette> = {
  jade: {
    zenithHex: 0x266c73,
    horizonHex: 0x8cc9be,
    lowerMistHex: 0xd6eae1,
    sunHex: 0xfff3c9,
    mistTintHex: 0xeaf6ef,
    fogHex: 0xbfe0d6,
    sunDir: [0.34, -0.66, -0.67],
  },
  azure: {
    zenithHex: 0x1e548a,
    horizonHex: 0x7cb9e3,
    lowerMistHex: 0xcbe4f4,
    sunHex: 0xfff7dc,
    mistTintHex: 0xe6f4fc,
    fogHex: 0xb7d8ee,
    sunDir: [0.36, -0.65, -0.67],
  },
  gold: {
    zenithHex: 0x455880,
    horizonHex: 0xe3b676,
    lowerMistHex: 0xf4dec0,
    sunHex: 0xfff1b0,
    mistTintHex: 0xfbf0d8,
    fogHex: 0xe8d3b2,
    sunDir: [0.30, -0.64, -0.71],
  },
  violet: {
    zenithHex: 0x3a2c66,
    horizonHex: 0xa683c4,
    lowerMistHex: 0xded2ee,
    sunHex: 0xffe9f6,
    mistTintHex: 0xf0e4fa,
    fogHex: 0xcfc0e2,
    sunDir: [0.32, -0.66, -0.68],
  },
  crimson: {
    zenithHex: 0x4e2538,
    horizonHex: 0xd47d67,
    lowerMistHex: 0xf0d1c4,
    sunHex: 0xffe0a6,
    mistTintHex: 0xf8e2d8,
    fogHex: 0xdfb8ac,
    sunDir: [0.35, -0.65, -0.67],
  },
  indigo: {
    zenithHex: 0x1a2652,
    horizonHex: 0x5c75b2,
    lowerMistHex: 0xbccbe8,
    sunHex: 0xfff0c4,
    mistTintHex: 0xdbe5f7,
    fogHex: 0xa2b6db,
    sunDir: [0.34, -0.65, -0.68],
  },
  celestial: {
    zenithHex: 0x3b7680,
    horizonHex: 0xa5d1cb,
    lowerMistHex: 0xe2f0eb,
    sunHex: 0xfff8df,
    mistTintHex: 0xf2faf7,
    fogHex: 0xcce3de,
    sunDir: [0.32, -0.66, -0.68],
  },
  prismatic: {
    zenithHex: 0x2c637d,
    horizonHex: 0xd8b885,
    lowerMistHex: 0xcbe5dd,
    sunHex: 0xfff4c6,
    mistTintHex: 0xf4f0e0,
    fogHex: 0xcbdcd4,
    sunDir: [0.33, -0.65, -0.68],
  },
};

/** Resolve the atmospheric 3-stop Xianxia sky & mist palette for any Realm theme. */
export function getSkyPalette(themeId: ThemeId): SkyPalette {
  return SKY_PALETTES[themeId] ?? SKY_PALETTES.jade;
}

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  uniforms: {
    uZenith: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uLowerMist: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uMistTint: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uTime: { value: number };
  };
  dispose: () => void;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uLowerMist;
  uniform vec3 uSunColor;
  uniform vec3 uMistTint;
  uniform vec3 uSunDir;
  uniform float uTime;

  varying vec3 vDir;

  void main() {
    vec3 dir = normalize(vDir + vec3(1e-5));

    // Project onto a tilted Xianxia horizon axis calibrated for the 62-deg elevated camera
    // so zenith, sunlit horizon band, and lower cloud-sea mist all frame the vista richly.
    vec3 skyAxis = normalize(vec3(0.0, 0.38, -0.925));
    float proj = dot(dir, skyAxis);
    float skyT = smoothstep(-0.26, 0.44, proj);

    // 3-stop atmospheric sky gradient: lower cloud-sea mist -> warm sunlit horizon -> deep zenith
    vec3 lowerToHorizon = mix(uLowerMist, uHorizon, smoothstep(0.0, 0.52, skyT));
    vec3 col = mix(lowerToHorizon, uZenith, smoothstep(0.42, 1.0, skyT));

    // Luminous horizon mist glow belt behind the distant karst peaks
    float horizonBand = exp(-pow((skyT - 0.46) * 4.2, 2.0));
    col = mix(col, uMistTint, horizonBand * 0.28);

    // Soft drifting mist shimmer waves across the upper-mid cloud sea
    float driftA = sin(dir.x * 7.5 + uTime * 0.14 + sin(dir.z * 5.0 - uTime * 0.08));
    float driftB = cos(dir.x * 13.0 - uTime * 0.11 + dir.z * 8.5);
    float mistWave = smoothstep(0.15, 0.95, 0.5 + 0.35 * driftA + 0.15 * driftB);
    float mistMask = smoothstep(0.02, 0.32, skyT) * (1.0 - smoothstep(0.54, 0.88, skyT));
    col = mix(col, uMistTint, mistWave * mistMask * 0.20);

    // Glowing sunlit disc + atmospheric Mie halo in upper-right sky
    vec3 sunDir = normalize(uSunDir + vec3(1e-5));
    float sunDot = clamp(dot(dir, sunDir), 0.0, 1.0);
    float sunHalo = pow(max(0.0001, sunDot), 7.0) * 0.34;
    float sunCore = pow(max(0.0001, sunDot), 96.0) * 0.52;
    float sunDisc = smoothstep(0.9965, 0.9992, sunDot) * 0.65;
    col += uSunColor * (sunHalo + sunCore + sunDisc);

    // Gentle sunlit golden haze bleed along the sun azimuth near the horizon
    float sunAzimuthGlow = pow(max(0.0001, sunDot), 3.0) * horizonBand * 0.18;
    col += uSunColor * sunAzimuthGlow;

    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * Create a lightweight sunlit Xianxia Sky Dome on a BackSide sphere (radius 95).
 * Works cleanly in both browser WebGL and headless Node tests.
 */
export function createSkyDome(theme: ThemeDef): SkyDomeHandle {
  const pal = getSkyPalette(theme.id);
  const uniforms = {
    uZenith: { value: new THREE.Color(pal.zenithHex) },
    uHorizon: { value: new THREE.Color(pal.horizonHex) },
    uLowerMist: { value: new THREE.Color(pal.lowerMistHex) },
    uSunColor: { value: new THREE.Color(pal.sunHex) },
    uMistTint: { value: new THREE.Color(pal.mistTintHex) },
    uSunDir: {
      value: new THREE.Vector3(pal.sunDir[0], pal.sunDir[1], pal.sunDir[2]).normalize(),
    },
    uTime: { value: 0 },
  };

  const geometry = new THREE.SphereGeometry(95, 36, 24);
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;

  return {
    mesh,
    material,
    uniforms,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** Update an active SkyDome's shader uniforms to match a new Realm theme. */
export function updateSkyTheme(skyDome: SkyDomeHandle | null, theme: ThemeDef): void {
  if (!skyDome) return;
  const pal = getSkyPalette(theme.id);
  skyDome.uniforms.uZenith.value.setHex(pal.zenithHex);
  skyDome.uniforms.uHorizon.value.setHex(pal.horizonHex);
  skyDome.uniforms.uLowerMist.value.setHex(pal.lowerMistHex);
  skyDome.uniforms.uSunColor.value.setHex(pal.sunHex);
  skyDome.uniforms.uMistTint.value.setHex(pal.mistTintHex);
  skyDome.uniforms.uSunDir.value
    .set(pal.sunDir[0], pal.sunDir[1], pal.sunDir[2])
    .normalize();
}

function makeSeededRand(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function createCanvas2D(
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

interface TileTexturePalette {
  seed: number;
  baseCenter: string;
  baseEdge: string;
  cloudTint: string;
  veinPrimary: string;
  veinHighlight: string;
  rimHighlight: string;
  innerBorder: string;
}

const TILE_TEXTURE_PALETTES: Record<TileColor, TileTexturePalette> = {
  jade: {
    seed: 0x4b947c11,
    baseCenter: '#f6fcf9',
    baseEdge: '#cfdfd7',
    cloudTint: 'rgba(182, 224, 206, 0.26)',
    veinPrimary: 'rgba(128, 178, 158, 0.34)',
    veinHighlight: 'rgba(255, 255, 250, 0.56)',
    rimHighlight: 'rgba(248, 255, 249, 0.72)',
    innerBorder: 'rgba(130, 172, 154, 0.32)',
  },
  azure: {
    seed: 0x5c93b822,
    baseCenter: '#f5fafe',
    baseEdge: '#cddce8',
    cloudTint: 'rgba(184, 214, 238, 0.28)',
    veinPrimary: 'rgba(124, 162, 194, 0.34)',
    veinHighlight: 'rgba(248, 253, 255, 0.58)',
    rimHighlight: 'rgba(242, 250, 255, 0.72)',
    innerBorder: 'rgba(120, 156, 186, 0.32)',
  },
  gold: {
    seed: 0xd4a14e33,
    baseCenter: '#fffcf2',
    baseEdge: '#e6d8bc',
    cloudTint: 'rgba(246, 222, 168, 0.28)',
    veinPrimary: 'rgba(196, 158, 98, 0.34)',
    veinHighlight: 'rgba(255, 252, 236, 0.62)',
    rimHighlight: 'rgba(255, 250, 232, 0.76)',
    innerBorder: 'rgba(184, 146, 86, 0.34)',
  },
  violet: {
    seed: 0x8e6d9844,
    baseCenter: '#fbf7fe',
    baseEdge: '#dcd0e6',
    cloudTint: 'rgba(216, 194, 234, 0.28)',
    veinPrimary: 'rgba(158, 128, 180, 0.34)',
    veinHighlight: 'rgba(255, 248, 255, 0.58)',
    rimHighlight: 'rgba(252, 244, 255, 0.72)',
    innerBorder: 'rgba(148, 120, 170, 0.32)',
  },
};

/**
 * Carved Veined Jade / Imperial Gemstone Albedo Map per TileColor.
 * Designed as a luminous high-value stone map so it multiplies cleanly with each Realm's tileColors.
 */
export function createJadeTileAlbedoTexture(color: TileColor): THREE.CanvasTexture | null {
  const size = 256;
  const surface = createCanvas2D(size, size);
  if (!surface) return null;
  const { canvas, ctx } = surface;
  const pal = TILE_TEXTURE_PALETTES[color];
  const rand = makeSeededRand(pal.seed);

  // Translucent nephrite radial core glow (bright inner core, subtly deeper edge)
  const radGrad = ctx.createRadialGradient(
    size * 0.46,
    size * 0.42,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.72,
  );
  radGrad.addColorStop(0, pal.baseCenter);
  radGrad.addColorStop(0.68, '#ecf2ef');
  radGrad.addColorStop(1, pal.baseEdge);
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, size, size);

  // Soft cloudy jade mineral mottling patches
  for (let i = 0; i < 18; i += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 24 + rand() * 58;
    const cloud = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    cloud.addColorStop(0, pal.cloudTint);
    cloud.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cloud;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Organic flowing gemstone mineral veins (paired dark crease + translucent white highlight)
  for (let i = 0; i < 16; i += 1) {
    let x = rand() * size;
    let y = rand() * size;
    const pts: Array<[number, number]> = [[x, y]];
    const angleBase = rand() * Math.PI * 2;
    for (let s = 0; s < 5; s += 1) {
      const a = angleBase + (rand() - 0.5) * 1.15;
      const step = 20 + rand() * 34;
      x += Math.cos(a) * step;
      y += Math.sin(a) * step;
      pts.push([x, y]);
    }

    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let s = 1; s < pts.length; s += 1) {
      const prev = pts[s - 1];
      const cur = pts[s];
      ctx.quadraticCurveTo(prev[0], prev[1], (prev[0] + cur[0]) * 0.5, (prev[1] + cur[1]) * 0.5);
    }
    ctx.strokeStyle = i % 3 === 0 ? pal.veinHighlight : pal.veinPrimary;
    ctx.lineWidth = 0.9 + rand() * 1.6;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Fine paired specular highlight thread along major veins
    if (i % 2 === 0) {
      ctx.save();
      ctx.translate(1.2, 1.0);
      ctx.strokeStyle = pal.veinHighlight;
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Subtle brushed stone micro-grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let i = 0; i < 240; i += 1) {
    const gx = rand() * size;
    const gy = rand() * size;
    ctx.fillRect(gx, gy, 2 + rand() * 5, 1);
  }

  // Fine carved inner bevel border & crisp rim specular edge
  ctx.strokeStyle = pal.innerBorder;
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, size - 28, size - 28);

  ctx.strokeStyle = pal.rimHighlight;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, size - 12, size - 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Shared carved gemstone Bump Map (vein relief + micro-grain + recessed bevel groove). */
export function createJadeTileBumpTexture(): THREE.CanvasTexture | null {
  const size = 256;
  const surface = createCanvas2D(size, size);
  if (!surface) return null;
  const { canvas, ctx } = surface;
  const rand = makeSeededRand(0x7c319f05);

  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, size, size);

  // Subtle stone mineral grain
  for (let i = 0; i < 900; i += 1) {
    const v = 122 + Math.floor(rand() * 26);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 3, 1 + rand() * 2);
  }

  // Soft recessed vein channels
  for (let i = 0; i < 14; i += 1) {
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s += 1) {
      x += (rand() - 0.5) * 64;
      y += (rand() - 0.5) * 64;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(92, 92, 92, 0.45)';
    ctx.lineWidth = 1.1 + rand() * 1.4;
    ctx.stroke();
  }

  // Carved inner frame groove and raised outer bevel lip
  ctx.strokeStyle = '#5a5a5a';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, size - 28, size - 28);

  ctx.strokeStyle = '#bcbcbc';
  ctx.lineWidth = 3;
  ctx.strokeRect(7, 7, size - 14, size - 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Shared gemstone Roughness Map (polished nephrite core, subtly satin mineral veins & rim). */
export function createJadeTileRoughnessTexture(): THREE.CanvasTexture | null {
  const size = 256;
  const surface = createCanvas2D(size, size);
  if (!surface) return null;
  const { canvas, ctx } = surface;
  const rand = makeSeededRand(0x3a6e5c19);

  // Smooth glossy center (lower roughness value) fading subtly toward satin beveled rim
  const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size * 0.7);
  grad.addColorStop(0, '#a8a8a8');
  grad.addColorStop(0.75, '#c4c4c4');
  grad.addColorStop(1, '#dadada');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 320; i += 1) {
    const v = 165 + Math.floor(rand() * 48);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(rand() * size, rand() * size, 3 + rand() * 8, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Carved Dark-Emerald Lacquered Basin Texture for the board deck:
 * rich deep jade-teal lacquer with subtle gold-veined cloud scrolls & soft ambient border vignette.
 */
export function createLacquerBasinAlbedoTexture(): THREE.CanvasTexture | null {
  const size = 512;
  const surface = createCanvas2D(size, size);
  if (!surface) return null;
  const { canvas, ctx } = surface;
  const rand = makeSeededRand(0x1e443977);

  // Deep imperial jade-emerald lacquer radial depth
  const bg = ctx.createRadialGradient(
    size * 0.5,
    size * 0.46,
    size * 0.06,
    size * 0.5,
    size * 0.5,
    size * 0.72,
  );
  bg.addColorStop(0, '#235244');
  bg.addColorStop(0.55, '#193d33');
  bg.addColorStop(1, '#0e261f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle jade mineral depth clouds inside the lacquer
  for (let i = 0; i < 24; i += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 36 + rand() * 90;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(54, 118, 98, 0.14)' : 'rgba(10, 28, 23, 0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle gold-veined Xianxia cloud scrolls (Xiángyún) swirling gracefully around the basin
  const drawCloudScroll = (cx: number, cy: number, scale: number, flip: number): void => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale * flip, scale);
    ctx.strokeStyle = 'rgba(216, 174, 92, 0.22)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(-42, 8);
    ctx.bezierCurveTo(-24, -18, 12, -16, 20, 4);
    ctx.bezierCurveTo(26, 18, 8, 28, -2, 16);
    ctx.bezierCurveTo(-10, 6, 2, -6, 10, 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-26, 18);
    ctx.bezierCurveTo(-6, 30, 28, 24, 44, 6);
    ctx.strokeStyle = 'rgba(232, 198, 122, 0.16)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  };

  drawCloudScroll(size * 0.24, size * 0.24, 1.05, 1);
  drawCloudScroll(size * 0.76, size * 0.24, 1.05, -1);
  drawCloudScroll(size * 0.24, size * 0.76, 1.05, -1);
  drawCloudScroll(size * 0.76, size * 0.76, 1.05, 1);
  drawCloudScroll(size * 0.5, size * 0.5, 1.35, 1);

  // Delicate fine gold mineral veins across the lacquer
  for (let i = 0; i < 10; i += 1) {
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s += 1) {
      x += (rand() - 0.5) * 110;
      y += (rand() - 0.5) * 110;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(208, 168, 92, 0.11)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // Ornate inlaid gold corner key-fret border accents
  ctx.strokeStyle = 'rgba(208, 168, 92, 0.34)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.strokeStyle = 'rgba(208, 168, 92, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(28, 28, size - 56, size - 56);

  // Soft ambient occlusion border vignette
  const vig = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.34,
    size * 0.5,
    size * 0.5,
    size * 0.72,
  );
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(4, 16, 12, 0.44)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Lacquer Basin Roughness Map (satin lacquer deck with slightly glossier cloud inlays). */
export function createLacquerBasinRoughnessTexture(): THREE.CanvasTexture | null {
  const size = 256;
  const surface = createCanvas2D(size, size);
  if (!surface) return null;
  const { canvas, ctx } = surface;
  const rand = makeSeededRand(0x55221199);

  ctx.fillStyle = '#9e9e9e';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 400; i += 1) {
    const v = 140 + Math.floor(rand() * 38);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 6, 1);
  }

  ctx.strokeStyle = '#6c6c6c';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * Gilded Carved Stone Plinth Texture for the altar frame around the board.
 * Neutral high-value marble-jade stone with chiseled mineral grain & fine warm gold inlay seams.
 */
export function createGildedPlinthAlbedoTexture(): THREE.CanvasTexture | null {
  const size = 256;
  const surface = createCanvas2D(size, size);
  if (!surface) return null;
  const { canvas, ctx } = surface;
  const rand = makeSeededRand(0xd3ded7aa);

  ctx.fillStyle = '#f2f5f3';
  ctx.fillRect(0, 0, size, size);

  // Subtle carved marble stratification & mineral clouds
  for (let i = 0; i < 20; i += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 20 + rand() * 55;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(210, 220, 214, 0.34)' : 'rgba(255, 255, 252, 0.42)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Delicate chiseled stone veins & subtle antique-gold mineral flecks
  for (let i = 0; i < 18; i += 1) {
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s += 1) {
      x += (rand() - 0.5) * 60;
      y += (rand() - 0.5) * 60;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = i % 5 === 0 ? 'rgba(212, 174, 96, 0.34)' : 'rgba(176, 190, 184, 0.34)';
    ctx.lineWidth = 0.8 + rand() * 1.3;
    ctx.stroke();
  }

  // Fine carved ashlar block relief lines
  ctx.strokeStyle = 'rgba(155, 168, 162, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  ctx.strokeStyle = 'rgba(214, 178, 102, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Tactile carved stone Bump Map for the altar plinth. */
export function createGildedPlinthBumpTexture(): THREE.CanvasTexture | null {
  const size = 256;
  const surface = createCanvas2D(size, size);
  if (!surface) return null;
  const { canvas, ctx } = surface;
  const rand = makeSeededRand(0x4488cc21);

  ctx.fillStyle = '#848484';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1100; i += 1) {
    const v = 114 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 4, 1 + rand() * 3);
  }

  ctx.strokeStyle = '#606060';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Sculpted Striated Cliff Rock Texture for floating Xianxia sanctuary islands:
 * horizontal limestone strata, weathered fractures, and mossy upper ledges.
 */
export function createCliffRockTexture(): THREE.CanvasTexture | null {
  const size = 256;
  const surface = createCanvas2D(size, size);
  if (!surface) return null;
  const { canvas, ctx } = surface;
  const rand = makeSeededRand(0x88aa9933);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#eef2ef');
  grad.addColorStop(0.45, '#d2dad6');
  grad.addColorStop(1, '#aebbb5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Horizontal sedimentary rock strata bands
  for (let y = 0; y < size; y += 7) {
    const shade = 162 + Math.floor(rand() * 48);
    ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 2}, 0.28)`;
    ctx.fillRect(0, y, size, 2 + rand() * 4);
  }

  // Vertical cliff erosion fissures
  for (let i = 0; i < 24; i += 1) {
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() * size * 0.35;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s += 1) {
      x += (rand() - 0.5) * 18;
      y += 22 + rand() * 32;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 255, 250, 0.32)' : 'rgba(90, 104, 100, 0.34)';
    ctx.lineWidth = 1 + rand() * 1.8;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export interface ProceduralTextureLibrary {
  tileAlbedo: Record<TileColor, THREE.CanvasTexture | null>;
  tileBump: THREE.CanvasTexture | null;
  tileRoughness: THREE.CanvasTexture | null;
  lacquerBasinAlbedo: THREE.CanvasTexture | null;
  lacquerBasinRoughness: THREE.CanvasTexture | null;
  gildedPlinthAlbedo: THREE.CanvasTexture | null;
  gildedPlinthBump: THREE.CanvasTexture | null;
  cliffRockTex: THREE.CanvasTexture | null;
  dispose: () => void;
}

/**
 * Build the complete procedural PBR CanvasTexture library (headless-safe: returns nulls in Node).
 */
export function createProceduralTextureLibrary(): ProceduralTextureLibrary {
  const tileAlbedo: Record<TileColor, THREE.CanvasTexture | null> = {
    jade: createJadeTileAlbedoTexture('jade'),
    azure: createJadeTileAlbedoTexture('azure'),
    gold: createJadeTileAlbedoTexture('gold'),
    violet: createJadeTileAlbedoTexture('violet'),
  };
  const tileBump = createJadeTileBumpTexture();
  const tileRoughness = createJadeTileRoughnessTexture();
  const lacquerBasinAlbedo = createLacquerBasinAlbedoTexture();
  const lacquerBasinRoughness = createLacquerBasinRoughnessTexture();
  const gildedPlinthAlbedo = createGildedPlinthAlbedoTexture();
  const gildedPlinthBump = createGildedPlinthBumpTexture();
  const cliffRockTex = createCliffRockTexture();

  return {
    tileAlbedo,
    tileBump,
    tileRoughness,
    lacquerBasinAlbedo,
    lacquerBasinRoughness,
    gildedPlinthAlbedo,
    gildedPlinthBump,
    cliffRockTex,
    dispose: () => {
      tileAlbedo.jade?.dispose();
      tileAlbedo.azure?.dispose();
      tileAlbedo.gold?.dispose();
      tileAlbedo.violet?.dispose();
      tileBump?.dispose();
      tileRoughness?.dispose();
      lacquerBasinAlbedo?.dispose();
      lacquerBasinRoughness?.dispose();
      gildedPlinthAlbedo?.dispose();
      gildedPlinthBump?.dispose();
      cliffRockTex?.dispose();
    },
  };
}
