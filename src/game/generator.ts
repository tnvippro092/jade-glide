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
import { applyTileTap, getValidMoveIds, isTileClearable, reflectDirection } from './boardRules';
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

function getSpecForLevel(levelId: number, rng: () => number): LevelSpec {
  const mod5 = levelId % 5;
  const sawtoothArrowDelta = mod5 === 1 ? -1 : mod5 === 4 ? 1 : mod5 === 0 ? 2 : 0;
  const sawtoothHazardDelta = mod5 === 1 ? -1 : mod5 === 4 || mod5 === 0 ? 1 : 0;

  if (levelId <= 10) {
    const size = levelId <= 7 ? 4 : 5;
    const baseArrows = size === 4 ? randInt(rng, 8, 11) : randInt(rng, 13, 16);
    const arrowCount =
      size === 4
        ? clampInt(baseArrows + sawtoothArrowDelta, 7, 12)
        : clampInt(baseArrows + sawtoothArrowDelta, 12, 17);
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

  if (levelId <= 25) {
    const size = levelId <= 17 ? 5 : 6;
    const baseArrows = size === 5 ? randInt(rng, 14, 18) : randInt(rng, 19, 23);
    const arrowCount =
      size === 5
        ? clampInt(baseArrows + sawtoothArrowDelta, 13, 19)
        : clampInt(baseArrows + sawtoothArrowDelta, 18, 25);
    const maxFrozen = levelId <= 16 ? 4 : 6;
    return {
      rows: size,
      cols: size,
      arrowCount,
      frozenCount: clampInt(randInt(rng, 2, maxFrozen) + sawtoothHazardDelta, 1, maxFrozen),
      maxFrostLayer: levelId >= 15 ? 2 : 1,
      spinnerCount: 0,
      keyPairCount: 0,
      lightningCount: 0,
      portalCount: 0,
      mirrorCount: 0,
      linkedPairCount: levelId >= 18 ? 1 : 0,
      countdownCount: 0,
      armorCount: 0,
    };
  }

  if (levelId <= 34) {
    const arrowCount = clampInt(randInt(rng, 15, 19) + sawtoothArrowDelta, 14, 20);
    const maxSpinners = Math.min(5, 1 + Math.floor((levelId - 26) / 4));
    const minSpinners = Math.min(maxSpinners, levelId >= 32 ? 2 : 1);
    return {
      rows: 5,
      cols: 5,
      arrowCount,
      frozenCount: levelId >= 32 ? randInt(rng, 1, 3) : 0,
      maxFrostLayer: 2,
      guaranteeFrost2: levelId >= 28,
      spinnerCount: clampInt(
        randInt(rng, minSpinners, maxSpinners) + (mod5 === 1 ? -1 : mod5 === 0 ? 1 : 0),
        1,
        5,
      ),
      keyPairCount: 0,
      lightningCount: 0,
      portalCount: 0,
      mirrorCount: 0,
      linkedPairCount: 1,
      countdownCount: levelId >= 30 ? 1 : 0,
      armorCount: 0,
    };
  }

  if (levelId <= 45) {
    const arrowCount = clampInt(randInt(rng, 20, 25) + sawtoothArrowDelta, 18, 26);
    return {
      rows: 6,
      cols: 6,
      arrowCount,
      frozenCount: clampInt(randInt(rng, 2, 4) + sawtoothHazardDelta, 1, 5),
      maxFrostLayer: 2,
      guaranteeFrost2: true,
      spinnerCount: clampInt(randInt(rng, 2, 4) + (mod5 === 1 ? -1 : mod5 === 0 ? 1 : 0), 1, 5),
      keyPairCount: 0,
      lightningCount: mod5 === 0 ? 2 : randInt(rng, 1, 2),
      portalCount: 0,
      mirrorCount: levelId === 45 ? 1 : 0,
      linkedPairCount: 1,
      countdownCount: randInt(rng, 1, 2),
      armorCount: levelId >= 40 ? 1 : 0,
    };
  }

  if (levelId <= 54) {
    const arrowCount = clampInt(randInt(rng, 20, 24) + sawtoothArrowDelta, 18, 25);
    const keyPairCount = levelId <= 50 && mod5 === 1 ? 1 : randInt(rng, 1, 2);
    return {
      rows: 6,
      cols: 6,
      arrowCount,
      frozenCount: clampInt(randInt(rng, 2, 4) + sawtoothHazardDelta, 1, 5),
      maxFrostLayer: 2,
      guaranteeFrost2: true,
      spinnerCount: clampInt(randInt(rng, 1, 4) + (mod5 === 1 ? -1 : mod5 === 0 ? 1 : 0), 1, 4),
      keyPairCount,
      lightningCount: mod5 === 0 ? 2 : randInt(rng, 1, 2),
      portalCount: 0,
      mirrorCount: levelId <= 48 ? 1 : randInt(rng, 1, 2),
      linkedPairCount: 1,
      countdownCount: randInt(rng, 1, 2),
      armorCount: levelId >= 50 ? randInt(rng, 1, 2) : 1,
    };
  }

  if (levelId <= 70) {
    const size = levelId <= 57 ? 6 : 7;
    const baseArrows = size === 6 ? randInt(rng, 20, 24) : randInt(rng, 25, 31);
    const arrowCount =
      size === 6
        ? clampInt(baseArrows + sawtoothArrowDelta, 18, 25)
        : clampInt(baseArrows + sawtoothArrowDelta, 23, 33);
    const keyPairCount = levelId === 55 ? 1 : randInt(rng, 1, 2);
    return {
      rows: size,
      cols: size,
      arrowCount,
      frozenCount: clampInt(randInt(rng, 2, 4) + sawtoothHazardDelta, 1, 5),
      maxFrostLayer: 2,
      guaranteeFrost2: true,
      spinnerCount: clampInt(randInt(rng, 1, 4) + (mod5 === 1 ? -1 : mod5 === 0 ? 1 : 0), 1, 4),
      keyPairCount,
      lightningCount: mod5 === 0 ? 2 : randInt(rng, 1, 2),
      portalCount: 1,
      mirrorCount: randInt(rng, 1, 2),
      linkedPairCount: 1,
      countdownCount: randInt(rng, 1, 2),
      armorCount: randInt(rng, 1, 2),
    };
  }

  const size = levelId <= 85 ? 7 : 8;
  const baseArrows = size === 7 ? randInt(rng, 26, 32) : randInt(rng, 32, 40);
  const arrowCount =
    size === 7
      ? clampInt(baseArrows + sawtoothArrowDelta, 24, 34)
      : clampInt(baseArrows + sawtoothArrowDelta, 30, 42);
  return {
    rows: size,
    cols: size,
    arrowCount,
    frozenCount: clampInt(randInt(rng, 3, 5) + sawtoothHazardDelta, 2, 6),
    maxFrostLayer: 2,
    guaranteeFrost2: true,
    spinnerCount: clampInt(randInt(rng, 2, 5) + (mod5 === 1 ? -1 : mod5 === 0 ? 1 : 0), 1, 5),
    keyPairCount: size === 8 ? randInt(rng, 2, 3) : 2,
    lightningCount: mod5 === 0 ? 2 : randInt(rng, 1, 2),
    portalCount: 1,
    mirrorCount: randInt(rng, 1, 2),
    linkedPairCount: 1,
    countdownCount: randInt(rng, 1, 2),
    armorCount: randInt(rng, 1, 2),
  };
}

function findUnvisitedPortal(
  portals: readonly PortalPair[],
  row: number,
  col: number,
  visited: Set<number>,
): { portal: PortalPair; destRow: number; destCol: number } | null {
  for (const portal of portals) {
    if (visited.has(portal.id)) {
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
  for (const mirror of mirrors) {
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
): {
  clear: boolean;
  emptyCellsInRay: number;
  usedPortal: boolean;
  usedMirror: boolean;
  rayCells: Set<number>;
} {
  let dir: Direction = initialDir;
  let [dr, dc] = DIRECTION_DELTAS[dir];
  let r = startRow + dr;
  let c = startCol + dc;
  let emptyCellsInRay = 0;
  let usedPortal = false;
  let usedMirror = false;
  const visitedPortals = portals.length > 0 ? new Set<number>() : null;
  const visitedStates = mirrors.length > 0 ? new Set<number>() : null;
  const rayCells = new Set<number>();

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
    rayCells.add(cellIdx);
    emptyCellsInRay += 1;

    if (mirrors.length > 0) {
      const mirror = findGeneratorMirror(mirrors, r, c);
      if (mirror) {
        usedMirror = true;
        dir = reflectDirection(dir, mirror.kind);
        [dr, dc] = DIRECTION_DELTAS[dir];
      }
    }

    if (visitedPortals) {
      const hit = findUnvisitedPortal(portals, r, c, visitedPortals);
      if (hit) {
        visitedPortals.add(hit.portal.id);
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
        rayCells.add(r * cols + c);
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

function buildReversePeelBoard(spec: LevelSpec, rng: () => number): BoardState | null {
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

  // Track cells lying along exit rays of already-placed later arrows (so earlier tiles/seals can block them)
  const laterRayCounts = new Int16Array(rows * cols);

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

  for (let step = arrowCount - 1; step >= 0; step--) {
    const candidates: Array<{
      row: number;
      col: number;
      dir: Direction;
      score: number;
      rayCells: Set<number>;
    }> = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (occupied[r][c] || portalReserved[r][c]) {
          continue;
        }
        const blockScore = laterRayCounts[r * cols + c];
        for (const dir of DIRECTIONS) {
          const { clear, emptyCellsInRay, usedPortal, usedMirror, rayCells } = traceGeneratorRay(
            occupied,
            rows,
            cols,
            r,
            c,
            dir,
            portals,
            mirrors,
          );
          if (!clear) {
            continue;
          }
          const score =
            blockScore * 5 +
            Math.min(emptyCellsInRay, 3) +
            (usedPortal ? 6 : 0) +
            (usedMirror ? 5 : 0) +
            rng() * 2.5;
          candidates.push({ row: r, col: c, dir, score, rayCells });
        }
      }
    }

    if (candidates.length === 0) {
      return null;
    }

    candidates.sort((a, b) => b.score - a.score);
    const pickPool = Math.min(candidates.length, 4);
    const chosen = candidates[Math.floor(rng() * pickPool)];

    occupied[chosen.row][chosen.col] = true;
    const keyColor = keyStepToColor.get(step) ?? null;

    placedArrows.push({
      step,
      row: chosen.row,
      col: chosen.col,
      exitDir: chosen.dir,
      keyColor,
    });

    for (const cellIndex of chosen.rayCells) {
      laterRayCounts[cellIndex] += 1;
    }

    // Place matching Seal immediately so earlier steps (< step) avoid blocking on it,
    // while later steps (> step) may be blocked by it until this Key exits.
    if (keyColor !== null) {
      const ownRay = chosen.rayCells;
      const sealCandidates: Array<{ row: number; col: number; score: number }> = [];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cellIndex = r * cols + c;
          if (occupied[r][c] || portalReserved[r][c] || ownRay.has(cellIndex)) {
            continue;
          }
          const blocksLater = laterRayCounts[cellIndex];
          sealCandidates.push({
            row: r,
            col: c,
            score: blocksLater * 10 + rng(),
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
  let nextId = 1;

  for (const arrow of placedArrows) {
    const isSpinner = spinnerSteps.has(arrow.step);
    const initialDir = isSpinner
      ? rotateCWCount(arrow.exitDir, 4 - (arrow.step % 4))
      : arrow.exitDir;
    const color = arrow.keyColor ?? TILE_COLORS[Math.floor(rng() * TILE_COLORS.length)];

    const tile: TileState = {
      id: nextId++,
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
  return resultBoard;
}

interface ReplayTrace {
  statesBefore: BoardState[];
  tileClearStep: Map<number, number>;
}

function traceSolutionReplay(board: BoardState, solution: readonly number[]): ReplayTrace | null {
  const statesBefore: BoardState[] = [];
  const tileClearStep = new Map<number, number>();
  let current = board;

  for (let stepIdx = 0; stepIdx < solution.length; stepIdx++) {
    statesBefore.push(current);
    const id = solution[stepIdx];
    const outcome = applyTileTap(current, id);
    if (outcome.status !== 'cleared') {
      return null;
    }
    tileClearStep.set(id, stepIdx);
    if (outcome.linkedClearedId !== null) {
      tileClearStep.set(outcome.linkedClearedId, stepIdx);
    }
    current = outcome.nextBoard;
  }

  return { statesBefore, tileClearStep };
}

function enrichBoardWithTacticalMechanics(
  board: BoardState,
  baseSolution: number[],
  spec: LevelSpec,
  rng: () => number,
): BoardState | null {
  if (spec.linkedPairCount <= 0 && spec.countdownCount <= 0 && spec.armorCount <= 0) {
    return board;
  }

  let working = cloneBoard(board);
  let currentSolution = baseSolution;
  const arrowCount = working.tiles.filter((t) => t.kind === 'arrow').length;

  // 1. Song Liên Tiễn (Linked Twin Pair, L18+): pick 2 non-frozen, non-spinner arrows mutually clearable at a wave step
  if (spec.linkedPairCount > 0) {
    const trace = traceSolutionReplay(working, currentSolution);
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

    for (let stepIdx = 0; stepIdx < trace.statesBefore.length; stepIdx++) {
      const state = trace.statesBefore[stepIdx];
      const spinnersLeft = state.tiles.filter((t) => t.spinner).length;
      const frozenLeft = state.tiles.filter((t) => t.frozen > 0).length;
      const penalty = spinnersLeft * 10 + frozenLeft;
      const clearableEligible: TileState[] = [];
      for (const tile of state.tiles) {
        const orig = baseTileById.get(tile.id);
        if (
          orig &&
          orig.kind === 'arrow' &&
          orig.frozen === 0 &&
          !orig.spinner &&
          !orig.keyColor &&
          orig.linkedId == null &&
          isTileClearable(state, tile.id)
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
      if (splicedSol && traceSolutionReplay(cand, splicedSol) !== null) {
        working = cand;
        currentSolution = splicedSol;
        linkedPlaced = true;
        break;
      }

      const sol = solveBoard(cand, 300);
      if (sol !== null) {
        working = cand;
        currentSolution = sol;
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
    const trace = traceSolutionReplay(working, currentSolution);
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
      if (traceSolutionReplay(cand, currentSolution) !== null) {
        working = cand;
        placedArmor += 1;
      }
    }

    if (placedArmor < 1) {
      return null;
    }
  }

  // 3. Tâm Ma Đếm Ngược (Countdown Core, L30+): countdown = clamp(stepIdx + 3, 5, 9) guaranteeing >= 2-3 moves buffer
  if (spec.countdownCount > 0) {
    const trace = traceSolutionReplay(working, currentSolution);
    if (!trace) {
      return null;
    }

    const candidates: Array<{ id: number; stepIdx: number; tier: number; tie: number }> = [];
    for (const tile of working.tiles) {
      if (
        tile.kind !== 'arrow' ||
        tile.linkedId != null ||
        (tile.armor ?? 0) > 0 ||
        tile.countdown != null
      ) {
        continue;
      }
      const stepIdx = trace.tileClearStep.get(tile.id);
      if (stepIdx === undefined || stepIdx > 7) {
        continue;
      }
      const tier = stepIdx >= 2 && stepIdx <= 6 ? 0 : stepIdx === 1 || stepIdx === 7 ? 1 : 2;
      candidates.push({ id: tile.id, stepIdx, tier, tie: rng() });
    }

    candidates.sort((a, b) => (a.tier !== b.tier ? a.tier - b.tier : a.tie - b.tie));

    let placedCountdown = 0;
    for (const pick of candidates) {
      if (placedCountdown >= spec.countdownCount) {
        break;
      }
      const target = working.tiles.find((t) => t.id === pick.id);
      if (!target) {
        continue;
      }
      target.countdown = Math.max(5, Math.min(9, pick.stepIdx + 3));
      placedCountdown += 1;
    }

    if (placedCountdown < 1) {
      return null;
    }
  }

  // Final solver guarantee check on the enriched board (strictly within <= 1500 <= 6000 nodes)
  if (solveBoard(working, 1500) === null) {
    return null;
  }

  return working;
}

function buildVerifiedBoard(
  baseSeed: number,
  specFactory: (attemptRng: () => number) => LevelSpec,
): {
  seed: number;
  board: BoardState;
} {
  const maxAttempts = 40;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const attemptSeed = (baseSeed + Math.imul(attempt, 2654435761)) >>> 0;
    const rng = mulberry32(attemptSeed);
    const spec = specFactory(rng);
    const board = buildReversePeelBoard(spec, rng);
    if (!board) {
      continue;
    }
    const baseSolution = solveBoard(board, 1200);
    if (baseSolution === null) {
      continue;
    }
    const enriched = enrichBoardWithTacticalMechanics(board, baseSolution, spec, rng);
    if (enriched !== null) {
      return { seed: attemptSeed, board: enriched };
    }
  }

  // Deterministic low-branching fallback if high-spinner attempts ever exhaust 40 tries
  for (let fallback = 0; fallback < 40; fallback++) {
    const attemptSeed = (baseSeed + Math.imul(maxAttempts + fallback, 2654435761)) >>> 0;
    const rng = mulberry32(attemptSeed);
    const baseSpec = specFactory(rng);
    const safeSpec: LevelSpec = {
      ...baseSpec,
      spinnerCount: Math.min(baseSpec.spinnerCount, 1),
    };
    const board = buildReversePeelBoard(safeSpec, rng);
    if (!board) {
      continue;
    }
    const baseSolution = solveBoard(board, 2500);
    if (baseSolution === null) {
      continue;
    }
    const enriched = enrichBoardWithTacticalMechanics(board, baseSolution, safeSpec, rng);
    if (enriched !== null) {
      return { seed: attemptSeed, board: enriched };
    }
  }

  throw new Error(`Failed to generate solvable board for seed ${baseSeed}`);
}

/**
 * Generate a deterministic, solver-verified LevelDefinition for any levelId >= 1.
 * Levels 1-5 return cloned handcrafted onboarding levels.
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

  const baseSeed = seedForLevel(normalizedId);
  const { seed, board } = buildVerifiedBoard(baseSeed, (rng) => getSpecForLevel(normalizedId, rng));
  const isBossStage = normalizedId % 10 === 0;

  return {
    id: normalizedId,
    seed,
    board,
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
