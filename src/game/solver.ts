import { type BoardState } from './types';
import {
  type MoveOutcome,
  applyTileTap,
  getValidMoveIds,
  isBoardWon,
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
