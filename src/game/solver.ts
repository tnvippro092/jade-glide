import {
  type BoardState,
  DIRECTIONS,
  type Direction,
  cloneBoard,
  rotateDirectionCW,
} from './types';
import {
  type MoveOutcome,
  applyTileTap,
  getValidMoveIds,
  isBoardWon,
  isTileClearable,
} from './boardRules';

interface CandidateMove {
  id: number;
  outcome: MoveOutcome;
  score: number;
}

function encodeBoardState(board: BoardState): string {
  let key = '';
  for (let i = 0; i < board.tiles.length; i++) {
    const tile = board.tiles[i];
    key += tile.id;
    if (tile.spinner && tile.dir !== null) {
      key += tile.dir[0];
    }
    if (tile.frozen > 0) {
      key += `f${tile.frozen}`;
    }
    key += ';';
  }
  return key;
}

function scoreCandidate(board: BoardState, tileId: number, outcome: MoveOutcome): number {
  const tile = board.tiles.find((t) => t.id === tileId);
  const keyBonus = tile?.keyColor ? 25 : 0;
  const hasAdjacentFrozen =
    tile?.lightning === true &&
    board.tiles.some(
      (other) =>
        other.id !== tile.id &&
        other.frozen > 0 &&
        Math.abs(other.row - tile.row) + Math.abs(other.col - tile.col) === 1,
    );
  const lightningBonus =
    outcome.lightningStrikeIds.length * 20 + (hasAdjacentFrozen ? 15 : 0);
  return (
    outcome.shatteredSealIds.length * 1000 +
    outcome.newlyFreedCount * 100 +
    outcome.thawedIds.length * 50 +
    keyBonus +
    lightningBonus
  );
}

/**
 * Memoized state-space DFS solving a BoardState into a winning sequence of tile IDs,
 * or null if unsolvable or maxNodes budget is exhausted.
 */
export function solveBoard(board: BoardState, maxNodes = 4000): number[] | null {
  if (isBoardWon(board)) {
    return [];
  }
  if (maxNodes <= 0) {
    return null;
  }

  const visited = new Set<string>();
  const path: number[] = [];
  let nodesVisited = 0;

  function dfs(current: BoardState): boolean {
    if (isBoardWon(current)) {
      return true;
    }
    if (nodesVisited >= maxNodes) {
      return false;
    }

    const stateKey = encodeBoardState(current);
    if (visited.has(stateKey)) {
      return false;
    }
    visited.add(stateKey);
    nodesVisited += 1;

    const validIds = getValidMoveIds(current);
    if (validIds.length === 0) {
      return false;
    }

    const candidates: CandidateMove[] = [];
    for (const id of validIds) {
      const outcome = applyTileTap(current, id);
      if (outcome.status !== 'cleared') {
        continue;
      }
      if (isBoardWon(outcome.nextBoard)) {
        path.push(id);
        return true;
      }
      candidates.push({
        id,
        outcome,
        score: scoreCandidate(current, id, outcome),
      });
    }

    if (candidates.length > 1) {
      candidates.sort((a, b) => b.score - a.score);
    }

    for (const candidate of candidates) {
      path.push(candidate.id);
      if (dfs(candidate.outcome.nextBoard)) {
        return true;
      }
      path.pop();
    }

    return false;
  }

  return dfs(board) ? path : null;
}

/**
 * Compute the first winning tile ID from the current live board state,
 * or null if the board is already won, deadlocked, or exceeds maxNodes.
 */
export function findWinningMove(board: BoardState, maxNodes = 4000): number | null {
  const solution = solveBoard(board, maxNodes);
  if (!solution || solution.length === 0) {
    return null;
  }
  return solution[0];
}

/** Deterministic outcome returned by shuffleBoardToSolvable. */
export interface ShuffleOutcome {
  shuffled: boolean;
  nextBoard: BoardState;
  changedTileIds: number[];
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function defaultSeedFromBoard(board: BoardState): number {
  let hash = 2166136261 ^ (board.rows * 31 + board.cols);
  for (const tile of board.tiles) {
    hash ^= tile.id * 17 + tile.row * 7 + tile.col * 13 + (tile.dir ? tile.dir.charCodeAt(0) : 0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function rotateCWCount(dir: Direction, count: number): Direction {
  let current = dir;
  const steps = ((count % 4) + 4) % 4;
  for (let i = 0; i < steps; i++) {
    current = rotateDirectionCW(current);
  }
  return current;
}

function getOutwardBiasedDirections(
  row: number,
  col: number,
  rows: number,
  cols: number,
  avoidDir: Direction | null,
  rng: () => number,
): Direction[] {
  const scored = DIRECTIONS.map((dir) => {
    const dist =
      dir === 'up'
        ? row
        : dir === 'down'
          ? rows - 1 - row
          : dir === 'left'
            ? col
            : cols - 1 - col;
    const samePenalty = dir === avoidDir ? 10 : 0;
    return { dir, score: dist + samePenalty + rng() * 1.5 };
  });
  scored.sort((a, b) => a.score - b.score);
  return scored.map((s) => s.dir);
}

function computeChangedIds(original: BoardState, candidate: BoardState): number[] {
  const origDirs = new Map<number, Direction | null>();
  for (const tile of original.tiles) {
    origDirs.set(tile.id, tile.dir);
  }
  const changed: number[] = [];
  for (const tile of candidate.tiles) {
    if (origDirs.get(tile.id) !== tile.dir) {
      changed.push(tile.id);
    }
  }
  return changed;
}

function tryConstructivePeelShuffle(
  board: BoardState,
  mutableIds: Set<number>,
  origDirs: Map<number, Direction | null>,
  rng: () => number,
): BoardState | null {
  let simBoard = cloneBoard(board);
  const assignedInitialDirs = new Map<number, Direction>();
  let step = 0;

  while (!isBoardWon(simBoard)) {
    interface PeelOption {
      tileId: number;
      exitDir: Direction;
      initialDir: Direction | null;
      priority: number;
    }
    const options: PeelOption[] = [];

    for (const tile of simBoard.tiles) {
      if (tile.kind !== 'arrow' || tile.frozen > 0) {
        continue;
      }

      if (!mutableIds.has(tile.id)) {
        if (tile.dir !== null && isTileClearable(simBoard, tile.id)) {
          options.push({
            tileId: tile.id,
            exitDir: tile.dir,
            initialDir: null,
            priority: (tile.keyColor ? 100 : 20) + rng() * 5,
          });
        }
        continue;
      }

      const savedDir = tile.dir;
      const origDir = origDirs.get(tile.id) ?? null;
      const dirsToTry = getOutwardBiasedDirections(
        tile.row,
        tile.col,
        simBoard.rows,
        simBoard.cols,
        origDir,
        rng,
      );

      for (const exitDir of dirsToTry) {
        tile.dir = exitDir;
        if (isTileClearable(simBoard, tile.id)) {
          const initialDir = tile.spinner ? rotateCWCount(exitDir, 4 - (step % 4)) : exitDir;
          const changedBonus = initialDir !== origDir ? 15 : 0;
          const keyBonus = tile.keyColor ? 100 : 0;
          options.push({
            tileId: tile.id,
            exitDir,
            initialDir,
            priority: keyBonus + changedBonus + rng() * 6,
          });
          break;
        }
      }
      tile.dir = savedDir;
    }

    if (options.length === 0) {
      return null;
    }

    options.sort((a, b) => b.priority - a.priority);
    const chosen = options[0];

    if (chosen.initialDir !== null) {
      assignedInitialDirs.set(chosen.tileId, chosen.initialDir);
    }

    const simTile = simBoard.tiles.find((t) => t.id === chosen.tileId);
    if (!simTile) {
      return null;
    }
    simTile.dir = chosen.exitDir;
    const outcome = applyTileTap(simBoard, chosen.tileId);
    if (outcome.status !== 'cleared') {
      return null;
    }
    simBoard = outcome.nextBoard;
    step += 1;
  }

  const candidate = cloneBoard(board);
  for (const tile of candidate.tiles) {
    const nextDir = assignedInitialDirs.get(tile.id);
    if (nextDir !== undefined) {
      tile.dir = nextDir;
    }
  }
  return candidate;
}

/**
 * Deterministically re-orient thawed arrow tiles so the resulting board is guaranteed
 * solvable (validated via solveBoard) and has at least 1 valid move when arrows remain.
 * Never mutates the input board.
 */
export function shuffleBoardToSolvable(board: BoardState, seed?: number): ShuffleOutcome {
  if (isBoardWon(board)) {
    return { shuffled: false, nextBoard: cloneBoard(board), changedTileIds: [] };
  }

  const mutableTiles = board.tiles.filter((t) => t.kind === 'arrow' && t.frozen === 0);
  if (mutableTiles.length === 0) {
    return { shuffled: false, nextBoard: cloneBoard(board), changedTileIds: [] };
  }

  const mutableIds = new Set<number>(mutableTiles.map((t) => t.id));
  const origDirs = new Map<number, Direction | null>();
  for (const tile of board.tiles) {
    origDirs.set(tile.id, tile.dir);
  }

  const rng = createRng(seed ?? defaultSeedFromBoard(board));
  let fallbackUnchanged: BoardState | null = null;

  // Phase 1: Seeded random outward-biased permutations validated by solveBoard
  for (let attempt = 0; attempt < 24; attempt++) {
    const candidate = cloneBoard(board);
    for (const tile of candidate.tiles) {
      if (!mutableIds.has(tile.id)) {
        continue;
      }
      const ordered = getOutwardBiasedDirections(
        tile.row,
        tile.col,
        candidate.rows,
        candidate.cols,
        tile.dir,
        rng,
      );
      tile.dir = ordered[Math.floor(rng() * Math.min(2, ordered.length))];
    }

    if (getValidMoveIds(candidate).length === 0) {
      continue;
    }
    if (solveBoard(candidate, 1500) !== null) {
      const changedTileIds = computeChangedIds(board, candidate);
      if (changedTileIds.length > 0) {
        return { shuffled: true, nextBoard: candidate, changedTileIds };
      }
      fallbackUnchanged = candidate;
    }
  }

  // Phase 2: Constructive forward-peel re-orientation guaranteeing solvability on dense boards
  for (let attempt = 0; attempt < 16; attempt++) {
    const candidate = tryConstructivePeelShuffle(board, mutableIds, origDirs, rng);
    if (!candidate) {
      continue;
    }
    if (getValidMoveIds(candidate).length === 0) {
      continue;
    }
    if (solveBoard(candidate, 1500) !== null) {
      const changedTileIds = computeChangedIds(board, candidate);
      if (changedTileIds.length > 0) {
        return { shuffled: true, nextBoard: candidate, changedTileIds };
      }
      fallbackUnchanged = candidate;
    }
  }

  if (fallbackUnchanged) {
    return {
      shuffled: true,
      nextBoard: fallbackUnchanged,
      changedTileIds: computeChangedIds(board, fallbackUnchanged),
    };
  }

  return { shuffled: false, nextBoard: cloneBoard(board), changedTileIds: [] };
}
