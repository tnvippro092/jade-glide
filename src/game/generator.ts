import {
  type BoardState,
  DIRECTIONS,
  type Direction,
  type LevelDefinition,
  type MirrorCell,
  type PortalPair,
  type TileColor,
  type TileState,
  cloneBoard,
  rotateDirectionCW,
} from './types';
import { applyTileTap, getValidMoveIds, reflectDirection } from './boardRules';
import { solveBoard } from './solver';
import { ONBOARDING_LEVELS } from './onboardingLevels';

const TILE_COLORS: readonly TileColor[] = ['jade', 'azure', 'gold', 'violet'] as const;

const DIRECTION_DELTAS: Record<Direction, readonly [number, number]> = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
};

const DIRECTION_INDEX: Record<Direction, number> = {
  up: 0,
  right: 1,
  down: 2,
  left: 3,
};

export type DifficultyTier = 'normal' | 'hard' | 'super_hard';

interface LevelSpec {
  rows: number;
  cols: number;
  arrowCount: number;
  frozenCount: number;
  maxFrostLayer: 1 | 2;
  guaranteeFrost2?: boolean;
  spinnerCount: number;
  keyPairCount: number;
  lightningCount: number;
  portalCount: number;
  mirrorCount: number;
  linkedPairCount: number;
  countdownCount: number;
  armorCount: number;
}

interface PlacedArrow {
  step: number;
  row: number;
  col: number;
  exitDir: Direction;
  keyColor: TileColor | null;
}

interface PlacedSeal {
  row: number;
  col: number;
  sealColor: TileColor;
}

/** Deterministic Mulberry32 PRNG returning values in [0, 1). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seedForLevel(levelId: number): number {
  return hashString(`linh-tien:level:${levelId}`);
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function shuffleInPlace<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function rotateCWCount(dir: Direction, count: number): Direction {
  let current = dir;
  const steps = ((count % 4) + 4) % 4;
  for (let i = 0; i < steps; i++) {
    current = rotateDirectionCW(current);
  }
  return current;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Classify a level ID into its progression wave difficulty tier:
 * - 'super_hard': Boss / Pinnacle stages (L10, L20, L30, ...)
 * - 'hard': Wave challenge spikes every 4th/5th stage from L9+ (L9, L14, L15, L19, L24, L25, ...)
 * - 'normal': Standard progression and breather stages
 */
export function getLevelDifficultyTier(levelId: number): DifficultyTier {
  const normalizedId = Math.max(1, Math.floor(levelId));
  if (normalizedId >= 10 && normalizedId % 10 === 0) {
    return 'super_hard';
  }
  if (normalizedId >= 9 && (normalizedId % 5 === 4 || normalizedId % 10 === 5)) {
    return 'hard';
  }
  return 'normal';
}

function getSpecForLevel(levelId: number, rng: () => number): LevelSpec {
  const tier = getLevelDifficultyTier(levelId);
  const mod5 = levelId % 5;
  const sawtoothArrowDelta =
    tier === 'super_hard' ? 2 : tier === 'hard' ? 1 : mod5 === 1 ? -1 : 0;
  const sawtoothHazardDelta =
    tier === 'super_hard' || tier === 'hard' ? 1 : mod5 === 1 ? -1 : 0;

  // L6-L10: 4x4 -> 5x5 denser pure spatial interlocking (11-18 arrows)
  if (levelId <= 10) {
    const size = levelId <= 7 ? 4 : 5;
    const baseArrows = size === 4 ? randInt(rng, 12, 13) : randInt(rng, 15, 16);
    const arrowCount =
      size === 4
        ? clampInt(baseArrows + sawtoothArrowDelta, 11, 14)
        : clampInt(baseArrows + sawtoothArrowDelta, 14, 18);
    return {
      rows: size,
      cols: size,
      arrowCount,
      frozenCount: 0,
      maxFrostLayer: 1,
      spinnerCount: 0,
      keyPairCount: 0,
      lightningCount: 0,
      portalCount: 0,
      mirrorCount: 0,
      linkedPairCount: 0,
      countdownCount: 0,
      armorCount: 0,
    };
  }

  // L11-L17: 5x5 -> 6x6 with Frost (2-6 frozen tiles, Frost-2 from L15+) + higher density (16-26 arrows)
  if (levelId <= 17) {
    const size = levelId <= 14 ? 5 : 6;
    const baseArrows = size === 5 ? randInt(rng, 17, 19) : randInt(rng, 22, 24);
    const arrowCount =
      size === 5
        ? clampInt(baseArrows + sawtoothArrowDelta, 16, 20)
        : clampInt(baseArrows + sawtoothArrowDelta, 21, 26);
    return {
      rows: size,
      cols: size,
      arrowCount,
      frozenCount: clampInt(randInt(rng, 3, 5) + sawtoothHazardDelta, 2, 6),
      maxFrostLayer: levelId >= 15 ? 2 : 1,
      guaranteeFrost2: levelId >= 15,
      spinnerCount: 0,
      keyPairCount: 0,
      lightningCount: 0,
      portalCount: 0,
      mirrorCount: 0,
      linkedPairCount: 0,
      countdownCount: 0,
      armorCount: 0,
    };
  }

  // L18-L25: 6x6 with Frost 2 + Song Liên Tiễn (linkedId) + dense interlocking (20-28 arrows)
  if (levelId <= 25) {
    const baseArrows = levelId >= 22 ? randInt(rng, 23, 26) : randInt(rng, 21, 24);
    const arrowCount = clampInt(baseArrows + sawtoothArrowDelta, 20, 28);
    return {
      rows: 6,
      cols: 6,
      arrowCount,
      frozenCount: clampInt(randInt(rng, 3, 5) + sawtoothHazardDelta, 2, 6),
      maxFrostLayer: 2,
      guaranteeFrost2: true,
      spinnerCount: 0,
      keyPairCount: 0,
      lightningCount: 0,
      portalCount: 0,
      mirrorCount: 0,
      linkedPairCount: 1,
      countdownCount: 0,
      armorCount: 0,
    };
  }

  // L26-L34: 6x6 with Spinners (2-5), Frost 2, Linked Twins, and Tâm Ma Đếm Ngược (L30+) (20-27 arrows)
  if (levelId <= 34) {
    const baseArrows = levelId >= 30 ? randInt(rng, 23, 25) : randInt(rng, 22, 24);
    const arrowCount = clampInt(baseArrows + sawtoothArrowDelta, 20, 27);
    const maxSpinners = Math.min(5, 3 + Math.floor((levelId - 26) / 4));
    const spinnerDelta = tier === 'super_hard' || tier === 'hard' ? 1 : mod5 === 1 ? -1 : 0;
    return {
      rows: 6,
      cols: 6,
      arrowCount,
      frozenCount: clampInt(randInt(rng, 2, 4) + sawtoothHazardDelta, 2, 5),
      maxFrostLayer: 2,
      guaranteeFrost2: levelId >= 28,
      spinnerCount: clampInt(randInt(rng, 2, maxSpinners) + spinnerDelta, 2, 5),
      keyPairCount: 0,
      lightningCount: 0,
      portalCount: 0,
      mirrorCount: 0,
      linkedPairCount: 1,
      countdownCount: levelId >= 30 ? (tier === 'super_hard' || levelId >= 34 ? 2 : 1) : 0,
      armorCount: 0,
    };
  }

  // L35-L45: 6x6 -> 7x7 (on hard/boss L40, L44, L45) + Chain Lightning + Armor (L40+) + Mirror (L45+) (23-32 arrows)
  if (levelId <= 45) {
    const size = levelId === 40 || levelId === 44 || levelId === 45 ? 7 : 6;
    const baseArrows = size === 7 ? randInt(rng, 29, 31) : randInt(rng, 25, 27);
    const arrowCount =
      size === 7
        ? clampInt(baseArrows + (tier === 'super_hard' ? 1 : 0), 28, 32)
        : clampInt(baseArrows + sawtoothArrowDelta, 23, 28);
    const spinnerDelta = tier === 'super_hard' ? 1 : mod5 === 1 ? -1 : 0;
    return {
      rows: size,
      cols: size,
      arrowCount,
      frozenCount: clampInt(randInt(rng, 2, 4) + sawtoothHazardDelta, 2, 5),
      maxFrostLayer: 2,
      guaranteeFrost2: true,
      spinnerCount: clampInt(randInt(rng, 2, 4) + spinnerDelta, 2, 5),
      keyPairCount: 0,
      lightningCount: tier === 'super_hard' ? 2 : randInt(rng, 1, 2),
      portalCount: 0,
      mirrorCount: levelId === 45 ? 1 : 0,
      linkedPairCount: 1,
      countdownCount: tier === 'normal' ? 1 : randInt(rng, 1, 2),
      armorCount: levelId >= 40 ? (tier === 'super_hard' || levelId >= 44 ? randInt(rng, 1, 2) : 1) : 0,
    };
  }

  // L46-L54: 6x6 -> 7x7 with Key/Seal Locks + Mirrors + Armor + Countdown + Linked Twins + Frost 2 + Spinners
  if (levelId <= 54) {
    const size = levelId <= 48 ? 6 : 7;
    const baseArrows = size === 6 ? randInt(rng, 25, 27) : randInt(rng, 29, 32);
    const arrowCount =
      size === 6
        ? clampInt(baseArrows + sawtoothArrowDelta, 23, 28)
        : clampInt(baseArrows + sawtoothArrowDelta, 27, 34);
    const keyPairCount = levelId <= 48 && mod5 === 1 ? 1 : randInt(rng, 1, 2);
    const spinnerDelta = tier === 'super_hard' ? 1 : mod5 === 1 ? -1 : 0;
    return {
      rows: size,
      cols: size,
      arrowCount,
      frozenCount: clampInt(randInt(rng, 2, 4) + sawtoothHazardDelta, 2, 5),
      maxFrostLayer: 2,
      guaranteeFrost2: true,
      spinnerCount: clampInt(randInt(rng, 2, 4) + spinnerDelta, 1, 4),
      keyPairCount,
      lightningCount: tier === 'super_hard' ? 2 : randInt(rng, 1, 2),
      portalCount: 0,
      mirrorCount: levelId <= 48 ? 1 : randInt(rng, 1, 2),
      linkedPairCount: 1,
      countdownCount: randInt(rng, 1, 2),
      armorCount: levelId >= 50 ? randInt(rng, 1, 2) : 1,
    };
  }

  // L55-L70: 7x7 with Twin Portals + Key/Seal + Mirrors + Armor + Countdown + Linked Twins
  if (levelId <= 70) {
    const baseArrows = levelId <= 60 ? randInt(rng, 29, 32) : randInt(rng, 31, 34);
    const arrowCount = clampInt(baseArrows + sawtoothArrowDelta, 28, 36);
    const keyPairCount = levelId === 55 ? 1 : randInt(rng, 1, 2);
    const spinnerDelta = tier === 'super_hard' ? 1 : mod5 === 1 ? -1 : 0;
    return {
      rows: 7,
      cols: 7,
      arrowCount,
      frozenCount: clampInt(randInt(rng, 2, 4) + sawtoothHazardDelta, 2, 5),
      maxFrostLayer: 2,
      guaranteeFrost2: true,
      spinnerCount: clampInt(randInt(rng, 2, 4) + spinnerDelta, 1, 4),
      keyPairCount,
      lightningCount: tier === 'super_hard' ? 2 : randInt(rng, 1, 2),
      portalCount: 1,
      mirrorCount: randInt(rng, 1, 2),
      linkedPairCount: 1,
      countdownCount: randInt(rng, 1, 2),
      armorCount: randInt(rng, 1, 2),
    };
  }

  // L71+: 7x7 -> 8x8 dense master interlocking (30-46 arrows) with Sawtooth Wave spikes on mod 5 === 4 / 0
  const isWaveSpike = mod5 === 4 || mod5 === 0;
  const size = levelId >= 81 || (levelId >= 74 && isWaveSpike) ? 8 : 7;
  const masterArrowDelta = mod5 === 0 ? 3 : mod5 === 4 ? 2 : mod5 === 1 ? -2 : 0;
  const baseArrows =
    size === 7
      ? randInt(rng, 32, 35)
      : levelId >= 90
        ? randInt(rng, 38, 43)
        : randInt(rng, 36, 41);
  const arrowCount =
    size === 7
      ? clampInt(baseArrows + masterArrowDelta, 30, 37)
      : clampInt(baseArrows + masterArrowDelta, 34, 46);
  const spinnerDelta = tier === 'super_hard' ? 1 : mod5 === 1 ? -1 : 0;
  return {
    rows: size,
    cols: size,
    arrowCount,
    frozenCount: clampInt(randInt(rng, 3, 5) + sawtoothHazardDelta, 2, 6),
    maxFrostLayer: 2,
    guaranteeFrost2: true,
    spinnerCount: clampInt(randInt(rng, 2, 5) + spinnerDelta, 1, 5),
    keyPairCount: size === 8 ? randInt(rng, 2, 3) : 2,
    lightningCount: tier === 'super_hard' ? 2 : randInt(rng, 1, 2),
    portalCount: 1,
    mirrorCount: randInt(rng, 1, 2),
    linkedPairCount: 1,
    countdownCount: randInt(rng, 1, 2),
    armorCount: randInt(rng, 1, 2),
  };
}

function findUnvisitedPortalMask(
  portals: readonly PortalPair[],
  row: number,
  col: number,
  visitedMask: number,
): { portal: PortalPair; destRow: number; destCol: number } | null {
  for (let i = 0; i < portals.length; i++) {
    const portal = portals[i];
    if ((visitedMask & (1 << portal.id)) !== 0) {
      continue;
    }
    if (portal.a.row === row && portal.a.col === col) {
      return { portal, destRow: portal.b.row, destCol: portal.b.col };
    }
    if (portal.b.row === row && portal.b.col === col) {
      return { portal, destRow: portal.a.row, destCol: portal.a.col };
    }
  }
  return null;
}

function findGeneratorMirror(
  mirrors: readonly MirrorCell[],
  row: number,
  col: number,
): MirrorCell | null {
  for (let i = 0; i < mirrors.length; i++) {
    const mirror = mirrors[i];
    if (mirror.row === row && mirror.col === col) {
      return mirror;
    }
  }
  return null;
}

function traceGeneratorRay(
  occupied: boolean[][],
  rows: number,
  cols: number,
  startRow: number,
  startCol: number,
  initialDir: Direction,
  portals: readonly PortalPair[],
  mirrors: readonly MirrorCell[],
  visitedStates: Set<number> | null,
  collectRayCells: boolean,
): {
  clear: boolean;
  emptyCellsInRay: number;
  usedPortal: boolean;
  usedMirror: boolean;
  rayCells: number[];
} {
  let dir: Direction = initialDir;
  let [dr, dc] = DIRECTION_DELTAS[dir];
  let r = startRow + dr;
  let c = startCol + dc;
  let emptyCellsInRay = 0;
  let usedPortal = false;
  let usedMirror = false;
  let visitedPortalMask = 0;
  const hasPortals = portals.length > 0;
  const hasMirrors = mirrors.length > 0;
  if (visitedStates) {
    visitedStates.clear();
  }
  const rayCells: number[] = [];

  while (r >= 0 && r < rows && c >= 0 && c < cols) {
    const cellIdx = r * cols + c;
    if (visitedStates) {
      const stateKey = (cellIdx << 2) | DIRECTION_INDEX[dir];
      if (visitedStates.has(stateKey)) {
        return { clear: false, emptyCellsInRay: 0, usedPortal: false, usedMirror: false, rayCells };
      }
      visitedStates.add(stateKey);
    }

    if (occupied[r][c]) {
      return { clear: false, emptyCellsInRay: 0, usedPortal: false, usedMirror: false, rayCells };
    }
    if (collectRayCells) {
      rayCells.push(cellIdx);
    }
    emptyCellsInRay += 1;

    if (hasMirrors) {
      const mirror = findGeneratorMirror(mirrors, r, c);
      if (mirror) {
        usedMirror = true;
        dir = reflectDirection(dir, mirror.kind);
        [dr, dc] = DIRECTION_DELTAS[dir];
      }
    }

    if (hasPortals) {
      const hit = findUnvisitedPortalMask(portals, r, c, visitedPortalMask);
      if (hit) {
        visitedPortalMask |= 1 << hit.portal.id;
        usedPortal = true;
        r = hit.destRow;
        c = hit.destCol;
        if (visitedStates) {
          visitedStates.clear();
        }
        if (occupied[r][c]) {
          return {
            clear: false,
            emptyCellsInRay: 0,
            usedPortal: false,
            usedMirror: false,
            rayCells,
          };
        }
        if (collectRayCells) {
          rayCells.push(r * cols + c);
        }
      }
    }

    r += dr;
    c += dc;
  }

  return { clear: true, emptyCellsInRay, usedPortal, usedMirror, rayCells };
}

function createPortalPairs(
  rows: number,
  cols: number,
  portalCount: number,
  portalReserved: boolean[][],
  colors: readonly TileColor[],
  rng: () => number,
): PortalPair[] {
  if (portalCount <= 0) {
    return [];
  }

  const minBoundR = rows >= 5 ? 1 : 0;
  const maxBoundR = rows >= 5 ? rows - 2 : rows - 1;
  const minBoundC = cols >= 5 ? 1 : 0;
  const maxBoundC = cols >= 5 ? cols - 2 : cols - 1;

  const candidates: Array<{ row: number; col: number }> = [];
  for (let r = minBoundR; r <= maxBoundR; r++) {
    for (let c = minBoundC; c <= maxBoundC; c++) {
      candidates.push({ row: r, col: c });
    }
  }
  shuffleInPlace(candidates, rng);

  const portals: PortalPair[] = [];
  for (let p = 0; p < portalCount; p++) {
    const a = candidates.find((cell) => !portalReserved[cell.row][cell.col]);
    if (!a) {
      break;
    }
    const b =
      candidates.find(
        (cell) =>
          !portalReserved[cell.row][cell.col] &&
          (cell.row !== a.row || cell.col !== a.col) &&
          Math.abs(cell.row - a.row) + Math.abs(cell.col - a.col) >= 2,
      ) ??
      candidates.find(
        (cell) => !portalReserved[cell.row][cell.col] && (cell.row !== a.row || cell.col !== a.col),
      );
    if (!b) {
      break;
    }
    portalReserved[a.row][a.col] = true;
    portalReserved[b.row][b.col] = true;
    portals.push({
      id: p + 1,
      a,
      b,
      color: colors[(colors.length - 1 - p + colors.length) % colors.length],
    });
  }

  return portals;
}

function createMirrorCells(
  rows: number,
  cols: number,
  mirrorCount: number,
  specialReserved: boolean[][],
  rng: () => number,
): MirrorCell[] {
  if (mirrorCount <= 0) {
    return [];
  }

  const minBoundR = rows >= 5 ? 1 : 0;
  const maxBoundR = rows >= 5 ? rows - 2 : rows - 1;
  const minBoundC = cols >= 5 ? 1 : 0;
  const maxBoundC = cols >= 5 ? cols - 2 : cols - 1;

  const candidates: Array<{ row: number; col: number }> = [];
  for (let r = minBoundR; r <= maxBoundR; r++) {
    for (let c = minBoundC; c <= maxBoundC; c++) {
      if (!specialReserved[r][c]) {
        candidates.push({ row: r, col: c });
      }
    }
  }
  shuffleInPlace(candidates, rng);

  const mirrors: MirrorCell[] = [];
  for (let m = 0; m < mirrorCount; m++) {
    const chosen = candidates.find(
      (cell) =>
        !specialReserved[cell.row][cell.col] &&
        mirrors.every(
          (existing) => Math.abs(existing.row - cell.row) + Math.abs(existing.col - cell.col) >= 2,
        ),
    ) ?? candidates.find((cell) => !specialReserved[cell.row][cell.col]);
    if (!chosen) {
      break;
    }
    specialReserved[chosen.row][chosen.col] = true;
    mirrors.push({
      id: m + 1,
      row: chosen.row,
      col: chosen.col,
      kind: rng() < 0.5 ? '/' : '\\',
    });
  }

  return mirrors;
}

function buildReversePeelBoard(
  spec: LevelSpec,
  rng: () => number,
): { board: BoardState; peelOrderIds: number[] } | null {
  const {
    rows,
    cols,
    arrowCount,
    frozenCount,
    maxFrostLayer,
    guaranteeFrost2,
    spinnerCount,
    keyPairCount,
    lightningCount,
    portalCount,
    mirrorCount,
  } = spec;
  const occupied: boolean[][] = Array.from({ length: rows }, () => Array<boolean>(cols).fill(false));
  const portalReserved: boolean[][] = Array.from({ length: rows }, () =>
    Array<boolean>(cols).fill(false),
  );

  // Track cells lying along exit rays of already-placed later arrows (both total and currently-unblocked)
  const laterRayCounts = new Int16Array(rows * cols);
  const unblockedRayCounts = new Int16Array(rows * cols);
  const placedRays: Array<{ cells: number[]; blocked: boolean }> = [];

  const markCellBlocksLaterRays = (cellIdx: number): void => {
    for (let i = 0; i < placedRays.length; i++) {
      const entry = placedRays[i];
      if (entry.blocked) {
        continue;
      }
      if (entry.cells.includes(cellIdx)) {
        entry.blocked = true;
        for (let k = 0; k < entry.cells.length; k++) {
          unblockedRayCounts[entry.cells[k]] -= 1;
        }
      }
    }
  };

  // Assign key steps in the first 60% of forward play so seals can meaningfully block later arrows
  const colors = shuffleInPlace([...TILE_COLORS], rng);
  const portals = createPortalPairs(rows, cols, portalCount, portalReserved, colors, rng);
  if (portalCount > 0 && portals.length < portalCount) {
    return null;
  }

  const mirrors = createMirrorCells(rows, cols, mirrorCount, portalReserved, rng);
  if (mirrorCount > 0 && mirrors.length < mirrorCount) {
    return null;
  }

  const visitedStates = mirrors.length > 0 ? new Set<number>() : null;

  const keyStepToColor = new Map<number, TileColor>();
  if (keyPairCount > 0) {
    const maxKeyStep = Math.max(1, Math.floor(arrowCount * 0.6));
    const candidateSteps: number[] = [];
    for (let s = 1; s <= maxKeyStep; s++) {
      candidateSteps.push(s);
    }
    shuffleInPlace(candidateSteps, rng);
    for (let i = 0; i < keyPairCount && i < candidateSteps.length; i++) {
      keyStepToColor.set(candidateSteps[i], colors[i]);
    }
  }

  const placedArrows: PlacedArrow[] = [];
  const placedSeals: PlacedSeal[] = [];
  const maxSpan = Math.max(rows, cols) - 1;

  for (let step = arrowCount - 1; step >= 0; step--) {
    // Keep only top 4 candidates inline to avoid sorting ~200 allocations per step
    const top: Array<{ row: number; col: number; dir: Direction; score: number }> = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (occupied[r][c] || portalReserved[r][c]) {
          continue;
        }
        const cellIdx = r * cols + c;
        const newlyBlocks = unblockedRayCounts[cellIdx];
        const totalBlockScore = laterRayCounts[cellIdx];
        for (let dIdx = 0; dIdx < 4; dIdx++) {
          const dir = DIRECTIONS[dIdx];
          const { clear, emptyCellsInRay, usedPortal, usedMirror } = traceGeneratorRay(
            occupied,
            rows,
            cols,
            r,
            c,
            dir,
            portals,
            mirrors,
            visitedStates,
            false,
          );
          if (!clear) {
            continue;
          }
          // Penalize outer-rim outward arrows for non-opening steps so arrows interlock inward
          const rimOutwardPenalty = step > 0 && emptyCellsInRay === 0 ? -12 : 0;
          const inwardBonus = Math.min(emptyCellsInRay, maxSpan) * 2.2;
          const score =
            newlyBlocks * 14 +
            totalBlockScore * 2.5 +
            inwardBonus +
            rimOutwardPenalty +
            (usedPortal ? 7 : 0) +
            (usedMirror ? 6 : 0) +
            rng() * 3.0;

          if (top.length < 4 || score > top[top.length - 1].score) {
            let insertAt = top.length;
            while (insertAt > 0 && score > top[insertAt - 1].score) {
              insertAt -= 1;
            }
            top.splice(insertAt, 0, { row: r, col: c, dir, score });
            if (top.length > 4) {
              top.pop();
            }
          }
        }
      }
    }

    if (top.length === 0) {
      return null;
    }

    const chosen = top[Math.floor(rng() * top.length)];

    const chosenTrace = traceGeneratorRay(
      occupied,
      rows,
      cols,
      chosen.row,
      chosen.col,
      chosen.dir,
      portals,
      mirrors,
      visitedStates,
      true,
    );

    const chosenCellIdx = chosen.row * cols + chosen.col;
    occupied[chosen.row][chosen.col] = true;
    markCellBlocksLaterRays(chosenCellIdx);

    const keyColor = keyStepToColor.get(step) ?? null;

    placedArrows.push({
      step,
      row: chosen.row,
      col: chosen.col,
      exitDir: chosen.dir,
      keyColor,
    });

    placedRays.push({ cells: chosenTrace.rayCells, blocked: false });
    for (let k = 0; k < chosenTrace.rayCells.length; k++) {
      const cellIndex = chosenTrace.rayCells[k];
      laterRayCounts[cellIndex] += 1;
      unblockedRayCounts[cellIndex] += 1;
    }

    // Place matching Seal immediately so earlier steps (< step) avoid blocking on it,
    // while later steps (> step) may be blocked by it until this Key exits.
    if (keyColor !== null) {
      const ownRay = new Set<number>(chosenTrace.rayCells);
      const sealCandidates: Array<{ row: number; col: number; score: number }> = [];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cellIndex = r * cols + c;
          if (occupied[r][c] || portalReserved[r][c] || ownRay.has(cellIndex)) {
            continue;
          }
          const blocksUnblocked = unblockedRayCounts[cellIndex];
          const blocksLater = laterRayCounts[cellIndex];
          sealCandidates.push({
            row: r,
            col: c,
            score: blocksUnblocked * 16 + blocksLater * 6 + rng(),
          });
        }
      }

      if (sealCandidates.length === 0) {
        return null;
      }

      sealCandidates.sort((a, b) => b.score - a.score);
      const sealPool = Math.min(sealCandidates.length, 3);
      const chosenSeal = sealCandidates[Math.floor(rng() * sealPool)];
      occupied[chosenSeal.row][chosenSeal.col] = true;
      markCellBlocksLaterRays(chosenSeal.row * cols + chosenSeal.col);
      placedSeals.push({
        row: chosenSeal.row,
        col: chosenSeal.col,
        sealColor: keyColor,
      });
    }
  }

  // Assign frozen layers to steps >= 1 (or >= 2 for frost=2) so peel order stays thawed
  const frozenByStep = new Map<number, number>();
  if (frozenCount > 0) {
    const eligibleFrozen = shuffleInPlace(
      placedArrows.filter((a) => a.step >= 1).map((a) => a.step),
      rng,
    );
    let placedLayer2 = false;
    for (let i = 0; i < frozenCount && i < eligibleFrozen.length; i++) {
      const step = eligibleFrozen[i];
      const roll = maxFrostLayer === 2 && step >= 2 ? rng() : 1;
      const layer =
        maxFrostLayer === 2 && step >= 2 && (roll < 0.5 || (Boolean(guaranteeFrost2) && !placedLayer2))
          ? 2
          : 1;
      if (layer === 2) {
        placedLayer2 = true;
      }
      frozenByStep.set(step, layer);
    }
  }

  // Assign spinners to steps >= 1 and compute initial direction rotated CCW by `step`
  const spinnerSteps = new Set<number>();
  if (spinnerCount > 0) {
    const eligibleSpinners = shuffleInPlace(
      placedArrows.filter((a) => a.step >= 1).map((a) => a.step),
      rng,
    );
    for (let i = 0; i < spinnerCount && i < eligibleSpinners.length; i++) {
      spinnerSteps.add(eligibleSpinners[i]);
    }
  }

  // Assign Chain Lightning to thawed/early tiles, prioritizing tiles adjacent to frozen neighbors
  const lightningSteps = new Set<number>();
  if (lightningCount > 0) {
    const frozenArrows = placedArrows
      .filter((a) => (frozenByStep.get(a.step) ?? 0) > 0)
      .map((a) => ({ row: a.row, col: a.col, layer: frozenByStep.get(a.step) ?? 0 }));

    const scoredForLightning = placedArrows.map((arrow) => {
      const isThawed = !frozenByStep.has(arrow.step) ? 10 : 0;
      let adjScore = 0;
      for (const f of frozenArrows) {
        if (Math.abs(f.row - arrow.row) + Math.abs(f.col - arrow.col) === 1) {
          adjScore += f.layer === 2 ? 20 : 8;
        }
      }
      return {
        step: arrow.step,
        score: isThawed + adjScore + (arrow.step === 0 ? 4 : 0) + rng() * 2,
      };
    });
    scoredForLightning.sort((a, b) => b.score - a.score);
    for (let i = 0; i < lightningCount && i < scoredForLightning.length; i++) {
      lightningSteps.add(scoredForLightning[i].step);
    }
  }

  const tiles: TileState[] = [];
  const stepToTileId = new Array<number>(arrowCount);
  let nextId = 1;

  for (const arrow of placedArrows) {
    const isSpinner = spinnerSteps.has(arrow.step);
    const initialDir = isSpinner
      ? rotateCWCount(arrow.exitDir, 4 - (arrow.step % 4))
      : arrow.exitDir;
    const color = arrow.keyColor ?? TILE_COLORS[Math.floor(rng() * TILE_COLORS.length)];
    const tileId = nextId++;
    stepToTileId[arrow.step] = tileId;

    const tile: TileState = {
      id: tileId,
      row: arrow.row,
      col: arrow.col,
      dir: initialDir,
      color,
      kind: 'arrow',
      frozen: frozenByStep.get(arrow.step) ?? 0,
      spinner: isSpinner,
      keyColor: arrow.keyColor,
      sealColor: null,
    };
    if (lightningSteps.has(arrow.step)) {
      tile.lightning = true;
    }
    tiles.push(tile);
  }

  for (const seal of placedSeals) {
    tiles.push({
      id: nextId++,
      row: seal.row,
      col: seal.col,
      dir: null,
      color: seal.sealColor,
      kind: 'seal',
      frozen: 0,
      spinner: false,
      keyColor: null,
      sealColor: seal.sealColor,
    });
  }

  const resultBoard: BoardState = { rows, cols, tiles };
  if (portals.length > 0) {
    resultBoard.portals = portals;
  }
  if (mirrors.length > 0) {
    resultBoard.mirrors = mirrors;
  }
  return { board: resultBoard, peelOrderIds: stepToTileId };
}

interface ReplayTrace {
  statesBefore: BoardState[];
  tileClearStep: Map<number, number>;
  hadCountdownExplosion: boolean;
}

function traceSolutionReplay(
  board: BoardState,
  solution: readonly number[],
  collectStates = true,
): ReplayTrace | null {
  const statesBefore: BoardState[] = [];
  const tileClearStep = new Map<number, number>();
  let current = board;
  let hadCountdownExplosion = false;

  for (let stepIdx = 0; stepIdx < solution.length; stepIdx++) {
    if (collectStates) {
      statesBefore.push(current);
    }
    const id = solution[stepIdx];
    const outcome = applyTileTap(current, id);
    if (outcome.status !== 'cleared') {
      return null;
    }
    if (outcome.countdownExplodedIds.length > 0) {
      hadCountdownExplosion = true;
    }
    tileClearStep.set(id, stepIdx);
    if (outcome.linkedClearedId !== null) {
      tileClearStep.set(outcome.linkedClearedId, stepIdx);
    }
    current = outcome.nextBoard;
  }

  return { statesBefore, tileClearStep, hadCountdownExplosion };
}

/**
 * Fast O(k) check (k <= 9 steps) verifying that replaying `solution` on `board` clears all
 * countdown tiles without any explosion, stopping as soon as all countdown tiles are gone.
 */
function verifyZeroCountdownExplosions(
  board: BoardState,
  solution: readonly number[],
): { ok: boolean; exploded: boolean; tileClearStep: Map<number, number> } {
  let remainingCountdowns = 0;
  for (let i = 0; i < board.tiles.length; i++) {
    if (board.tiles[i].countdown != null) {
      remainingCountdowns += 1;
    }
  }
  const tileClearStep = new Map<number, number>();
  let current = board;

  for (let stepIdx = 0; stepIdx < solution.length; stepIdx++) {
    const id = solution[stepIdx];
    const outcome = applyTileTap(current, id);
    if (outcome.status !== 'cleared') {
      return { ok: false, exploded: false, tileClearStep };
    }
    tileClearStep.set(id, stepIdx);
    if (outcome.linkedClearedId !== null) {
      tileClearStep.set(outcome.linkedClearedId, stepIdx);
    }
    if (outcome.countdownExplodedIds.length > 0) {
      current = outcome.nextBoard;
      for (let extra = stepIdx + 1; extra < solution.length && extra <= 6; extra++) {
        const nextId = solution[extra];
        const extraOutcome = applyTileTap(current, nextId);
        if (extraOutcome.status !== 'cleared') {
          return { ok: false, exploded: true, tileClearStep };
        }
        tileClearStep.set(nextId, extra);
        if (extraOutcome.linkedClearedId !== null) {
          tileClearStep.set(extraOutcome.linkedClearedId, extra);
        }
        current = extraOutcome.nextBoard;
      }
      return { ok: true, exploded: true, tileClearStep };
    }
    current = outcome.nextBoard;
    if (remainingCountdowns > 0) {
      remainingCountdowns = 0;
      for (let i = 0; i < current.tiles.length; i++) {
        if (current.tiles[i].countdown != null) {
          remainingCountdowns += 1;
        }
      }
      if (remainingCountdowns === 0) {
        return { ok: true, exploded: false, tileClearStep };
      }
    }
  }

  return { ok: true, exploded: false, tileClearStep };
}

function enrichBoardWithTacticalMechanics(
  board: BoardState,
  baseSolution: number[],
  initialTrace: ReplayTrace | null,
  spec: LevelSpec,
  rng: () => number,
  solverBudget: number,
): BoardState | null {
  if (spec.linkedPairCount <= 0 && spec.countdownCount <= 0 && spec.armorCount <= 0) {
    return board;
  }

  let working = cloneBoard(board);
  let currentSolution = baseSolution;
  let cachedTrace: ReplayTrace | null = initialTrace;
  const arrowCount = working.tiles.filter((t) => t.kind === 'arrow').length;

  // 1. Song Liên Tiễn (Linked Twin Pair, L18+): pick 2 non-frozen, non-spinner arrows mutually clearable at a wave step
  if (spec.linkedPairCount > 0) {
    const trace = cachedTrace ?? traceSolutionReplay(working, currentSolution);
    if (!trace) {
      return null;
    }

    const baseTileById = new Map<number, TileState>();
    for (const tile of working.tiles) {
      baseTileById.set(tile.id, tile);
    }

    const pairMap = new Map<
      string,
      { idA: number; idB: number; penalty: number; stepIdx: number; tie: number }
    >();

    let zeroPenaltyPairs = 0;
    for (let stepIdx = trace.statesBefore.length - 1; stepIdx >= 0; stepIdx--) {
      const state = trace.statesBefore[stepIdx];
      let spinnersLeft = 0;
      let frozenLeft = 0;
      for (let tIdx = 0; tIdx < state.tiles.length; tIdx++) {
        const st = state.tiles[tIdx];
        if (st.spinner) {
          spinnersLeft += 1;
        }
        if (st.frozen > 0) {
          frozenLeft += 1;
        }
      }
      const penalty = spinnersLeft * 10 + frozenLeft;
      if (zeroPenaltyPairs >= 6 && penalty > 0) {
        break;
      }
      const validIds = getValidMoveIds(state);
      if (validIds.length < 2) {
        continue;
      }
      const clearableEligible: TileState[] = [];
      for (let vIdx = 0; vIdx < validIds.length; vIdx++) {
        const orig = baseTileById.get(validIds[vIdx]);
        if (
          orig &&
          orig.kind === 'arrow' &&
          orig.frozen === 0 &&
          !orig.spinner &&
          !orig.keyColor &&
          orig.linkedId == null
        ) {
          clearableEligible.push(orig);
        }
      }
      if (clearableEligible.length < 2) {
        continue;
      }
      for (let i = 0; i < clearableEligible.length; i++) {
        for (let j = i + 1; j < clearableEligible.length; j++) {
          const a = clearableEligible[i];
          const b = clearableEligible[j];
          const idA = Math.min(a.id, b.id);
          const idB = Math.max(a.id, b.id);
          const pairKey = `${idA}:${idB}`;
          const existing = pairMap.get(pairKey);
          if (
            !existing ||
            penalty < existing.penalty ||
            (penalty === existing.penalty && stepIdx > existing.stepIdx)
          ) {
            if (penalty === 0 && (!existing || existing.penalty !== 0)) {
              zeroPenaltyPairs += 1;
            }
            pairMap.set(pairKey, {
              idA,
              idB,
              penalty,
              stepIdx,
              tie: rng(),
            });
          }
        }
      }
      if (zeroPenaltyPairs >= 6) {
        break;
      }
    }

    const pairCandidates = Array.from(pairMap.values()).sort((a, b) => {
      if (a.penalty !== b.penalty) {
        return a.penalty - b.penalty;
      }
      if (a.stepIdx !== b.stepIdx) {
        return b.stepIdx - a.stepIdx;
      }
      return a.tie - b.tie;
    });

    let linkedPlaced = false;
    const maxTries = Math.min(pairCandidates.length, 6);
    for (let i = 0; i < maxTries; i++) {
      const pick = pairCandidates[i];
      const cand = cloneBoard(working);
      const tileA = cand.tiles.find((t) => t.id === pick.idA);
      const tileB = cand.tiles.find((t) => t.id === pick.idB);
      if (!tileA || !tileB) {
        continue;
      }
      tileA.linkedId = tileB.id;
      tileB.linkedId = tileA.id;

      const validStart = getValidMoveIds(cand).length;
      if (validStart < 1 || validStart >= arrowCount) {
        continue;
      }

      // Fast O(N) check: splice the later-cleared twin out of currentSolution and replay
      const stepA = trace.tileClearStep.get(pick.idA) ?? -1;
      const stepB = trace.tileClearStep.get(pick.idB) ?? -1;
      const splicedSol =
        stepA >= 0 && stepB >= 0
          ? currentSolution.filter((id) => id !== (stepA <= stepB ? pick.idB : pick.idA))
          : null;
      const splicedTrace = splicedSol ? traceSolutionReplay(cand, splicedSol, false) : null;
      if (splicedSol && splicedTrace !== null) {
        working = cand;
        currentSolution = splicedSol;
        cachedTrace = splicedTrace;
        linkedPlaced = true;
        break;
      }

      const sol = solveBoard(cand, Math.min(140, solverBudget));
      if (sol !== null) {
        working = cand;
        currentSolution = sol;
        cachedTrace = null;
        linkedPlaced = true;
        break;
      }
    }

    if (!linkedPlaced) {
      return null;
    }
  }

  // 2. Huyền Thiết Giáp (Armored Core, L40+): place armor: 2 on arrows with >= 2 earlier orthogonal neighbor clears
  if (spec.armorCount > 0) {
    const trace = cachedTrace ?? traceSolutionReplay(working, currentSolution, false);
    if (!trace) {
      return null;
    }

    const eligibleArmorIds: number[] = [];
    for (const tile of working.tiles) {
      if (
        tile.kind !== 'arrow' ||
        tile.frozen > 0 ||
        tile.spinner ||
        tile.linkedId != null ||
        (tile.armor ?? 0) > 0
      ) {
        continue;
      }
      const tileStep = trace.tileClearStep.get(tile.id);
      if (tileStep === undefined || tileStep < 2) {
        continue;
      }

      const earlierNeighborSteps = new Set<number>();
      for (const other of working.tiles) {
        if (other.id === tile.id || other.kind !== 'arrow') {
          continue;
        }
        if (Math.abs(other.row - tile.row) + Math.abs(other.col - tile.col) !== 1) {
          continue;
        }
        const otherStep = trace.tileClearStep.get(other.id);
        if (otherStep !== undefined && otherStep < tileStep) {
          earlierNeighborSteps.add(otherStep);
        }
      }
      if (earlierNeighborSteps.size >= 2) {
        eligibleArmorIds.push(tile.id);
      }
    }

    shuffleInPlace(eligibleArmorIds, rng);
    let placedArmor = 0;
    const batchCount = Math.min(spec.armorCount, eligibleArmorIds.length);
    if (batchCount > 0) {
      const batchCand = cloneBoard(working);
      for (let i = 0; i < batchCount; i++) {
        const target = batchCand.tiles.find((t) => t.id === eligibleArmorIds[i]);
        if (target) {
          target.armor = 2;
        }
      }
      const validStart = getValidMoveIds(batchCand).length;
      if (validStart >= 1 && validStart < arrowCount) {
        const batchTrace = traceSolutionReplay(batchCand, currentSolution, false);
        if (batchTrace !== null) {
          working = batchCand;
          cachedTrace = batchTrace;
          placedArmor = batchCount;
        }
      }
    }

    if (placedArmor === 0) {
      for (const armorTileId of eligibleArmorIds) {
        if (placedArmor >= spec.armorCount) {
          break;
        }
        const cand = cloneBoard(working);
        const target = cand.tiles.find((t) => t.id === armorTileId);
        if (!target) {
          continue;
        }
        target.armor = 2;

        const validStart = getValidMoveIds(cand).length;
        if (validStart < 1 || validStart >= arrowCount) {
          continue;
        }
        const armorTrace = traceSolutionReplay(cand, currentSolution, false);
        if (armorTrace !== null) {
          working = cand;
          cachedTrace = armorTrace;
          placedArmor += 1;
        }
      }
    }

    if (placedArmor < 1) {
      return null;
    }
  }

  // 3. Tâm Ma Đếm Ngược (Countdown Core, L30+): place on early-cleared tiles using cached trace with generous buffer
  if (spec.countdownCount > 0) {
    const applyCountdownsFromSteps = (
      boardIn: BoardState,
      tileClearStep: Map<number, number>,
    ): BoardState | null => {
      const next = cloneBoard(boardIn);
      for (const tile of next.tiles) {
        if (tile.countdown != null) {
          delete tile.countdown;
        }
      }
      const candidates: Array<{ id: number; stepIdx: number; tier: number; tie: number }> = [];
      for (const tile of next.tiles) {
        if (
          tile.kind !== 'arrow' ||
          tile.linkedId != null ||
          (tile.armor ?? 0) > 0 ||
          tile.countdown != null
        ) {
          continue;
        }
        const stepIdx = tileClearStep.get(tile.id);
        if (stepIdx === undefined || stepIdx > 5) {
          continue;
        }
        const tier = stepIdx >= 1 && stepIdx <= 4 ? 0 : stepIdx === 5 ? 1 : 2;
        candidates.push({ id: tile.id, stepIdx, tier, tie: rng() });
      }
      candidates.sort((a, b) => (a.tier !== b.tier ? a.tier - b.tier : a.tie - b.tie));

      let placedCountdown = 0;
      for (const pick of candidates) {
        if (placedCountdown >= spec.countdownCount) {
          break;
        }
        const target = next.tiles.find((t) => t.id === pick.id);
        if (!target) {
          continue;
        }
        target.countdown = Math.max(5, Math.min(9, pick.stepIdx + 4));
        placedCountdown += 1;
      }
      return placedCountdown >= 1 ? next : null;
    };

    const trace = cachedTrace ?? traceSolutionReplay(working, currentSolution, false);
    if (!trace) {
      return null;
    }

    let withCountdown = applyCountdownsFromSteps(working, trace.tileClearStep);
    if (!withCountdown) {
      return null;
    }

    // Single fast solver check confirming crisp Insight speed & zero countdown explosions
    const finalSol = solveBoard(withCountdown, solverBudget);
    if (finalSol === null) {
      return null;
    }
    const check = verifyZeroCountdownExplosions(withCountdown, finalSol);
    if (!check.ok) {
      return null;
    }
    if (!check.exploded) {
      return withCountdown;
    }

    // Re-seat countdowns onto tiles that solveBoard naturally clears early instead of discarding the board
    withCountdown = applyCountdownsFromSteps(working, check.tileClearStep);
    if (!withCountdown) {
      return null;
    }
    const retrySol = solveBoard(withCountdown, solverBudget);
    if (retrySol === null) {
      return null;
    }
    const retryCheck = verifyZeroCountdownExplosions(withCountdown, retrySol);
    if (!retryCheck.ok || retryCheck.exploded) {
      return null;
    }
    return withCountdown;
  }

  // Final solver guarantee check on the enriched board (fast budget guarantees crisp Insight speed)
  if (solveBoard(working, solverBudget) === null) {
    return null;
  }

  return working;
}

/**
 * Evaluate a solvable candidate board's spatial puzzle depth:
 * - Tight opening chokepoints (1..3 valid moves for L6-25, 1..4 for L26+, penalizing >28% open ratio)
 * - High blocking dependency ratio (locked arrows + physically ray-blocked arrows at start)
 * - Inward-facing interlocking arrows across the interior rather than rim-hugging outward arrows
 */
function scoreSpatialDepth(board: BoardState, levelId: number, tier: DifficultyTier): number {
  const arrowTiles = board.tiles.filter((t) => t.kind === 'arrow');
  const arrowCount = arrowTiles.length;
  if (arrowCount === 0) {
    return -10000;
  }

  const validStartMoves = getValidMoveIds(board);
  const openCount = validStartMoves.length;
  const openRatio = openCount / arrowCount;

  const idealMaxOpen = levelId <= 25 ? 3 : 4;
  let score = 0;

  if (openCount >= 1 && openCount <= idealMaxOpen) {
    score += 48 - (openCount - 1) * 7;
    if (tier !== 'normal' && openCount <= 2) {
      score += 10;
    }
    if (tier === 'super_hard' && openCount <= 2) {
      score += 6;
    }
  } else {
    score -= 18 * Math.max(1, openCount - idealMaxOpen);
  }

  if (openRatio > 0.28) {
    score -= (openRatio - 0.28) * 200;
  } else {
    score += (0.28 - openRatio) * 60;
  }

  const occupied = new Set<number>();
  for (let i = 0; i < board.tiles.length; i++) {
    const tile = board.tiles[i];
    occupied.add(tile.row * board.cols + tile.col);
  }

  let rayBlockedCount = 0;
  let inwardCount = 0;
  let rimOutwardCount = 0;
  let reachSum = 0;
  const maxSpan = Math.max(1, Math.max(board.rows, board.cols) - 1);

  for (let i = 0; i < arrowTiles.length; i++) {
    const tile = arrowTiles[i];
    if (tile.dir === null) {
      continue;
    }
    const [dr, dc] = DIRECTION_DELTAS[tile.dir];
    const distToEdge =
      tile.dir === 'up'
        ? tile.row
        : tile.dir === 'down'
          ? board.rows - 1 - tile.row
          : tile.dir === 'left'
            ? tile.col
            : board.cols - 1 - tile.col;

    if (distToEdge === 0) {
      rimOutwardCount += 1;
    } else if (distToEdge >= 2) {
      inwardCount += 1;
    }
    reachSum += distToEdge / maxSpan;

    let r = tile.row + dr;
    let c = tile.col + dc;
    while (r >= 0 && r < board.rows && c >= 0 && c < board.cols) {
      if (occupied.has(r * board.cols + c)) {
        rayBlockedCount += 1;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  const lockedAtStartRatio = (arrowCount - openCount) / arrowCount;
  const rayBlockedRatio = rayBlockedCount / arrowCount;
  const inwardRatio = inwardCount / arrowCount;
  const rimOutwardRatio = rimOutwardCount / arrowCount;
  const avgReach = reachSum / arrowCount;

  score += lockedAtStartRatio * 40;
  score += rayBlockedRatio * 35;
  score += inwardRatio * 28;
  score += avgReach * 16;
  score -= rimOutwardRatio * 36;

  return score;
}

function buildVerifiedBoard(
  baseSeed: number,
  specFactory: (attemptRng: () => number) => LevelSpec,
): {
  seed: number;
  board: BoardState;
} {
  const tryAttempt = (attemptSeed: number, overrideSpinnerCap?: number, solverBudget = 1500): BoardState | null => {
    const rng = mulberry32(attemptSeed);
    const rawSpec = specFactory(rng);
    const spec: LevelSpec =
      overrideSpinnerCap !== undefined
        ? { ...rawSpec, spinnerCount: Math.min(rawSpec.spinnerCount, overrideSpinnerCap) }
        : rawSpec;
    const built = buildReversePeelBoard(spec, rng);
    if (!built) {
      return null;
    }
    const { board, peelOrderIds } = built;
    const arrowCount = board.tiles.filter((t) => t.kind === 'arrow').length;
    const validStart = getValidMoveIds(board).length;
    if (validStart < 1 || validStart >= arrowCount) {
      return null;
    }

    // O(N) verification of constructive reverse-peel order avoids redundant pre-enrichment DFS
    const hasTacticalMechanics =
      spec.linkedPairCount > 0 || spec.countdownCount > 0 || spec.armorCount > 0;

    if (!hasTacticalMechanics) {
      if (solveBoard(board, solverBudget) === null) {
        return null;
      }
      return board;
    }

    const peelTrace = traceSolutionReplay(board, peelOrderIds, spec.linkedPairCount > 0);
    const baseSolution = peelTrace !== null ? peelOrderIds : solveBoard(board, solverBudget);
    if (baseSolution === null) {
      return null;
    }
    return enrichBoardWithTacticalMechanics(board, baseSolution, peelTrace, spec, rng, solverBudget);
  };

  const maxAttempts = 40;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const attemptSeed = (baseSeed + Math.imul(attempt, 2654435761)) >>> 0;
    const board = tryAttempt(attemptSeed, undefined, 160);
    if (board !== null) {
      return { seed: attemptSeed, board };
    }
  }

  // Deterministic low-branching fallback if high-spinner attempts ever exhaust 40 tries
  for (let fallback = 0; fallback < 40; fallback++) {
    const attemptSeed = (baseSeed + Math.imul(maxAttempts + fallback, 2654435761)) >>> 0;
    const board = tryAttempt(attemptSeed, 1, 1200);
    if (board !== null) {
      return { seed: attemptSeed, board };
    }
  }

  throw new Error(`Failed to generate solvable board for seed ${baseSeed}`);
}

/**
 * Generate a deterministic, solver-verified LevelDefinition for any levelId >= 1.
 * Levels 1-5 return cloned handcrafted onboarding levels.
 * Levels 6+ evaluate 3 deterministic candidates (4 on hard/super_hard stages) and select
 * the board with the strongest spatial chokepoint depth score.
 */
export function generateLevel(levelId: number): LevelDefinition {
  const normalizedId = Math.max(1, Math.floor(levelId));

  if (normalizedId <= ONBOARDING_LEVELS.length) {
    const handcrafted = ONBOARDING_LEVELS[normalizedId - 1];
    return {
      ...handcrafted,
      board: cloneBoard(handcrafted.board),
    };
  }

  const tier = getLevelDifficultyTier(normalizedId);
  const candidateCount = tier === 'normal' ? 3 : 4;
  const baseSeed = seedForLevel(normalizedId);

  let best: { seed: number; board: BoardState; score: number } | null = null;
  for (let c = 0; c < candidateCount; c++) {
    const candidateSeed =
      c === 0 ? baseSeed : hashString(`linh-tien:level:${normalizedId}:cand:${c}`);
    const built = buildVerifiedBoard(candidateSeed, (rng) => getSpecForLevel(normalizedId, rng));
    const score = scoreSpatialDepth(built.board, normalizedId, tier);
    if (!best || score > best.score) {
      best = { seed: built.seed, board: built.board, score };
    }
  }

  const chosen = best!;
  const isBossStage = normalizedId % 10 === 0;

  return {
    id: normalizedId,
    seed: chosen.seed,
    board: chosen.board,
    ...(isBossStage ? { isBossStage: true } : {}),
  };
}

/**
 * Generate a deterministic, solver-verified mid-tier Daily Challenge level for YYYY-MM-DD.
 */
export function generateDailyLevel(dateStr: string): LevelDefinition {
  const baseSeed = hashString(`linh-tien:daily:${dateStr}`);
  const { seed, board } = buildVerifiedBoard(baseSeed, (rng) => {
    const size = rng() < 0.45 ? 5 : 6;
    return {
      rows: size,
      cols: size,
      arrowCount: size === 5 ? randInt(rng, 16, 19) : randInt(rng, 21, 25),
      frozenCount: randInt(rng, 2, 4),
      maxFrostLayer: 2,
      guaranteeFrost2: true,
      spinnerCount: randInt(rng, 2, 3),
      keyPairCount: size === 5 ? 1 : randInt(rng, 1, 2),
      lightningCount: 1,
      portalCount: size === 6 ? 1 : 0,
      mirrorCount: 0,
      linkedPairCount: 0,
      countdownCount: 0,
      armorCount: 0,
    };
  });

  return {
    id: 0,
    seed,
    board,
    isDaily: true,
    dailyDate: dateStr,
  };
}
