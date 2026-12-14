import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getThemeById, getTrailById, TRAILS, type ThemeDef } from './catalog';
import { loadGameModels, type LoadedAssets3D } from './assetLoader';
import {
  type BiomeAnimator,
  createFlyingSwordGroup,
  createLightningCrestGeometry,
  createSpiritGuardianRig,
  populateBiomeGroup,
  type SpiritGuardianRig,
} from './biomes3d';
import { reflectDirection } from './boardRules';
import {
  createProceduralTextureLibrary,
  createSkyDome,
  getSkyPalette,
  type ProceduralTextureLibrary,
  type SkyDomeHandle,
  updateSkyTheme,
} from './textures3d';
import {
  type BoardState,
  cloneBoard,
  type Direction,
  type MirrorCell,
  type PortalPair,
  type ThemeId,
  type TileColor,
  type TileState,
  type TrailId,
} from './types';
import { VfxPool3D } from './vfx';

const CELL_SPACING = 1.04;
const TILE_TOP_Y = 0.205;
const MAX_RIBBONS = 6;
const RIBBON_SEGMENTS = 12;
const BASE_ALTAR_RADIUS = 3.7024;
const LIGHTNING_POINT_COUNT = 9;
const TILE_COLORS: readonly TileColor[] = ['jade', 'azure', 'gold', 'violet'];

export interface LoadBoardOptions {
  tutorialHintTileId?: number;
  isBreakthroughTrial?: boolean;
  isBossStage?: boolean;
}

export interface TileExitOptions {
  usedPortalId?: number | null;
  triggerSwordClash?: boolean;
  rayWaypoints?: Array<{ row: number; col: number }>;
  feverActive?: boolean;
}

interface ExitPathPoint {
  x: number;
  z: number;
  isBounce: boolean;
}

interface MirrorVisualEntry {
  mirror: MirrorCell;
  x: number;
  z: number;
  group: THREE.Group;
  glassMaterial: THREE.MeshPhysicalMaterial;
  phase: number;
  flashTimer: number;
}

interface LinkCordVisualEntry {
  key: string;
  tileIdA: number;
  tileIdB: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  group: THREE.Group;
  cordGeometry: THREE.TubeGeometry;
  knotA: THREE.Mesh;
  knotB: THREE.Mesh;
  apexCharm: THREE.Mesh;
  phase: number;
}

const DIRECTION_TO_YAW: Record<Direction, number> = {
  up: 0,
  right: -Math.PI / 2,
  down: -Math.PI,
  left: Math.PI / 2,
};

const DIRECTION_VECTORS: Record<Direction, readonly [number, number]> = {
  up: [0, -1],
  right: [1, 0],
  down: [0, 1],
  left: [-1, 0],
};

interface TileVisualEntry {
  id: number;
  row: number;
  col: number;
  baseX: number;
  baseZ: number;
  dir: Direction | null;
  color: TileColor;
  sealColor: TileColor | null;
  frozenLayers: number;
  linkedId: number | null;
  armorLayers: number;
  countdownValue: number | null;
  bossLocked: boolean;
  bossLockSparkTimer: number;
  group: THREE.Group;
  bodyGroup: THREE.Group;
  baseMesh: THREE.Mesh | null;
  hoverLiftY: number;
  arrowMesh: THREE.Mesh | null;
  spinnerMesh: THREE.Mesh | null;
  iceMesh: THREE.Mesh | null;
  glacierSpikesGroup: THREE.Group | null;
  frostBadge: THREE.Sprite | null;
  armorGroup: THREE.Group | null;
  countdownRing: THREE.Mesh | null;
  countdownBadge: THREE.Sprite | null;
  bossLockGroup: THREE.Group | null;
  shadowMesh: THREE.Mesh;
  sealBands: THREE.Mesh[];
  keyGroup: THREE.Group | null;
  lightningGroup: THREE.Group | null;
  currentYaw: number;
  spinElapsed: number;
  spinDuration: number;
  spinStartYaw: number;
  spinTargetYaw: number;
  isSpinning: boolean;
  popElapsed: number;
  popDuration: number;
  isPopping: boolean;
  bounceElapsed: number;
  bounceDuration: number;
  bounceDx: number;
  bounceDz: number;
  isBouncing: boolean;
  clinkElapsed: number;
  clinkDuration: number;
  isClinking: boolean;
  tapDipElapsed: number;
  tapDipDuration: number;
  isTapDipping: boolean;
  exiting: boolean;
  exitElapsed: number;
  exitDir: Direction | null;
  exitRibbonIdx: number;
  exitOrbsSpawned: boolean;
  hasPortalWarp: boolean;
  portalWarped: boolean;
  portalEntryX: number;
  portalEntryZ: number;
  portalExitX: number;
  portalExitZ: number;
  portalColorHex: number;
  portalPairRef: PortalVisualEntry | null;
  exitPathPoints: ExitPathPoint[];
  exitSegCumLen: number[];
  exitSegYaws: number[];
  exitTotalLen: number;
  exitBounceCount: number;
  exitTriggeredBounces: Set<number>;
  exitFeverActive: boolean;
  triggerSwordClash: boolean;
  swordSpawned: boolean;
  onExitComplete?: () => void;
}

interface PortalVisualEntry {
  portal: PortalPair;
  colorHex: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  outerA: THREE.Object3D;
  innerA: THREE.Object3D;
  outerB: THREE.Object3D;
  innerB: THREE.Object3D;
  pulseTimer: number;
}

interface LightningVisualEntry {
  line: THREE.Line;
  positions: Float32Array;
}

interface RibbonSlot {
  active: boolean;
  fading: boolean;
  age: number;
  life: number;
  taperWidth: number;
  baseOpacity: number;
  points: THREE.Vector3[];
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
  positions: Float32Array;
}

interface CloudCluster {
  group: THREE.Group;
  speed: number;
  baseY: number;
  phase: number;
  wrapSpan: number;
}

interface DustMote {
  x: number;
  y: number;
  z: number;
  speed: number;
  phase: number;
  scale: number;
}

interface PillarVisual {
  group: THREE.Group;
  beamMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  boltLine: THREE.Line;
  boltPositions: Float32Array;
}

interface DanceRibbonTrack {
  points: THREE.Vector3[];
  positions: Float32Array;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
  mesh: THREE.Mesh;
  width: number;
  baseOpacity: number;
}

interface KoiActorVisual {
  group: THREE.Group;
  tailPivot: THREE.Group;
  leftFin: THREE.Mesh;
  rightFin: THREE.Mesh;
  dir: 1 | -1;
  phase: number;
  accentHex: number;
  ribbon: DanceRibbonTrack;
}

interface RowKoiDanceEntry {
  row: number;
  rowZ: number;
  halfSpan: number;
  elapsed: number;
  duration: number;
  dropletTimer: number;
  rippleTimer: number;
  root: THREE.Group;
  kois: [KoiActorVisual, KoiActorVisual];
  waterCrestMesh: THREE.Mesh;
  waterCrestMat: THREE.MeshBasicMaterial;
}

interface SwordActorVisual {
  group: THREE.Group;
  phaseOffset: number;
  sparkHex: number;
  ribbon: DanceRibbonTrack;
}

interface ColSwordDanceEntry {
  col: number;
  colX: number;
  halfSpan: number;
  elapsed: number;
  duration: number;
  sparkTimer: number;
  shockwaveTimer: number;
  root: THREE.Group;
  swords: [SwordActorVisual, SwordActorVisual, SwordActorVisual];
  slashStreakMesh: THREE.Mesh;
  slashStreakMat: THREE.MeshBasicMaterial;
}

interface PreviewBeamSegmentVisual {
  outer: THREE.Mesh;
  core: THREE.Mesh;
}

interface HoverPreviewRig {
  group: THREE.Group;
  segments: PreviewBeamSegmentVisual[];
  chevronGroup: THREE.Group;
  chevronMesh: THREE.Mesh;
  lockRing: THREE.Mesh;
  barGeo: THREE.BoxGeometry;
  coreGeo: THREE.BoxGeometry;
  chevronGeo: THREE.BufferGeometry;
  lockRingGeo: THREE.RingGeometry;
  outerClearMat: THREE.MeshBasicMaterial;
  coreClearMat: THREE.MeshBasicMaterial;
  outerBlockedMat: THREE.MeshBasicMaterial;
  coreBlockedMat: THREE.MeshBasicMaterial;
  chevronClearMat: THREE.MeshBasicMaterial;
  chevronBlockedMat: THREE.MeshBasicMaterial;
  lockRingMat: THREE.MeshBasicMaterial;
  tipBaseX: number;
  tipBaseZ: number;
  tipDirX: number;
  tipDirZ: number;
  hasTip: boolean;
  isClear: boolean;
}

export interface FramingMetrics {
  maxSpan: number;
  boardRadius: number;
  altarRadius: number;
  cameraDist: number;
  cameraFar: number;
  fogNear: number;
  fogFar: number;
  shadowHalfExtent: number;
  shadowFar: number;
  exitDist: number;
}

/**
 * Pure camera, fog, directional shadow frustum, and exit-flight framing calculator
 * scaled dynamically for any board dimensions (3x3 to 8x8) and viewport aspect ratio.
 */
export function computeFramingMetrics(
  rows: number,
  cols: number,
  width: number,
  height: number,
  fovDeg = 34,
): FramingMetrics {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const aspect = safeW / safeH;

  const maxSpan = Math.max(rows, cols) * CELL_SPACING;
  const boardRadius = maxSpan * 0.56 + 0.22;
  const altarRadius = maxSpan * 0.5 * 1.18 + 0.20;

  const halfFovY = THREE.MathUtils.degToRad(fovDeg * 0.5);
  const tanY = Math.tan(halfFovY);
  const tanX = tanY * aspect;
  // Preserve exact portrait framing (390x844), while giving desktop 16:9 generous vertical HUD clearance
  // and full visibility of flanking left & right Xianxia floating sanctuary cliffs.
  const verticalFill = aspect > 1.2 ? 0.76 : 0.80;
  const effectiveTan = Math.min(tanX * 0.95, tanY * verticalFill);
  const cameraDist = (boardRadius * 1.03) / Math.max(0.08, effectiveTan);

  const cameraFar = Math.max(140, cameraDist + 100);
  const fogNear = cameraDist + boardRadius * 2.5;
  const fogFar = fogNear + 48;
  const shadowHalfExtent = Math.max(8.5, altarRadius + 2.4);
  const shadowFar = Math.max(30, altarRadius * 3.6 + 12);
  const exitDist = Math.max(6.4, maxSpan * 1.15);

  return {
    maxSpan,
    boardRadius,
    altarRadius,
    cameraDist,
    cameraFar,
    fogNear,
    fogFar,
    shadowHalfExtent,
    shadowFar,
    exitDist,
  };
}

function lerpAngle(from: number, to: number, t: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return from + diff * t;
}

function createMirrorPrismGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = 0.36;
  const ht = 0.042;
  const tip = 0.405;
  shape.moveTo(-tip, 0);
  shape.lineTo(-hw, -ht);
  shape.lineTo(hw, -ht);
  shape.lineTo(tip, 0);
  shape.lineTo(hw, ht);
  shape.lineTo(-hw, ht);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0.055, 0);
  return geo;
}

function boardToWorld(
  row: number,
  col: number,
  rows: number,
  cols: number,
): { x: number; z: number } {
  return {
    x: (col - (cols - 1) * 0.5) * CELL_SPACING,
    z: (row - (rows - 1) * 0.5) * CELL_SPACING,
  };
}

function disposeObjectSubtree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Light) {
      obj.shadow?.dispose();
      obj.dispose();
    }
    if (obj instanceof THREE.InstancedMesh) {
      obj.dispose();
    }
    if (obj instanceof THREE.Sprite) {
      obj.material?.dispose();
      return;
    }
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        mat.dispose();
      }
    }
  });
}

function createSkyCanvasTexture(topCss: string, bottomCss: string): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  paintSkyCanvas(ctx, canvas.width, canvas.height, topCss, bottomCss);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  return { canvas, ctx, texture };
}

function paintSkyCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  topCss: string,
  bottomCss: string,
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, topCss);
  grad.addColorStop(0.58, '#F6F5EE');
  grad.addColorStop(1, bottomCss);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function createPorcelainVeinTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8faf9';
  ctx.fillRect(0, 0, size, size);

  // Delicate organic mineral veins (no harsh noise)
  let seed = 0x91e10da5;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  for (let i = 0; i < 24; i += 1) {
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s += 1) {
      x += (rand() - 0.5) * 68;
      y += (rand() - 0.5) * 68;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(205, 220, 214, 0.42)' : 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createBrushedGoldTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d4d4d4';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const lum = 195 + ((y * 17) % 45);
    ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
    ctx.fillRect(0, y, size, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(22, 38, 35, 0.42)');
  grad.addColorStop(0.65, 'rgba(22, 38, 35, 0.16)');
  grad.addColorStop(1, 'rgba(22, 38, 35, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function createFrostBadgeTexture(layers: 1 | 2): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(238, 249, 255, 0.94)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#5c93b8';
  ctx.stroke();

  ctx.fillStyle = '#162623';
  ctx.font = '700 46px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(layers), cx, cy + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCountdownBadgeTexture(digit: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const urgent = digit <= 2;
  const cx = size / 2;
  const cy = size / 2;

  // High-contrast vermilion-amber medallion with antique-gold rim
  const bgGrad = ctx.createRadialGradient(cx, cy - 8, 6, cx, cy, 40);
  if (urgent) {
    bgGrad.addColorStop(0, '#ff5938');
    bgGrad.addColorStop(1, '#b81f14');
  } else {
    bgGrad.addColorStop(0, '#f06e44');
    bgGrad.addColorStop(1, '#c43e21');
  }

  ctx.beginPath();
  ctx.arc(cx, cy, 39, 0, Math.PI * 2);
  ctx.fillStyle = bgGrad;
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = urgent ? '#ffe07a' : '#f5d282';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 33, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(72, 16, 8, 0.55)';
  ctx.stroke();

  ctx.font = '800 50px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(66, 14, 6, 0.78)';
  ctx.strokeText(String(digit), cx, cy + 2);
  ctx.fillStyle = '#fff9ef';
  ctx.fillText(String(digit), cx, cy + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Stylized 3D Isometric Three.js WebGL Game Renderer for Linh Tiễn Đột Phá.
 * Matches the sunlit Celadon Porcelain & Imperial Jade Art Bible with
 * RoomEnvironment IBL, beveled Blender/procedural assets, and pooled 3D VFX.
 */
export class ThreeGameRenderer {
  private host: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  private assets: LoadedAssets3D | null = null;
  private readonly vfx = new VfxPool3D();

  private activeTheme: ThemeDef = getThemeById('jade');
  private trailPrimaryHex = TRAILS[0].primaryHex;
  private trailSecondaryHex = TRAILS[0].secondaryHex;

  private skyCanvas: HTMLCanvasElement | null = null;
  private skyCtx: CanvasRenderingContext2D | null = null;
  private skyTexture: THREE.CanvasTexture | null = null;
  private skyDome: SkyDomeHandle | null = null;
  private proceduralTextures: ProceduralTextureLibrary | null = null;

  private porcelainVeinTex: THREE.CanvasTexture | null = null;
  private brushedGoldTex: THREE.CanvasTexture | null = null;
  private contactShadowTex: THREE.CanvasTexture | null = null;
  private frostBadge1Tex: THREE.CanvasTexture | null = null;
  private frostBadge2Tex: THREE.CanvasTexture | null = null;
  private readonly countdownBadgeTextures = new Map<number, THREE.CanvasTexture>();
  private readonly countdownBadgeMaterials = new Map<number, THREE.SpriteMaterial>();

  private tileMaterials: Record<TileColor, THREE.MeshPhysicalMaterial> | null = null;
  private hoverTileMaterials: Record<TileColor, THREE.MeshPhysicalMaterial> | null = null;
  private sealBandMaterials: Record<TileColor, THREE.MeshStandardMaterial> | null = null;
  private keyAccentMaterials: Record<TileColor, THREE.MeshStandardMaterial> | null = null;
  private goldMaterial: THREE.MeshStandardMaterial | null = null;
  private bronzeMaterial: THREE.MeshStandardMaterial | null = null;
  private iceMaterialLayer1: THREE.MeshPhysicalMaterial | null = null;
  private iceMaterialLayer2: THREE.MeshPhysicalMaterial | null = null;
  private basaltMaterial: THREE.MeshStandardMaterial | null = null;
  private emblemJadeMaterial: THREE.MeshPhysicalMaterial | null = null;
  private altarStoneMaterial: THREE.MeshStandardMaterial | null = null;
  private altarTrimGoldMaterial: THREE.MeshStandardMaterial | null = null;
  private altarCeladonMaterial: THREE.MeshStandardMaterial | null = null;
  private gridBasinMaterial: THREE.MeshStandardMaterial | null = null;
  private gridInlayGoldMaterial: THREE.MeshStandardMaterial | null = null;
  private socketPadMaterial: THREE.MeshStandardMaterial | null = null;
  private mirrorBaseMaterial: THREE.MeshPhysicalMaterial | null = null;
  private contactShadowMaterial: THREE.MeshBasicMaterial | null = null;
  private frostBadge1Material: THREE.SpriteMaterial | null = null;
  private frostBadge2Material: THREE.SpriteMaterial | null = null;
  private mountainMaterial: THREE.MeshStandardMaterial | null = null;
  private cloudMaterial: THREE.MeshStandardMaterial | null = null;

  private shadowPlaneGeo: THREE.PlaneGeometry | null = null;
  private sealBandGeo: THREE.CylinderGeometry | null = null;
  private keyCollarGeo: THREE.CylinderGeometry | null = null;
  private icicleSpikeGeo: THREE.ConeGeometry | null = null;
  private mirrorPlinthGeo: THREE.CylinderGeometry | null = null;
  private mirrorFrameTopGeo: THREE.BoxGeometry | null = null;
  private mirrorFrameSideGeo: THREE.BoxGeometry | null = null;
  private mirrorGlassGeo: THREE.ExtrudeGeometry | null = null;
  private lightningCrestGeo: THREE.BufferGeometry | null = null;
  private portalDiscGeo: THREE.CircleGeometry | null = null;
  private portalBezelGeo: THREE.RingGeometry | null = null;
  private portalOuterRingGeo: THREE.RingGeometry | null = null;
  private portalInnerVortexGeo: THREE.RingGeometry | null = null;
  private linkKnotGeo: THREE.SphereGeometry | null = null;
  private linkCharmGeo: THREE.OctahedronGeometry | null = null;
  private countdownRingGeo: THREE.TorusGeometry | null = null;
  private armorStrapGeo: THREE.BoxGeometry | null = null;
  private armorClampGeo: THREE.BoxGeometry | null = null;
  private armorRivetGeo: THREE.CylinderGeometry | null = null;
  private armorFissureGeo: THREE.BoxGeometry | null = null;
  private talismanPlaqueGeo: THREE.BoxGeometry | null = null;
  private talismanRimGeo: THREE.BoxGeometry | null = null;
  private talismanSigilGeo: THREE.BoxGeometry | null = null;
  private talismanHaloGeo: THREE.RingGeometry | null = null;

  private lightningMat: THREE.MeshStandardMaterial | null = null;
  private portalDiscMaterials: Record<TileColor, THREE.MeshBasicMaterial> | null = null;
  private portalVortexMaterials: Record<TileColor, THREE.MeshBasicMaterial> | null = null;
  private swordBladeMat: THREE.MeshPhysicalMaterial | null = null;
  private swordAuraMat: THREE.MeshBasicMaterial | null = null;
  private linkCordMaterial: THREE.MeshStandardMaterial | null = null;
  private countdownRingNormalMat: THREE.MeshStandardMaterial | null = null;
  private countdownRingUrgentMat: THREE.MeshStandardMaterial | null = null;
  private armorIronMaterial: THREE.MeshStandardMaterial | null = null;
  private armorBronzeMaterial: THREE.MeshStandardMaterial | null = null;
  private armorFissureMaterial: THREE.MeshStandardMaterial | null = null;
  private talismanCrimsonMaterial: THREE.MeshStandardMaterial | null = null;
  private talismanGoldMaterial: THREE.MeshStandardMaterial | null = null;
  private talismanHaloMaterial: THREE.MeshBasicMaterial | null = null;

  private sanctuaryGroup: THREE.Group | null = null;
  private altarGroup: THREE.Group | null = null;
  private boardGroup: THREE.Group | null = null;
  private portalsGroup: THREE.Group | null = null;
  private mirrorsGroup: THREE.Group | null = null;
  private linksGroup: THREE.Group | null = null;
  private backdropGroup: THREE.Group | null = null;
  private biomeGroup: THREE.Group | null = null;
  private biomeAnimators: BiomeAnimator[] = [];
  private clouds: CloudCluster[] = [];
  private portalVisuals: PortalVisualEntry[] = [];
  private mirrorVisuals: MirrorVisualEntry[] = [];
  private readonly linkCords = new Map<string, LinkCordVisualEntry>();

  private hemiLight: THREE.HemisphereLight | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private comboRimLight: THREE.PointLight | null = null;
  private comboLevel = 0;
  private feverModeActive = false;
  private feverPetalTimer = 0;
  private hammerModeActive = false;
  private isBreakthroughTrial = false;
  private isBossStage = false;

  private spiritGuardian: SpiritGuardianRig | null = null;
  private bossHpRatio = 1;
  private bossTargetHpRatio = 1;
  private bossOpacity = 0;
  private bossEphemeralTimer = 0;
  private bossHitFlashTimer = 0;
  private bossShattered = false;
  private readonly bossRecoilOffset = new THREE.Vector3();
  private bossFinaleActive = false;
  private bossFinaleElapsed = 0;
  private bossFinaleShattered = false;
  private bossFinaleOnComplete?: () => void;

  private hintGroup: THREE.Group | null = null;
  private hintTileId: number | null = null;

  private breakthroughEmblemMesh: THREE.Mesh | null = null;
  private breakthroughEmblemTimer = 0;

  private sparkInstanced: THREE.InstancedMesh | null = null;
  private shardInstanced: THREE.InstancedMesh | null = null;
  private shockwaveInstanced: THREE.InstancedMesh | null = null;
  private qiOrbInstanced: THREE.InstancedMesh | null = null;
  private dustInstanced: THREE.InstancedMesh | null = null;
  private dustMotes: DustMote[] = [];
  private pillarVisuals: PillarVisual[] = [];
  private ribbonSlots: RibbonSlot[] = [];
  private swordVisuals: THREE.Group[] = [];
  private lightningVisuals: LightningVisualEntry[] = [];
  private readonly rowKoiDances: RowKoiDanceEntry[] = [];
  private readonly colSwordDances: ColSwordDanceEntry[] = [];

  private readonly tilesById = new Map<number, TileVisualEntry>();
  private readonly tileCoordsById = new Map<number, { x: number; z: number }>();
  private readonly tapHandlers = new Set<(tileId: number) => void>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private currentBoardState: BoardState | null = null;
  private hoveredTileId: number | null = null;
  private hoverPreview: HoverPreviewRig | null = null;

  private currentBoardRows = 4;
  private currentBoardCols = 4;
  private currentExitDist = 6.4;
  private currentViewportAspect = 390 / 844;
  private cameraBasePos = new THREE.Vector3(0, 17.3, 9.2);
  private cameraTarget = new THREE.Vector3(0, -0.06, 0.08);
  private readonly cameraCurrentPos = new THREE.Vector3(0, 17.3, 9.2);
  private readonly cameraCurrentTarget = new THREE.Vector3(0, -0.06, 0.08);
  private readonly cameraShakeOffset = new THREE.Vector3();
  private cameraInitialized = false;

  private rafId: number | null = null;
  private lastTimeMs = 0;
  private elapsedSec = 0;
  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;

  // Scratch math objects to eliminate per-frame heap allocations
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpColor2 = new THREE.Color();
  private readonly tmpVec3 = new THREE.Vector3();
  private readonly tmpRollQuat = new THREE.Quaternion();
  private readonly tmpDancePosA = new THREE.Vector3();
  private readonly tmpDancePosB = new THREE.Vector3();
  private readonly tmpBossTarget = new THREE.Vector3();
  private readonly upAxis = new THREE.Vector3(0, 1, 0);
  private readonly completedTileIds: number[] = [];
  private readonly raycastCandidates: THREE.Object3D[] = [];

  private readonly onPointerDownBound = (event: PointerEvent): void => {
    this.handlePointerDown(event);
  };

  private readonly onPointerMoveBound = (event: PointerEvent): void => {
    this.handlePointerMove(event);
  };

  private readonly onPointerLeaveBound = (): void => {
    this.handlePointerLeave();
  };

  private readonly onWindowResizeBound = (): void => {
    this.handleResize();
  };

  private readonly onVisibilityChangeBound = (): void => {
    this.handleVisibilityChange();
  };

  /** Initialize WebGL scene, sunlit Celadon sanctuary, lighting IBL, assets, and pooled VFX. */
  async init(host: HTMLElement): Promise<void> {
    if (this.renderer) return;
    this.disposed = false;
    this.host = host;

    this.assets = await loadGameModels();
    if (this.disposed) {
      this.disposeAssets(this.assets);
      this.assets = null;
      return;
    }

    const width = Math.max(1, host.clientWidth || window.innerWidth || 390);
    const height = Math.max(1, host.clientHeight || window.innerHeight || 844);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(this.computeTargetPixelRatio(width, height));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    host.appendChild(canvas);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    // Sunlit Xianxia atmospheric Sky Dome + harmonious distant mist fog
    const skyPal = getSkyPalette(this.activeTheme.id);
    this.skyDome = createSkyDome(this.activeTheme);
    scene.add(this.skyDome.mesh);
    scene.background = new THREE.Color(skyPal.horizonHex);
    scene.fog = new THREE.Fog(skyPal.fogHex, 42, 90);

    // RoomEnvironment IBL for gleaming metallic gold arrows & polished nephrite jade bevels
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(envScene, 0.04);
    scene.environment = this.envRenderTarget.texture;
    scene.environmentIntensity = 0.86;
    envScene.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 145);
    this.camera = camera;

    this.setupLighting(scene, width, height);
    this.createSharedMaterials();
    this.buildSanctuaryEnvironment(scene);
    this.initPooledVfxMeshes(scene);
    this.buildHintHalo(scene);
    this.buildHoverPreviewBeam(scene);
    this.buildBreakthroughEmblem(scene);
    this.buildSpiritGuardian(scene);

    this.sanctuaryGroup = new THREE.Group();
    this.altarGroup = new THREE.Group();
    this.boardGroup = new THREE.Group();
    this.portalsGroup = new THREE.Group();
    this.mirrorsGroup = new THREE.Group();
    this.linksGroup = new THREE.Group();
    this.boardGroup.add(this.portalsGroup);
    this.boardGroup.add(this.mirrorsGroup);
    this.boardGroup.add(this.linksGroup);
    this.sanctuaryGroup.add(this.altarGroup);
    this.sanctuaryGroup.add(this.boardGroup);
    scene.add(this.sanctuaryGroup);

    this.rebuildAltar(this.currentBoardRows, this.currentBoardCols);
    this.rescaleBiomeAndBoss();
    this.updateCameraFraming();

    canvas.addEventListener('pointerdown', this.onPointerDownBound);
    canvas.addEventListener('pointermove', this.onPointerMoveBound);
    canvas.addEventListener('pointerleave', this.onPointerLeaveBound);
    window.addEventListener('resize', this.onWindowResizeBound);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChangeBound);
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(host);
    }

    this.lastTimeMs = performance.now();
    this.startLoop();
  }

  private setupLighting(scene: THREE.Scene, width = 1280, height = 720): void {
    // Rich sunlit sky zenith vs cool celadon-teal ground bounce for crisp bevel separation
    const hemi = new THREE.HemisphereLight(0xf1faf8, 0x4e6c64, 0.86);
    scene.add(hemi);
    this.hemiLight = hemi;

    const shadowRes = width >= 800 && width > height ? 2048 : 1024;
    const sun = new THREE.DirectionalLight(0xfff3dc, 1.98);
    sun.position.set(6.8, 12.2, 6.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowRes, shadowRes);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 32;
    sun.shadow.camera.left = -8.5;
    sun.shadow.camera.right = 8.5;
    sun.shadow.camera.top = 8.5;
    sun.shadow.camera.bottom = -8.5;
    sun.shadow.bias = -0.00045;
    sun.shadow.normalBias = 0.022;
    sun.shadow.radius = 2.6;
    scene.add(sun);
    this.sunLight = sun;

    // Warm golden Xianxia rim backlight to catch jade bevels, gold arrows & pagoda roofs
    const rim = new THREE.DirectionalLight(0xffe0a6, 0.78);
    rim.position.set(-7.2, 5.8, -7.8);
    scene.add(rim);
    this.rimLight = rim;

    const comboLight = new THREE.PointLight(0xe5b85c, 0, 14, 1.6);
    comboLight.position.set(0, 2.4, 0);
    scene.add(comboLight);
    this.comboRimLight = comboLight;
  }

  private createSharedMaterials(): void {
    this.proceduralTextures = createProceduralTextureLibrary();
    this.porcelainVeinTex = createPorcelainVeinTexture();
    this.brushedGoldTex = createBrushedGoldTexture();
    this.contactShadowTex = createContactShadowTexture();
    this.frostBadge1Tex = createFrostBadgeTexture(1);
    this.frostBadge2Tex = createFrostBadgeTexture(2);

    const tileBump = this.proceduralTextures.tileBump;
    const tileRough = this.proceduralTextures.tileRoughness;

    const makeTileMat = (
      colorKey: TileColor,
      hex: number,
      isHover = false,
    ): THREE.MeshPhysicalMaterial =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        map: this.proceduralTextures?.tileAlbedo[colorKey] ?? this.porcelainVeinTex,
        bumpMap: tileBump,
        bumpScale: 0.014,
        roughnessMap: tileRough,
        roughness: isHover ? 0.18 : 0.24,
        metalness: 0.05,
        clearcoat: isHover ? 0.96 : 0.84,
        clearcoatRoughness: 0.11,
        envMapIntensity: isHover ? 1.25 : 1.05,
        emissive: isHover ? hex : 0x000000,
        emissiveIntensity: isHover ? 0.34 : 0,
      });

    const c = this.activeTheme.tileColors;
    this.tileMaterials = {
      jade: makeTileMat('jade', c.jade),
      azure: makeTileMat('azure', c.azure),
      gold: makeTileMat('gold', c.gold),
      violet: makeTileMat('violet', c.violet),
    };
    this.hoverTileMaterials = {
      jade: makeTileMat('jade', c.jade, true),
      azure: makeTileMat('azure', c.azure, true),
      gold: makeTileMat('gold', c.gold, true),
      violet: makeTileMat('violet', c.violet, true),
    };

    const makeSealBandMat = (hex: number): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.72,
        roughness: 0.25,
        metalness: 0.58,
      });

    this.sealBandMaterials = {
      jade: makeSealBandMat(c.jade),
      azure: makeSealBandMat(c.azure),
      gold: makeSealBandMat(c.gold),
      violet: makeSealBandMat(c.violet),
    };

    const makeKeyAccentMat = (hex: number): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.42,
        roughness: 0.22,
        metalness: 0.35,
      });

    this.keyAccentMaterials = {
      jade: makeKeyAccentMat(c.jade),
      azure: makeKeyAccentMat(c.azure),
      gold: makeKeyAccentMat(c.gold),
      violet: makeKeyAccentMat(c.violet),
    };

    this.goldMaterial = new THREE.MeshStandardMaterial({
      color: 0xebc674,
      metalness: 0.9,
      roughness: 0.2,
      roughnessMap: this.brushedGoldTex,
      emissive: 0x45310d,
      emissiveIntensity: 0.1,
      envMapIntensity: 1.28,
    });

    this.bronzeMaterial = new THREE.MeshStandardMaterial({
      color: 0x997542,
      metalness: 0.82,
      roughness: 0.3,
      roughnessMap: this.brushedGoldTex,
      envMapIntensity: 1.12,
    });

    this.iceMaterialLayer1 = new THREE.MeshPhysicalMaterial({
      color: 0xcbeeff,
      roughness: 0.14,
      metalness: 0.04,
      transparent: true,
      opacity: 0.42,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      depthWrite: false,
      flatShading: true,
    });

    this.iceMaterialLayer2 = new THREE.MeshPhysicalMaterial({
      color: 0x9ce0ff,
      emissive: 0x3b8ec4,
      emissiveIntensity: 0.22,
      roughness: 0.08,
      metalness: 0.08,
      transparent: true,
      opacity: 0.76,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      depthWrite: false,
      flatShading: true,
    });

    this.basaltMaterial = new THREE.MeshStandardMaterial({
      color: 0x2f3437,
      map: this.porcelainVeinTex,
      roughness: 0.78,
      metalness: 0.08,
    });

    this.emblemJadeMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x5ca48a,
      metalness: 0.12,
      roughness: 0.2,
      clearcoat: 0.65,
      emissive: 0x2d6854,
      emissiveIntensity: 0.25,
    });

    this.altarStoneMaterial = new THREE.MeshStandardMaterial({
      color: this.activeTheme.altarStoneHex,
      map: this.proceduralTextures.gildedPlinthAlbedo ?? this.porcelainVeinTex,
      bumpMap: this.proceduralTextures.gildedPlinthBump,
      bumpScale: 0.016,
      roughness: 0.56,
      metalness: 0.08,
      envMapIntensity: 0.95,
    });

    this.altarTrimGoldMaterial = new THREE.MeshStandardMaterial({
      color: this.activeTheme.id === 'jade' ? 0xd4a652 : this.activeTheme.trimGoldHex,
      metalness: 0.9,
      roughness: 0.22,
      roughnessMap: this.brushedGoldTex,
      emissive: 0x402c0a,
      emissiveIntensity: 0.1,
      envMapIntensity: 1.25,
    });

    this.altarCeladonMaterial = new THREE.MeshStandardMaterial({
      color: 0x89aca0,
      map: this.proceduralTextures.gildedPlinthAlbedo ?? this.porcelainVeinTex,
      roughness: 0.44,
      metalness: 0.06,
    });

    const basinTex = this.proceduralTextures.lacquerBasinAlbedo;
    this.gridBasinMaterial = new THREE.MeshStandardMaterial({
      color: basinTex ? 0xf2faf6 : 0x1e4439,
      map: basinTex ?? this.porcelainVeinTex,
      roughnessMap: this.proceduralTextures.lacquerBasinRoughness,
      roughness: 0.34,
      metalness: 0.16,
      emissive: 0x0a211a,
      emissiveIntensity: 0.16,
      envMapIntensity: 0.92,
    });

    this.gridInlayGoldMaterial = new THREE.MeshStandardMaterial({
      color: 0xc49746,
      metalness: 0.84,
      roughness: 0.3,
      roughnessMap: this.brushedGoldTex,
      emissive: 0x3b290b,
      emissiveIntensity: 0.08,
    });

    this.socketPadMaterial = new THREE.MeshStandardMaterial({
      color: 0x16352c,
      roughness: 0.56,
      metalness: 0.08,
    });

    this.mirrorBaseMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x36d6c4,
      emissive: 0x14998b,
      emissiveIntensity: 0.42,
      roughness: 0.08,
      metalness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    this.contactShadowMaterial = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });

    this.frostBadge1Material = new THREE.SpriteMaterial({
      map: this.frostBadge1Tex,
      transparent: true,
      depthTest: false,
    });

    this.frostBadge2Material = new THREE.SpriteMaterial({
      map: this.frostBadge2Tex,
      transparent: true,
      depthTest: false,
    });

    this.mountainMaterial = new THREE.MeshStandardMaterial({
      color: 0xaec6bc,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });

    this.cloudMaterial = new THREE.MeshStandardMaterial({
      color: 0xf9fbf7,
      roughness: 0.98,
      metalness: 0.0,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });

    this.shadowPlaneGeo = new THREE.PlaneGeometry(0.98, 0.98);
    this.shadowPlaneGeo.rotateX(-Math.PI / 2);

    this.sealBandGeo = new THREE.CylinderGeometry(0.325, 0.325, 0.042, 8);
    this.sealBandGeo.rotateY(Math.PI / 8);

    this.keyCollarGeo = new THREE.CylinderGeometry(0.085, 0.1, 0.036, 12);
    this.icicleSpikeGeo = new THREE.ConeGeometry(0.105, 0.34, 5);
    this.mirrorPlinthGeo = new THREE.CylinderGeometry(0.3, 0.34, 0.04, 8);
    this.mirrorPlinthGeo.rotateY(Math.PI / 8);
    this.mirrorFrameTopGeo = new THREE.BoxGeometry(0.86, 0.044, 0.128);
    this.mirrorFrameSideGeo = new THREE.BoxGeometry(0.052, 0.34, 0.128);
    this.mirrorGlassGeo = createMirrorPrismGeometry();
    this.lightningCrestGeo = createLightningCrestGeometry();

    this.lightningMat = new THREE.MeshStandardMaterial({
      color: 0x9ce9ff,
      emissive: 0x5cc8f5,
      emissiveIntensity: 0.72,
      roughness: 0.18,
      metalness: 0.32,
    });

    this.portalDiscGeo = new THREE.CircleGeometry(0.34, 24);
    this.portalDiscGeo.rotateX(-Math.PI / 2);

    this.portalBezelGeo = new THREE.RingGeometry(0.33, 0.415, 8);
    this.portalBezelGeo.rotateX(-Math.PI / 2);
    this.portalBezelGeo.rotateY(Math.PI / 8);

    this.portalOuterRingGeo = new THREE.RingGeometry(0.22, 0.3, 6);
    this.portalOuterRingGeo.rotateX(-Math.PI / 2);

    this.portalInnerVortexGeo = new THREE.RingGeometry(0.1, 0.19, 18);
    this.portalInnerVortexGeo.rotateX(-Math.PI / 2);

    const makePortalDiscMat = (hex: number): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });

    const makePortalVortexMat = (hex: number): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

    this.portalDiscMaterials = {
      jade: makePortalDiscMat(c.jade),
      azure: makePortalDiscMat(c.azure),
      gold: makePortalDiscMat(c.gold),
      violet: makePortalDiscMat(c.violet),
    };

    this.portalVortexMaterials = {
      jade: makePortalVortexMat(c.jade),
      azure: makePortalVortexMat(c.azure),
      gold: makePortalVortexMat(c.gold),
      violet: makePortalVortexMat(c.violet),
    };

    this.swordBladeMat = new THREE.MeshPhysicalMaterial({
      color: 0x6cd9b0,
      emissive: 0x359e79,
      emissiveIntensity: 0.65,
      roughness: 0.14,
      metalness: 0.18,
      clearcoat: 0.88,
    });

    this.swordAuraMat = new THREE.MeshBasicMaterial({
      color: 0xb7fae0,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.ensureMechanicResources();
  }

  private ensureMechanicResources(): void {
    if (!this.linkKnotGeo) {
      this.linkKnotGeo = new THREE.SphereGeometry(0.064, 10, 8);
    }
    if (!this.linkCharmGeo) {
      this.linkCharmGeo = new THREE.OctahedronGeometry(0.056, 0);
    }
    if (!this.countdownRingGeo) {
      this.countdownRingGeo = new THREE.TorusGeometry(0.455, 0.03, 10, 32);
      this.countdownRingGeo.rotateX(Math.PI / 2);
    }
    if (!this.armorStrapGeo) {
      this.armorStrapGeo = new THREE.BoxGeometry(0.95, 0.042, 0.1);
    }
    if (!this.armorClampGeo) {
      this.armorClampGeo = new THREE.BoxGeometry(0.058, 0.195, 0.12);
    }
    if (!this.armorRivetGeo) {
      this.armorRivetGeo = new THREE.CylinderGeometry(0.044, 0.052, 0.055, 8);
    }
    if (!this.armorFissureGeo) {
      this.armorFissureGeo = new THREE.BoxGeometry(0.68, 0.018, 0.028);
    }
    if (!this.talismanPlaqueGeo) {
      this.talismanPlaqueGeo = new THREE.BoxGeometry(0.36, 0.036, 0.36);
    }
    if (!this.talismanRimGeo) {
      this.talismanRimGeo = new THREE.BoxGeometry(0.42, 0.022, 0.42);
    }
    if (!this.talismanSigilGeo) {
      this.talismanSigilGeo = new THREE.BoxGeometry(0.18, 0.022, 0.042);
    }
    if (!this.talismanHaloGeo) {
      this.talismanHaloGeo = new THREE.RingGeometry(0.28, 0.34, 4);
      this.talismanHaloGeo.rotateX(-Math.PI / 2);
    }

    if (!this.linkCordMaterial) {
      this.linkCordMaterial = new THREE.MeshStandardMaterial({
        color: 0xf7d87c,
        emissive: 0xd99b2e,
        emissiveIntensity: 0.72,
        roughness: 0.24,
        metalness: 0.72,
      });
    }
    if (!this.countdownRingNormalMat) {
      this.countdownRingNormalMat = new THREE.MeshStandardMaterial({
        color: 0xd94f30,
        emissive: 0xd94f30,
        emissiveIntensity: 0.78,
        roughness: 0.24,
        metalness: 0.2,
      });
    }
    if (!this.countdownRingUrgentMat) {
      this.countdownRingUrgentMat = new THREE.MeshStandardMaterial({
        color: 0xff3b24,
        emissive: 0xff2b14,
        emissiveIntensity: 1.25,
        roughness: 0.18,
        metalness: 0.22,
      });
    }
    if (!this.armorIronMaterial) {
      this.armorIronMaterial = new THREE.MeshStandardMaterial({
        color: 0x33373d,
        emissive: 0x15181c,
        emissiveIntensity: 0.15,
        metalness: 0.82,
        roughness: 0.34,
        roughnessMap: this.brushedGoldTex,
      });
    }
    if (!this.armorBronzeMaterial) {
      this.armorBronzeMaterial = new THREE.MeshStandardMaterial({
        color: 0xb5884a,
        emissive: 0x3d280c,
        emissiveIntensity: 0.14,
        metalness: 0.86,
        roughness: 0.26,
        roughnessMap: this.brushedGoldTex,
      });
    }
    if (!this.armorFissureMaterial) {
      this.armorFissureMaterial = new THREE.MeshStandardMaterial({
        color: 0xffd773,
        emissive: 0xffaa2b,
        emissiveIntensity: 1.35,
        roughness: 0.16,
        metalness: 0.3,
      });
    }
    if (!this.talismanCrimsonMaterial) {
      this.talismanCrimsonMaterial = new THREE.MeshStandardMaterial({
        color: 0xc2251b,
        emissive: 0x991810,
        emissiveIntensity: 0.75,
        roughness: 0.24,
        metalness: 0.32,
      });
    }
    if (!this.talismanGoldMaterial) {
      this.talismanGoldMaterial = new THREE.MeshStandardMaterial({
        color: 0xf4cf6b,
        emissive: 0xd49b2e,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.86,
      });
    }
    if (!this.talismanHaloMaterial) {
      this.talismanHaloMaterial = new THREE.MeshBasicMaterial({
        color: 0xff6942,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    }
  }

  private getCountdownBadgeMaterial(value: number): THREE.SpriteMaterial {
    const digit = Math.max(1, Math.min(9, Math.floor(value)));
    const cached = this.countdownBadgeMaterials.get(digit);
    if (cached) return cached;

    const tex = createCountdownBadgeTexture(digit);
    let mat: THREE.SpriteMaterial;
    if (tex) {
      this.countdownBadgeTextures.set(digit, tex);
      mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthTest: false,
      });
    } else {
      mat = new THREE.SpriteMaterial({
        color: digit <= 2 ? 0xff3b24 : 0xd94f30,
        transparent: true,
        depthTest: false,
      });
    }
    this.countdownBadgeMaterials.set(digit, mat);
    return mat;
  }

  private buildSanctuaryEnvironment(scene: THREE.Scene): void {
    const backdrop = new THREE.Group();
    this.backdropGroup = backdrop;

    // Drifting volumetric cloud puffs below the floating altar
    const puffGeo = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 10; i += 1) {
      const cluster = new THREE.Group();
      const spreadX = -16 + i * 3.5;
      const baseY = -2.2 - (i % 3) * 0.65;
      const z = -10 + (i % 4) * 3.8;

      for (let j = 0; j < 4; j += 1) {
        const puff = new THREE.Mesh(puffGeo, this.cloudMaterial!);
        puff.position.set((j - 1.5) * 1.15, (j % 2) * 0.25, ((j + i) % 3 - 1) * 0.45);
        puff.scale.set(1.6 + (j % 2) * 0.5, 0.58, 1.15);
        cluster.add(puff);
      }

      cluster.position.set(spreadX, baseY, z);
      backdrop.add(cluster);
      this.clouds.push({
        group: cluster,
        speed: 0.22 + (i % 4) * 0.08,
        baseY,
        phase: i * 0.9,
        wrapSpan: 20,
      });
    }

    scene.add(backdrop);

    // Dedicated evolving 3D world biome diorama (disposed cleanly on theme change & destroy)
    this.biomeGroup = new THREE.Group();
    scene.add(this.biomeGroup);
    this.rebuildBiome();
  }

  private initPooledVfxMeshes(scene: THREE.Scene): void {
    // 1. Additive sparks (300 capacity)
    const sparkGeo = new THREE.OctahedronGeometry(0.068, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, this.vfx.maxParticles);
    sparkInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    sparkInst.frustumCulled = false;
    sparkInst.setColorAt(0, this.tmpColor.setHex(0xffffff));
    sparkInst.count = 0;
    scene.add(sparkInst);
    this.sparkInstanced = sparkInst;

    // 2. Physical 3D gravity shards (300 capacity)
    const shardGeo = new THREE.TetrahedronGeometry(0.095, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.18,
      flatShading: true,
    });
    const shardInst = new THREE.InstancedMesh(shardGeo, shardMat, this.vfx.maxParticles);
    shardInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    shardInst.frustumCulled = false;
    shardInst.castShadow = true;
    shardInst.setColorAt(0, this.tmpColor.setHex(0xffffff));
    shardInst.count = 0;
    scene.add(shardInst);
    this.shardInstanced = shardInst;

    // 3. Shockwave rings (16 capacity)
    const ringGeo = new THREE.RingGeometry(0.76, 1.0, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const waveInst = new THREE.InstancedMesh(ringGeo, ringMat, this.vfx.maxShockwaves);
    waveInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    waveInst.frustumCulled = false;
    waveInst.setColorAt(0, this.tmpColor.setHex(0xffffff));
    waveInst.count = 0;
    scene.add(waveInst);
    this.shockwaveInstanced = waveInst;

    // 4. 3D Bezier Qi orbs (24 capacity)
    const orbGeo = new THREE.SphereGeometry(0.115, 10, 8);
    const orbMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const orbInst = new THREE.InstancedMesh(orbGeo, orbMat, this.vfx.maxQiOrbs);
    orbInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    orbInst.frustumCulled = false;
    orbInst.setColorAt(0, this.tmpColor.setHex(0xffffff));
    orbInst.count = 0;
    scene.add(orbInst);
    this.qiOrbInstanced = orbInst;

    // 5. Ambient floating sanctuary dust motes (42 motes, combo-reactive)
    const dustCount = 42;
    const dustGeo = new THREE.OctahedronGeometry(0.038, 0);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xf7e3a8,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustInst = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
    dustInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    dustInst.frustumCulled = false;
    scene.add(dustInst);
    this.dustInstanced = dustInst;

    for (let i = 0; i < dustCount; i += 1) {
      this.dustMotes.push({
        x: Math.cos(i * 1.7) * (1.2 + (i % 5) * 0.9),
        y: 0.3 + (i % 7) * 0.45,
        z: Math.sin(i * 1.3) * (1.2 + (i % 5) * 0.9),
        speed: 0.25 + (i % 4) * 0.1,
        phase: i * 0.61,
        scale: 0.65 + (i % 3) * 0.3,
      });
    }

    // 6. Vertical Breakthrough light & jagged lightning pillars (6 capacity)
    const beamGeo = new THREE.CylinderGeometry(0.28, 0.56, 1, 16, 1, true);
    beamGeo.translate(0, 0.5, 0);
    const coreGeo = new THREE.CylinderGeometry(0.09, 0.16, 1, 12, 1, true);
    coreGeo.translate(0, 0.5, 0);

    for (let i = 0; i < this.vfx.maxPillars; i += 1) {
      const group = new THREE.Group();
      group.visible = false;

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xd4a14e,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xfff4d0,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);

      const boltPositions = new Float32Array(12 * 3);
      const boltGeo = new THREE.BufferGeometry();
      boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPositions, 3));
      const boltMat = new THREE.LineBasicMaterial({
        color: 0xfff6cf,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
      });
      const boltLine = new THREE.Line(boltGeo, boltMat);

      group.add(beamMesh, coreMesh, boltLine);
      scene.add(group);
      this.pillarVisuals.push({ group, beamMesh, coreMesh, boltLine, boltPositions });
    }

    // 7. Pre-allocated flight trail ribbons (6 capacity)
    for (let i = 0; i < MAX_RIBBONS; i += 1) {
      const positions = new Float32Array(RIBBON_SEGMENTS * 2 * 3);
      const indices: number[] = [];
      for (let s = 0; s < RIBBON_SEGMENTS - 1; s += 1) {
        const a = s * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setIndex(indices);

      const mat = new THREE.MeshBasicMaterial({
        color: this.trailPrimaryHex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);

      const points = Array.from({ length: RIBBON_SEGMENTS }, () => new THREE.Vector3());
      this.ribbonSlots.push({
        active: false,
        fading: false,
        age: 0,
        life: 0.32,
        taperWidth: 0.24,
        baseOpacity: 0.78,
        points,
        mesh,
        geometry: geo,
        material: mat,
        positions,
      });
    }

    // 8. Pooled 3D Xianxia Flying Swords (12 capacity)
    for (let i = 0; i < this.vfx.maxSwords; i += 1) {
      const swordGroup = createFlyingSwordGroup(
        this.swordBladeMat!,
        this.goldMaterial!,
        this.swordAuraMat!,
      );
      swordGroup.visible = false;
      scene.add(swordGroup);
      this.swordVisuals.push(swordGroup);
    }

    // 9. Pooled 3D midpoint-displacement fractal lightning arcs (8 capacity)
    for (let i = 0; i < this.vfx.maxLightningArcs; i += 1) {
      const positions = new Float32Array(LIGHTNING_POINT_COUNT * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0x8be4ff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      this.lightningVisuals.push({ line, positions });
    }
  }

  private buildHintHalo(scene: THREE.Scene): void {
    const group = new THREE.Group();
    group.visible = false;

    const ringGeo = new THREE.TorusGeometry(0.49, 0.025, 10, 32);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xebd07d,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(ringGeo, ringMat);

    const discGeo = new THREE.RingGeometry(0.42, 0.48, 32);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0xd4a14e,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const innerRing = new THREE.Mesh(discGeo, discMat);

    group.add(outerRing, innerRing);
    scene.add(group);
    this.hintGroup = group;
  }

  private buildHoverPreviewBeam(scene: THREE.Scene): void {
    const group = new THREE.Group();
    group.visible = false;

    const barGeo = new THREE.BoxGeometry(1, 0.022, 0.13);
    const coreGeo = new THREE.BoxGeometry(1, 0.028, 0.052);

    // Sculpted 3D chevron arrowhead lying flat on XZ pointing along +X
    const chevShape = new THREE.Shape();
    chevShape.moveTo(0.24, 0);
    chevShape.lineTo(-0.14, 0.20);
    chevShape.lineTo(-0.04, 0);
    chevShape.lineTo(-0.14, -0.20);
    chevShape.closePath();
    const chevronGeo = new THREE.ExtrudeGeometry(chevShape, {
      depth: 0.024,
      bevelEnabled: false,
    });
    chevronGeo.rotateX(-Math.PI / 2);
    chevronGeo.translate(0, -0.012, 0);

    const lockRingGeo = new THREE.RingGeometry(0.37, 0.48, 28);
    lockRingGeo.rotateX(-Math.PI / 2);

    const outerClearMat = new THREE.MeshBasicMaterial({
      color: 0x38e8a8,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreClearMat = new THREE.MeshBasicMaterial({
      color: 0xffe07a,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerBlockedMat = new THREE.MeshBasicMaterial({
      color: 0xff6b6b,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreBlockedMat = new THREE.MeshBasicMaterial({
      color: 0xffb27a,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const chevronClearMat = new THREE.MeshBasicMaterial({
      color: 0xffe07a,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const chevronBlockedMat = new THREE.MeshBasicMaterial({
      color: 0xff7a6b,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lockRingMat = new THREE.MeshBasicMaterial({
      color: 0xff6b6b,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const segments: PreviewBeamSegmentVisual[] = [];
    for (let i = 0; i < 6; i += 1) {
      const outer = new THREE.Mesh(barGeo, outerClearMat);
      outer.visible = false;
      outer.renderOrder = 6;
      const core = new THREE.Mesh(coreGeo, coreClearMat);
      core.visible = false;
      core.renderOrder = 7;
      group.add(outer, core);
      segments.push({ outer, core });
    }

    const chevronGroup = new THREE.Group();
    chevronGroup.visible = false;
    const chevronMesh = new THREE.Mesh(chevronGeo, chevronClearMat);
    chevronMesh.renderOrder = 8;
    chevronGroup.add(chevronMesh);
    group.add(chevronGroup);

    const lockRing = new THREE.Mesh(lockRingGeo, lockRingMat);
    lockRing.visible = false;
    lockRing.renderOrder = 8;
    group.add(lockRing);

    scene.add(group);
    this.hoverPreview = {
      group,
      segments,
      chevronGroup,
      chevronMesh,
      lockRing,
      barGeo,
      coreGeo,
      chevronGeo,
      lockRingGeo,
      outerClearMat,
      coreClearMat,
      outerBlockedMat,
      coreBlockedMat,
      chevronClearMat,
      chevronBlockedMat,
      lockRingMat,
      tipBaseX: 0,
      tipBaseZ: 0,
      tipDirX: 1,
      tipDirZ: 0,
      hasTip: false,
      isClear: true,
    };
  }

  private buildBreakthroughEmblem(scene: THREE.Scene): void {
    if (!this.assets || !this.emblemJadeMaterial || !this.goldMaterial) return;
    const mesh = new THREE.Mesh(this.assets.realmEmblem, this.emblemJadeMaterial);
    mesh.visible = false;
    mesh.castShadow = true;

    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.78, 0.036, 10, 6),
      this.goldMaterial,
    );
    rimRing.rotation.z = Math.PI / 6;
    mesh.add(rimRing);

    scene.add(mesh);
    this.breakthroughEmblemMesh = mesh;
  }

  private buildSpiritGuardian(scene: THREE.Scene): void {
    const rig = createSpiritGuardianRig({
      porcelainVeinTex: this.porcelainVeinTex,
      brushedGoldTex: this.brushedGoldTex,
    });
    scene.add(rig.root);
    this.spiritGuardian = rig;
  }

  private getAltarRadius(): number {
    const halfGridX = this.currentBoardCols * CELL_SPACING * 0.5;
    const halfGridZ = this.currentBoardRows * CELL_SPACING * 0.5;
    const maxHalf = Math.max(halfGridX, halfGridZ);
    return maxHalf * 1.18 + 0.20;
  }

  private getBossTargetCoords(out: THREE.Vector3 = this.tmpBossTarget): THREE.Vector3 {
    const clampedY =
      this.currentViewportAspect > 1.2
        ? Math.max(2.35, 3.8 - (this.currentViewportAspect - 1.2) * 2.5)
        : 3.8;
    return out.set(0, clampedY, -this.getAltarRadius() - 1.4);
  }

  private rebuildBiome(): void {
    if (!this.biomeGroup) return;
    this.biomeAnimators.length = 0;
    disposeObjectSubtree(this.biomeGroup);
    this.biomeGroup.clear();

    populateBiomeGroup(
      this.activeTheme.id,
      this.biomeGroup,
      {
        porcelainVeinTex: this.porcelainVeinTex,
        brushedGoldTex: this.brushedGoldTex,
        cliffRockTex: this.proceduralTextures?.cliffRockTex ?? null,
      },
      this.biomeAnimators,
    );
    this.rescaleBiomeAndBoss();
  }

  private rescaleBiomeAndBoss(): void {
    const altarRadius = this.getAltarRadius();
    if (this.biomeGroup) {
      // Push floating bamboo & biome landmarks slightly outward and behind the enlarged straight-on board
      const scale = (altarRadius * 1.15) / BASE_ALTAR_RADIUS;
      this.biomeGroup.scale.setScalar(scale);
      this.biomeGroup.position.set(0, 0, -altarRadius * 0.22);
    }
    if (this.spiritGuardian) {
      const { x, y, z } = this.getBossTargetCoords();
      this.spiritGuardian.root.position.set(x, y, z);
    }
  }

  private rebuildAltar(rows: number, cols: number): void {
    if (!this.altarGroup) return;

    // Dispose old altar geometries (materials are shared!)
    for (let i = this.altarGroup.children.length - 1; i >= 0; i -= 1) {
      const child = this.altarGroup.children[i];
      child.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) {
          obj.dispose();
        }
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
        }
      });
      this.altarGroup.remove(child);
    }

    const halfGridX = (cols * CELL_SPACING) * 0.5;
    const halfGridZ = (rows * CELL_SPACING) * 0.5;
    const maxHalf = Math.max(halfGridX, halfGridZ);
    const altarRadius = maxHalf * 1.18 + 0.20;

    const gridSpanX = cols * CELL_SPACING;
    const gridSpanZ = rows * CELL_SPACING;

    // 1. Sculpted beveled Celadon-Porcelain square altar plinth framing the entire N×N board cleanly
    const plinthW = gridSpanX + 0.52;
    const plinthD = gridSpanZ + 0.52;
    const plinthShape = new THREE.Shape();
    const pw = plinthW * 0.5;
    const pd = plinthD * 0.5;
    const pr = 0.22;
    plinthShape.moveTo(-pw + pr, -pd);
    plinthShape.lineTo(pw - pr, -pd);
    plinthShape.quadraticCurveTo(pw, -pd, pw, -pd + pr);
    plinthShape.lineTo(pw, pd - pr);
    plinthShape.quadraticCurveTo(pw, pd, pw - pr, pd);
    plinthShape.lineTo(-pw + pr, pd);
    plinthShape.quadraticCurveTo(-pw, pd, -pw, pd - pr);
    plinthShape.lineTo(-pw, -pd + pr);
    plinthShape.quadraticCurveTo(-pw, -pd, -pw + pr, -pd);
    const deckGeo = new THREE.ExtrudeGeometry(plinthShape, {
      depth: 0.30,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    deckGeo.rotateX(Math.PI / 2);
    const deckMesh = new THREE.Mesh(deckGeo, this.altarStoneMaterial!);
    deckMesh.position.y = -0.048;
    deckMesh.receiveShadow = true;
    deckMesh.castShadow = true;
    this.altarGroup.add(deckMesh);

    // 2. Ornate antique-gold corner studs on the 4 chamfered porcelain plinth corners
    const studOffsetX = gridSpanX * 0.5 + 0.14;
    const studOffsetZ = gridSpanZ * 0.5 + 0.14;
    const cornerSigns: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    for (const [sx, sz] of cornerSigns) {
      const stud = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.032, 0.18),
        this.altarTrimGoldMaterial!,
      );
      stud.position.set(sx * studOffsetX, 0.012, sz * studOffsetZ);
      stud.rotation.y = Math.PI / 4;
      this.altarGroup.add(stud);
    }

    // 3. Recessed inner square dark imperial jade basin (#1e4439) for high figure-ground contrast
    const basinGeo = new THREE.BoxGeometry(gridSpanX + 0.10, 0.014, gridSpanZ + 0.10);
    const basinMesh = new THREE.Mesh(basinGeo, this.gridBasinMaterial!);
    basinMesh.position.y = 0.001;
    basinMesh.receiveShadow = true;
    this.altarGroup.add(basinMesh);

    // 3b. Raised brushed antique-gold square frame around the dark jade basin
    const borderSpanX = gridSpanX + 0.16;
    const borderSpanZ = gridSpanZ + 0.16;
    const frameThick = 0.085;
    const frameHeight = 0.030;
    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(borderSpanX + frameThick, frameHeight, frameThick),
      this.altarTrimGoldMaterial!,
    );
    topBar.position.set(0, 0.011, -borderSpanZ * 0.5);
    const botBar = new THREE.Mesh(
      new THREE.BoxGeometry(borderSpanX + frameThick, frameHeight, frameThick),
      this.altarTrimGoldMaterial!,
    );
    botBar.position.set(0, 0.011, borderSpanZ * 0.5);
    const leftBar = new THREE.Mesh(
      new THREE.BoxGeometry(frameThick, frameHeight, borderSpanZ),
      this.altarTrimGoldMaterial!,
    );
    leftBar.position.set(-borderSpanX * 0.5, 0.011, 0);
    const rightBar = new THREE.Mesh(
      new THREE.BoxGeometry(frameThick, frameHeight, borderSpanZ),
      this.altarTrimGoldMaterial!,
    );
    rightBar.position.set(borderSpanX * 0.5, 0.011, 0);
    this.altarGroup.add(topBar, botBar, leftBar, rightBar);

    // 3c. Subtle antique-gold (#c49746) grid inlay hairlines between rows & columns
    for (let r = 1; r < rows; r += 1) {
      const zLine = (r - rows * 0.5) * CELL_SPACING;
      const hLine = new THREE.Mesh(
        new THREE.BoxGeometry(gridSpanX, 0.005, 0.024),
        this.gridInlayGoldMaterial!,
      );
      hLine.position.set(0, 0.010, zLine);
      this.altarGroup.add(hLine);
    }
    for (let c = 1; c < cols; c += 1) {
      const xLine = (c - cols * 0.5) * CELL_SPACING;
      const vLine = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 0.005, gridSpanZ),
        this.gridInlayGoldMaterial!,
      );
      vLine.position.set(xLine, 0.010, 0);
      this.altarGroup.add(vLine);
    }

    // 4. Instanced recessed deep-jade grid cell sockets
    const totalCells = rows * cols;
    const padGeo = new THREE.BoxGeometry(0.86, 0.008, 0.86);
    const padInst = new THREE.InstancedMesh(padGeo, this.socketPadMaterial!, totalCells);
    padInst.receiveShadow = true;
    let idx = 0;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const { x, z } = boardToWorld(r, c, rows, cols);
        this.tmpPos.set(x, 0.002, z);
        this.tmpQuat.identity();
        this.tmpScale.set(1, 1, 1);
        this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        padInst.setMatrixAt(idx, this.tmpMat4);
        idx += 1;
      }
    }
    padInst.instanceMatrix.needsUpdate = true;
    this.altarGroup.add(padInst);

    // 5. Gold collar & carved celadon lower floating spire
    const collarGeo = new THREE.CylinderGeometry(altarRadius * 0.955, altarRadius * 0.91, 0.09, 8);
    collarGeo.rotateY(Math.PI / 8);
    const collarMesh = new THREE.Mesh(collarGeo, this.altarTrimGoldMaterial!);
    collarMesh.position.y = -0.37;
    this.altarGroup.add(collarMesh);

    const apronGeo = new THREE.CylinderGeometry(altarRadius * 0.87, altarRadius * 0.65, 0.54, 8);
    apronGeo.rotateY(Math.PI / 8);
    const apronMesh = new THREE.Mesh(apronGeo, this.altarCeladonMaterial!);
    apronMesh.position.y = -0.68;
    apronMesh.castShadow = true;
    this.altarGroup.add(apronMesh);

    const spireGeo = new THREE.CylinderGeometry(altarRadius * 0.54, altarRadius * 0.14, 0.78, 8);
    spireGeo.rotateY(Math.PI / 8);
    const spireMesh = new THREE.Mesh(spireGeo, this.altarCeladonMaterial!);
    spireMesh.position.y = -1.3;
    this.altarGroup.add(spireMesh);
  }

  private updateCameraFraming(immediate = false): void {
    if (!this.camera || !this.renderer) return;

    const canvas = this.renderer.domElement;
    const width = Math.max(1, canvas.clientWidth || 390);
    const height = Math.max(1, canvas.clientHeight || 844);
    const metrics = computeFramingMetrics(
      this.currentBoardRows,
      this.currentBoardCols,
      width,
      height,
      this.camera.fov,
    );

    this.currentExitDist = metrics.exitDist;
    this.currentViewportAspect = width / height;

    this.camera.aspect = width / height;
    this.camera.far = metrics.cameraFar;
    this.camera.updateProjectionMatrix();

    if (this.scene?.fog instanceof THREE.Fog) {
      this.scene.fog.near = metrics.fogNear;
      this.scene.fog.far = metrics.fogFar;
    }

    if (this.sunLight) {
      const sCam = this.sunLight.shadow.camera;
      sCam.left = -metrics.shadowHalfExtent;
      sCam.right = metrics.shadowHalfExtent;
      sCam.top = metrics.shadowHalfExtent;
      sCam.bottom = -metrics.shadowHalfExtent;
      sCam.far = metrics.shadowFar;
      sCam.updateProjectionMatrix();
    }

    // Straight-on elevated 62° studio angle so the puzzle grid fills portrait screens larger & crisper
    const pitch = THREE.MathUtils.degToRad(62);
    const yaw = THREE.MathUtils.degToRad(0);
    const horiz = metrics.cameraDist * Math.cos(pitch);

    this.cameraBasePos.set(
      Math.sin(yaw) * horiz,
      metrics.cameraDist * Math.sin(pitch),
      Math.cos(yaw) * horiz,
    );
    const targetZ =
      this.currentViewportAspect < 0.75
        ? 0.08
        : this.currentViewportAspect > 1.2
          ? 0.06
          : 0.0;
    this.cameraTarget.set(0, -0.06, targetZ);

    if (immediate || !this.cameraInitialized) {
      this.cameraInitialized = true;
      this.cameraCurrentPos.copy(this.cameraBasePos);
      this.cameraCurrentTarget.copy(this.cameraTarget);
      this.camera.position.copy(this.cameraBasePos);
      this.camera.lookAt(this.cameraTarget);
    }
    this.rescaleBiomeAndBoss();
  }

  private computeTargetPixelRatio(width: number, height: number): number {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const isPortraitMobile = height > width && width <= 640;
    return Math.min(dpr, isPortraitMobile ? 1.75 : 2);
  }

  private handleResize(): void {
    if (!this.renderer || !this.host) return;
    const width = Math.max(1, this.host.clientWidth || window.innerWidth || 390);
    const height = Math.max(1, this.host.clientHeight || window.innerHeight || 844);
    this.renderer.setPixelRatio(this.computeTargetPixelRatio(width, height));
    this.renderer.setSize(width, height, false);
    this.updateCameraFraming(true);
  }

  private handleVisibilityChange(): void {
    if (this.disposed || !this.renderer) return;
    if (typeof document !== 'undefined' && document.hidden) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    } else if (this.rafId === null) {
      this.lastTimeMs = performance.now();
      this.startLoop();
    }
  }

  /** Apply one of the 8 Realm visual themes from catalog THEMES. */
  setTheme(themeId: ThemeId): void {
    const theme = getThemeById(themeId);
    this.activeTheme = theme;

    const skyPal = getSkyPalette(theme.id);
    updateSkyTheme(this.skyDome, theme);

    if (this.scene) {
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.setHex(skyPal.horizonHex);
      }
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.setHex(skyPal.fogHex);
      }
    }

    if (this.skyCtx && this.skyCanvas && this.skyTexture) {
      paintSkyCanvas(
        this.skyCtx,
        this.skyCanvas.width,
        this.skyCanvas.height,
        theme.skyTopCss,
        theme.skyBottomCss,
      );
      this.skyTexture.needsUpdate = true;
    }

    if (this.altarStoneMaterial) {
      this.altarStoneMaterial.color.setHex(theme.altarStoneHex);
    }
    if (this.altarTrimGoldMaterial) {
      this.altarTrimGoldMaterial.color.setHex(
        theme.id === 'jade' ? 0xc89b4b : theme.trimGoldHex,
      );
    }
    if (this.altarCeladonMaterial) {
      this.tmpColor.set(theme.accentCss).lerp(new THREE.Color(0xcbd6d0), 0.55);
      this.altarCeladonMaterial.color.copy(this.tmpColor);
    }
    if (this.mountainMaterial) {
      this.tmpColor.setHex(theme.fogHex).lerp(new THREE.Color(0x7c9b8f), 0.35);
      this.mountainMaterial.color.copy(this.tmpColor);
    }
    if (this.cloudMaterial) {
      this.tmpColor2.setHex(0xffffff);
      this.tmpColor.setHex(theme.fogHex).lerp(this.tmpColor2, 0.72);
      this.cloudMaterial.color.copy(this.tmpColor);
    }

    for (const c of TILE_COLORS) {
      this.tileMaterials?.[c].color.setHex(theme.tileColors[c]);
      if (this.hoverTileMaterials?.[c]) {
        this.hoverTileMaterials[c].color.setHex(theme.tileColors[c]);
        this.hoverTileMaterials[c].emissive.setHex(theme.tileColors[c]);
      }
      if (this.sealBandMaterials?.[c]) {
        this.sealBandMaterials[c].color.setHex(theme.tileColors[c]);
        this.sealBandMaterials[c].emissive.setHex(theme.tileColors[c]);
      }
      if (this.keyAccentMaterials?.[c]) {
        this.keyAccentMaterials[c].color.setHex(theme.tileColors[c]);
        this.keyAccentMaterials[c].emissive.setHex(theme.tileColors[c]);
      }
      if (this.portalDiscMaterials?.[c]) {
        this.portalDiscMaterials[c].color.setHex(theme.tileColors[c]);
      }
      if (this.portalVortexMaterials?.[c]) {
        this.portalVortexMaterials[c].color.setHex(theme.tileColors[c]);
      }
    }

    this.rebuildBiome();
  }

  /** Set active Spirit Arrow flight trail cosmetic colors from catalog TRAILS. */
  setTrail(trailId: TrailId): void {
    const trail = getTrailById(trailId) ?? TRAILS[0];
    this.trailPrimaryHex = trail.primaryHex;
    this.trailSecondaryHex = trail.secondaryHex;
    for (const slot of this.ribbonSlots) {
      slot.material.color.setHex(this.trailPrimaryHex);
    }
  }

  /** Build/replace the live 3D board tiles & twin portals from a BoardState. */
  loadBoard(board: BoardState, options?: LoadBoardOptions): void;
  loadBoard(
    board: BoardState,
    tutorialHintTileId?: number,
    isBreakthroughTrialOrOptions?: boolean | LoadBoardOptions,
  ): void;
  loadBoard(
    board: BoardState,
    tutorialHintTileIdOrOptions?: number | LoadBoardOptions,
    isBreakthroughTrialOrOptions: boolean | LoadBoardOptions = false,
  ): void {
    let tutorialHintTileId: number | undefined;
    let isBreakthroughTrial = false;
    let isBossStage = false;

    if (typeof tutorialHintTileIdOrOptions === 'object' && tutorialHintTileIdOrOptions !== null) {
      tutorialHintTileId = tutorialHintTileIdOrOptions.tutorialHintTileId;
      isBreakthroughTrial = Boolean(tutorialHintTileIdOrOptions.isBreakthroughTrial);
      isBossStage = Boolean(tutorialHintTileIdOrOptions.isBossStage || isBreakthroughTrial);
    } else {
      tutorialHintTileId = tutorialHintTileIdOrOptions;
      if (typeof isBreakthroughTrialOrOptions === 'object' && isBreakthroughTrialOrOptions !== null) {
        tutorialHintTileId = isBreakthroughTrialOrOptions.tutorialHintTileId ?? tutorialHintTileId;
        isBreakthroughTrial = Boolean(isBreakthroughTrialOrOptions.isBreakthroughTrial);
        isBossStage = Boolean(isBreakthroughTrialOrOptions.isBossStage || isBreakthroughTrial);
      } else {
        isBreakthroughTrial = Boolean(isBreakthroughTrialOrOptions);
        isBossStage = isBreakthroughTrial;
      }
    }

    this.isBreakthroughTrial = isBreakthroughTrial;
    this.isBossStage = isBossStage;
    this.bossFinaleActive = false;
    this.bossFinaleElapsed = 0;
    this.bossFinaleShattered = false;
    this.bossFinaleOnComplete = undefined;
    this.bossTargetHpRatio = 1;
    this.bossHpRatio = 1;
    this.bossShattered = false;
    this.bossEphemeralTimer = 0;
    this.bossHitFlashTimer = 0;
    this.bossRecoilOffset.set(0, 0, 0);
    // Keep static background 3D guardian hidden during normal Boss patrol (AppShell renders roaming Boss actor)
    this.bossOpacity = 0;
    if (this.spiritGuardian) {
      this.spiritGuardian.root.visible = false;
    }

    this.currentBoardState = cloneBoard(board);
    this.setHoveredTile(null);

    if (!this.boardGroup || !this.assets) return;

    this.vfx.reset();
    this.clearActiveRibbons();
    this.clearLineClearDances();
    this.showHintHighlight(null);
    if (this.breakthroughEmblemMesh) {
      this.breakthroughEmblemMesh.visible = false;
      this.breakthroughEmblemTimer = 0;
    }

    const dimensionsChanged =
      this.currentBoardRows !== board.rows || this.currentBoardCols !== board.cols;
    this.currentBoardRows = board.rows;
    this.currentBoardCols = board.cols;

    if (dimensionsChanged) {
      this.rebuildAltar(board.rows, board.cols);
      this.updateCameraFraming();
    }
    this.rescaleBiomeAndBoss();

    // Remove existing tile groups cleanly (shared geometries & shared materials stay alive)
    for (const entry of this.tilesById.values()) {
      this.boardGroup.remove(entry.group);
    }
    this.tilesById.clear();
    this.tileCoordsById.clear();

    // Rebuild recessed Twin Portals (Cổng Càn Khôn) using shared geometries & materials
    this.portalVisuals.length = 0;
    if (this.portalsGroup) {
      this.portalsGroup.clear();
      if (board.portals && board.portals.length > 0) {
        for (const portal of board.portals) {
          const pVis = this.createPortalPairVisual(portal, board.rows, board.cols);
          this.portalVisuals.push(pVis);
        }
      }
    }

    // Rebuild 3D Jade Mirror Prisms (Ngọc Kính) and dispose previous mirror materials cleanly
    this.clearMirrors();
    if (this.mirrorsGroup && board.mirrors && board.mirrors.length > 0) {
      for (const mirror of board.mirrors) {
        const mVis = this.createMirrorVisual(mirror, board.rows, board.cols);
        this.mirrorVisuals.push(mVis);
      }
    }

    // Dispose previous Song Liên Tiễn silk cords cleanly before creating new tiles
    this.clearLinkCords();

    for (const tile of board.tiles) {
      const entry = this.createTileVisual(tile, board.rows, board.cols);
      this.tilesById.set(tile.id, entry);
      this.tileCoordsById.set(tile.id, { x: entry.baseX, z: entry.baseZ });
      this.boardGroup.add(entry.group);
    }

    this.syncLinkCords(board);

    if (tutorialHintTileId !== undefined) {
      this.showHintHighlight(tutorialHintTileId);
    }
  }

  private createPortalPairVisual(
    portal: PortalPair,
    rows: number,
    cols: number,
  ): PortalVisualEntry {
    const posA = boardToWorld(portal.a.row, portal.a.col, rows, cols);
    const posB = boardToWorld(portal.b.row, portal.b.col, rows, cols);
    const discMat = this.portalDiscMaterials![portal.color];
    const vortexMat = this.portalVortexMaterials![portal.color];

    const buildNode = (x: number, z: number): { outer: THREE.Object3D; inner: THREE.Object3D } => {
      const pGroup = new THREE.Group();
      pGroup.position.set(x, 0.012, z);

      const disc = new THREE.Mesh(this.portalDiscGeo!, discMat);
      pGroup.add(disc);

      const bezel = new THREE.Mesh(this.portalBezelGeo!, this.altarTrimGoldMaterial!);
      bezel.position.y = 0.002;
      pGroup.add(bezel);

      const outer = new THREE.Mesh(this.portalOuterRingGeo!, vortexMat);
      outer.position.y = 0.004;
      pGroup.add(outer);

      const inner = new THREE.Mesh(this.portalInnerVortexGeo!, vortexMat);
      inner.position.y = 0.006;
      pGroup.add(inner);

      this.portalsGroup!.add(pGroup);
      return { outer, inner };
    };

    const nodeA = buildNode(posA.x, posA.z);
    const nodeB = buildNode(posB.x, posB.z);

    return {
      portal,
      colorHex: this.activeTheme.tileColors[portal.color],
      ax: posA.x,
      az: posA.z,
      bx: posB.x,
      bz: posB.z,
      outerA: nodeA.outer,
      innerA: nodeA.inner,
      outerB: nodeB.outer,
      innerB: nodeB.inner,
      pulseTimer: 0,
    };
  }

  private clearMirrors(): void {
    for (const m of this.mirrorVisuals) {
      m.glassMaterial.dispose();
    }
    this.mirrorVisuals.length = 0;
    this.mirrorsGroup?.clear();
  }

  private ensureLinksGroup(): THREE.Group | null {
    if (!this.boardGroup) return null;
    if (!this.linksGroup) {
      this.linksGroup = new THREE.Group();
      this.boardGroup.add(this.linksGroup);
    }
    return this.linksGroup;
  }

  private clearLinkCords(): void {
    for (const cord of this.linkCords.values()) {
      cord.cordGeometry.dispose();
      this.linksGroup?.remove(cord.group);
    }
    this.linkCords.clear();
    this.linksGroup?.clear();
  }

  private disposeLinkCord(key: string, spawnDetachSparks = false): void {
    const cord = this.linkCords.get(key);
    if (!cord) return;
    if (spawnDetachSparks) {
      const mx = (cord.ax + cord.bx) * 0.5;
      const mz = (cord.az + cord.bz) * 0.5;
      this.vfx.spawnBurst3D(mx, 0.58, mz, 10, 0xf7d87c, 2.4);
    }
    cord.cordGeometry.dispose();
    this.linksGroup?.remove(cord.group);
    this.linkCords.delete(key);
  }

  private removeLinkCordsForTile(tileId: number, spawnDetachSparks = false): void {
    const keysToRemove: string[] = [];
    for (const [key, cord] of this.linkCords.entries()) {
      if (cord.tileIdA === tileId || cord.tileIdB === tileId) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      this.disposeLinkCord(key, spawnDetachSparks);
    }
  }

  private createLinkCordVisual(
    key: string,
    entryA: TileVisualEntry,
    entryB: TileVisualEntry,
  ): LinkCordVisualEntry {
    this.ensureMechanicResources();
    const ax = entryA.baseX;
    const az = entryA.baseZ;
    const bx = entryB.baseX;
    const bz = entryB.baseZ;
    const dist = Math.hypot(bx - ax, bz - az);
    const archY = 0.56 + Math.min(0.42, dist * 0.14);

    const start = new THREE.Vector3(ax, 0.27, az);
    const mid = new THREE.Vector3((ax + bx) * 0.5, archY, (az + bz) * 0.5);
    const end = new THREE.Vector3(bx, 0.27, bz);
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const cordGeometry = new THREE.TubeGeometry(curve, 18, 0.028, 7, false);

    const group = new THREE.Group();
    const cordMesh = new THREE.Mesh(cordGeometry, this.linkCordMaterial!);
    group.add(cordMesh);

    const knotMat = this.goldMaterial ?? this.linkCordMaterial!;
    const knotA = new THREE.Mesh(this.linkKnotGeo!, knotMat);
    knotA.position.copy(start);
    const knotB = new THREE.Mesh(this.linkKnotGeo!, knotMat);
    knotB.position.copy(end);

    const apexPos = curve.getPoint(0.5);
    const apexCharm = new THREE.Mesh(this.linkCharmGeo!, this.linkCordMaterial!);
    apexCharm.position.copy(apexPos);

    group.add(knotA, knotB, apexCharm);
    return {
      key,
      tileIdA: entryA.id,
      tileIdB: entryB.id,
      ax,
      az,
      bx,
      bz,
      group,
      cordGeometry,
      knotA,
      knotB,
      apexCharm,
      phase: (entryA.id * 0.73 + entryB.id * 1.19) % (Math.PI * 2),
    };
  }

  private syncLinkCords(board: BoardState): void {
    const linksGroup = this.ensureLinksGroup();
    if (!linksGroup) return;

    const liveTileById = new Map<number, TileState>();
    for (const t of board.tiles) {
      const entry = this.tilesById.get(t.id);
      if (entry && !entry.exiting) {
        liveTileById.set(t.id, t);
      }
    }

    const desiredPairs = new Map<string, [TileVisualEntry, TileVisualEntry]>();
    for (const t of liveTileById.values()) {
      if (t.linkedId == null) continue;
      const partner = liveTileById.get(t.linkedId);
      if (!partner || partner.id === t.id) continue;
      const idA = Math.min(t.id, partner.id);
      const idB = Math.max(t.id, partner.id);
      const key = `${idA}:${idB}`;
      if (!desiredPairs.has(key)) {
        const entryA = this.tilesById.get(idA);
        const entryB = this.tilesById.get(idB);
        if (entryA && entryB && !entryA.exiting && !entryB.exiting) {
          desiredPairs.set(key, [entryA, entryB]);
        }
      }
    }

    // Remove & dispose cords no longer active or whose endpoints moved
    for (const [key, existing] of Array.from(this.linkCords.entries())) {
      const desired = desiredPairs.get(key);
      if (!desired) {
        this.disposeLinkCord(key, false);
        continue;
      }
      const [entryA, entryB] = desired;
      const moved =
        Math.abs(existing.ax - entryA.baseX) > 0.005 ||
        Math.abs(existing.az - entryA.baseZ) > 0.005 ||
        Math.abs(existing.bx - entryB.baseX) > 0.005 ||
        Math.abs(existing.bz - entryB.baseZ) > 0.005;
      if (moved) {
        this.disposeLinkCord(key, false);
      }
    }

    // Create any missing cords
    for (const [key, [entryA, entryB]] of desiredPairs.entries()) {
      if (this.linkCords.has(key)) continue;
      const cord = this.createLinkCordVisual(key, entryA, entryB);
      linksGroup.add(cord.group);
      this.linkCords.set(key, cord);
    }
  }

  private buildArmorGroup(layers: number): THREE.Group {
    this.ensureMechanicResources();
    const group = new THREE.Group();
    const ironMat = this.armorIronMaterial!;
    const bronzeMat = this.armorBronzeMaterial!;

    const makeDiagonalBand = (angleY: number, includeFissure: boolean): THREE.Group => {
      const band = new THREE.Group();
      band.rotation.y = angleY;

      const topStrap = new THREE.Mesh(this.armorStrapGeo!, ironMat);
      topStrap.position.y = 0.232;
      topStrap.castShadow = true;
      band.add(topStrap);

      const clampL = new THREE.Mesh(this.armorClampGeo!, bronzeMat);
      clampL.position.set(-0.46, 0.132, 0);
      const clampR = new THREE.Mesh(this.armorClampGeo!, bronzeMat);
      clampR.position.set(0.46, 0.132, 0);
      band.add(clampL, clampR);

      if (includeFissure) {
        const fissure = new THREE.Mesh(this.armorFissureGeo!, this.armorFissureMaterial!);
        fissure.position.set(0, 0.256, 0);
        band.add(fissure);
      }
      return band;
    };

    if (layers >= 2) {
      // 2 heavy crossed dark basalt-bronze straps + 4 corner rivets
      group.add(makeDiagonalBand(Math.PI / 4, false));
      group.add(makeDiagonalBand(-Math.PI / 4, false));
      const corners: Array<[number, number]> = [
        [-0.31, -0.31],
        [0.31, -0.31],
        [-0.31, 0.31],
        [0.31, 0.31],
      ];
      for (const [rx, rz] of corners) {
        const rivet = new THREE.Mesh(this.armorRivetGeo!, bronzeMat);
        rivet.position.set(rx, 0.236, rz);
        group.add(rivet);
      }
    } else {
      // 1 remaining cracked diagonal band with warm golden fissure glow + 2 rivets
      group.add(makeDiagonalBand(Math.PI / 4, true));
      const corners: Array<[number, number]> = [
        [-0.31, 0.31],
        [0.31, -0.31],
      ];
      for (const [rx, rz] of corners) {
        const rivet = new THREE.Mesh(this.armorRivetGeo!, bronzeMat);
        rivet.position.set(rx, 0.236, rz);
        group.add(rivet);
      }
    }
    return group;
  }

  private applyTileArmorVisual(entry: TileVisualEntry, targetArmor: number): void {
    const clamped = Math.max(0, Math.floor(targetArmor));
    if (entry.armorGroup) {
      entry.bodyGroup.remove(entry.armorGroup);
      entry.armorGroup = null;
    }
    entry.armorLayers = clamped;
    if (clamped <= 0) return;

    const armorGroup = this.buildArmorGroup(clamped);
    entry.bodyGroup.add(armorGroup);
    entry.armorGroup = armorGroup;
  }

  private applyTileCountdownVisual(entry: TileVisualEntry, targetCountdown: number | null): void {
    const normalized =
      targetCountdown != null && targetCountdown > 0 ? Math.floor(targetCountdown) : null;
    entry.countdownValue = normalized;

    if (normalized === null) {
      if (entry.countdownRing) {
        entry.bodyGroup.remove(entry.countdownRing);
        entry.countdownRing = null;
      }
      if (entry.countdownBadge) {
        entry.bodyGroup.remove(entry.countdownBadge);
        entry.countdownBadge = null;
      }
      return;
    }

    this.ensureMechanicResources();
    const urgent = normalized <= 2;
    const ringMat = urgent ? this.countdownRingUrgentMat! : this.countdownRingNormalMat!;

    if (!entry.countdownRing) {
      const ring = new THREE.Mesh(this.countdownRingGeo!, ringMat);
      ring.position.y = 0.055;
      entry.bodyGroup.add(ring);
      entry.countdownRing = ring;
    } else {
      entry.countdownRing.material = ringMat;
    }

    const badgeMat = this.getCountdownBadgeMaterial(normalized);
    if (!entry.countdownBadge) {
      const badge = new THREE.Sprite(badgeMat);
      badge.scale.set(0.34, 0.34, 1);
      badge.position.set(-0.26, 0.48, 0.26);
      entry.bodyGroup.add(badge);
      entry.countdownBadge = badge;
    } else {
      entry.countdownBadge.material = badgeMat;
    }
  }

  private buildBossLockGroup(): THREE.Group {
    this.ensureMechanicResources();
    const group = new THREE.Group();
    group.position.set(0, 0.44, 0);

    // Rotated crimson-gold diamond thunder talisman plaque tilted subtly toward camera
    const plaquePivot = new THREE.Group();
    plaquePivot.rotation.set(0.2, Math.PI / 4, 0);

    const rim = new THREE.Mesh(this.talismanRimGeo!, this.talismanGoldMaterial!);
    rim.position.y = -0.008;
    plaquePivot.add(rim);

    const plaque = new THREE.Mesh(this.talismanPlaqueGeo!, this.talismanCrimsonMaterial!);
    plaque.castShadow = true;
    plaquePivot.add(plaque);

    // Crisp raised golden thunder rune bar sigil
    const sigilA = new THREE.Mesh(this.talismanSigilGeo!, this.talismanGoldMaterial!);
    sigilA.position.set(0, 0.024, -0.055);
    sigilA.rotation.y = 0.35;
    const sigilB = new THREE.Mesh(this.talismanSigilGeo!, this.talismanGoldMaterial!);
    sigilB.position.set(0, 0.024, 0.055);
    sigilB.rotation.y = 0.35;
    const sigilBridge = new THREE.Mesh(this.talismanSigilGeo!, this.talismanGoldMaterial!);
    sigilBridge.position.set(0, 0.024, 0);
    sigilBridge.rotation.y = -0.65;
    sigilBridge.scale.set(0.75, 1, 0.85);
    plaquePivot.add(sigilA, sigilB, sigilBridge);

    group.add(plaquePivot);

    const halo = new THREE.Mesh(this.talismanHaloGeo!, this.talismanHaloMaterial!);
    halo.position.y = -0.04;
    halo.rotation.z = Math.PI / 4;
    group.add(halo);

    return group;
  }

  private applyTileBossLockVisual(
    entry: TileVisualEntry,
    locked: boolean,
    spawnShatterVfx = false,
  ): void {
    const wasLocked = entry.bossLocked;
    entry.bossLocked = locked;

    if (!locked) {
      if (entry.bossLockGroup) {
        entry.bodyGroup.remove(entry.bossLockGroup);
        entry.bossLockGroup = null;
      }
      if (spawnShatterVfx && wasLocked) {
        this.vfx.spawnBurst3D(entry.baseX, 0.46, entry.baseZ, 16, 0xffd970, 3.2);
        this.vfx.spawnShards3D(entry.baseX, 0.46, entry.baseZ, 10, 0xc2251b);
        this.vfx.spawnShockwave3D(entry.baseX, 0.36, entry.baseZ, 1.0, 0xf4cf6b);
      }
      return;
    }

    if (!entry.bossLockGroup) {
      const talisman = this.buildBossLockGroup();
      entry.bodyGroup.add(talisman);
      entry.bossLockGroup = talisman;
    }
  }

  private createMirrorVisual(
    mirror: MirrorCell,
    rows: number,
    cols: number,
  ): MirrorVisualEntry {
    const { x, z } = boardToWorld(mirror.row, mirror.col, rows, cols);
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = mirror.kind === '/' ? Math.PI / 4 : -Math.PI / 4;

    const plinth = new THREE.Mesh(this.mirrorPlinthGeo!, this.altarTrimGoldMaterial!);
    plinth.position.y = 0.022;
    plinth.receiveShadow = true;
    group.add(plinth);

    const glassMaterial = this.mirrorBaseMaterial!.clone();
    const glassMesh = new THREE.Mesh(this.mirrorGlassGeo!, glassMaterial);
    glassMesh.castShadow = true;
    glassMesh.receiveShadow = true;
    group.add(glassMesh);

    const topBar = new THREE.Mesh(this.mirrorFrameTopGeo!, this.altarTrimGoldMaterial!);
    topBar.position.y = 0.355;
    topBar.castShadow = true;
    const bottomBar = new THREE.Mesh(this.mirrorFrameTopGeo!, this.altarTrimGoldMaterial!);
    bottomBar.position.y = 0.055;
    const leftPost = new THREE.Mesh(this.mirrorFrameSideGeo!, this.altarTrimGoldMaterial!);
    leftPost.position.set(-0.405, 0.205, 0);
    leftPost.castShadow = true;
    const rightPost = new THREE.Mesh(this.mirrorFrameSideGeo!, this.altarTrimGoldMaterial!);
    rightPost.position.set(0.405, 0.205, 0);
    rightPost.castShadow = true;
    group.add(topBar, bottomBar, leftPost, rightPost);

    this.mirrorsGroup!.add(group);
    return {
      mirror,
      x,
      z,
      group,
      glassMaterial,
      phase: mirror.id * 1.13 + mirror.row * 0.7 + mirror.col * 0.5,
      flashTimer: 0,
    };
  }

  private createGlacierSpikesGroup(): THREE.Group {
    const spikes = new THREE.Group();
    const mat = this.iceMaterialLayer2!;
    const geo = this.icicleSpikeGeo!;

    // Twin prominent corner icicle spikes for unmistakable 2-layer glacier crystal silhouette
    const spikeA = new THREE.Mesh(geo, mat);
    spikeA.position.set(-0.31, 0.34, 0.29);
    spikeA.rotation.set(0.22, 0.3, 0.24);
    spikeA.scale.set(1.05, 1.15, 1.05);
    spikes.add(spikeA);

    const spikeB = new THREE.Mesh(geo, mat);
    spikeB.position.set(0.31, 0.32, -0.29);
    spikeB.rotation.set(-0.22, -0.4, -0.24);
    spikeB.scale.set(1.0, 1.08, 1.0);
    spikes.add(spikeB);

    // Secondary faceted glacier crystal spurs on opposite corners
    const spurA = new THREE.Mesh(geo, mat);
    spurA.position.set(0.29, 0.25, 0.3);
    spurA.rotation.set(0.26, 0.8, -0.22);
    spurA.scale.set(0.68, 0.72, 0.68);
    spikes.add(spurA);

    const spurB = new THREE.Mesh(geo, mat);
    spurB.position.set(-0.29, 0.25, -0.3);
    spurB.rotation.set(-0.26, -0.7, 0.22);
    spurB.scale.set(0.65, 0.68, 0.65);
    spikes.add(spurB);

    return spikes;
  }

  private applyTileFrostVisual(
    entry: TileVisualEntry,
    targetFrozen: number,
    spawnCrackVfx = false,
  ): void {
    const clamped = Math.max(0, Math.floor(targetFrozen));
    const prev = entry.frozenLayers;
    entry.frozenLayers = clamped;

    if (clamped <= 0) {
      if (entry.iceMesh) {
        entry.bodyGroup.remove(entry.iceMesh);
        entry.iceMesh = null;
      }
      if (entry.glacierSpikesGroup) {
        entry.bodyGroup.remove(entry.glacierSpikesGroup);
        entry.glacierSpikesGroup = null;
      }
      if (entry.frostBadge) {
        entry.bodyGroup.remove(entry.frostBadge);
        entry.frostBadge = null;
      }
      return;
    }

    const isDouble = clamped >= 2;
    const iceMat = isDouble ? this.iceMaterialLayer2! : this.iceMaterialLayer1!;

    if (!entry.iceMesh && this.assets) {
      entry.iceMesh = new THREE.Mesh(this.assets.iceShell, iceMat);
      entry.iceMesh.position.y = -0.005;
      entry.bodyGroup.add(entry.iceMesh);
    } else if (entry.iceMesh) {
      entry.iceMesh.material = iceMat;
    }

    if (entry.iceMesh) {
      if (isDouble) {
        entry.iceMesh.scale.set(1.07, 1.18, 1.07);
      } else {
        entry.iceMesh.scale.set(1.0, 0.96, 1.0);
      }
    }

    if (isDouble) {
      if (!entry.glacierSpikesGroup && this.icicleSpikeGeo && this.iceMaterialLayer2) {
        entry.glacierSpikesGroup = this.createGlacierSpikesGroup();
        entry.bodyGroup.add(entry.glacierSpikesGroup);
      }
    } else if (entry.glacierSpikesGroup) {
      entry.bodyGroup.remove(entry.glacierSpikesGroup);
      entry.glacierSpikesGroup = null;
    }

    const badgeMat = isDouble ? this.frostBadge2Material : this.frostBadge1Material;
    if (badgeMat) {
      if (!entry.frostBadge) {
        entry.frostBadge = new THREE.Sprite(badgeMat);
        entry.frostBadge.scale.set(0.32, 0.32, 1);
        entry.frostBadge.position.set(0.24, isDouble ? 0.5 : 0.45, 0.24);
        entry.bodyGroup.add(entry.frostBadge);
      } else {
        entry.frostBadge.material = badgeMat;
        entry.frostBadge.position.y = isDouble ? 0.5 : 0.45;
      }
    }

    if (spawnCrackVfx && prev >= 2 && clamped === 1) {
      this.vfx.spawnShards3D(entry.baseX, 0.34, entry.baseZ, 12, 0x9ce0ff);
      this.vfx.spawnBurst3D(entry.baseX, 0.3, entry.baseZ, 8, 0xeef8fd, 2.2);
    }
  }

  private createTileVisual(tile: TileState, rows: number, cols: number): TileVisualEntry {
    const assets = this.assets!;
    const { x, z } = boardToWorld(tile.row, tile.col, rows, cols);

    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.userData.tileId = tile.id;

    const shadowMesh = new THREE.Mesh(this.shadowPlaneGeo!, this.contactShadowMaterial!);
    shadowMesh.position.y = 0.006;
    group.add(shadowMesh);

    const bodyGroup = new THREE.Group();
    group.add(bodyGroup);

    const sealBands: THREE.Mesh[] = [];
    let baseMesh: THREE.Mesh | null = null;
    let arrowMesh: THREE.Mesh | null = null;
    let spinnerMesh: THREE.Mesh | null = null;
    let iceMesh: THREE.Mesh | null = null;
    let glacierSpikesGroup: THREE.Group | null = null;
    let frostBadge: THREE.Sprite | null = null;
    let keyGroup: THREE.Group | null = null;
    let lightningGroup: THREE.Group | null = null;
    const initialYaw = tile.dir ? DIRECTION_TO_YAW[tile.dir] : 0;

    if (tile.kind === 'seal') {
      const sealMesh = new THREE.Mesh(assets.sealBlock, this.basaltMaterial!);
      sealMesh.castShadow = true;
      sealMesh.receiveShadow = true;
      bodyGroup.add(sealMesh);

      const sColor = tile.sealColor ?? tile.color;
      const bandMat = this.sealBandMaterials![sColor];
      const lowerBand = new THREE.Mesh(this.sealBandGeo!, bandMat);
      lowerBand.position.y = 0.21;
      const upperBand = new THREE.Mesh(this.sealBandGeo!, bandMat);
      upperBand.position.y = 0.37;
      bodyGroup.add(lowerBand, upperBand);
      sealBands.push(lowerBand, upperBand);
    } else {
      baseMesh = new THREE.Mesh(assets.tileBase, this.tileMaterials![tile.color]);
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      bodyGroup.add(baseMesh);

      if (tile.spinner) {
        spinnerMesh = new THREE.Mesh(assets.spinnerRing, this.bronzeMaterial!);
        spinnerMesh.position.y = TILE_TOP_Y;
        spinnerMesh.rotation.y = initialYaw;
        spinnerMesh.castShadow = true;
        bodyGroup.add(spinnerMesh);
      }

      if (tile.dir !== null) {
        arrowMesh = new THREE.Mesh(assets.arrowGlyph, this.goldMaterial!);
        arrowMesh.position.y = tile.spinner ? TILE_TOP_Y + 0.055 : TILE_TOP_Y;
        arrowMesh.rotation.y = initialYaw;
        arrowMesh.castShadow = true;
        bodyGroup.add(arrowMesh);
      }

      if (tile.keyColor) {
        keyGroup = new THREE.Group();
        keyGroup.position.set(0.24, TILE_TOP_Y + 0.02, 0.24);
        keyGroup.rotation.set(-0.34, Math.PI / 5, 0);

        const collar = new THREE.Mesh(
          this.keyCollarGeo!,
          this.keyAccentMaterials![tile.keyColor],
        );
        collar.position.y = 0.018;
        keyGroup.add(collar);

        const keyMesh = new THREE.Mesh(assets.keyGlyph, this.goldMaterial!);
        keyMesh.position.y = 0.03;
        keyMesh.scale.setScalar(0.95);
        keyMesh.castShadow = true;
        keyGroup.add(keyMesh);

        bodyGroup.add(keyGroup);
      }

      if (tile.lightning && this.lightningCrestGeo && this.lightningMat) {
        lightningGroup = new THREE.Group();
        lightningGroup.position.set(-0.24, TILE_TOP_Y + 0.022, 0.24);
        lightningGroup.rotation.set(-0.34, -Math.PI / 5, 0);

        const collar = new THREE.Mesh(this.keyCollarGeo!, this.goldMaterial!);
        collar.position.y = 0.014;
        collar.scale.setScalar(0.85);
        lightningGroup.add(collar);

        const crestMesh = new THREE.Mesh(this.lightningCrestGeo, this.lightningMat);
        crestMesh.position.y = 0.11;
        crestMesh.castShadow = true;
        lightningGroup.add(crestMesh);

        bodyGroup.add(lightningGroup);
      }
    }

    if (tile.frozen > 0) {
      const isDouble = tile.frozen >= 2;
      iceMesh = new THREE.Mesh(
        assets.iceShell,
        isDouble ? this.iceMaterialLayer2! : this.iceMaterialLayer1!,
      );
      iceMesh.position.y = -0.005;
      if (isDouble) {
        iceMesh.scale.set(1.07, 1.18, 1.07);
        glacierSpikesGroup = this.createGlacierSpikesGroup();
        bodyGroup.add(glacierSpikesGroup);
      } else {
        iceMesh.scale.set(1.0, 0.96, 1.0);
      }
      bodyGroup.add(iceMesh);

      const spriteMat = isDouble ? this.frostBadge2Material! : this.frostBadge1Material!;
      frostBadge = new THREE.Sprite(spriteMat);
      frostBadge.scale.set(0.32, 0.32, 1);
      frostBadge.position.set(0.24, isDouble ? 0.5 : 0.45, 0.24);
      bodyGroup.add(frostBadge);
    }

    const entry: TileVisualEntry = {
      id: tile.id,
      row: tile.row,
      col: tile.col,
      baseX: x,
      baseZ: z,
      dir: tile.dir,
      color: tile.color,
      sealColor: tile.sealColor ?? null,
      frozenLayers: tile.frozen,
      linkedId: tile.linkedId ?? null,
      armorLayers: 0,
      countdownValue: null,
      bossLocked: false,
      bossLockSparkTimer: (tile.id * 0.13) % 0.35,
      group,
      bodyGroup,
      baseMesh,
      hoverLiftY: 0,
      arrowMesh,
      spinnerMesh,
      iceMesh,
      glacierSpikesGroup,
      frostBadge,
      armorGroup: null,
      countdownRing: null,
      countdownBadge: null,
      bossLockGroup: null,
      shadowMesh,
      sealBands,
      keyGroup,
      lightningGroup,
      currentYaw: initialYaw,
      spinElapsed: 0,
      spinDuration: 0.20,
      spinStartYaw: initialYaw,
      spinTargetYaw: initialYaw,
      isSpinning: false,
      popElapsed: 0,
      popDuration: 0.30,
      isPopping: false,
      bounceElapsed: 0,
      bounceDuration: 0.20,
      bounceDx: 0,
      bounceDz: 0,
      isBouncing: false,
      clinkElapsed: 0,
      clinkDuration: 0.20,
      isClinking: false,
      tapDipElapsed: 0,
      tapDipDuration: 0.11,
      isTapDipping: false,
      exiting: false,
      exitElapsed: 0,
      exitDir: null,
      exitRibbonIdx: -1,
      exitOrbsSpawned: false,
      hasPortalWarp: false,
      portalWarped: false,
      portalEntryX: 0,
      portalEntryZ: 0,
      portalExitX: 0,
      portalExitZ: 0,
      portalColorHex: 0x5c93b8,
      portalPairRef: null,
      exitPathPoints: [],
      exitSegCumLen: [],
      exitSegYaws: [],
      exitTotalLen: 0,
      exitBounceCount: 0,
      exitTriggeredBounces: new Set<number>(),
      exitFeverActive: false,
      triggerSwordClash: false,
      swordSpawned: false,
      onExitComplete: undefined,
    };

    if (tile.armor && tile.armor > 0) {
      this.applyTileArmorVisual(entry, tile.armor);
    }
    if (tile.countdown != null && tile.countdown > 0) {
      this.applyTileCountdownVisual(entry, tile.countdown);
    }
    if (tile.bossLocked) {
      this.applyTileBossLockVisual(entry, true, false);
    }

    return entry;
  }

  /** Sync remaining frost counters & 2-layer vs 1-layer glacier shells without rebuilding the board. */
  syncFrozenCounters(board: BoardState): void {
    this.currentBoardState = cloneBoard(board);
    for (const tile of board.tiles) {
      const entry = this.tilesById.get(tile.id);
      if (!entry) continue;
      if (tile.frozen !== entry.frozenLayers) {
        this.applyTileFrostVisual(entry, tile.frozen, true);
      } else if (entry.frostBadge) {
        if (tile.frozen >= 2 && this.frostBadge2Material) {
          entry.frostBadge.material = this.frostBadge2Material;
        } else if (tile.frozen === 1 && this.frostBadge1Material) {
          entry.frostBadge.material = this.frostBadge1Material;
        }
      }
    }
    this.refreshHoverPreviewBeam();
  }

  /** Sync frozen, armor, countdown, bossLocked, and linkedId silk cords on all remaining live tiles cleanly. */
  syncBoardBadges(board: BoardState): void {
    this.currentBoardState = cloneBoard(board);
    for (const tile of board.tiles) {
      const entry = this.tilesById.get(tile.id);
      if (!entry || entry.exiting) continue;

      if (tile.frozen !== entry.frozenLayers) {
        this.applyTileFrostVisual(entry, tile.frozen, true);
      } else if (entry.frostBadge) {
        if (tile.frozen >= 2 && this.frostBadge2Material) {
          entry.frostBadge.material = this.frostBadge2Material;
        } else if (tile.frozen === 1 && this.frostBadge1Material) {
          entry.frostBadge.material = this.frostBadge1Material;
        }
      }

      const nextArmor = Math.max(0, Math.floor(tile.armor ?? 0));
      if (nextArmor !== entry.armorLayers) {
        this.applyTileArmorVisual(entry, nextArmor);
      }

      const nextCountdown =
        tile.countdown != null && tile.countdown > 0 ? Math.floor(tile.countdown) : null;
      if (nextCountdown !== entry.countdownValue) {
        this.applyTileCountdownVisual(entry, nextCountdown);
      }

      const nextBossLocked = Boolean(tile.bossLocked);
      if (nextBossLocked !== entry.bossLocked) {
        this.applyTileBossLockVisual(entry, nextBossLocked, entry.bossLocked && !nextBossLocked);
      }

      entry.linkedId = tile.linkedId ?? null;
    }

    this.syncLinkCords(board);
    this.refreshHoverPreviewBeam();
  }

  /** Play metallic gold/bronze shard burst + crisp shake on each cracked armored tile and update its 3D armor visual. */
  animateArmorCrack(tileIds: number[], board: BoardState): void {
    this.currentBoardState = cloneBoard(board);
    if (tileIds.length === 0) return;

    this.vfx.triggerHitstop(2);
    this.vfx.triggerShake(0.18);

    const tileById = new Map<number, TileState>();
    for (const t of board.tiles) {
      tileById.set(t.id, t);
    }

    for (const id of tileIds) {
      const entry = this.tilesById.get(id);
      const updated = tileById.get(id);
      const coord = entry
        ? { x: entry.baseX, z: entry.baseZ }
        : this.tileCoordsById.get(id) ??
          (updated ? boardToWorld(updated.row, updated.col, board.rows, board.cols) : undefined);

      if (coord) {
        this.vfx.spawnShards3D(coord.x, 0.34, coord.z, 14, 0xb5884a);
        this.vfx.spawnShards3D(coord.x, 0.32, coord.z, 10, 0x33373d);
        this.vfx.spawnBurst3D(coord.x, 0.34, coord.z, 16, 0xf2cf7e, 3.2);
        this.vfx.spawnShockwave3D(coord.x, 0.16, coord.z, 1.12, 0xd4a14e);
      }

      if (entry && !entry.exiting) {
        entry.isClinking = true;
        entry.clinkElapsed = 0;
        entry.clinkDuration = 0.22;
        const nextArmor = updated ? Math.max(0, Math.floor(updated.armor ?? 0)) : 0;
        this.applyTileArmorVisual(entry, nextArmor);
      }
    }
  }

  /** Play vermilion-amber radial burst + stronger screen shake on exploding Countdown Cores. */
  animateCountdownExplosion(tileIds: number[]): void {
    if (tileIds.length === 0) return;

    this.vfx.triggerHitstop(3);
    this.vfx.triggerShake(0.36);

    for (const id of tileIds) {
      const entry = this.tilesById.get(id);
      const coord = entry
        ? { x: entry.baseX, z: entry.baseZ }
        : this.tileCoordsById.get(id);

      if (coord) {
        this.vfx.spawnShockwave3D(coord.x, 0.18, coord.z, 2.05, 0xd94f30);
        this.vfx.spawnShockwave3D(coord.x, 0.22, coord.z, 1.45, 0xffaa3b);
        this.vfx.spawnBurst3D(coord.x, 0.36, coord.z, 26, 0xd94f30, 4.4);
        this.vfx.spawnBurst3D(coord.x, 0.38, coord.z, 18, 0xffc254, 3.8);
        this.vfx.spawnShards3D(coord.x, 0.36, coord.z, 14, 0xd94f30);
      }

      if (entry && !entry.exiting) {
        entry.isClinking = true;
        entry.clinkElapsed = 0;
        entry.clinkDuration = 0.28;
      }
    }
  }

  private getBossWorldOrigin(): { x: number; y: number; z: number } {
    if (this.spiritGuardian && this.spiritGuardian.root.visible) {
      const p = this.spiritGuardian.root.position;
      return { x: p.x, y: p.y, z: p.z };
    }
    return this.getBossTargetCoords();
  }

  /** Fire a crackling crimson-gold lightning bolt from the Boss Guardian down to lockedTileId and reveal its Thunder Talisman seal. */
  animateBossCounterStrike(lockedTileId: number, board: BoardState): void {
    const bossOrigin = this.getBossWorldOrigin();
    const entry = this.tilesById.get(lockedTileId);
    const tileState = board.tiles.find((t) => t.id === lockedTileId);
    const dst = entry
      ? { x: entry.baseX, z: entry.baseZ }
      : this.tileCoordsById.get(lockedTileId) ??
        (tileState ? boardToWorld(tileState.row, tileState.col, board.rows, board.cols) : undefined);

    this.vfx.triggerShake(0.24);
    this.bossHitFlashTimer = 0.22;
    this.bossRecoilOffset.set(0, -0.18, 0.28);

    if (dst) {
      this.vfx.spawnLightningArc3D(
        bossOrigin.x,
        bossOrigin.y - 0.18,
        bossOrigin.z,
        dst.x,
        0.44,
        dst.z,
        0xd93829,
        0.46,
      );
      this.vfx.spawnLightningArc3D(
        bossOrigin.x,
        bossOrigin.y - 0.14,
        bossOrigin.z,
        dst.x,
        0.46,
        dst.z,
        0xffd260,
        0.4,
      );
      this.vfx.spawnLightningArc3D(
        bossOrigin.x,
        bossOrigin.y - 0.22,
        bossOrigin.z,
        dst.x,
        0.42,
        dst.z,
        0xb86bff,
        0.34,
      );
      this.vfx.spawnShockwave3D(dst.x, 0.2, dst.z, 1.5, 0xd93829);
      this.vfx.spawnShockwave3D(dst.x, 0.24, dst.z, 1.05, 0xffd260);
      this.vfx.spawnBurst3D(dst.x, 0.44, dst.z, 22, 0xffd260, 3.6);
      this.vfx.spawnBurst3D(dst.x, 0.42, dst.z, 16, 0xd93829, 3.0);
    }

    this.syncBoardBadges(board);
    if (entry && !entry.exiting && !entry.bossLocked) {
      this.applyTileBossLockVisual(entry, true, false);
    }
  }

  /** Fire an upward golden Sword-Qi shockwave toward the Boss and shatter all crimson Thunder Talisman seals on unlockedIds. */
  animateBossStunned(unlockedIds: number[], board: BoardState): void {
    const bossOrigin = this.getBossWorldOrigin();
    const altarR = Math.max(2.6, this.getAltarRadius() * 0.9);

    this.vfx.triggerHitstop(3);
    this.vfx.triggerShake(0.28);
    this.bossHitFlashTimer = 0.26;
    this.bossRecoilOffset.set(0, 0.35, -0.55);

    this.vfx.spawnShockwave3D(0, 0.24, 0, altarR, 0xffdf7a);
    this.vfx.spawnBreakthroughPillar(bossOrigin.x, 0.2, bossOrigin.z, bossOrigin.y + 2.4, 0xffdf7a);
    this.vfx.spawnLightningArc3D(0, 0.35, 0, bossOrigin.x, bossOrigin.y, bossOrigin.z, 0xffdf7a, 0.44);
    this.vfx.spawnLightningArc3D(0, 0.38, 0, bossOrigin.x, bossOrigin.y, bossOrigin.z, 0x7ef0c4, 0.38);
    this.vfx.spawnShockwave3D(bossOrigin.x, bossOrigin.y, bossOrigin.z, 2.2, 0xffdf7a);
    this.vfx.spawnBurst3D(bossOrigin.x, bossOrigin.y, bossOrigin.z, 28, 0xffdf7a, 4.4);

    for (const id of unlockedIds) {
      const entry = this.tilesById.get(id);
      if (entry) {
        const hadLock = entry.bossLocked;
        this.applyTileBossLockVisual(entry, false, true);
        if (!hadLock) {
          this.vfx.spawnBurst3D(entry.baseX, 0.46, entry.baseZ, 16, 0xffd970, 3.2);
          this.vfx.spawnShards3D(entry.baseX, 0.46, entry.baseZ, 10, 0xc2251b);
          this.vfx.spawnShockwave3D(entry.baseX, 0.36, entry.baseZ, 1.0, 0xf4cf6b);
        }
      } else {
        const coord = this.tileCoordsById.get(id);
        if (coord) {
          this.vfx.spawnBurst3D(coord.x, 0.46, coord.z, 16, 0xffd970, 3.2);
          this.vfx.spawnShards3D(coord.x, 0.46, coord.z, 10, 0xc2251b);
          this.vfx.spawnShockwave3D(coord.x, 0.36, coord.z, 1.0, 0xf4cf6b);
        }
      }
    }

    this.syncBoardBadges(board);
  }

  /**
   * 40ms Anticipation squash -> upward lift & velocity-tilted glide off the altar
   * with silk trail ribbon, additive sparks, 3D Bezier Qi orbs, Twin Portal warp,
   * and optional Flying-Sword combat clash against the Spirit Guardian.
   */
  animateTileExit(
    tileId: number,
    dir: Direction,
    onComplete?: () => void,
    options?: TileExitOptions,
  ): void {
    const entry = this.tilesById.get(tileId);
    if (!entry) {
      onComplete?.();
      return;
    }
    if (entry.exiting) {
      return;
    }

    if (this.hintTileId === tileId) {
      this.showHintHighlight(null);
    }

    if (this.currentBoardState) {
      this.currentBoardState.tiles = this.currentBoardState.tiles.filter((t) => t.id !== tileId);
    }
    if (this.hoveredTileId === tileId) {
      this.setHoveredTile(null);
    } else {
      this.refreshHoverPreviewBeam();
    }

    // Detach & dispose any Song Liên Tiễn silk cord connected to the launching tile
    this.removeLinkCordsForTile(tileId, true);

    const usedPortalId = options?.usedPortalId ?? null;
    let portalEntryX = 0;
    let portalEntryZ = 0;
    let portalExitX = 0;
    let portalExitZ = 0;
    let portalColorHex = this.trailPrimaryHex;
    let portalRef: PortalVisualEntry | null = null;
    let hasPortalWarp = false;

    if (usedPortalId !== null && usedPortalId !== undefined) {
      const pVis = this.portalVisuals.find((p) => p.portal.id === usedPortalId) ?? null;
      if (pVis) {
        const dr = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
        const dc = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
        const dRowA = pVis.portal.a.row - entry.row;
        const dColA = pVis.portal.a.col - entry.col;
        const distA = dRowA * dr + dColA * dc;
        const alignedA = dRowA * dc - dColA * dr === 0 && distA > 0;

        const dRowB = pVis.portal.b.row - entry.row;
        const dColB = pVis.portal.b.col - entry.col;
        const distB = dRowB * dr + dColB * dc;
        const alignedB = dRowB * dc - dColB * dr === 0 && distB > 0;

        let enterA = alignedA;
        if (alignedA && alignedB) {
          enterA = distA <= distB;
        }
        hasPortalWarp = true;
        portalRef = pVis;
        portalColorHex = pVis.colorHex;
        portalEntryX = enterA ? pVis.ax : pVis.bx;
        portalEntryZ = enterA ? pVis.az : pVis.bz;
        portalExitX = enterA ? pVis.bx : pVis.ax;
        portalExitZ = enterA ? pVis.bz : pVis.az;
      }
    }

    const shouldSwordClash = options?.triggerSwordClash ?? this.isBossStage;
    if (shouldSwordClash && !this.isBossStage) {
      this.bossShattered = false;
      this.bossEphemeralTimer = 2.2;
    }

    const feverActive = Boolean(options?.feverActive || this.feverModeActive);

    // Build piecewise-linear bent polyline when rayWaypoints are supplied (without portal warp)
    const exitPathPoints: ExitPathPoint[] = [];
    const exitSegCumLen: number[] = [];
    const exitSegYaws: number[] = [];
    let exitTotalLen = 0;
    let exitBounceCount = 0;

    if (!hasPortalWarp && options?.rayWaypoints && options.rayWaypoints.length > 0) {
      exitPathPoints.push({ x: entry.baseX, z: entry.baseZ, isBounce: false });
      const rawWaypoints = options.rayWaypoints;
      for (let i = 0; i < rawWaypoints.length; i += 1) {
        const wp = rawWaypoints[i];
        const worldPt = boardToWorld(wp.row, wp.col, this.currentBoardRows, this.currentBoardCols);
        const prev = exitPathPoints[exitPathPoints.length - 1];
        if (Math.hypot(worldPt.x - prev.x, worldPt.z - prev.z) < 0.01) {
          continue;
        }
        const insideBoard =
          wp.row >= 0 &&
          wp.row < this.currentBoardRows &&
          wp.col >= 0 &&
          wp.col < this.currentBoardCols;
        const isLast = i === rawWaypoints.length - 1;
        const isBounce = insideBoard && (!isLast || this.hasMirrorAt(wp.row, wp.col));
        if (isBounce) {
          exitBounceCount += 1;
        }
        exitPathPoints.push({ x: worldPt.x, z: worldPt.z, isBounce });
      }

      if (exitPathPoints.length >= 2) {
        const lastIdx = exitPathPoints.length - 1;
        const lastPt = exitPathPoints[lastIdx];
        const prevPt = exitPathPoints[lastIdx - 1];
        let outDx = lastPt.x - prevPt.x;
        let outDz = lastPt.z - prevPt.z;
        const outLen = Math.hypot(outDx, outDz) || 1;
        outDx /= outLen;
        outDz /= outLen;

        // If caller only supplied mirror cell(s) without an off-board exit cell, reflect off the last mirror
        if (lastPt.isBounce) {
          const mirrorVis = this.findMirrorNearWorld(lastPt.x, lastPt.z);
          if (mirrorVis) {
            if (mirrorVis.mirror.kind === '/') {
              const rx = -outDz;
              const rz = -outDx;
              outDx = rx;
              outDz = rz;
            } else {
              const rx = outDz;
              const rz = outDx;
              outDx = rx;
              outDz = rz;
            }
          }
          const extendDist = Math.max(3.2, this.currentExitDist * 0.65);
          exitPathPoints.push({
            x: lastPt.x + outDx * extendDist,
            z: lastPt.z + outDz * extendDist,
            isBounce: false,
          });
        } else {
          // Extend final off-board point past the altar rim for dramatic glide-out
          const extendDist = Math.max(2.6, this.currentExitDist * 0.55);
          lastPt.x += outDx * extendDist;
          lastPt.z += outDz * extendDist;
        }

        exitSegCumLen.push(0);
        for (let i = 0; i < exitPathPoints.length - 1; i += 1) {
          const a = exitPathPoints[i];
          const b = exitPathPoints[i + 1];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const segLen = Math.max(0.001, Math.hypot(dx, dz));
          exitTotalLen += segLen;
          exitSegCumLen.push(exitTotalLen);
          exitSegYaws.push(Math.atan2(-dx, -dz));
        }
      } else {
        exitPathPoints.length = 0;
      }
    }

    entry.exiting = true;
    entry.exitElapsed = 0;
    entry.exitDir = dir;
    entry.exitOrbsSpawned = false;
    entry.hasPortalWarp = hasPortalWarp;
    entry.portalWarped = false;
    entry.portalEntryX = portalEntryX;
    entry.portalEntryZ = portalEntryZ;
    entry.portalExitX = portalExitX;
    entry.portalExitZ = portalExitZ;
    entry.portalColorHex = portalColorHex;
    entry.portalPairRef = portalRef;
    entry.exitPathPoints = exitPathPoints;
    entry.exitSegCumLen = exitSegCumLen;
    entry.exitSegYaws = exitSegYaws;
    entry.exitTotalLen = exitTotalLen;
    entry.exitBounceCount = exitBounceCount;
    entry.exitTriggeredBounces.clear();
    entry.exitFeverActive = feverActive;
    entry.triggerSwordClash = shouldSwordClash;
    entry.swordSpawned = false;
    entry.onExitComplete = onComplete;
    entry.exitRibbonIdx = this.allocateRibbonSlot(entry.baseX, 0.16, entry.baseZ, feverActive);
  }

  private hasMirrorAt(row: number, col: number): boolean {
    return this.mirrorVisuals.some((m) => m.mirror.row === row && m.mirror.col === col);
  }

  private findMirrorNearWorld(x: number, z: number): MirrorVisualEntry | null {
    for (const m of this.mirrorVisuals) {
      if (Math.hypot(m.x - x, m.z - z) < 0.25) {
        return m;
      }
    }
    return null;
  }

  /**
   * Spawn crackling 3D midpoint-displacement electric arcs from a cleared Lightning tile
   * to each struck adjacent frozen tile, plus sky-gold shockwaves.
   */
  animateLightningArc(sourceTileId: number, targetTileIds: number[]): void {
    const src = this.tileCoordsById.get(sourceTileId);
    if (!src) return;

    this.vfx.spawnShockwave3D(src.x, 0.18, src.z, 1.35, 0xf2cf7e);
    this.vfx.spawnBurst3D(src.x, 0.36, src.z, 14, 0x8be4ff, 3.2);

    for (const targetId of targetTileIds) {
      const dst = this.tileCoordsById.get(targetId);
      if (!dst) continue;
      this.vfx.spawnLightningArc3D(src.x, 0.36, src.z, dst.x, 0.36, dst.z, 0x8be4ff, 0.38);
      this.vfx.spawnLightningArc3D(src.x, 0.38, src.z, dst.x, 0.38, dst.z, 0xf7de8a, 0.32);
      this.vfx.spawnShockwave3D(dst.x, 0.16, dst.z, 1.05, 0x8be4ff);
      this.vfx.spawnBurst3D(dst.x, 0.34, dst.z, 12, 0xf2cf7e, 2.8);
    }
  }

  /** Damped spring lunge toward blocking obstacle + micro camera shake. */
  animateTileBounce(tileId: number, dir: Direction): void {
    const entry = this.tilesById.get(tileId);
    if (!entry || entry.exiting) return;

    const [vx, vz] = DIRECTION_VECTORS[dir];
    entry.isBouncing = true;
    entry.bounceElapsed = 0;
    entry.bounceDuration = 0.20;
    entry.bounceDx = vx;
    entry.bounceDz = vz;

    this.vfx.triggerShake(0.14);
    this.vfx.spawnBurst3D(entry.baseX + vx * 0.35, 0.26, entry.baseZ + vz * 0.35, 10, 0xd4a14e, 2.2);
  }

  /** Icy shimmer wobble when tapping a frozen tile (zero heart loss). */
  animateFrozenClink(tileId: number): void {
    const entry = this.tilesById.get(tileId);
    if (!entry || entry.exiting) return;

    entry.isClinking = true;
    entry.clinkElapsed = 0;
    entry.clinkDuration = 0.20;

    this.vfx.spawnBurst3D(entry.baseX, 0.36, entry.baseZ, 10, 0xbce6fa, 1.8);
  }

  /** 3-frame hitstop + translucent blue ice shards exploding with 3D gravity. */
  animateFrostShatter(tileIds: number[]): void {
    if (tileIds.length === 0) return;

    this.vfx.triggerHitstop(3);
    this.vfx.triggerShake(0.11);

    for (const id of tileIds) {
      const entry = this.tilesById.get(id);
      if (!entry) continue;

      if (entry.iceMesh) {
        entry.bodyGroup.remove(entry.iceMesh);
        entry.iceMesh = null;
      }
      if (entry.glacierSpikesGroup) {
        entry.bodyGroup.remove(entry.glacierSpikesGroup);
        entry.glacierSpikesGroup = null;
      }
      if (entry.frostBadge) {
        entry.bodyGroup.remove(entry.frostBadge);
        entry.frostBadge = null;
      }
      entry.frozenLayers = 0;

      this.vfx.spawnShards3D(entry.baseX, 0.3, entry.baseZ, 18, 0x9ad8f6);
      this.vfx.spawnBurst3D(entry.baseX, 0.28, entry.baseZ, 12, 0xeef8fd, 2.6);
      this.vfx.spawnShockwave3D(entry.baseX, 0.14, entry.baseZ, 0.95, 0xa8e0fa);
    }
  }

  /** 3-frame hitstop + golden shockwave + basalt & gold shards when Seal shatters. */
  animateSealShatter(tileIds: number[]): void {
    if (tileIds.length === 0) return;

    this.vfx.triggerHitstop(3);
    this.vfx.triggerShake(0.24);

    for (const id of tileIds) {
      const entry = this.tilesById.get(id);
      if (!entry) continue;

      const sColor = entry.sealColor ?? entry.color;
      const accentHex = this.activeTheme.tileColors[sColor];

      this.vfx.spawnShockwave3D(entry.baseX, 0.18, entry.baseZ, 1.45, 0xd4a14e);
      this.vfx.spawnShards3D(entry.baseX, 0.34, entry.baseZ, 16, 0x2f3437);
      this.vfx.spawnShards3D(entry.baseX, 0.38, entry.baseZ, 12, accentHex);
      this.vfx.spawnBurst3D(entry.baseX, 0.35, entry.baseZ, 16, 0xf2cf7e, 3.4);

      this.removeLinkCordsForTile(id, false);
      this.boardGroup?.remove(entry.group);
      this.tilesById.delete(id);
      if (this.currentBoardState) {
        this.currentBoardState.tiles = this.currentBoardState.tiles.filter((t) => t.id !== id);
      }
      if (this.hoveredTileId === id) {
        this.setHoveredTile(null);
      }
    }
    this.refreshHoverPreviewBeam();
  }

  /** Smooth 90-degree CW compass rotation for spinner tiles matching live board state. */
  animateSpinnerRotations(tileIds: number[], board: BoardState): void {
    this.currentBoardState = cloneBoard(board);
    for (const id of tileIds) {
      const entry = this.tilesById.get(id);
      const updated = board.tiles.find((t) => t.id === id);
      if (!entry || !updated || !updated.dir) continue;

      const desiredMod = DIRECTION_TO_YAW[updated.dir];
      let delta = (desiredMod - entry.currentYaw) % (Math.PI * 2);
      if (delta > -0.05) {
        delta -= Math.PI * 2;
      }

      entry.dir = updated.dir;
      entry.spinStartYaw = entry.currentYaw;
      entry.spinTargetYaw = entry.currentYaw + delta;
      entry.spinElapsed = 0;
      entry.spinDuration = 0.20;
      entry.isSpinning = true;
    }
    this.refreshHoverPreviewBeam();
  }

  /** Highlight a target tile with a pulsing golden halo ring (or null to clear). */
  showHintHighlight(tileId: number | null): void {
    this.hintTileId = tileId;
    if (!this.hintGroup) return;

    if (tileId === null) {
      this.hintGroup.visible = false;
      return;
    }

    const entry = this.tilesById.get(tileId);
    if (!entry || entry.exiting) {
      this.hintGroup.visible = false;
      this.hintTileId = null;
      return;
    }

    this.hintGroup.position.set(entry.baseX, 0.035, entry.baseZ);
    this.hintGroup.visible = true;
  }

  /** Warm the altar rim light & ambient golden dust motes as combo climbs. */
  setComboAura(combo: number): void {
    this.comboLevel = Math.max(0, combo);
    this.syncRimAndAmbientLights();
  }

  /** Toggle Fever Overdrive lighting warmth & floating golden sword-qi petals. */
  setFeverMode(active: boolean): void {
    const wasActive = this.feverModeActive;
    this.feverModeActive = active;
    this.feverPetalTimer = 0;
    this.syncRimAndAmbientLights();

    if (active && !wasActive) {
      const radius = Math.max(2.2, this.getAltarRadius() * 0.78);
      this.vfx.spawnShockwave3D(0, 0.22, 0, radius, 0xffdf7a);
      this.vfx.spawnFloatingPetals3D(0, 0.35, 0, radius * 0.85, 18, 0xffdf7a);
    }
  }

  private syncRimAndAmbientLights(): void {
    const comboNorm = Math.min(1, this.comboLevel / 8);
    if (this.comboRimLight) {
      if (this.feverModeActive) {
        this.comboRimLight.color.setHex(0xffd25e);
        this.comboRimLight.intensity = Math.max(1.85, comboNorm * 2.4);
      } else {
        this.comboRimLight.color.setHex(0xe5b85c);
        this.comboRimLight.intensity = comboNorm * 2.2;
      }
    }
    if (this.rimLight) {
      if (this.feverModeActive) {
        this.rimLight.color.setHex(0xffdb78);
        this.rimLight.intensity = 1.24;
      } else {
        this.rimLight.color.setHex(0xffe0a6);
        this.rimLight.intensity = 0.78;
      }
    }
    if (this.hemiLight) {
      if (this.feverModeActive) {
        this.hemiLight.color.setHex(0xfff7e2);
        this.hemiLight.intensity = 1.0;
      } else {
        this.hemiLight.color.setHex(0xf1faf8);
        this.hemiLight.intensity = 0.86;
      }
    }
  }

  /** Pulse subtle warm gold rim highlight on interactive tiles when Hammer targeting mode is armed. */
  setHammerMode(active: boolean): void {
    this.hammerModeActive = active;
    if (!active) {
      if (this.tileMaterials) {
        for (const c of TILE_COLORS) {
          this.tileMaterials[c].emissive.setHex(0x000000);
          this.tileMaterials[c].emissiveIntensity = 0;
        }
      }
      if (this.basaltMaterial) {
        this.basaltMaterial.emissive.setHex(0x000000);
        this.basaltMaterial.emissiveIntensity = 0;
      }
      if (this.goldMaterial) {
        this.goldMaterial.emissiveIntensity = 0.1;
      }
      for (const entry of this.tilesById.values()) {
        if (!entry.exiting && !entry.isBouncing && !entry.isPopping && !entry.isTapDipping) {
          entry.bodyGroup.position.y = entry.hoverLiftY;
        }
      }
    }
    if (this.hoveredTileId !== null) {
      const hovered = this.tilesById.get(this.hoveredTileId);
      if (hovered?.baseMesh && this.tileMaterials && this.hoverTileMaterials) {
        hovered.baseMesh.material = active
          ? this.tileMaterials[hovered.color]
          : this.hoverTileMaterials[hovered.color];
      }
    }
  }

  /**
   * Play Jade Hammer golden-jade shockwave + shatter particles (or glacier ice-crack burst if 'thawed'),
   * trigger crisp screen shake, and cleanly sync the live 3D board to nextBoard.
   */
  animateHammerImpact(
    tileId: number,
    action: 'shattered' | 'thawed',
    nextBoard: BoardState,
  ): void {
    const entry = this.tilesById.get(tileId);
    const coord = entry
      ? { x: entry.baseX, z: entry.baseZ }
      : this.tileCoordsById.get(tileId);

    this.vfx.triggerHitstop(3);
    this.vfx.triggerShake(action === 'shattered' ? 0.3 : 0.2);

    if (coord) {
      this.vfx.spawnShockwave3D(
        coord.x,
        0.18,
        coord.z,
        action === 'shattered' ? 1.85 : 1.35,
        0xe5b85c,
      );

      if (action === 'shattered') {
        const tileHex = entry ? this.activeTheme.tileColors[entry.color] : 0x4b947c;
        this.vfx.spawnShockwave3D(coord.x, 0.14, coord.z, 1.32, 0x4b947c);
        this.vfx.spawnShards3D(coord.x, 0.34, coord.z, 22, tileHex);
        this.vfx.spawnShards3D(coord.x, 0.38, coord.z, 12, 0xe5b85c);
        this.vfx.spawnBurst3D(coord.x, 0.35, coord.z, 24, 0xf7df8b, 3.8);
      } else {
        this.vfx.spawnShockwave3D(coord.x, 0.16, coord.z, 1.15, 0x9ce0ff);
        this.vfx.spawnShards3D(coord.x, 0.32, coord.z, 20, 0x9ad8f6);
        this.vfx.spawnBurst3D(coord.x, 0.34, coord.z, 18, 0xeef8fd, 3.0);
      }
    }

    if (this.hintTileId === tileId) {
      this.showHintHighlight(null);
    }

    if (this.currentBoardState) {
      this.currentBoardState.tiles = this.currentBoardState.tiles.filter((t) => t.id !== tileId);
    }
    if (this.hoveredTileId === tileId) {
      this.setHoveredTile(null);
    } else {
      this.refreshHoverPreviewBeam();
    }

    // Detach & dispose any Song Liên Tiễn silk cord connected to the launching tile
    this.removeLinkCordsForTile(tileId, true);

    if (action === 'shattered' && entry) {
      this.removeLinkCordsForTile(tileId, true);
      this.boardGroup?.remove(entry.group);
      this.tilesById.delete(tileId);
    }

    this.syncBoardPreservingVfx(nextBoard);
  }

  /**
   * Spawn emerald wind-fan swirl ring over the board and smoothly rotate/pop every
   * changed arrow tile to its new direction with squash-and-stretch spring bounce.
   */
  animateBoardShuffle(nextBoard: BoardState, changedTileIds: number[]): void {
    const swirlRadius = Math.max(2.4, this.getAltarRadius() * 0.84);
    this.vfx.triggerShake(0.12);
    this.vfx.spawnShockwave3D(0, 0.24, 0, swirlRadius, 0x3ed9a4);
    this.vfx.spawnShockwave3D(0, 0.38, 0, swirlRadius * 0.68, 0x8ef5cf);
    this.vfx.spawnWindSwirl3D(0, 0.3, 0, swirlRadius * 0.72, 34, 0x52e5b4);

    const changedSet = new Set(changedTileIds);
    this.syncBoardPreservingVfx(nextBoard, changedSet);

    for (const id of changedTileIds) {
      const entry = this.tilesById.get(id);
      const updated = nextBoard.tiles.find((t) => t.id === id);
      if (!entry || !updated || !updated.dir) continue;

      const desiredMod = DIRECTION_TO_YAW[updated.dir];
      let delta = (desiredMod - entry.currentYaw) % (Math.PI * 2);
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      if (Math.abs(delta) < 0.05) {
        delta = -Math.PI * 2;
      }

      entry.dir = updated.dir;
      entry.spinStartYaw = entry.currentYaw;
      entry.spinTargetYaw = entry.currentYaw + delta;
      entry.spinElapsed = 0;
      entry.spinDuration = 0.26;
      entry.isSpinning = true;

      entry.isPopping = true;
      entry.popElapsed = 0;
      entry.popDuration = 0.30;

      this.vfx.spawnBurst3D(entry.baseX, 0.28, entry.baseZ, 6, 0x7ef0c4, 1.9);
    }
  }

  private syncBoardPreservingVfx(
    nextBoard: BoardState,
    skipYawSyncIds?: ReadonlySet<number>,
  ): void {
    this.currentBoardState = cloneBoard(nextBoard);
    if (this.hoveredTileId !== null && !nextBoard.tiles.some((t) => t.id === this.hoveredTileId)) {
      this.setHoveredTile(null);
    } else {
      this.refreshHoverPreviewBeam();
    }
    if (!this.boardGroup || !this.assets) return;

    const dimensionsChanged =
      this.currentBoardRows !== nextBoard.rows || this.currentBoardCols !== nextBoard.cols;
    this.currentBoardRows = nextBoard.rows;
    this.currentBoardCols = nextBoard.cols;
    if (dimensionsChanged) {
      this.rebuildAltar(nextBoard.rows, nextBoard.cols);
      this.updateCameraFraming();
      this.rescaleBiomeAndBoss();
    }

    const nextById = new Map<number, TileState>();
    for (const tile of nextBoard.tiles) {
      nextById.set(tile.id, tile);
    }

    for (const [id, entry] of this.tilesById.entries()) {
      if (!nextById.has(id) && !entry.exiting) {
        this.boardGroup.remove(entry.group);
        this.tilesById.delete(id);
      }
    }

    for (const tile of nextBoard.tiles) {
      const existing = this.tilesById.get(tile.id);
      if (!existing) {
        const created = this.createTileVisual(tile, nextBoard.rows, nextBoard.cols);
        this.tilesById.set(tile.id, created);
        this.tileCoordsById.set(tile.id, { x: created.baseX, z: created.baseZ });
        this.boardGroup.add(created.group);
        continue;
      }

      const { x, z } = boardToWorld(tile.row, tile.col, nextBoard.rows, nextBoard.cols);
      existing.row = tile.row;
      existing.col = tile.col;
      existing.baseX = x;
      existing.baseZ = z;
      if (!existing.exiting) {
        existing.group.position.set(x, 0, z);
      }
      this.tileCoordsById.set(tile.id, { x, z });

      if (tile.frozen !== existing.frozenLayers) {
        this.applyTileFrostVisual(existing, tile.frozen, false);
      }

      const nextArmor = Math.max(0, Math.floor(tile.armor ?? 0));
      if (nextArmor !== existing.armorLayers) {
        this.applyTileArmorVisual(existing, nextArmor);
      }

      const nextCountdown =
        tile.countdown != null && tile.countdown > 0 ? Math.floor(tile.countdown) : null;
      if (nextCountdown !== existing.countdownValue) {
        this.applyTileCountdownVisual(existing, nextCountdown);
      }

      const nextBossLocked = Boolean(tile.bossLocked);
      if (nextBossLocked !== existing.bossLocked) {
        this.applyTileBossLockVisual(existing, nextBossLocked, existing.bossLocked && !nextBossLocked);
      }

      existing.linkedId = tile.linkedId ?? null;

      if (!skipYawSyncIds?.has(tile.id) && tile.dir !== null && tile.dir !== existing.dir) {
        const yaw = DIRECTION_TO_YAW[tile.dir];
        existing.dir = tile.dir;
        existing.currentYaw = yaw;
        existing.isSpinning = false;
        if (existing.arrowMesh) existing.arrowMesh.rotation.y = yaw;
        if (existing.spinnerMesh) existing.spinnerMesh.rotation.y = yaw;
      }
    }

    this.syncLinkCords(nextBoard);
  }

  /** Update Boss / Spirit Guardian normalized HP ratio [0..1] for tension & aura scaling. */
  setBossHpRatio(ratio: number): void {
    this.bossTargetHpRatio = Math.max(0, Math.min(1, ratio));
  }

  /**
   * Trigger the 1.8s Xianxia Sword-Array Boss Finale: 6 jade-and-gold Flying Swords spiral
   * from the altar rim to converge on the Spirit Guardian, shattering it in a golden lotus burst.
   */
  playBossDefeatFinale(onComplete?: () => void): void {
    if (this.bossFinaleActive) {
      this.finishBossFinale();
    }
    if (!this.renderer || !this.scene) {
      onComplete?.();
      return;
    }

    this.bossFinaleActive = true;
    this.bossFinaleElapsed = 0;
    this.bossFinaleShattered = false;
    this.bossFinaleOnComplete = onComplete;
    this.bossShattered = false;
    this.bossOpacity = 1;
    this.bossEphemeralTimer = 2.4;

    const altarR = this.getAltarRadius() * 0.9;
    const { x: tx, y: ty, z: tz } = this.getBossTargetCoords();

    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2 + 0.3;
      const sx = Math.cos(angle) * altarR;
      const sz = Math.sin(angle) * altarR;
      const isGold = i % 2 === 1;
      this.vfx.spawnFlyingSword3D(sx, 0.42, sz, tx, ty, tz, {
        color: isGold ? 0xd4a14e : 0x5cc49c,
        trailColor: isGold ? 0xf7e19c : 0x8ef2cc,
        duration: 0.62,
        delay: i * 0.08,
        scale: 1.25,
        arcOffsetX: Math.cos(angle + Math.PI * 0.35) * 1.35,
        arcHeight: 1.75,
        onImpact: () => {
          this.vfx.spawnShockwave3D(tx, ty, tz, 1.4, isGold ? 0xf5d68a : 0x7ef0c4);
          this.vfx.spawnBurst3D(tx, ty, tz, 16, 0xf7e19c, 3.8);
          this.bossHitFlashTimer = 0.16;
          this.bossRecoilOffset.set(0.06, 0.22, -0.35);
        },
      });
    }
  }

  /** Immediately finish any active 1.8s Boss Finale (1-tap skip) without double-firing callback. */
  skipBossFinale(): void {
    if (!this.bossFinaleActive) return;
    if (!this.bossFinaleShattered) {
      this.bossFinaleShattered = true;
      this.bossShattered = true;
      this.bossOpacity = 0;
      if (this.spiritGuardian) {
        this.spiritGuardian.root.visible = false;
      }
    }
    this.finishBossFinale();
  }

  private finishBossFinale(): void {
    this.bossFinaleActive = false;
    const cb = this.bossFinaleOnComplete;
    this.bossFinaleOnComplete = undefined;
    cb?.();
  }

  private triggerBossShatterBurst(): void {
    this.bossFinaleShattered = true;
    this.bossShattered = true;
    this.bossOpacity = 0;
    if (this.spiritGuardian) {
      this.spiritGuardian.root.visible = false;
    }

    const { x: tx, y: ty, z: tz } = this.getBossTargetCoords();
    this.vfx.triggerHitstop(3);
    this.vfx.triggerShake(0.38);
    this.vfx.spawnBreakthroughPillar(tx, 0, tz, 8.5, 0xe5b85c);
    this.vfx.spawnShockwave3D(tx, ty, tz, 3.6, 0xf5d68a);
    this.vfx.spawnShockwave3D(tx, ty, tz, 2.5, 0x7ef0c4);
    this.vfx.spawnBurst3D(tx, ty, tz, 72, 0xf5d68a, 5.4);
    this.vfx.spawnShards3D(tx, ty, tz, 34, 0x624380);
    this.vfx.spawnShards3D(tx, ty, tz, 28, 0xf7dce2);
  }

  private handleSwordImpact(tx: number, ty: number, tz: number, tileHex: number): void {
    this.vfx.triggerHitstop(3);
    this.vfx.triggerShake(0.22);
    this.vfx.spawnShockwave3D(tx, ty, tz, 1.55, 0x7ef0c4);
    this.vfx.spawnShockwave3D(tx, ty, tz, 1.15, 0xf2cf7e);
    this.vfx.spawnBurst3D(tx, ty, tz, 22, 0xf5d68a, 4.2);
    this.vfx.spawnBurst3D(tx, ty, tz, 14, tileHex, 3.4);
    this.bossHitFlashTimer = 0.18;
    this.bossRecoilOffset.set(0.08, 0.28, -0.45);
  }

  /** Trigger full Realm Breakthrough Light Pillar + rotating 3D Realm Emblem + golden petals. */
  playBreakthroughVfx(): void {
    this.vfx.triggerShake(0.32);
    this.vfx.spawnBreakthroughPillar(0, 0, 0, 7.6, 0xe5b85c);
    this.vfx.spawnBreakthroughPillar(-0.85, 0, -0.55, 6.2, 0xf6de97);
    this.vfx.spawnBreakthroughPillar(0.85, 0, 0.55, 6.2, 0xf6de97);
    this.vfx.spawnShockwave3D(0, 0.22, 0, 4.4, 0xe5b85c);
    this.vfx.spawnBurst3D(0, 1.4, 0, 64, 0xf5d68a, 4.6);
    this.vfx.spawnShards3D(0, 1.8, 0, 26, 0xd4a14e);

    if (this.breakthroughEmblemMesh) {
      this.breakthroughEmblemMesh.visible = true;
      this.breakthroughEmblemMesh.position.set(0, 1.85, 0);
      this.breakthroughEmblemMesh.rotation.set(0, 0, 0);
      this.breakthroughEmblemMesh.scale.setScalar(0.1);
      this.breakthroughEmblemTimer = 2.4;
    }
  }

  /**
   * Row Clear Spectacle: spawn twin sculpted 3D Spirit Koi Fish (jade-gold L->R and vermilion-gold R->L)
   * weaving in a Yin-Yang helical leap above each cleared row with luminous celadon-gold water ribbons,
   * water-droplet bursts, ripple shockwave rings, and floating lotus petals.
   */
  playRowKoiDance(rows: number[]): void {
    const uniqueRows = Array.from(new Set(rows.filter((r) => Number.isFinite(r))));
    if (uniqueRows.length === 0) return;

    const halfSpan = this.currentBoardCols * CELL_SPACING * 0.5;
    this.vfx.triggerShake(0.16);

    for (const row of uniqueRows) {
      const rowZ = boardToWorld(row, 0, this.currentBoardRows, this.currentBoardCols).z;

      // Immediate celebratory water-ripple shockwaves & floating lotus petals along the cleared row
      this.vfx.spawnShockwave3D(-halfSpan * 0.65, 0.16, rowZ, 1.25, 0x5de0c8);
      this.vfx.spawnShockwave3D(0, 0.18, rowZ, 1.55, 0xf4d06f);
      this.vfx.spawnShockwave3D(halfSpan * 0.65, 0.16, rowZ, 1.25, 0x5de0c8);
      this.vfx.spawnBurst3D(0, 0.48, rowZ, 14, 0x5de0c8, 3.0);
      this.vfx.spawnBurst3D(0, 0.52, rowZ, 10, 0xf4d06f, 2.6);
      this.vfx.spawnFloatingPetals3D(0, 0.36, rowZ, Math.max(1.2, halfSpan * 0.85), 10, 0xffdf9a);

      if (!this.scene) continue;

      const root = new THREE.Group();
      root.name = `row-koi-dance-${row}`;

      // Luminous celadon-gold water streak gliding along the cleared row
      const spanLen = (halfSpan + 0.6) * 2;
      const waterCrestGeo = new THREE.PlaneGeometry(spanLen, 0.54);
      waterCrestGeo.rotateX(-Math.PI / 2);
      const waterCrestMat = new THREE.MeshBasicMaterial({
        color: 0x5de0c8,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const waterCrestMesh = new THREE.Mesh(waterCrestGeo, waterCrestMat);
      waterCrestMesh.position.set(0, 0.15, rowZ);
      root.add(waterCrestMesh);

      const jadeKoi = this.createKoiActor(1, 0, 'jade');
      const vermilionKoi = this.createKoiActor(-1, Math.PI * 0.5, 'vermilion');

      root.add(jadeKoi.group, jadeKoi.ribbon.mesh, vermilionKoi.group, vermilionKoi.ribbon.mesh);
      this.scene.add(root);

      const entry: RowKoiDanceEntry = {
        row,
        rowZ,
        halfSpan,
        elapsed: 0,
        duration: 1.15,
        dropletTimer: 0,
        rippleTimer: 0,
        root,
        kois: [jadeKoi, vermilionKoi],
        waterCrestMesh,
        waterCrestMat,
      };

      // Initialize frame-0 pose & water ribbons cleanly at spawn coordinates
      this.positionRowKoiEntry(entry, 0, true);
      this.rowKoiDances.push(entry);
    }
  }

  /**
   * Column Clear Spectacle: spawn 3 gleaming 3D Spirit Flying Swords (via createFlyingSwordGroup)
   * sweeping in a swirling triple-helix cross-slash formation along each cleared column,
   * trailing golden & jade sword-qi spark bursts and expanding golden shockwave rings.
   */
  playColSwordDance(cols: number[]): void {
    const uniqueCols = Array.from(new Set(cols.filter((c) => Number.isFinite(c))));
    if (uniqueCols.length === 0) return;

    const halfSpan = this.currentBoardRows * CELL_SPACING * 0.5;
    this.vfx.triggerShake(0.18);

    for (const col of uniqueCols) {
      const colX = boardToWorld(0, col, this.currentBoardRows, this.currentBoardCols).x;

      // Immediate golden cross-slash shockwaves & sword-qi spark bursts along the cleared column
      this.vfx.spawnShockwave3D(colX, 0.18, halfSpan * 0.65, 1.3, 0xf6d365);
      this.vfx.spawnShockwave3D(colX, 0.2, 0, 1.65, 0xf6d365);
      this.vfx.spawnShockwave3D(colX, 0.18, -halfSpan * 0.65, 1.3, 0x5ec9a7);
      this.vfx.spawnBurst3D(colX, 0.5, 0, 16, 0xf6d365, 3.4);
      this.vfx.spawnBurst3D(colX, 0.46, halfSpan * 0.4, 12, 0x5ec9a7, 2.8);

      if (!this.scene) continue;

      const root = new THREE.Group();
      root.name = `col-sword-dance-${col}`;

      // Luminous golden cross-slash streak along the cleared column
      const spanLen = (halfSpan + 0.6) * 2;
      const slashStreakGeo = new THREE.PlaneGeometry(0.56, spanLen);
      slashStreakGeo.rotateX(-Math.PI / 2);
      const slashStreakMat = new THREE.MeshBasicMaterial({
        color: 0xf6d365,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const slashStreakMesh = new THREE.Mesh(slashStreakGeo, slashStreakMat);
      slashStreakMesh.position.set(colX, 0.16, 0);
      root.add(slashStreakMesh);

      const jadeBladeMat = new THREE.MeshPhysicalMaterial({
        color: 0x5ec9a7,
        emissive: 0x2c9e7d,
        emissiveIntensity: 0.78,
        roughness: 0.14,
        metalness: 0.22,
        clearcoat: 0.92,
      });
      const goldBladeMat = new THREE.MeshPhysicalMaterial({
        color: 0xf6d365,
        emissive: 0xd99e26,
        emissiveIntensity: 0.85,
        roughness: 0.14,
        metalness: 0.42,
        clearcoat: 0.95,
      });
      const hiltGoldMat = new THREE.MeshStandardMaterial({
        color: 0xf2cd6d,
        emissive: 0x6e4b0e,
        emissiveIntensity: 0.25,
        metalness: 0.88,
        roughness: 0.22,
      });
      const jadeAuraMat = new THREE.MeshBasicMaterial({
        color: 0xaef7de,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const goldAuraMat = new THREE.MeshBasicMaterial({
        color: 0xfff0a8,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const swords: SwordActorVisual[] = [];
      for (let i = 0; i < 3; i += 1) {
        const isGoldCenter = i === 1;
        const swordGroup = createFlyingSwordGroup(
          isGoldCenter ? goldBladeMat : jadeBladeMat,
          hiltGoldMat,
          isGoldCenter ? goldAuraMat : jadeAuraMat,
        );
        const sparkHex = isGoldCenter ? 0xf6d365 : 0x5ec9a7;
        const ribbon = this.createDanceRibbon(10, 0.16, sparkHex, 0.74);
        root.add(swordGroup, ribbon.mesh);
        swords.push({
          group: swordGroup,
          phaseOffset: (i * Math.PI * 2) / 3,
          sparkHex,
          ribbon,
        });
      }

      this.scene.add(root);

      const entry: ColSwordDanceEntry = {
        col,
        colX,
        halfSpan,
        elapsed: 0,
        duration: 1.05,
        sparkTimer: 0,
        shockwaveTimer: 0,
        root,
        swords: swords as [SwordActorVisual, SwordActorVisual, SwordActorVisual],
        slashStreakMesh,
        slashStreakMat,
      };

      this.positionColSwordEntry(entry, 0, true);
      this.colSwordDances.push(entry);
    }
  }

  private createDanceRibbon(
    segmentCount: number,
    width: number,
    colorHex: number,
    baseOpacity: number,
  ): DanceRibbonTrack {
    const positions = new Float32Array(segmentCount * 2 * 3);
    const indices: number[] = [];
    for (let s = 0; s < segmentCount - 1; s += 1) {
      const a = s * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(indices);

    const material = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: baseOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;

    const points = Array.from({ length: segmentCount }, () => new THREE.Vector3());
    return {
      points,
      positions,
      geometry,
      material,
      mesh,
      width,
      baseOpacity,
    };
  }

  private updateDanceRibbon(
    ribbon: DanceRibbonTrack,
    headX: number,
    headY: number,
    headZ: number,
    opacityScale: number,
    resetAll = false,
  ): void {
    const pts = ribbon.points;
    const n = pts.length;
    if (resetAll) {
      for (let i = 0; i < n; i += 1) {
        pts[i].set(headX, headY, headZ);
      }
    } else {
      for (let i = n - 1; i > 0; i -= 1) {
        pts[i].copy(pts[i - 1]);
      }
      pts[0].set(headX, headY, headZ);
    }

    const pos = ribbon.positions;
    for (let i = 0; i < n; i += 1) {
      const p = pts[i];
      const next = pts[Math.min(n - 1, i + 1)];
      const prev = pts[Math.max(0, i - 1)];
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;

      const taper = (1 - i / (n - 1)) * ribbon.width;
      const nx = -tz * taper;
      const nz = tx * taper;

      const base = i * 6;
      pos[base] = p.x - nx;
      pos[base + 1] = p.y;
      pos[base + 2] = p.z - nz;
      pos[base + 3] = p.x + nx;
      pos[base + 4] = p.y;
      pos[base + 5] = p.z + nz;
    }

    const attr = ribbon.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    ribbon.material.opacity = ribbon.baseOpacity * opacityScale;
  }

  private createKoiActor(
    dir: 1 | -1,
    phase: number,
    palette: 'jade' | 'vermilion',
  ): KoiActorVisual {
    const isJade = palette === 'jade';
    const group = new THREE.Group();
    group.rotation.order = 'YXZ';

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: isJade ? 0x3edbb0 : 0xf0563c,
      emissive: isJade ? 0x168a6a : 0xa82412,
      emissiveIntensity: 0.48,
      roughness: 0.14,
      metalness: 0.12,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
    });

    const goldAccentMat = new THREE.MeshStandardMaterial({
      color: 0xf7d674,
      emissive: 0x9e6c14,
      emissiveIntensity: 0.42,
      metalness: 0.84,
      roughness: 0.2,
    });

    const finMat = new THREE.MeshPhysicalMaterial({
      color: 0xfae49c,
      emissive: isJade ? 0x5de0c8 : 0xf4a04b,
      emissiveIntensity: 0.58,
      roughness: 0.18,
      metalness: 0.22,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0x1a1e24,
      emissive: 0xf5cf6b,
      emissiveIntensity: 0.28,
      roughness: 0.12,
      metalness: 0.4,
    });

    // Sleek tapered Koi body (local +Z = head, -Z = tail, scaled [0.18, 0.16, 0.44])
    const bodyGeo = new THREE.SphereGeometry(1, 16, 12);
    const mainBody = new THREE.Mesh(bodyGeo, bodyMat);
    mainBody.scale.set(0.18, 0.16, 0.44);
    mainBody.castShadow = true;
    group.add(mainBody);

    // Tapered caudal peduncle extending toward the tail fin
    const rearBody = new THREE.Mesh(bodyGeo, bodyMat);
    rearBody.scale.set(0.115, 0.105, 0.24);
    rearBody.position.set(0, -0.006, -0.26);
    group.add(rearBody);

    // Imperial gold brocade crown & dorsal markings (high readability from 62° camera)
    const crownPatch = new THREE.Mesh(bodyGeo, goldAccentMat);
    crownPatch.scale.set(0.128, 0.075, 0.22);
    crownPatch.position.set(0, 0.102, 0.13);
    group.add(crownPatch);

    const saddlePatch = new THREE.Mesh(bodyGeo, goldAccentMat);
    saddlePatch.scale.set(0.095, 0.06, 0.13);
    saddlePatch.position.set(0, 0.088, -0.14);
    group.add(saddlePatch);

    // Gleaming eyes near the head
    const eyeGeo = new THREE.SphereGeometry(0.03, 8, 6);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.105, 0.045, 0.30);
      group.add(eye);
    }

    // Sweeping golden translucent Dorsal Fin
    const dorsalGeo = new THREE.ConeGeometry(0.13, 0.32, 4);
    const dorsalFin = new THREE.Mesh(dorsalGeo, finMat);
    dorsalFin.scale.set(0.16, 1.0, 1.3);
    dorsalFin.position.set(0, 0.17, -0.04);
    dorsalFin.rotation.x = -0.52;
    group.add(dorsalFin);

    // Sweeping golden translucent Pectoral Fins (pivot at attachment base)
    const pectoralGeo = new THREE.ConeGeometry(0.16, 0.36, 4);
    pectoralGeo.translate(0, 0.18, 0);

    const leftFin = new THREE.Mesh(pectoralGeo, finMat);
    leftFin.scale.set(0.85, 1.0, 0.14);
    leftFin.position.set(-0.13, -0.02, 0.14);
    leftFin.rotation.set(0.18, -0.42, 1.24);
    group.add(leftFin);

    const rightFin = new THREE.Mesh(pectoralGeo, finMat);
    rightFin.scale.set(0.85, 1.0, 0.14);
    rightFin.position.set(0.13, -0.02, 0.14);
    rightFin.rotation.set(0.18, 0.42, -1.24);
    group.add(rightFin);

    // Separate animated forked Caudal Tail Fin pivoting at the tail root
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -0.40);
    group.add(tailPivot);

    const tailLobeGeo = new THREE.ConeGeometry(0.17, 0.42, 4);
    tailLobeGeo.rotateX(Math.PI / 2);
    tailLobeGeo.translate(0, 0, -0.21);

    const upperLobe = new THREE.Mesh(tailLobeGeo, finMat);
    upperLobe.scale.set(0.18, 0.92, 1.0);
    upperLobe.rotation.x = 0.26;
    tailPivot.add(upperLobe);

    const lowerLobe = new THREE.Mesh(tailLobeGeo, finMat);
    lowerLobe.scale.set(0.18, 0.92, 1.0);
    lowerLobe.rotation.x = -0.26;
    tailPivot.add(lowerLobe);

    const accentHex = isJade ? 0x5de0c8 : 0xf4d06f;
    const ribbon = this.createDanceRibbon(10, 0.22, accentHex, 0.72);

    return {
      group,
      tailPivot,
      leftFin,
      rightFin,
      dir,
      phase,
      accentHex,
      ribbon,
    };
  }

  private evalKoiPosition(
    t: number,
    rowZ: number,
    halfSpan: number,
    dir: 1 | -1,
    phase: number,
    out: THREE.Vector3,
  ): THREE.Vector3 {
    const startX = dir === 1 ? -halfSpan - 0.6 : halfSpan + 0.6;
    const endX = -startX;
    const x = startX + (endX - startX) * t;
    const leap = Math.abs(Math.sin(t * Math.PI * 2.5 + phase));
    const y = 0.55 + leap * 0.55;
    const z = rowZ + dir * Math.sin(t * Math.PI * 2.5) * 0.36;
    return out.set(x, y, z);
  }

  private evalSwordPosition(
    t: number,
    colX: number,
    halfSpan: number,
    phaseOffset: number,
    out: THREE.Vector3,
  ): THREE.Vector3 {
    const startZ = halfSpan + 0.6;
    const endZ = -halfSpan - 0.6;
    const angle = t * Math.PI * 4.5 + phaseOffset;
    const x = colX + Math.cos(angle) * 0.42;
    const y = 0.62 + Math.sin(angle * 2) * 0.35;
    const z = startZ + (endZ - startZ) * t + Math.sin(angle) * 0.22;
    return out.set(x, y, z);
  }

  private positionRowKoiEntry(
    entry: RowKoiDanceEntry,
    t: number,
    resetRibbons = false,
  ): void {
    const fadeIn = Math.min(1, t / 0.14);
    const fadeOut = Math.min(1, (1 - t) / 0.18);
    const env = Math.max(0.01, Math.min(fadeIn, fadeOut));

    const crestPulse = Math.sin(t * Math.PI);
    entry.waterCrestMat.opacity = 0.44 * crestPulse;
    entry.waterCrestMesh.scale.set(0.85 + 0.18 * crestPulse, 1, 0.72 + 0.48 * crestPulse);

    const eps = 0.004;
    const tPrev = Math.max(0, t - eps);
    const tNext = Math.min(1, t + eps);

    for (const koi of entry.kois) {
      const pos = this.evalKoiPosition(
        t,
        entry.rowZ,
        entry.halfSpan,
        koi.dir,
        koi.phase,
        this.tmpDancePosA,
      );
      koi.group.position.copy(pos);

      this.evalKoiPosition(tPrev, entry.rowZ, entry.halfSpan, koi.dir, koi.phase, this.tmpDancePosB);
      const px = this.tmpDancePosB.x;
      const py = this.tmpDancePosB.y;
      const pz = this.tmpDancePosB.z;
      this.evalKoiPosition(tNext, entry.rowZ, entry.halfSpan, koi.dir, koi.phase, this.tmpDancePosB);

      const vx = this.tmpDancePosB.x - px;
      const vy = this.tmpDancePosB.y - py;
      const vz = this.tmpDancePosB.z - pz;
      const yaw = Math.atan2(vx, vz);
      const horiz = Math.max(0.0001, Math.hypot(vx, vz));
      const pitch = THREE.MathUtils.clamp(-Math.atan2(vy, horiz), -0.58, 0.58);
      const roll = -koi.dir * Math.cos(t * Math.PI * 2.5 + koi.phase) * 0.24;

      koi.group.rotation.set(pitch, yaw, roll);
      koi.group.scale.setScalar(env);

      // Smooth caudal tail wag & delicate pectoral fin flutter
      koi.tailPivot.rotation.y = Math.sin(entry.elapsed * 24 + koi.phase) * 0.55;
      const finFlutter = Math.sin(entry.elapsed * 16 + koi.phase) * 0.18;
      koi.leftFin.rotation.z = 1.24 + finFlutter;
      koi.rightFin.rotation.z = -1.24 - finFlutter;

      this.updateDanceRibbon(
        koi.ribbon,
        pos.x,
        pos.y - 0.04,
        pos.z,
        env,
        resetRibbons,
      );
    }
  }

  private positionColSwordEntry(
    entry: ColSwordDanceEntry,
    t: number,
    resetRibbons = false,
  ): void {
    const fadeIn = Math.min(1, t / 0.12);
    const fadeOut = Math.min(1, (1 - t) / 0.18);
    const env = Math.max(0.01, Math.min(fadeIn, fadeOut));

    const streakPulse = Math.sin(t * Math.PI);
    entry.slashStreakMat.opacity = 0.5 * streakPulse;
    entry.slashStreakMesh.scale.set(0.68 + 0.55 * streakPulse, 1, 0.88 + 0.15 * streakPulse);

    const eps = 0.004;
    const tPrev = Math.max(0, t - eps);
    const tNext = Math.min(1, t + eps);

    for (const sword of entry.swords) {
      const pos = this.evalSwordPosition(
        t,
        entry.colX,
        entry.halfSpan,
        sword.phaseOffset,
        this.tmpDancePosA,
      );
      sword.group.position.copy(pos);

      this.evalSwordPosition(tPrev, entry.colX, entry.halfSpan, sword.phaseOffset, this.tmpDancePosB);
      const px = this.tmpDancePosB.x;
      const py = this.tmpDancePosB.y;
      const pz = this.tmpDancePosB.z;
      this.evalSwordPosition(tNext, entry.colX, entry.halfSpan, sword.phaseOffset, this.tmpDancePosB);

      this.tmpVec3.set(
        this.tmpDancePosB.x - px,
        this.tmpDancePosB.y - py,
        this.tmpDancePosB.z - pz,
      );
      if (this.tmpVec3.lengthSq() < 1e-8) {
        this.tmpVec3.set(0, 0, -1);
      } else {
        this.tmpVec3.normalize();
      }

      this.tmpQuat.setFromUnitVectors(this.upAxis, this.tmpVec3);
      this.tmpRollQuat.setFromAxisAngle(this.upAxis, entry.elapsed * 14 + sword.phaseOffset);
      sword.group.quaternion.copy(this.tmpQuat).multiply(this.tmpRollQuat);
      sword.group.scale.setScalar(1.18 * env);

      this.updateDanceRibbon(
        sword.ribbon,
        pos.x,
        pos.y,
        pos.z,
        env,
        resetRibbons,
      );
    }
  }

  private updateLineClearDances(dt: number): void {
    // 1. Update Row Clear Twin Spirit Koi Fish Dances
    for (let i = this.rowKoiDances.length - 1; i >= 0; i -= 1) {
      const entry = this.rowKoiDances[i];
      entry.elapsed += dt;
      if (entry.elapsed >= entry.duration) {
        this.scene?.remove(entry.root);
        this.disposeDanceSubtree(entry.root);
        this.rowKoiDances.splice(i, 1);
        continue;
      }

      const t = entry.elapsed / entry.duration;
      this.positionRowKoiEntry(entry, t, false);

      entry.dropletTimer += dt;
      if (entry.dropletTimer >= 0.095) {
        entry.dropletTimer = 0;
        for (const koi of entry.kois) {
          this.vfx.spawnBurst3D(
            koi.group.position.x,
            koi.group.position.y - 0.04,
            koi.group.position.z,
            3,
            koi.accentHex,
            2.1,
          );
        }
      }

      entry.rippleTimer += dt;
      if (entry.rippleTimer >= 0.24) {
        entry.rippleTimer = 0;
        const leadKoi = entry.kois[0];
        this.vfx.spawnShockwave3D(
          leadKoi.group.position.x,
          0.16,
          entry.rowZ,
          1.15,
          t < 0.5 ? 0x5de0c8 : 0xf4d06f,
        );
        this.vfx.spawnFloatingPetals3D(
          leadKoi.group.position.x,
          0.34,
          entry.rowZ,
          0.75,
          2,
          0xffdf9a,
        );
      }
    }

    // 2. Update Column Clear Triple Flying Sword Dances
    for (let i = this.colSwordDances.length - 1; i >= 0; i -= 1) {
      const entry = this.colSwordDances[i];
      entry.elapsed += dt;
      if (entry.elapsed >= entry.duration) {
        this.scene?.remove(entry.root);
        this.disposeDanceSubtree(entry.root);
        this.colSwordDances.splice(i, 1);
        continue;
      }

      const t = entry.elapsed / entry.duration;
      this.positionColSwordEntry(entry, t, false);

      entry.sparkTimer += dt;
      if (entry.sparkTimer >= 0.085) {
        entry.sparkTimer = 0;
        for (const sword of entry.swords) {
          this.vfx.spawnBurst3D(
            sword.group.position.x,
            sword.group.position.y,
            sword.group.position.z,
            3,
            sword.sparkHex,
            2.6,
          );
        }
      }

      entry.shockwaveTimer += dt;
      if (entry.shockwaveTimer >= 0.22) {
        entry.shockwaveTimer = 0;
        const leadZ = entry.swords[1].group.position.z;
        this.vfx.spawnShockwave3D(entry.colX, 0.2, leadZ, 1.35, 0xf6d365);
        this.vfx.spawnShockwave3D(entry.colX, 0.24, leadZ, 0.96, 0x5ec9a7);
      }
    }
  }

  private disposeDanceSubtree(root: THREE.Object3D): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        if (obj.geometry) geometries.add(obj.geometry);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat) materials.add(mat);
        }
      }
    });
    for (const geo of geometries) {
      geo.dispose();
    }
    for (const mat of materials) {
      mat.dispose();
    }
    root.clear();
  }

  private clearLineClearDances(): void {
    for (const entry of this.rowKoiDances) {
      this.scene?.remove(entry.root);
      this.disposeDanceSubtree(entry.root);
    }
    this.rowKoiDances.length = 0;

    for (const entry of this.colSwordDances) {
      this.scene?.remove(entry.root);
      this.disposeDanceSubtree(entry.root);
    }
    this.colSwordDances.length = 0;
  }

  /** Subscribe to tile tap events via direct canvas pointerdown raycasting. */
  onTileTap(handler: (tileId: number) => void): () => void {
    this.tapHandlers.add(handler);
    return () => {
      this.tapHandlers.delete(handler);
    };
  }

  private pickTileIdAtPointer(event: PointerEvent): number | null {
    if (!this.renderer || !this.camera || this.tilesById.size === 0) return null;

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const candidates = this.raycastCandidates;
    candidates.length = 0;
    for (const entry of this.tilesById.values()) {
      if (!entry.exiting) {
        candidates.push(entry.group);
      }
    }
    if (candidates.length === 0) return null;

    const hits = this.raycaster.intersectObjects(candidates, true);
    candidates.length = 0;
    if (hits.length === 0) return null;

    let obj: THREE.Object3D | null = hits[0].object;
    while (obj && obj.userData.tileId === undefined) {
      obj = obj.parent;
    }
    return typeof obj?.userData.tileId === 'number' ? obj.userData.tileId : null;
  }

  private handlePointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const tileId = this.pickTileIdAtPointer(event);
    if (tileId === null) return;

    const tappedEntry = this.tilesById.get(tileId);
    if (tappedEntry && !tappedEntry.exiting) {
      tappedEntry.isTapDipping = true;
      tappedEntry.tapDipElapsed = 0;
    }
    for (const handler of this.tapHandlers) {
      handler(tileId);
    }
  }

  private handlePointerMove(event: PointerEvent): void {
    if (event.pointerType === 'touch') return;
    const nextHoverId = this.pickTileIdAtPointer(event);
    if (this.renderer?.domElement?.style) {
      this.renderer.domElement.style.cursor = nextHoverId !== null ? 'pointer' : 'default';
    }
    if (nextHoverId !== this.hoveredTileId) {
      this.setHoveredTile(nextHoverId);
    }
  }

  private handlePointerLeave(): void {
    if (this.renderer?.domElement?.style) {
      this.renderer.domElement.style.cursor = 'default';
    }
    if (this.hoveredTileId !== null) {
      this.setHoveredTile(null);
    }
  }

  private setHoveredTile(nextId: number | null): void {
    const prevId = this.hoveredTileId;
    if (prevId !== null && prevId !== nextId) {
      const prevEntry = this.tilesById.get(prevId);
      if (prevEntry?.baseMesh && this.tileMaterials) {
        prevEntry.baseMesh.material = this.tileMaterials[prevEntry.color];
      }
    }

    this.hoveredTileId = nextId;

    if (nextId !== null && !this.hammerModeActive) {
      const nextEntry = this.tilesById.get(nextId);
      if (nextEntry && !nextEntry.exiting && nextEntry.baseMesh && this.hoverTileMaterials) {
        nextEntry.baseMesh.material = this.hoverTileMaterials[nextEntry.color];
      }
    }

    this.refreshHoverPreviewBeam();
  }

  private isTileIndividuallyClearable(
    board: BoardState,
    tile: TileState,
    occupied: ReadonlySet<number>,
  ): boolean {
    if (
      tile.kind !== 'arrow' ||
      tile.frozen > 0 ||
      (tile.armor ?? 0) > 0 ||
      tile.bossLocked ||
      tile.dir === null
    ) {
      return false;
    }
    const dirDelta: Record<Direction, readonly [number, number]> = {
      up: [-1, 0],
      down: [1, 0],
      left: [0, -1],
      right: [0, 1],
    };
    const dirIdx: Record<Direction, number> = { up: 0, right: 1, down: 2, left: 3 };
    let dir: Direction = tile.dir;
    let [dr, dc] = dirDelta[dir];
    let r = tile.row + dr;
    let c = tile.col + dc;
    const portals = board.portals;
    const mirrors = board.mirrors;
    const visitedPortals = portals && portals.length > 0 ? new Set<number>() : null;
    const visitedStates = mirrors && mirrors.length > 0 ? new Set<number>() : null;

    while (r >= 0 && r < board.rows && c >= 0 && c < board.cols) {
      const cellIdx = r * board.cols + c;
      if (visitedStates) {
        const key = (cellIdx << 2) | dirIdx[dir];
        if (visitedStates.has(key)) return false;
        visitedStates.add(key);
      }
      if (occupied.has(cellIdx)) return false;

      if (mirrors) {
        const mirror = mirrors.find((m) => m.row === r && m.col === c);
        if (mirror) {
          dir = reflectDirection(dir, mirror.kind);
          [dr, dc] = dirDelta[dir];
        }
      }
      if (visitedPortals && portals) {
        for (const p of portals) {
          if (visitedPortals.has(p.id)) continue;
          if (p.a.row === r && p.a.col === c) {
            visitedPortals.add(p.id);
            r = p.b.row;
            c = p.b.col;
            visitedStates?.clear();
            if (occupied.has(r * board.cols + c)) return false;
            break;
          }
          if (p.b.row === r && p.b.col === c) {
            visitedPortals.add(p.id);
            r = p.a.row;
            c = p.a.col;
            visitedStates?.clear();
            if (occupied.has(r * board.cols + c)) return false;
            break;
          }
        }
      }
      r += dr;
      c += dc;
    }
    return true;
  }

  private refreshHoverPreviewBeam(): void {
    const rig = this.hoverPreview;
    if (!rig) return;

    if (this.hoveredTileId === null || !this.currentBoardState) {
      rig.group.visible = false;
      return;
    }

    const entry = this.tilesById.get(this.hoveredTileId);
    const board = this.currentBoardState;
    const tile = board.tiles.find((t) => t.id === this.hoveredTileId);
    if (!entry || entry.exiting || !tile) {
      rig.group.visible = false;
      return;
    }

    // Reset all pooled segment meshes before positioning active ones
    for (const seg of rig.segments) {
      seg.outer.visible = false;
      seg.core.visible = false;
    }
    rig.chevronGroup.visible = false;
    rig.lockRing.visible = false;
    rig.hasTip = false;

    const beamY = TILE_TOP_Y + 0.045;
    const isLocked =
      tile.kind !== 'arrow' ||
      tile.frozen > 0 ||
      (tile.armor ?? 0) > 0 ||
      Boolean(tile.bossLocked) ||
      tile.dir === null;

    if (isLocked) {
      rig.isClear = false;
      rig.lockRing.position.set(entry.baseX, beamY, entry.baseZ);
      rig.lockRing.scale.setScalar(1.0);
      rig.lockRing.visible = true;
      rig.group.visible = true;
      return;
    }

    // Build occupancy set excluding any tiles already mid-exit
    const occupied = new Set<number>();
    for (const t of board.tiles) {
      const vis = this.tilesById.get(t.id);
      if (vis && vis.exiting) continue;
      if (t.row >= 0 && t.row < board.rows && t.col >= 0 && t.col < board.cols) {
        occupied.add(t.row * board.cols + t.col);
      }
    }

    const dirDelta: Record<Direction, readonly [number, number]> = {
      up: [-1, 0],
      down: [1, 0],
      left: [0, -1],
      right: [0, 1],
    };
    const dirIdx: Record<Direction, number> = { up: 0, right: 1, down: 2, left: 3 };

    let dir: Direction = tile.dir!;
    let [dr, dc] = dirDelta[dir];
    let r = tile.row + dr;
    let c = tile.col + dc;
    const portals = board.portals;
    const mirrors = board.mirrors;
    const visitedPortals = portals && portals.length > 0 ? new Set<number>() : null;
    const visitedStates = mirrors && mirrors.length > 0 ? new Set<number>() : null;

    const segmentsData: Array<{ ax: number; az: number; bx: number; bz: number }> = [];
    let segStartX = entry.baseX + dc * 0.34;
    let segStartZ = entry.baseZ + dr * 0.34;
    let blocked = false;
    let blockImpactX = entry.baseX;
    let blockImpactZ = entry.baseZ;

    while (r >= 0 && r < board.rows && c >= 0 && c < board.cols) {
      const cellIdx = r * board.cols + c;
      if (visitedStates) {
        const key = (cellIdx << 2) | dirIdx[dir];
        if (visitedStates.has(key)) {
          blocked = true;
          const pt = boardToWorld(r, c, board.rows, board.cols);
          segmentsData.push({ ax: segStartX, az: segStartZ, bx: pt.x, bz: pt.z });
          blockImpactX = pt.x;
          blockImpactZ = pt.z;
          break;
        }
        visitedStates.add(key);
      }

      if (occupied.has(cellIdx)) {
        blocked = true;
        const blockerPt = boardToWorld(r, c, board.rows, board.cols);
        const stopX = blockerPt.x - dc * 0.44;
        const stopZ = blockerPt.z - dr * 0.44;
        segmentsData.push({ ax: segStartX, az: segStartZ, bx: stopX, bz: stopZ });
        blockImpactX = blockerPt.x;
        blockImpactZ = blockerPt.z;
        break;
      }

      if (mirrors) {
        const mirror = mirrors.find((m) => m.row === r && m.col === c);
        if (mirror) {
          const mp = boardToWorld(r, c, board.rows, board.cols);
          segmentsData.push({ ax: segStartX, az: segStartZ, bx: mp.x, bz: mp.z });
          dir = reflectDirection(dir, mirror.kind);
          [dr, dc] = dirDelta[dir];
          segStartX = mp.x;
          segStartZ = mp.z;
        }
      }

      if (visitedPortals && portals) {
        let warped = false;
        for (const p of portals) {
          if (visitedPortals.has(p.id)) continue;
          let destRow = -1;
          let destCol = -1;
          if (p.a.row === r && p.a.col === c) {
            destRow = p.b.row;
            destCol = p.b.col;
          } else if (p.b.row === r && p.b.col === c) {
            destRow = p.a.row;
            destCol = p.a.col;
          }
          if (destRow >= 0) {
            visitedPortals.add(p.id);
            const enterPt = boardToWorld(r, c, board.rows, board.cols);
            segmentsData.push({ ax: segStartX, az: segStartZ, bx: enterPt.x, bz: enterPt.z });
            r = destRow;
            c = destCol;
            visitedStates?.clear();
            const exitPt = boardToWorld(r, c, board.rows, board.cols);
            if (occupied.has(r * board.cols + c)) {
              blocked = true;
              blockImpactX = exitPt.x;
              blockImpactZ = exitPt.z;
            } else {
              segStartX = exitPt.x;
              segStartZ = exitPt.z;
            }
            warped = true;
            break;
          }
        }
        if (warped && blocked) break;
      }

      r += dr;
      c += dc;
    }

    if (!blocked) {
      // Extend cleanly off the board edge along final exit direction
      const exitCellPt = boardToWorld(r, c, board.rows, board.cols);
      const endX = exitCellPt.x + dc * 0.45;
      const endZ = exitCellPt.z + dr * 0.45;
      segmentsData.push({ ax: segStartX, az: segStartZ, bx: endX, bz: endZ });
    }

    // Check linked twin partner clearability so preview reflects true move legality
    let isClear = !blocked;
    if (isClear && tile.linkedId != null) {
      const partner = board.tiles.find((t) => t.id === tile.linkedId);
      if (partner && !this.isTileIndividuallyClearable(board, partner, occupied)) {
        isClear = false;
        blockImpactX = entry.baseX;
        blockImpactZ = entry.baseZ;
      }
    }

    rig.isClear = isClear;
    const outerMat = isClear ? rig.outerClearMat : rig.outerBlockedMat;
    const coreMat = isClear ? rig.coreClearMat : rig.coreBlockedMat;

    const segCount = Math.min(rig.segments.length, segmentsData.length);
    for (let i = 0; i < segCount; i += 1) {
      const sd = segmentsData[i];
      const dx = sd.bx - sd.ax;
      const dz = sd.bz - sd.az;
      const len = Math.hypot(dx, dz);
      if (len < 0.04) continue;

      const angle = Math.atan2(-dz, dx);
      const mx = (sd.ax + sd.bx) * 0.5;
      const mz = (sd.az + sd.bz) * 0.5;

      const segVis = rig.segments[i];
      segVis.outer.material = outerMat;
      segVis.outer.position.set(mx, beamY, mz);
      segVis.outer.rotation.set(0, angle, 0);
      segVis.outer.scale.set(len, 1, 1);
      segVis.outer.visible = true;

      segVis.core.material = coreMat;
      segVis.core.position.set(mx, beamY + 0.008, mz);
      segVis.core.rotation.set(0, angle, 0);
      segVis.core.scale.set(len, 1, 1);
      segVis.core.visible = true;
    }

    if (segCount > 0) {
      const lastSeg = segmentsData[segCount - 1];
      const dx = lastSeg.bx - lastSeg.ax;
      const dz = lastSeg.bz - lastSeg.az;
      const len = Math.hypot(dx, dz) || 1;
      const nx = dx / len;
      const nz = dz / len;

      rig.tipBaseX = lastSeg.bx;
      rig.tipBaseZ = lastSeg.bz;
      rig.tipDirX = nx;
      rig.tipDirZ = nz;
      rig.hasTip = true;

      rig.chevronMesh.material = isClear ? rig.chevronClearMat : rig.chevronBlockedMat;
      rig.chevronGroup.position.set(lastSeg.bx, beamY + 0.012, lastSeg.bz);
      rig.chevronGroup.rotation.set(0, Math.atan2(-nz, nx), 0);
      rig.chevronGroup.visible = true;
    }

    if (!isClear) {
      rig.lockRing.position.set(blockImpactX, beamY + 0.006, blockImpactZ);
      rig.lockRing.scale.setScalar(0.95);
      rig.lockRing.visible = true;
    }

    rig.group.visible = true;
  }

  private updateHoverPreview(): void {
    // Subtle breathing emissive pulse on hovered tile material
    if (this.hoveredTileId !== null && this.hoverTileMaterials && !this.hammerModeActive) {
      const entry = this.tilesById.get(this.hoveredTileId);
      if (entry && !entry.exiting) {
        const hoverMat = this.hoverTileMaterials[entry.color];
        hoverMat.emissiveIntensity = 0.28 + 0.12 * Math.sin(this.elapsedSec * 5.2);
      }
    }

    const rig = this.hoverPreview;
    if (!rig || !rig.group.visible) return;

    const flow = 0.5 + 0.5 * Math.sin(this.elapsedSec * 6.4);
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsedSec * 4.2);

    if (rig.isClear) {
      rig.outerClearMat.opacity = 0.42 + flow * 0.22;
      rig.coreClearMat.opacity = 0.78 + pulse * 0.2;
      rig.chevronClearMat.opacity = 0.85 + flow * 0.15;
    } else {
      rig.outerBlockedMat.opacity = 0.44 + flow * 0.24;
      rig.coreBlockedMat.opacity = 0.72 + pulse * 0.22;
      rig.chevronBlockedMat.opacity = 0.8 + flow * 0.18;
      rig.lockRingMat.opacity = 0.58 + flow * 0.3;
    }

    if (rig.hasTip && rig.chevronGroup.visible) {
      const glide = rig.isClear
        ? ((this.elapsedSec * 1.4) % 1) * 0.22 - 0.06
        : Math.sin(this.elapsedSec * 7.0) * 0.04;
      rig.chevronGroup.position.x = rig.tipBaseX + rig.tipDirX * glide;
      rig.chevronGroup.position.z = rig.tipBaseZ + rig.tipDirZ * glide;
      const chevScale = rig.isClear ? 1.0 + pulse * 0.12 : 0.9 + pulse * 0.08;
      rig.chevronGroup.scale.setScalar(chevScale);
    }

    if (rig.lockRing.visible) {
      const ringScale = 0.94 + pulse * 0.1;
      rig.lockRing.scale.setScalar(ringScale);
      rig.lockRing.rotation.y = this.elapsedSec * 1.8;
    }
  }

  private allocateRibbonSlot(x: number, y: number, z: number, feverBoost = false): number {
    if (this.ribbonSlots.length === 0) return -1;
    let chosenIdx = -1;
    let oldestAge = -1;
    for (let i = 0; i < this.ribbonSlots.length; i += 1) {
      const candidate = this.ribbonSlots[i];
      if (!candidate.active) {
        chosenIdx = i;
        break;
      }
      if (candidate.fading && candidate.age > oldestAge) {
        oldestAge = candidate.age;
        chosenIdx = i;
      }
    }
    if (chosenIdx < 0) chosenIdx = 0;
    const slot = this.ribbonSlots[chosenIdx];
    slot.active = true;
    slot.fading = false;
    slot.age = 0;
    slot.life = feverBoost ? 0.42 : 0.32;
    slot.taperWidth = feverBoost ? 0.34 : 0.24;
    slot.baseOpacity = feverBoost ? 0.96 : 0.78;
    slot.material.color.setHex(feverBoost ? 0xffdf7a : this.trailPrimaryHex);
    slot.material.opacity = slot.baseOpacity;
    slot.mesh.visible = true;
    for (let i = 0; i < slot.points.length; i += 1) {
      slot.points[i].set(x, y, z);
    }
    this.rebuildRibbonGeometry(slot);
    return chosenIdx;
  }

  private clearActiveRibbons(): void {
    for (const slot of this.ribbonSlots) {
      slot.active = false;
      slot.fading = false;
      slot.mesh.visible = false;
    }
  }

  private rebuildRibbonGeometry(slot: RibbonSlot): void {
    const pos = slot.positions;
    const n = slot.points.length;
    for (let i = 0; i < n; i += 1) {
      const p = slot.points[i];
      const next = slot.points[Math.min(n - 1, i + 1)];
      const prev = slot.points[Math.max(0, i - 1)];
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;

      const taper = (1 - i / (n - 1)) * slot.taperWidth;
      const nx = -tz * taper;
      const nz = tx * taper;

      const base = i * 6;
      pos[base] = p.x - nx;
      pos[base + 1] = p.y;
      pos[base + 2] = p.z - nz;
      pos[base + 3] = p.x + nx;
      pos[base + 4] = p.y;
      pos[base + 5] = p.z + nz;
    }
    const attr = slot.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  private startLoop(): void {
    if (this.disposed || this.rafId !== null) return;
    if (typeof document !== 'undefined' && document.hidden) return;

    const tick = (nowMs: number): void => {
      if (this.disposed || (typeof document !== 'undefined' && document.hidden)) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);

      const rawDt = (nowMs - this.lastTimeMs) / 1000;
      this.lastTimeMs = nowMs;
      const dt = Math.min(0.033, Math.max(0.001, rawDt));
      this.elapsedSec += dt;

      const stepped = this.vfx.step(dt);
      if (stepped) {
        this.updateTileAnimations(dt);
        this.updateRibbons(dt);
        this.updatePortals(dt);
        this.updateMirrors(dt);
        this.updateLinkCords(dt);
        this.updateLineClearDances(dt);
        this.updateBackdropAndAmbient(dt);
        this.updateBreakthroughEmblem(dt);
        this.updateBossAndFinale(dt);
        this.emitFlyingSwordTrails();
      }

      this.updateHammerHighlight();
      this.updateHoverPreview();
      this.updateHintPulse();
      this.syncPooledVfxToScene();
      this.applyCameraShake(dt);

      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private updateTileAnimations(dt: number): void {
    const completedIds = this.completedTileIds;
    completedIds.length = 0;

    if (this.lightningMat) {
      this.lightningMat.emissiveIntensity = 0.65 + 0.35 * Math.sin(this.elapsedSec * 6.5);
    }
    if (this.countdownRingNormalMat) {
      this.countdownRingNormalMat.emissiveIntensity =
        0.66 + 0.24 * Math.sin(this.elapsedSec * 3.6);
    }
    if (this.countdownRingUrgentMat) {
      this.countdownRingUrgentMat.emissiveIntensity =
        0.95 + 0.9 * (0.5 + 0.5 * Math.sin(this.elapsedSec * 11.2));
    }
    if (this.armorFissureMaterial) {
      this.armorFissureMaterial.emissiveIntensity =
        1.1 + 0.45 * Math.sin(this.elapsedSec * 5.0);
    }
    if (this.talismanCrimsonMaterial) {
      const flicker =
        0.68 +
        0.26 * Math.sin(this.elapsedSec * 8.4) +
        0.12 * Math.sin(this.elapsedSec * 23.0);
      this.talismanCrimsonMaterial.emissiveIntensity = flicker;
    }

    for (const entry of this.tilesById.values()) {
      // 1. Key & Lightning emblem subtle bob
      if (entry.keyGroup && !entry.exiting) {
        entry.keyGroup.position.y =
          TILE_TOP_Y + 0.025 + Math.sin(this.elapsedSec * 2.8 + entry.id) * 0.02;
      }
      if (entry.lightningGroup && !entry.exiting) {
        entry.lightningGroup.position.y =
          TILE_TOP_Y + 0.024 + Math.cos(this.elapsedSec * 3.6 + entry.id) * 0.018;
      }

      // 1b. Tâm Ma Đếm Ngược ring & badge heartbeat pulse
      if (entry.countdownValue != null && !entry.exiting) {
        const urgent = entry.countdownValue <= 2;
        if (entry.countdownRing) {
          const ringScale = urgent
            ? 1 + 0.075 * Math.sin(this.elapsedSec * 11.2 + entry.id * 0.7)
            : 1 + 0.024 * Math.sin(this.elapsedSec * 3.6 + entry.id * 0.7);
          entry.countdownRing.scale.set(ringScale, 1, ringScale);
        }
        if (entry.countdownBadge) {
          const badgeScale = urgent
            ? 0.35 + 0.055 * Math.abs(Math.sin(this.elapsedSec * 9.8 + entry.id * 0.7))
            : 0.34;
          entry.countdownBadge.scale.set(badgeScale, badgeScale, 1);
        }
      }

      // 1c. Thiên Kiếp Lôi Phù hovering diamond talisman + subtle violet-gold spark flicker
      if (entry.bossLockGroup && !entry.exiting) {
        entry.bossLockGroup.position.y =
          0.44 + Math.sin(this.elapsedSec * 4.0 + entry.id * 1.1) * 0.03;
        entry.bossLockGroup.rotation.y =
          Math.sin(this.elapsedSec * 2.1 + entry.id) * 0.16;

        entry.bossLockSparkTimer -= dt;
        if (entry.bossLockSparkTimer <= 0) {
          entry.bossLockSparkTimer = 0.36;
          const sparkHex = (Math.floor(this.elapsedSec * 10) + entry.id) % 2 === 0 ? 0xc97bff : 0xffd970;
          this.vfx.spawnBurst3D(
            entry.baseX,
            entry.bossLockGroup.position.y + 0.04,
            entry.baseZ,
            1,
            sparkHex,
            1.2,
          );
        }
      }

      // 2. Spinner rotation
      if (entry.isSpinning) {
        entry.spinElapsed += dt;
        const p = Math.min(1, entry.spinElapsed / entry.spinDuration);
        // Back-out ease for crisp mechanical compass snap
        const c1 = 1.4;
        const c3 = c1 + 1;
        const eased = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
        entry.currentYaw =
          entry.spinStartYaw + (entry.spinTargetYaw - entry.spinStartYaw) * eased;

        if (entry.arrowMesh) entry.arrowMesh.rotation.y = entry.currentYaw;
        if (entry.spinnerMesh) entry.spinnerMesh.rotation.y = entry.currentYaw;

        if (p >= 1) {
          entry.isSpinning = false;
          entry.currentYaw = entry.spinTargetYaw;
          if (entry.arrowMesh) entry.arrowMesh.rotation.y = entry.currentYaw;
          if (entry.spinnerMesh) entry.spinnerMesh.rotation.y = entry.currentYaw;
        }
      }

      // 2b. Shuffle squash-and-stretch spring bounce
      if (entry.isPopping && !entry.exiting) {
        entry.popElapsed += dt;
        const p = Math.min(1, entry.popElapsed / entry.popDuration);
        if (p < 0.22) {
          const sp = p / 0.22;
          const s = Math.sin(sp * Math.PI * 0.5);
          entry.bodyGroup.scale.set(1 + 0.14 * s, 1 - 0.18 * s, 1 + 0.14 * s);
          entry.bodyGroup.position.y = -0.02 * s;
        } else {
          const bp = (p - 0.22) / 0.78;
          const hopY = Math.sin(bp * Math.PI) * 0.26 * (1 - bp * 0.35);
          const spring = Math.sin(bp * Math.PI * 2.5) * Math.exp(-bp * 3.6);
          const scaleY = 1 + 0.2 * spring;
          const scaleXZ = 1 - 0.1 * spring;
          entry.bodyGroup.scale.set(scaleXZ, scaleY, scaleXZ);
          entry.bodyGroup.position.y = hopY;
        }
        if (p >= 1) {
          entry.isPopping = false;
          entry.bodyGroup.scale.set(1, 1, 1);
          entry.bodyGroup.position.y = 0;
        }
      }

      // 2c. Immediate pointerdown tactile micro-dip feedback
      if (entry.isTapDipping) {
        if (entry.exiting || entry.isPopping) {
          entry.isTapDipping = false;
        } else {
          entry.tapDipElapsed += dt;
          const p = Math.min(1, entry.tapDipElapsed / entry.tapDipDuration);
          const dip = Math.sin(p * Math.PI);
          entry.bodyGroup.scale.set(1 + 0.035 * dip, 1 - 0.09 * dip, 1 + 0.035 * dip);
          if (!entry.isBouncing) {
            entry.bodyGroup.position.y = -0.016 * dip;
          }
          if (p >= 1) {
            entry.isTapDipping = false;
            entry.bodyGroup.scale.set(1, 1, 1);
            if (!entry.isBouncing) {
              entry.bodyGroup.position.y = 0;
            }
          }
        }
      }

      // 3. Blocked bounce
      if (entry.isBouncing) {
        entry.bounceElapsed += dt;
        const p = Math.min(1, entry.bounceElapsed / entry.bounceDuration);
        const impulse = Math.sin(p * Math.PI * 2) * Math.exp(-p * 5.2) * 0.22;
        entry.bodyGroup.position.set(
          entry.bounceDx * impulse,
          Math.abs(impulse) * 0.14,
          entry.bounceDz * impulse,
        );
        if (p >= 1) {
          entry.isBouncing = false;
          entry.bodyGroup.position.set(0, 0, 0);
        }
      }

      // 4. Frozen clink wobble
      if (entry.isClinking) {
        entry.clinkElapsed += dt;
        const p = Math.min(1, entry.clinkElapsed / entry.clinkDuration);
        const wobble = Math.sin(p * Math.PI * 6) * (1 - p) * 0.11;
        entry.bodyGroup.rotation.z = wobble;
        entry.bodyGroup.rotation.x = wobble * 0.6;
        if (p >= 1) {
          entry.isClinking = false;
          entry.bodyGroup.rotation.set(0, 0, 0);
        }
      }

      // 4b. Smooth desktop hover Y-lift (+0.13 with exponential damping)
      if (!entry.exiting) {
        const targetLift = entry.id === this.hoveredTileId ? 0.13 : 0;
        const liftDamp = 1 - Math.exp(-dt * 16);
        entry.hoverLiftY += (targetLift - entry.hoverLiftY) * liftDamp;
        if (Math.abs(entry.hoverLiftY) < 0.0005 && targetLift === 0) {
          entry.hoverLiftY = 0;
        }
        if (!entry.isPopping && !entry.isBouncing && !entry.isTapDipping) {
          entry.bodyGroup.position.y = entry.hoverLiftY;
        }
        const shadowBoost = 1 + entry.hoverLiftY * 0.55;
        entry.shadowMesh.scale.setScalar(shadowBoost);
      }

      // 5. Exit flight: 24ms snappy Anticipation squash -> Twin Portal warp, bent mirror polyline, or straight glide
      if (entry.exiting && entry.exitDir) {
        entry.exitElapsed += dt;
        const anticipationSec = 0.024;

        if (entry.exitElapsed < anticipationSec) {
          const ap = entry.exitElapsed / anticipationSec;
          const s = Math.sin(ap * Math.PI * 0.5);
          const stretchXZ = 1 + 0.12 * s;
          const squashY = 1 - 0.15 * s;
          entry.bodyGroup.scale.set(stretchXZ, squashY, stretchXZ);
          entry.bodyGroup.position.y = -0.024 * s;
        } else if (entry.hasPortalWarp) {
          const warpInSec = 0.10;
          const warpOutSec = 0.24;
          const afterAntic = entry.exitElapsed - anticipationSec;

          if (afterAntic < warpInSec) {
            const pIn = afterAntic / warpInSec;
            const easedIn = pIn * pIn * (3 - 2 * pIn);
            entry.group.position.set(
              entry.baseX + (entry.portalEntryX - entry.baseX) * easedIn,
              0.04 + Math.sin(pIn * Math.PI) * 0.18,
              entry.baseZ + (entry.portalEntryZ - entry.baseZ) * easedIn,
            );
            entry.bodyGroup.position.set(0, 0, 0);
            entry.bodyGroup.rotation.set(0, pIn * Math.PI * 0.65, 0);
            entry.bodyGroup.scale.setScalar(Math.max(0.18, 1 - pIn * 0.78));
            entry.shadowMesh.scale.setScalar(Math.max(0.1, 1 - pIn * 0.8));
            this.advanceExitRibbon(entry);
          } else {
            if (!entry.portalWarped) {
              entry.portalWarped = true;
              this.vfx.spawnShockwave3D(entry.portalEntryX, 0.12, entry.portalEntryZ, 1.0, entry.portalColorHex);
              this.vfx.spawnBurst3D(entry.portalEntryX, 0.2, entry.portalEntryZ, 12, entry.portalColorHex, 2.8);
              this.vfx.spawnShockwave3D(entry.portalExitX, 0.14, entry.portalExitZ, 1.2, 0xffffff);
              this.vfx.spawnBurst3D(entry.portalExitX, 0.24, entry.portalExitZ, 18, entry.portalColorHex, 3.3);
              if (entry.portalPairRef) {
                entry.portalPairRef.pulseTimer = 0.38;
              }
              this.resetRibbonToPoint(entry, entry.portalExitX, 0.14, entry.portalExitZ);
              this.spawnExitOrbsFrom(entry, entry.portalExitX, entry.portalExitZ);
              this.launchClashSwordFrom(entry, entry.portalExitX, 0.34, entry.portalExitZ);
            }

            const fp = Math.min(1, (afterAntic - warpInSec) / warpOutSec);
            const smoothT = fp * fp * (3 - 2 * fp);
            const zipT = 1 - Math.pow(1 - fp, 3);
            const easeOut = zipT * 0.6 + smoothT * 0.4;
            const dirVec = DIRECTION_VECTORS[entry.exitDir];
            const vx = dirVec[0];
            const vz = dirVec[1];
            const dist = easeOut * this.currentExitDist * 0.82;
            const liftY = 0.12 + Math.sin(Math.min(1, fp * 1.15) * Math.PI * 0.5) * 1.45 + fp * 0.85;

            entry.group.position.set(entry.portalExitX + vx * dist, liftY, entry.portalExitZ + vz * dist);
            entry.bodyGroup.position.set(0, 0, 0);
            const tiltAngle = -0.36 * Math.min(1, fp * 2.5);
            entry.bodyGroup.rotation.set(vz * -tiltAngle, 0, vx * tiltAngle);

            const emergeScale = fp < 0.22 ? 0.28 + (fp / 0.22) * 0.72 : fp > 0.72 ? Math.max(0.05, 1 - (fp - 0.72) / 0.28) : 1;
            entry.bodyGroup.scale.setScalar(emergeScale);
            entry.shadowMesh.visible = false;

            if (fp < 0.88) {
              this.emitExitTrailParticles(entry, fp, entry.portalColorHex);
            }
            this.advanceExitRibbon(entry);

            if (fp >= 1) {
              this.fadeExitRibbon(entry);
              completedIds.push(entry.id);
            }
          }
        } else if (entry.exitPathPoints.length >= 2 && entry.exitTotalLen > 0) {
          const flightSec = 0.26 + entry.exitBounceCount * 0.07;
          const fp = Math.min(1, (entry.exitElapsed - anticipationSec) / flightSec);
          const smoothT = fp * fp * (3 - 2 * fp);
          const zipT = 1 - Math.pow(1 - fp, 3);
          const eased = entry.exitBounceCount > 0 ? smoothT * 0.55 + zipT * 0.45 : zipT * 0.6 + smoothT * 0.4;
          const travelDist = eased * entry.exitTotalLen;

          const segCount = entry.exitPathPoints.length - 1;
          let segIdx = segCount - 1;
          for (let s = 0; s < segCount; s += 1) {
            if (travelDist <= entry.exitSegCumLen[s + 1]) {
              segIdx = s;
              break;
            }
          }

          // Trigger turquoise mirror-spark bursts whenever the tile crosses a mirror bounce waypoint
          for (let bIdx = 1; bIdx < entry.exitPathPoints.length; bIdx += 1) {
            const pt = entry.exitPathPoints[bIdx];
            if (pt.isBounce && travelDist >= entry.exitSegCumLen[bIdx] && !entry.exitTriggeredBounces.has(bIdx)) {
              entry.exitTriggeredBounces.add(bIdx);
              this.vfx.spawnBurst3D(pt.x, 0.28, pt.z, 18, 0x3ef0dc, 3.6);
              this.vfx.spawnBurst3D(pt.x, 0.3, pt.z, 8, 0xf2cf7e, 2.6);
              this.vfx.spawnShockwave3D(pt.x, 0.16, pt.z, 1.15, 0x52f5e6);
              const mirrorVis = this.findMirrorNearWorld(pt.x, pt.z);
              if (mirrorVis) {
                mirrorVis.flashTimer = 0.34;
              }
            }
          }

          const segStartDist = entry.exitSegCumLen[segIdx];
          const segLen = Math.max(0.001, entry.exitSegCumLen[segIdx + 1] - segStartDist);
          const localT = Math.max(0, Math.min(1, (travelDist - segStartDist) / segLen));
          const p0 = entry.exitPathPoints[segIdx];
          const p1 = entry.exitPathPoints[segIdx + 1];
          const curX = p0.x + (p1.x - p0.x) * localT;
          const curZ = p0.z + (p1.z - p0.z) * localT;

          // Stay crisp near the mirror plane during bends, then lift gracefully on the final exit segment
          const lastSegStart = entry.exitSegCumLen[segCount - 1];
          const finalLegP =
            entry.exitBounceCount > 0
              ? Math.max(0, Math.min(1, (travelDist - lastSegStart) / Math.max(0.001, entry.exitTotalLen - lastSegStart)))
              : fp;
          const liftY =
            entry.exitBounceCount > 0
              ? 0.08 + Math.sin(Math.min(1, finalLegP * 1.15) * Math.PI * 0.5) * 1.45 + finalLegP * 0.72
              : Math.sin(Math.min(1, fp * 1.15) * Math.PI * 0.5) * 1.55 + fp * 0.8;

          entry.group.position.set(curX, liftY, curZ);
          entry.bodyGroup.position.set(0, 0, 0);

          // Smoothly rotate arrow glyph to face each reflected segment
          const targetYaw = entry.exitSegYaws[segIdx] ?? entry.currentYaw;
          entry.currentYaw = lerpAngle(entry.currentYaw, targetYaw, Math.min(1, dt * 28));
          if (entry.arrowMesh) entry.arrowMesh.rotation.y = entry.currentYaw;
          if (entry.spinnerMesh) entry.spinnerMesh.rotation.y = entry.currentYaw;

          const dirLen = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
          const vx = (p1.x - p0.x) / dirLen;
          const vz = (p1.z - p0.z) / dirLen;
          const tiltAngle = -0.32 * Math.min(1, fp * 2.5);
          entry.bodyGroup.rotation.set(vz * -tiltAngle, 0, vx * tiltAngle);

          const scaleFade = fp > 0.76 ? Math.max(0.05, 1 - (fp - 0.76) / 0.24) : 1;
          entry.bodyGroup.scale.setScalar(scaleFade);
          const shadowScale = Math.max(0, 1 - fp * 3.2);
          entry.shadowMesh.scale.setScalar(shadowScale);
          entry.shadowMesh.visible = shadowScale > 0.02;

          this.spawnExitOrbsFrom(entry, entry.baseX, entry.baseZ);
          this.launchClashSwordFrom(entry, entry.baseX, 0.32, entry.baseZ);

          if (fp < 0.9) {
            this.emitExitTrailParticles(entry, fp, this.trailPrimaryHex);
          }

          this.advanceExitRibbon(entry);

          if (fp >= 1) {
            this.fadeExitRibbon(entry);
            completedIds.push(entry.id);
          }
        } else {
          const exitDuration = 0.26;
          const fp = Math.min(1, (entry.exitElapsed - anticipationSec) / exitDuration);
          const smoothT = fp * fp * (3 - 2 * fp);
          const zipT = 1 - Math.pow(1 - fp, 3);
          const easeZip = zipT * 0.6 + smoothT * 0.4;
          const dirVec = DIRECTION_VECTORS[entry.exitDir];
          const vx = dirVec[0];
          const vz = dirVec[1];
          const dist = easeZip * this.currentExitDist;
          const liftY = Math.sin(Math.min(1, fp * 1.15) * Math.PI * 0.5) * 1.55 + fp * 0.8;

          entry.group.position.set(entry.baseX + vx * dist, liftY, entry.baseZ + vz * dist);
          entry.bodyGroup.position.set(0, 0, 0);

          const tiltAngle = -0.36 * Math.min(1, fp * 2.5);
          entry.bodyGroup.rotation.set(vz * -tiltAngle, 0, vx * tiltAngle);

          const scaleFade = fp > 0.72 ? Math.max(0.05, 1 - (fp - 0.72) / 0.28) : 1;
          entry.bodyGroup.scale.setScalar(scaleFade);
          const shadowScale = Math.max(0, 1 - fp * 3.2);
          entry.shadowMesh.scale.setScalar(shadowScale);
          entry.shadowMesh.visible = shadowScale > 0.02;

          this.spawnExitOrbsFrom(entry, entry.baseX, entry.baseZ);
          this.launchClashSwordFrom(entry, entry.baseX, 0.32, entry.baseZ);

          if (fp < 0.88) {
            this.emitExitTrailParticles(entry, fp, this.trailPrimaryHex);
          }

          this.advanceExitRibbon(entry);

          if (fp >= 1) {
            this.fadeExitRibbon(entry);
            completedIds.push(entry.id);
          }
        }
      }
    }

    for (const id of completedIds) {
      const entry = this.tilesById.get(id);
      if (!entry) continue;
      this.removeLinkCordsForTile(id, false);
      this.boardGroup?.remove(entry.group);
      this.tilesById.delete(id);
      const cb = entry.onExitComplete;
      entry.onExitComplete = undefined;
      cb?.();
    }
  }

  private spawnExitOrbsFrom(entry: TileVisualEntry, ox: number, oz: number): void {
    if (entry.exitOrbsSpawned) return;
    entry.exitOrbsSpawned = true;
    const hudScale = Math.max(
      1,
      (Math.max(this.currentBoardRows, this.currentBoardCols) * CELL_SPACING) / 4.16,
    );
    this.vfx.spawnBurst3D(ox, 0.25, oz, 14, this.trailPrimaryHex, 3.0);
    this.vfx.spawnQiOrbs3D(
      ox,
      0.38,
      oz,
      -2.0 * hudScale,
      4.4 * hudScale,
      -3.0 * hudScale,
      3,
      this.trailSecondaryHex,
    );
  }

  private launchClashSwordFrom(
    entry: TileVisualEntry,
    sx: number,
    sy: number,
    sz: number,
  ): void {
    if (!entry.triggerSwordClash || entry.swordSpawned) return;
    entry.swordSpawned = true;
    const tileHex = this.activeTheme.tileColors[entry.color];
    const target = this.getBossTargetCoords(this.tmpBossTarget);
    const tx = target.x;
    const ty = target.y;
    const tz = target.z;
    this.vfx.spawnFlyingSword3D(sx, sy, sz, tx, ty, tz, {
      color: tileHex,
      trailColor: this.trailPrimaryHex,
      duration: 0.38,
      scale: 1.05,
      onImpact: () => this.handleSwordImpact(tx, ty, tz, tileHex),
    });
  }

  private advanceExitRibbon(entry: TileVisualEntry): void {
    if (entry.exitRibbonIdx < 0) return;
    const ribbon = this.ribbonSlots[entry.exitRibbonIdx];
    if (!ribbon || !ribbon.active) return;
    for (let s = ribbon.points.length - 1; s > 0; s -= 1) {
      ribbon.points[s].copy(ribbon.points[s - 1]);
    }
    ribbon.points[0].set(
      entry.group.position.x,
      entry.group.position.y + 0.12,
      entry.group.position.z,
    );
    this.rebuildRibbonGeometry(ribbon);
  }

  private resetRibbonToPoint(entry: TileVisualEntry, x: number, y: number, z: number): void {
    if (entry.exitRibbonIdx < 0) return;
    const ribbon = this.ribbonSlots[entry.exitRibbonIdx];
    if (!ribbon || !ribbon.active) return;
    for (let s = 0; s < ribbon.points.length; s += 1) {
      ribbon.points[s].set(x, y, z);
    }
    this.rebuildRibbonGeometry(ribbon);
  }

  private fadeExitRibbon(entry: TileVisualEntry): void {
    if (entry.exitRibbonIdx < 0) return;
    const ribbon = this.ribbonSlots[entry.exitRibbonIdx];
    if (ribbon) {
      ribbon.fading = true;
      ribbon.age = 0;
    }
  }

  private updatePortals(dt: number): void {
    for (const p of this.portalVisuals) {
      let speed = 1.6;
      if (p.pulseTimer > 0) {
        p.pulseTimer = Math.max(0, p.pulseTimer - dt);
        speed = 7.2;
      }
      p.outerA.rotation.y += dt * speed;
      p.innerA.rotation.y -= dt * speed * 1.65;
      p.outerB.rotation.y += dt * speed;
      p.innerB.rotation.y -= dt * speed * 1.65;

      const pulseScale = p.pulseTimer > 0 ? 1 + Math.sin((p.pulseTimer / 0.38) * Math.PI) * 0.25 : 1 + Math.sin(this.elapsedSec * 3.4) * 0.05;
      p.innerA.scale.setScalar(pulseScale);
      p.innerB.scale.setScalar(pulseScale);
    }
  }

  private emitExitTrailParticles(
    entry: TileVisualEntry,
    fp: number,
    primaryHex: number,
  ): void {
    const px = entry.group.position.x;
    const py = entry.group.position.y + 0.1;
    const pz = entry.group.position.z;

    this.vfx.spawnBurst3D(
      px,
      py,
      pz,
      2,
      fp % 0.1 > 0.05 ? primaryHex : this.trailSecondaryHex,
      1.15,
    );

    if (entry.exitFeverActive) {
      this.vfx.spawnFloatingPetals3D(px, py + 0.04, pz, 0.28, 2, 0xffdf7a);
    }
  }

  private updateMirrors(dt: number): void {
    for (const m of this.mirrorVisuals) {
      if (m.flashTimer > 0) {
        m.flashTimer = Math.max(0, m.flashTimer - dt);
      }
      const shimmer = 0.36 + 0.22 * Math.sin(this.elapsedSec * 3.4 + m.phase);
      const flashBoost = m.flashTimer > 0 ? (m.flashTimer / 0.34) * 1.15 : 0;
      m.glassMaterial.emissiveIntensity = shimmer + flashBoost;
    }
  }

  private updateLinkCords(_dt: number): void {
    if (this.linkCords.size === 0) return;
    if (this.linkCordMaterial) {
      this.linkCordMaterial.emissiveIntensity =
        0.62 + 0.34 * Math.sin(this.elapsedSec * 4.2);
    }
    for (const cord of this.linkCords.values()) {
      const pulse = 1 + 0.14 * Math.sin(this.elapsedSec * 4.2 + cord.phase);
      cord.knotA.scale.setScalar(pulse);
      cord.knotB.scale.setScalar(pulse);
      cord.apexCharm.scale.setScalar(0.95 + 0.18 * Math.sin(this.elapsedSec * 5.0 + cord.phase));
      cord.apexCharm.rotation.y = this.elapsedSec * 2.4 + cord.phase;
    }
  }

  private updateHammerHighlight(): void {
    if (!this.hammerModeActive) return;
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsedSec * 5.6);
    const emissiveIntensity = 0.08 + pulse * 0.2;

    if (this.tileMaterials) {
      for (const c of TILE_COLORS) {
        this.tileMaterials[c].emissive.setHex(0xd4a14e);
        this.tileMaterials[c].emissiveIntensity = emissiveIntensity;
      }
    }
    if (this.basaltMaterial) {
      this.basaltMaterial.emissive.setHex(0xd4a14e);
      this.basaltMaterial.emissiveIntensity = emissiveIntensity * 1.15;
    }
    if (this.goldMaterial) {
      this.goldMaterial.emissiveIntensity = 0.16 + pulse * 0.26;
    }
    for (const entry of this.tilesById.values()) {
      if (!entry.exiting && !entry.isBouncing && !entry.isPopping && !entry.isTapDipping) {
        entry.bodyGroup.position.y = 0.014 + pulse * 0.02 + entry.hoverLiftY;
      }
    }
  }

  private updateRibbons(dt: number): void {
    for (const slot of this.ribbonSlots) {
      if (!slot.active || !slot.fading) continue;
      slot.age += dt;
      if (slot.age >= slot.life) {
        slot.active = false;
        slot.fading = false;
        slot.mesh.visible = false;
        continue;
      }
      slot.material.opacity = slot.baseOpacity * (1 - slot.age / slot.life);
    }
  }

  private updateBackdropAndAmbient(dt: number): void {
    if (this.skyDome) {
      this.skyDome.uniforms.uTime.value = this.elapsedSec;
      this.skyDome.mesh.position.copy(this.cameraCurrentPos);
    }

    for (const c of this.clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > c.wrapSpan) {
        c.group.position.x = -c.wrapSpan;
      }
      c.group.position.y = c.baseY + Math.sin(this.elapsedSec * 0.45 + c.phase) * 0.18;
    }

    if (this.feverModeActive) {
      this.feverPetalTimer += dt;
      if (this.feverPetalTimer >= 0.14) {
        this.feverPetalTimer = 0;
        const radius = Math.max(2.0, this.getAltarRadius() * 0.85);
        this.vfx.spawnFloatingPetals3D(0, 0.25, 0, radius, 2, 0xffdf7a);
      }
    }

    if (this.dustInstanced) {
      const feverBoost = this.feverModeActive ? 0.9 : 0;
      const speedMult =
        1 + Math.min(2.2, this.comboLevel * 0.25) + (this.isBreakthroughTrial ? 0.6 : 0) + feverBoost;
      const mat = this.dustInstanced.material as THREE.MeshBasicMaterial;
      mat.opacity =
        0.34 +
        Math.min(0.45, this.comboLevel * 0.05) +
        (this.isBreakthroughTrial ? 0.15 : 0) +
        (this.feverModeActive ? 0.18 : 0);

      for (let i = 0; i < this.dustMotes.length; i += 1) {
        const m = this.dustMotes[i];
        m.y += m.speed * speedMult * dt;
        if (m.y > 4.2) m.y = 0.2;
        const swayX = m.x + Math.sin(this.elapsedSec * 0.8 + m.phase) * 0.25;
        const swayZ = m.z + Math.cos(this.elapsedSec * 0.7 + m.phase) * 0.25;
        this.tmpPos.set(swayX, m.y, swayZ);
        this.tmpEuler.set(0, this.elapsedSec + m.phase, 0);
        this.tmpQuat.setFromEuler(this.tmpEuler);
        const pulse = m.scale * (0.8 + 0.3 * Math.sin(this.elapsedSec * 2.2 + m.phase));
        this.tmpScale.setScalar(pulse);
        this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.dustInstanced.setMatrixAt(i, this.tmpMat4);
      }
      this.dustInstanced.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < this.biomeAnimators.length; i += 1) {
      this.biomeAnimators[i](dt, this.elapsedSec);
    }
  }

  private updateBossAndFinale(dt: number): void {
    if (this.bossFinaleActive) {
      this.bossFinaleElapsed += dt;
      if (!this.bossFinaleShattered && this.bossFinaleElapsed >= 0.96) {
        this.triggerBossShatterBurst();
      }
      if (this.bossFinaleElapsed >= 1.8) {
        this.finishBossFinale();
      }
    }

    if (!this.spiritGuardian) return;

    this.bossHpRatio += (this.bossTargetHpRatio - this.bossHpRatio) * Math.min(1, dt * 8);

    if (!this.isBossStage && this.bossEphemeralTimer > 0) {
      this.bossEphemeralTimer = Math.max(0, this.bossEphemeralTimer - dt);
    }

    // Keep static background 3D Spirit Guardian hidden during normal Boss patrol (AppShell renders the roaming Boss actor);
    // only reveal during the active Boss Defeat Sword-Array Finale so finale shatter & counter-strike origins stay intact.
    const wantVisible = !this.bossShattered && this.bossFinaleActive;
    const fadeSpeed = wantVisible ? 5.2 : 2.6;
    const targetOpacity = wantVisible ? 1 : 0;
    if (this.bossOpacity < targetOpacity) {
      this.bossOpacity = Math.min(targetOpacity, this.bossOpacity + dt * fadeSpeed);
    } else if (this.bossOpacity > targetOpacity) {
      this.bossOpacity = Math.max(targetOpacity, this.bossOpacity - dt * fadeSpeed);
    }

    if (this.bossOpacity <= 0.01) {
      this.spiritGuardian.root.visible = false;
      return;
    }

    this.spiritGuardian.root.visible = true;

    if (this.bossHitFlashTimer > 0) {
      this.bossHitFlashTimer = Math.max(0, this.bossHitFlashTimer - dt);
    }
    this.bossRecoilOffset.multiplyScalar(Math.exp(-12 * dt));

    const bossTarget = this.getBossTargetCoords(this.tmpBossTarget);
    const bobY = Math.sin(this.elapsedSec * 2.2) * 0.14;
    this.spiritGuardian.root.position.set(
      bossTarget.x + this.bossRecoilOffset.x,
      bossTarget.y + bobY + this.bossRecoilOffset.y,
      bossTarget.z + this.bossRecoilOffset.z,
    );

    const altarScale = 0.88 + Math.max(0, this.getAltarRadius() - BASE_ALTAR_RADIUS) * 0.08;
    const hpScale = 0.88 + 0.15 * this.bossHpRatio;
    const flashPop = 1 + (this.bossHitFlashTimer / 0.18) * 0.08;
    this.spiritGuardian.root.scale.setScalar(altarScale * hpScale * flashPop);

    const tension = 1 + (1 - this.bossHpRatio) * 1.15;
    this.spiritGuardian.orbitRing.rotation.z += dt * 1.15 * tension;
    this.spiritGuardian.orbitRing.rotation.y = Math.sin(this.elapsedSec * 1.4) * 0.25;
    this.spiritGuardian.tailGroup.rotation.x = Math.sin(this.elapsedSec * 3.1) * 0.14;
    this.spiritGuardian.bodyPivot.rotation.z =
      -this.bossRecoilOffset.z * 0.22 + Math.sin(this.elapsedSec * 1.5) * 0.04;

    const flashMix = this.bossHitFlashTimer > 0 ? this.bossHitFlashTimer / 0.18 : 0;
    this.tmpColor2.setHex(0xfff0b8);
    for (const entry of this.spiritGuardian.materials) {
      entry.material.opacity = entry.baseOpacity * this.bossOpacity;
      entry.material.emissive.copy(entry.baseEmissive).lerp(this.tmpColor2, flashMix);
      entry.material.emissiveIntensity = entry.baseEmissiveIntensity + flashMix * 2.2;
    }
  }

  private emitFlyingSwordTrails(): void {
    const swords = this.vfx.getSwords();
    for (let i = 0; i < swords.length; i += 1) {
      const s = swords[i];
      if (!s.active || s.delay > 0) continue;
      this.vfx.spawnBurst3D(
        s.x - s.fx * 0.28,
        s.y - s.fy * 0.28,
        s.z - s.fz * 0.28,
        1,
        i % 2 === 0 ? s.trailColor : 0x7ef0c4,
        1.1,
      );
    }
  }

  private updateHintPulse(): void {
    if (!this.hintGroup || !this.hintGroup.visible) return;
    const s = 1 + Math.sin(this.elapsedSec * 5.2) * 0.08;
    this.hintGroup.scale.setScalar(s);
    this.hintGroup.rotation.y = this.elapsedSec * 0.9;
  }

  private updateBreakthroughEmblem(dt: number): void {
    if (!this.breakthroughEmblemMesh || !this.breakthroughEmblemMesh.visible) return;

    this.breakthroughEmblemTimer -= dt;
    if (this.breakthroughEmblemTimer <= 0) {
      this.breakthroughEmblemMesh.visible = false;
      return;
    }

    const total = 2.4;
    const elapsed = total - this.breakthroughEmblemTimer;
    const appear = Math.min(1, elapsed / 0.35);
    const fade = this.breakthroughEmblemTimer < 0.45 ? this.breakthroughEmblemTimer / 0.45 : 1;
    const s = 1.25 * appear * fade;

    this.breakthroughEmblemMesh.scale.setScalar(Math.max(0.01, s));
    this.breakthroughEmblemMesh.rotation.y = elapsed * 2.4;
    this.breakthroughEmblemMesh.position.y = 1.85 + Math.sin(elapsed * 3.1) * 0.14;
  }

  private syncPooledVfxToScene(): void {
    // 1 & 2. Sparks & 3D gravity shards
    const particles = this.vfx.getParticles();
    let sparkIdx = 0;
    let shardIdx = 0;

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (!p.active) continue;

      this.tmpPos.set(p.x, p.y, p.z);
      this.tmpEuler.set(p.rx, p.ry, p.rz);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      const scaleVal = p.size * (0.4 + 0.6 * p.alpha);
      this.tmpScale.setScalar(scaleVal);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.tmpColor.setHex(p.color);

      if (p.kind === 'spark' && this.sparkInstanced) {
        this.sparkInstanced.setMatrixAt(sparkIdx, this.tmpMat4);
        this.sparkInstanced.setColorAt(sparkIdx, this.tmpColor);
        sparkIdx += 1;
      } else if (p.kind === 'shard' && this.shardInstanced) {
        this.shardInstanced.setMatrixAt(shardIdx, this.tmpMat4);
        this.shardInstanced.setColorAt(shardIdx, this.tmpColor);
        shardIdx += 1;
      }
    }

    if (this.sparkInstanced) {
      this.sparkInstanced.count = sparkIdx;
      if (sparkIdx > 0) {
        this.sparkInstanced.instanceMatrix.needsUpdate = true;
        if (this.sparkInstanced.instanceColor) this.sparkInstanced.instanceColor.needsUpdate = true;
      }
    }

    if (this.shardInstanced) {
      this.shardInstanced.count = shardIdx;
      if (shardIdx > 0) {
        this.shardInstanced.instanceMatrix.needsUpdate = true;
        if (this.shardInstanced.instanceColor) this.shardInstanced.instanceColor.needsUpdate = true;
      }
    }

    // 3. Shockwaves
    if (this.shockwaveInstanced) {
      const waves = this.vfx.getShockwaves();
      let waveIdx = 0;
      for (let i = 0; i < waves.length; i += 1) {
        const w = waves[i];
        if (!w.active) continue;
        this.tmpPos.set(w.x, w.y, w.z);
        this.tmpQuat.identity();
        this.tmpScale.set(w.radius, 1, w.radius);
        this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.tmpColor.setHex(w.color).multiplyScalar(w.alpha);
        this.shockwaveInstanced.setMatrixAt(waveIdx, this.tmpMat4);
        this.shockwaveInstanced.setColorAt(waveIdx, this.tmpColor);
        waveIdx += 1;
      }
      this.shockwaveInstanced.count = waveIdx;
      if (waveIdx > 0) {
        this.shockwaveInstanced.instanceMatrix.needsUpdate = true;
        if (this.shockwaveInstanced.instanceColor) {
          this.shockwaveInstanced.instanceColor.needsUpdate = true;
        }
      }
    }

    // 4. Bezier Qi Orbs
    if (this.qiOrbInstanced) {
      const orbs = this.vfx.getQiOrbs();
      let orbIdx = 0;
      for (let i = 0; i < orbs.length; i += 1) {
        const o = orbs[i];
        if (!o.active) continue;
        this.tmpPos.set(o.x, o.y, o.z);
        this.tmpQuat.identity();
        const pulse = o.size * (0.9 + 0.25 * Math.sin(this.elapsedSec * 14 + i));
        this.tmpScale.setScalar(pulse);
        this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.tmpColor.setHex(o.color);
        this.qiOrbInstanced.setMatrixAt(orbIdx, this.tmpMat4);
        this.qiOrbInstanced.setColorAt(orbIdx, this.tmpColor);
        orbIdx += 1;
      }
      this.qiOrbInstanced.count = orbIdx;
      if (orbIdx > 0) {
        this.qiOrbInstanced.instanceMatrix.needsUpdate = true;
        if (this.qiOrbInstanced.instanceColor) {
          this.qiOrbInstanced.instanceColor.needsUpdate = true;
        }
      }
    }

    // 5. Breakthrough Light & Lightning Pillars
    const pillars = this.vfx.getPillars();
    for (let i = 0; i < this.pillarVisuals.length; i += 1) {
      const vis = this.pillarVisuals[i];
      const data = pillars[i];
      if (!data || !data.active) {
        vis.group.visible = false;
        continue;
      }

      vis.group.visible = true;
      vis.group.position.set(data.x, data.y, data.z);
      const height = data.topY - data.y;
      const rad = data.radius * (0.8 + 0.35 * (1 - data.alpha));
      vis.beamMesh.scale.set(rad, height, rad);
      vis.coreMesh.scale.set(rad * 0.7, height, rad * 0.7);
      (vis.beamMesh.material as THREE.MeshBasicMaterial).color.setHex(data.color);
      (vis.beamMesh.material as THREE.MeshBasicMaterial).opacity = 0.42 * data.alpha;
      (vis.coreMesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * data.alpha;

      const pts = vis.boltPositions;
      for (let s = 0; s < 12; s += 1) {
        const frac = s / 11;
        const jx =
          s === 0 || s === 11
            ? 0
            : Math.sin(this.elapsedSec * 42 + data.seed + s * 2.1) * 0.32;
        const jz =
          s === 0 || s === 11
            ? 0
            : Math.cos(this.elapsedSec * 37 + data.seed + s * 1.7) * 0.32;
        pts[s * 3] = jx;
        pts[s * 3 + 1] = frac * height;
        pts[s * 3 + 2] = jz;
      }
      (vis.boltLine.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (vis.boltLine.material as THREE.LineBasicMaterial).opacity = 0.95 * data.alpha;
    }

    // 6. Pooled 3D Flying Swords
    const swords = this.vfx.getSwords();
    for (let i = 0; i < this.swordVisuals.length; i += 1) {
      const vis = this.swordVisuals[i];
      const data = swords[i];
      if (!data || !data.active || data.delay > 0) {
        vis.visible = false;
        continue;
      }

      vis.visible = true;
      vis.position.set(data.x, data.y, data.z);
      this.tmpVec3.set(data.fx, data.fy, data.fz).normalize();
      this.tmpQuat.setFromUnitVectors(this.upAxis, this.tmpVec3);
      this.tmpRollQuat.setFromAxisAngle(this.upAxis, data.roll + this.elapsedSec * 5.2);
      vis.quaternion.copy(this.tmpQuat).multiply(this.tmpRollQuat);
      vis.scale.setScalar(data.scale);
    }

    // 7. Pooled 3D Midpoint-Displacement Lightning Arcs
    const arcs = this.vfx.getLightningArcs();
    for (let i = 0; i < this.lightningVisuals.length; i += 1) {
      const vis = this.lightningVisuals[i];
      const data = arcs[i];
      if (!data || !data.active) {
        vis.line.visible = false;
        continue;
      }

      vis.line.visible = true;
      const pts = vis.positions;
      const count = Math.min(LIGHTNING_POINT_COUNT, data.points.length);
      for (let p = 0; p < count; p += 1) {
        pts[p * 3] = data.points[p].x;
        pts[p * 3 + 1] = data.points[p].y;
        pts[p * 3 + 2] = data.points[p].z;
      }
      (vis.line.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      const mat = vis.line.material as THREE.LineBasicMaterial;
      mat.color.setHex(data.color);
      mat.opacity = 0.95 * data.alpha;
    }
  }

  private applyCameraShake(dt: number): void {
    if (!this.camera) return;
    const shake = this.vfx.shakeIntensity;
    const targetOx = shake > 0 ? Math.sin(this.elapsedSec * 44) * shake * 0.2 : 0;
    const targetOy = shake > 0 ? Math.cos(this.elapsedSec * 51) * shake * 0.15 : 0;
    const targetOz = targetOx * 0.45;

    // Gentle exponential damping for velvety camera shake & framing transitions
    const shakeDamp = 1 - Math.exp(-22 * dt);
    this.cameraShakeOffset.x += (targetOx - this.cameraShakeOffset.x) * shakeDamp;
    this.cameraShakeOffset.y += (targetOy - this.cameraShakeOffset.y) * shakeDamp;
    this.cameraShakeOffset.z += (targetOz - this.cameraShakeOffset.z) * shakeDamp;

    if (
      Math.abs(this.cameraShakeOffset.x) < 0.0005 &&
      Math.abs(this.cameraShakeOffset.y) < 0.0005 &&
      Math.abs(this.cameraShakeOffset.z) < 0.0005
    ) {
      this.cameraShakeOffset.set(0, 0, 0);
    }

    const baseDamp = 1 - Math.exp(-14 * dt);
    this.cameraCurrentPos.lerp(this.cameraBasePos, baseDamp);
    this.cameraCurrentTarget.lerp(this.cameraTarget, baseDamp);

    this.camera.position.set(
      this.cameraCurrentPos.x + this.cameraShakeOffset.x,
      this.cameraCurrentPos.y + this.cameraShakeOffset.y,
      this.cameraCurrentPos.z + this.cameraShakeOffset.z,
    );
    this.camera.lookAt(
      this.cameraCurrentTarget.x + this.cameraShakeOffset.x * 0.25,
      this.cameraCurrentTarget.y + this.cameraShakeOffset.y * 0.25,
      this.cameraCurrentTarget.z,
    );
  }

  private disposeAssets(assets: LoadedAssets3D): void {
    assets.tileBase.dispose();
    assets.arrowGlyph.dispose();
    assets.iceShell.dispose();
    assets.spinnerRing.dispose();
    assets.keyGlyph.dispose();
    assets.sealBlock.dispose();
    assets.realmEmblem.dispose();
  }

  /** Cleanly dispose WebGLRenderer, geometries, materials, textures, and event listeners. */
  destroy(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.onWindowResizeBound);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
    }
    this.completedTileIds.length = 0;
    this.raycastCandidates.length = 0;

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
      this.renderer.domElement.removeEventListener('pointermove', this.onPointerMoveBound);
      this.renderer.domElement.removeEventListener('pointerleave', this.onPointerLeaveBound);
      if (this.renderer.domElement.style) {
        this.renderer.domElement.style.cursor = 'default';
      }
      this.renderer.domElement.remove();
    }

    this.currentBoardState = null;
    this.hoveredTileId = null;

    if (this.hoverPreview) {
      this.hoverPreview.barGeo.dispose();
      this.hoverPreview.coreGeo.dispose();
      this.hoverPreview.chevronGeo.dispose();
      this.hoverPreview.lockRingGeo.dispose();
      this.hoverPreview.outerClearMat.dispose();
      this.hoverPreview.coreClearMat.dispose();
      this.hoverPreview.outerBlockedMat.dispose();
      this.hoverPreview.coreBlockedMat.dispose();
      this.hoverPreview.chevronClearMat.dispose();
      this.hoverPreview.chevronBlockedMat.dispose();
      this.hoverPreview.lockRingMat.dispose();
      this.hoverPreview = null;
    }

    this.skyDome?.dispose();
    this.skyDome = null;

    this.proceduralTextures?.dispose();
    this.proceduralTextures = null;

    this.tapHandlers.clear();
    this.tilesById.clear();
    this.tileCoordsById.clear();
    this.vfx.reset();
    this.clouds.length = 0;
    this.dustMotes.length = 0;
    this.pillarVisuals.length = 0;
    this.ribbonSlots.length = 0;
    this.swordVisuals.length = 0;
    this.lightningVisuals.length = 0;
    this.portalVisuals.length = 0;
    this.clearMirrors();
    this.clearLinkCords();
    this.clearLineClearDances();
    this.biomeAnimators.length = 0;
    this.bossFinaleActive = false;
    this.bossFinaleOnComplete = undefined;
    this.feverModeActive = false;
    this.feverPetalTimer = 0;
    this.hammerModeActive = false;
    this.cameraInitialized = false;
    this.cameraShakeOffset.set(0, 0, 0);
    this.spiritGuardian = null;
    this.skyCanvas = null;
    this.skyCtx = null;
    this.breakthroughEmblemMesh = null;
    this.hintGroup = null;
    this.hemiLight = null;
    this.sunLight = null;
    this.rimLight = null;
    this.comboRimLight = null;
    this.sanctuaryGroup = null;
    this.altarGroup = null;
    this.boardGroup = null;
    this.portalsGroup = null;
    this.mirrorsGroup = null;
    this.linksGroup = null;
    this.backdropGroup = null;
    this.biomeGroup = null;

    if (this.scene) {
      disposeObjectSubtree(this.scene);
      this.scene.clear();
      this.scene = null;
    }

    if (this.assets) {
      this.disposeAssets(this.assets);
      this.assets = null;
    }

    this.shadowPlaneGeo?.dispose();
    this.sealBandGeo?.dispose();
    this.keyCollarGeo?.dispose();
    this.icicleSpikeGeo?.dispose();
    this.mirrorPlinthGeo?.dispose();
    this.mirrorFrameTopGeo?.dispose();
    this.mirrorFrameSideGeo?.dispose();
    this.mirrorGlassGeo?.dispose();
    this.lightningCrestGeo?.dispose();
    this.portalDiscGeo?.dispose();
    this.portalBezelGeo?.dispose();
    this.portalOuterRingGeo?.dispose();
    this.portalInnerVortexGeo?.dispose();
    this.linkKnotGeo?.dispose();
    this.linkCharmGeo?.dispose();
    this.countdownRingGeo?.dispose();
    this.armorStrapGeo?.dispose();
    this.armorClampGeo?.dispose();
    this.armorRivetGeo?.dispose();
    this.armorFissureGeo?.dispose();
    this.talismanPlaqueGeo?.dispose();
    this.talismanRimGeo?.dispose();
    this.talismanSigilGeo?.dispose();
    this.talismanHaloGeo?.dispose();

    this.skyTexture?.dispose();
    this.porcelainVeinTex?.dispose();
    this.brushedGoldTex?.dispose();
    this.contactShadowTex?.dispose();
    this.frostBadge1Tex?.dispose();
    this.frostBadge2Tex?.dispose();
    for (const tex of this.countdownBadgeTextures.values()) {
      tex.dispose();
    }
    this.countdownBadgeTextures.clear();

    this.frostBadge1Material?.dispose();
    this.frostBadge2Material?.dispose();
    for (const mat of this.countdownBadgeMaterials.values()) {
      mat.dispose();
    }
    this.countdownBadgeMaterials.clear();
    this.contactShadowMaterial?.dispose();
    this.goldMaterial?.dispose();
    this.bronzeMaterial?.dispose();
    this.iceMaterialLayer1?.dispose();
    this.iceMaterialLayer2?.dispose();
    this.basaltMaterial?.dispose();
    this.emblemJadeMaterial?.dispose();
    this.altarStoneMaterial?.dispose();
    this.altarTrimGoldMaterial?.dispose();
    this.altarCeladonMaterial?.dispose();
    this.gridBasinMaterial?.dispose();
    this.gridInlayGoldMaterial?.dispose();
    this.socketPadMaterial?.dispose();
    this.mirrorBaseMaterial?.dispose();
    this.mountainMaterial?.dispose();
    this.cloudMaterial?.dispose();
    this.lightningMat?.dispose();
    this.swordBladeMat?.dispose();
    this.swordAuraMat?.dispose();
    this.linkCordMaterial?.dispose();
    this.countdownRingNormalMat?.dispose();
    this.countdownRingUrgentMat?.dispose();
    this.armorIronMaterial?.dispose();
    this.armorBronzeMaterial?.dispose();
    this.armorFissureMaterial?.dispose();
    this.talismanCrimsonMaterial?.dispose();
    this.talismanGoldMaterial?.dispose();
    this.talismanHaloMaterial?.dispose();

    this.linkKnotGeo = null;
    this.linkCharmGeo = null;
    this.countdownRingGeo = null;
    this.armorStrapGeo = null;
    this.armorClampGeo = null;
    this.armorRivetGeo = null;
    this.armorFissureGeo = null;
    this.talismanPlaqueGeo = null;
    this.talismanRimGeo = null;
    this.talismanSigilGeo = null;
    this.talismanHaloGeo = null;
    this.linkCordMaterial = null;
    this.countdownRingNormalMat = null;
    this.countdownRingUrgentMat = null;
    this.armorIronMaterial = null;
    this.armorBronzeMaterial = null;
    this.armorFissureMaterial = null;
    this.talismanCrimsonMaterial = null;
    this.talismanGoldMaterial = null;
    this.talismanHaloMaterial = null;

    for (const c of TILE_COLORS) {
      this.tileMaterials?.[c].dispose();
      this.hoverTileMaterials?.[c].dispose();
      this.sealBandMaterials?.[c].dispose();
      this.keyAccentMaterials?.[c].dispose();
      this.portalDiscMaterials?.[c].dispose();
      this.portalVortexMaterials?.[c].dispose();
    }
    this.hoverTileMaterials = null;

    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;

    this.renderer?.dispose();
    this.renderer = null;
    this.host = null;
    this.camera = null;
  }
}
