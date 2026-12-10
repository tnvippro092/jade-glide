import {
  type BoardState,
  DIRECTIONS,
  type Direction,
  type LevelDefinition,
  type TileColor,
  type TileState,
  cloneBoard,
  rotateDirectionCW,
} from './types';
import { solveBoard } from './solver';
import { ONBOARDING_LEVELS } from './onboardingLevels';

const TILE_COLORS: readonly TileColor[] = ['jade', 'azure', 'gold', 'violet'] as const;

const DIRECTION_DELTAS: Record<Direction, readonly [number, number]> = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
};

interface LevelSpec {
  rows: number;
  cols: number;
  arrowCount: number;
  frozenCount: number;
  maxFrostLayer: 1 | 2;
  spinnerCount: number;
  keyPairCount: number;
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

function getSpecForLevel(levelId: number, rng: () => number): LevelSpec {
  if (levelId <= 10) {
    const size = levelId <= 7 ? 4 : 5;
    const arrowCount = size === 4 ? randInt(rng, 8, 11) : randInt(rng, 13, 16);
    return {
      rows: size,
      cols: size,
      arrowCount,
      frozenCount: 0,
      maxFrostLayer: 1,
      spinnerCount: 0,
      keyPairCount: 0,
    };
  }

  if (levelId <= 25) {
    const size = levelId <= 17 ? 5 : 6;
    const arrowCount = size === 5 ? randInt(rng, 14, 18) : randInt(rng, 19, 23);
    return {
      rows: size,
      cols: size,
      arrowCount,
      frozenCount: randInt(rng, 2, levelId <= 16 ? 4 : 6),
      maxFrostLayer: levelId >= 15 ? 2 : 1,
      spinnerCount: 0,
      keyPairCount: 0,
    };
  }

  if (levelId <= 45) {
    const size = levelId <= 34 ? 5 : 6;
    const arrowCount = size === 5 ? randInt(rng, 15, 19) : randInt(rng, 20, 25);
    const maxSpinners = Math.min(5, 1 + Math.floor((levelId - 26) / 4));
    const minSpinners = Math.min(maxSpinners, levelId >= 32 ? 2 : 1);
    return {
      rows: size,
      cols: size,
      arrowCount,
      frozenCount: levelId >= 32 ? randInt(rng, 1, 3) : 0,
      maxFrostLayer: 2,
      spinnerCount: randInt(rng, minSpinners, maxSpinners),
      keyPairCount: 0,
    };
  }

  if (levelId <= 70) {
    const size = levelId <= 57 ? 6 : 7;
    const arrowCount = size === 6 ? randInt(rng, 20, 24) : randInt(rng, 25, 31);
    const keyPairCount = levelId <= 55 ? 1 : 2;
    return {
      rows: size,
      cols: size,
      arrowCount,
      frozenCount: randInt(rng, 2, 4),
      maxFrostLayer: 2,
      spinnerCount: randInt(rng, 1, 4),
      keyPairCount,
    };
  }

  const size = levelId <= 85 ? 7 : 8;
  const arrowCount = size === 7 ? randInt(rng, 26, 32) : randInt(rng, 32, 40);
  return {
    rows: size,
    cols: size,
    arrowCount,
    frozenCount: randInt(rng, 3, 5),
    maxFrostLayer: 2,
    spinnerCount: randInt(rng, 2, 5),
    keyPairCount: size === 8 ? randInt(rng, 2, 3) : 2,
  };
}

function isRayClear(
  occupied: boolean[][],
  rows: number,
  cols: number,
  startRow: number,
  startCol: number,
  dir: Direction,
): { clear: boolean; emptyCellsInRay: number } {
  const [dr, dc] = DIRECTION_DELTAS[dir];
  let r = startRow + dr;
  let c = startCol + dc;
  let emptyCellsInRay = 0;

  while (r >= 0 && r < rows && c >= 0 && c < cols) {
    if (occupied[r][c]) {
      return { clear: false, emptyCellsInRay: 0 };
    }
    emptyCellsInRay += 1;
    r += dr;
    c += dc;
  }

  return { clear: true, emptyCellsInRay };
}

function collectRayCells(
  rows: number,
  cols: number,
  startRow: number,
  startCol: number,
  dir: Direction,
): Set<number> {
  const cells = new Set<number>();
  const [dr, dc] = DIRECTION_DELTAS[dir];
  let r = startRow + dr;
  let c = startCol + dc;
  while (r >= 0 && r < rows && c >= 0 && c < cols) {
    cells.add(r * cols + c);
    r += dr;
    c += dc;
  }
  return cells;
}

function buildReversePeelBoard(spec: LevelSpec, rng: () => number): BoardState | null {
  const { rows, cols, arrowCount, frozenCount, maxFrostLayer, spinnerCount, keyPairCount } = spec;
  const occupied: boolean[][] = Array.from({ length: rows }, () => Array<boolean>(cols).fill(false));

  // Track cells lying along exit rays of already-placed later arrows (so earlier tiles/seals can block them)
  const laterRayCounts = new Int16Array(rows * cols);

  // Assign key steps in the first 60% of forward play so seals can meaningfully block later arrows
  const colors = shuffleInPlace([...TILE_COLORS], rng);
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
    const candidates: Array<{ row: number; col: number; dir: Direction; score: number }> = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (occupied[r][c]) {
          continue;
        }
        const blockScore = laterRayCounts[r * cols + c];
        for (const dir of DIRECTIONS) {
          const { clear, emptyCellsInRay } = isRayClear(occupied, rows, cols, r, c, dir);
          if (!clear) {
            continue;
          }
          const score = blockScore * 5 + Math.min(emptyCellsInRay, 3) + rng() * 2.5;
          candidates.push({ row: r, col: c, dir, score });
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

    for (const cellIndex of collectRayCells(rows, cols, chosen.row, chosen.col, chosen.dir)) {
      laterRayCounts[cellIndex] += 1;
    }

    // Place matching Seal immediately so earlier steps (< step) avoid blocking on it,
    // while later steps (> step) may be blocked by it until this Key exits.
    if (keyColor !== null) {
      const ownRay = collectRayCells(rows, cols, chosen.row, chosen.col, chosen.dir);
      const sealCandidates: Array<{ row: number; col: number; score: number }> = [];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cellIndex = r * cols + c;
          if (occupied[r][c] || ownRay.has(cellIndex)) {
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
    for (let i = 0; i < frozenCount && i < eligibleFrozen.length; i++) {
      const step = eligibleFrozen[i];
      const layer = maxFrostLayer === 2 && step >= 2 && rng() < 0.5 ? 2 : 1;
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

  const tiles: TileState[] = [];
  let nextId = 1;

  for (const arrow of placedArrows) {
    const isSpinner = spinnerSteps.has(arrow.step);
    const initialDir = isSpinner
      ? rotateCWCount(arrow.exitDir, 4 - (arrow.step % 4))
      : arrow.exitDir;
    const color = arrow.keyColor ?? TILE_COLORS[Math.floor(rng() * TILE_COLORS.length)];

    tiles.push({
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
    });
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

  return { rows, cols, tiles };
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
    if (solveBoard(board, 6000) !== null) {
      return { seed: attemptSeed, board };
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
    if (board && solveBoard(board, 6000) !== null) {
      return { seed: attemptSeed, board };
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

  return {
    id: normalizedId,
    seed,
    board,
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
      spinnerCount: randInt(rng, 2, 3),
      keyPairCount: size === 5 ? 1 : randInt(rng, 1, 2),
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
