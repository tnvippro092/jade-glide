import { describe, it, expect } from 'vitest';
import { type BoardState, type TileState } from '../src/game/types';
import { applyTileTap, isBoardWon, isDeadlocked } from '../src/game/boardRules';
import { solveBoard, findWinningMove, shuffleBoardToSolvable } from '../src/game/solver';

function makeTile(overrides: Partial<TileState> & { id: number; row: number; col: number }): TileState {
  return {
    dir: 'up',
    color: 'jade',
    kind: 'arrow',
    frozen: 0,
    spinner: false,
    keyColor: null,
    sealColor: null,
    ...overrides,
  };
}

function replaySolution(board: BoardState, moveIds: number[]): BoardState {
  let current = board;
  for (const id of moveIds) {
    const outcome = applyTileTap(current, id);
    expect(outcome.status).toBe('cleared');
    current = outcome.nextBoard;
  }
  return current;
}

describe('solver', () => {
  it('solves a combined board with frozen, spinner, and key/seal mechanics', () => {
    // Step analysis:
    // - Tile 1 (0,0) 'up': gold key, exits immediately -> shatters Seal 5 at (2,1), thaws Tile 2 (1->0), rotates Spinner 3 ('left' -> 'up')
    // - After Tile 1:
    //   - Tile 2 (0,1) 'up' frozen:0 -> clear!
    //   - Spinner 3 (1,1) 'up' -> blocked by Tile 2 until Tile 2 exits!
    //   - Tile 4 (2,0) 'right' -> was blocked by Seal 5 at (2,1), now clear!
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up', color: 'gold', keyColor: 'gold' }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'up', frozen: 1 }),
        makeTile({ id: 3, row: 1, col: 1, dir: 'left', spinner: true }),
        makeTile({ id: 4, row: 2, col: 0, dir: 'right' }),
        makeTile({ id: 5, row: 2, col: 1, dir: null, color: 'gold', kind: 'seal', sealColor: 'gold' }),
      ],
    };

    const solution = solveBoard(board);
    expect(solution).not.toBeNull();
    expect(solution!.length).toBe(4);
    expect(solution![0]).toBe(1);

    const endBoard = replaySolution(board, solution!);
    expect(isBoardWon(endBoard)).toBe(true);
  });

  it('avoids deceptive dead-end move and finds true winning move via findWinningMove', () => {
    // At start:
    // - Tile 1 at (0,0) pointing 'up' is clear.
    // - Tile 2 at (1,1) is a spinner pointing 'up' (clear).
    // - Seal 3 at (1,2) blocks 'right' from (1,1).
    // If player taps Tile 1 first: Tile 2 rotates 'up' -> 'right' into Seal 3 => DEADLOCK!
    // If player taps Tile 2 first: Tile 2 exits, then Tile 1 exits => WIN!
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
        makeTile({ id: 2, row: 1, col: 1, dir: 'up', spinner: true }),
        makeTile({ id: 3, row: 1, col: 2, dir: null, color: 'azure', kind: 'seal', sealColor: 'azure' }),
      ],
    };

    const bestFirst = findWinningMove(board);
    expect(bestFirst).toBe(2);

    const solution = solveBoard(board);
    expect(solution).toEqual([2, 1]);
  });

  it('returns null from solveBoard and findWinningMove on a deadlocked live board', () => {
    const deadlockedBoard: BoardState = {
      rows: 2,
      cols: 2,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'right' }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'left' }),
      ],
    };

    expect(isDeadlocked(deadlockedBoard)).toBe(true);
    expect(solveBoard(deadlockedBoard)).toBeNull();
    expect(findWinningMove(deadlockedBoard)).toBeNull();
  });

  it('respects maxNodes budget and returns [] for an already won board', () => {
    const wonBoard: BoardState = {
      rows: 2,
      cols: 2,
      tiles: [],
    };
    expect(solveBoard(wonBoard)).toEqual([]);
    expect(findWinningMove(wonBoard)).toBeNull();

    const simpleBoard: BoardState = {
      rows: 2,
      cols: 2,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
        makeTile({ id: 2, row: 1, col: 0, dir: 'up' }),
      ],
    };
    expect(solveBoard(simpleBoard, 1)).toBeNull();
  });

  it('solves an 8x8 multi-mechanic board quickly within default maxNodes', () => {
    const tiles: TileState[] = [];
    let id = 1;
    // 24 arrow tiles in clean dependency layers + 2 key/seal pairs + 2 frozen + 2 spinners
    tiles.push(makeTile({ id: id++, row: 0, col: 0, dir: 'up', color: 'gold', keyColor: 'gold' }));
    tiles.push(makeTile({ id: id++, row: 0, col: 7, dir: 'right', color: 'azure', keyColor: 'azure' }));
    tiles.push(makeTile({ id: id++, row: 3, col: 3, dir: null, color: 'gold', kind: 'seal', sealColor: 'gold' }));
    tiles.push(makeTile({ id: id++, row: 4, col: 4, dir: null, color: 'azure', kind: 'seal', sealColor: 'azure' }));
    tiles.push(makeTile({ id: id++, row: 3, col: 2, dir: 'right', frozen: 1 }));
    tiles.push(makeTile({ id: id++, row: 4, col: 3, dir: 'right', frozen: 2 }));
    tiles.push(makeTile({ id: id++, row: 1, col: 1, dir: 'up', spinner: true }));
    tiles.push(makeTile({ id: id++, row: 6, col: 6, dir: 'down', spinner: true }));

    // Fill outer ring arrows pointing outward so all clear cleanly
    for (let c = 1; c <= 6; c++) {
      tiles.push(makeTile({ id: id++, row: 0, col: c, dir: 'up' }));
      tiles.push(makeTile({ id: id++, row: 7, col: c, dir: 'down' }));
    }
    for (let r = 1; r <= 6; r++) {
      tiles.push(makeTile({ id: id++, row: r, col: 0, dir: 'left' }));
      tiles.push(makeTile({ id: id++, row: r, col: 7, dir: 'right' }));
    }

    const board: BoardState = { rows: 8, cols: 8, tiles };
    const start = performance.now();
    const solution = solveBoard(board);
    const elapsedMs = performance.now() - start;

    expect(solution).not.toBeNull();
    expect(elapsedMs).toBeLessThan(100);
    const endBoard = replaySolution(board, solution!);
    expect(isBoardWon(endBoard)).toBe(true);
  });

  it('solves a board combining Twin Portals and Chain Lightning', () => {
    // Tile 1 (1,0) 'right' lightning:true -> ray hits portal a=(1,1) -> warps to b=(0,2) -> exits right!
    // Clearing Tile 1 thaws Tile 2 at (2,0) (frozen:2 -> global -1 -> lightning -1 -> 0!)
    // Tile 3 at (1,2) is blocked on 'up' by b=(0,2)? No, b is empty, Tile 3 'up' exits via b=(0,2)->a=(1,1)??
    // Let's make Tile 3 at (2,1) 'up': ray hits a=(1,1) -> warps to b=(0,2) -> off top edge!
    // Seal 4 at (1,2) blocks Tile 1's straight path if portal weren't there; Tile 2 is gold key that shatters Seal 4.
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 1, col: 0, dir: 'right', lightning: true }),
        makeTile({ id: 2, row: 2, col: 0, dir: 'down', color: 'gold', frozen: 2, keyColor: 'gold' }),
        makeTile({ id: 3, row: 2, col: 1, dir: 'up' }),
        makeTile({ id: 4, row: 1, col: 2, dir: null, color: 'gold', kind: 'seal', sealColor: 'gold' }),
      ],
      portals: [
        {
          id: 1,
          a: { row: 1, col: 1 },
          b: { row: 0, col: 2 },
          color: 'azure',
        },
      ],
    };

    const firstMove = findWinningMove(board);
    expect(firstMove).toBe(1);

    const solution = solveBoard(board);
    expect(solution).not.toBeNull();
    expect(solution![0]).toBe(1);

    const endBoard = replaySolution(board, solution!);
    expect(isBoardWon(endBoard)).toBe(true);
  });

  it('solves combined Linked Twins, Armored Core, Boss Lock, and prioritizes urgent Countdown Core', () => {
    // Tile 1 (0,0) 'up' urgent countdown: 1 -> +350 priority, picked first by findWinningMove!
    // Tile 2 (0,1) 'up' (adjacent to Armored Tile 4 at (1,1) -> +120)
    // Tile 3 (1,0) 'left' (adjacent to Armored Tile 4 at (1,1) -> +120)
    // Tile 4 (1,1) 'up' armor: 2 (cracked by Tile 2 & Tile 3; clearing Tile 4 unlocks Boss-Locked Tile 5 at (2,1)!)
    // Tile 5 (2,1) 'down' bossLocked: true, linkedId: 6
    // Tile 6 (2,2) 'down' linkedId: 5
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up', countdown: 1 }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
        makeTile({ id: 3, row: 1, col: 0, dir: 'left' }),
        makeTile({ id: 4, row: 1, col: 1, dir: 'up', armor: 2 }),
        makeTile({ id: 5, row: 2, col: 1, dir: 'down', bossLocked: true, linkedId: 6 }),
        makeTile({ id: 6, row: 2, col: 2, dir: 'down', linkedId: 5 }),
      ],
    };

    const bestFirst = findWinningMove(board);
    expect(bestFirst).toBe(1);

    const solution = solveBoard(board);
    expect(solution).not.toBeNull();
    // 6 arrows with 1 linked pair -> 5 moves total
    expect(solution).toHaveLength(5);
    const endBoard = replaySolution(board, solution!);
    expect(isBoardWon(endBoard)).toBe(true);
  });

  it('preserves armor, countdown, bossLocked, and linked pairs in shuffleBoardToSolvable (unlinking only as fallback)', () => {
    // Deadlocked board with armor, countdown, bossLocked, and a solvable linked pair
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'right', countdown: 6 }),
        makeTile({ id: 2, row: 0, col: 2, dir: 'left', linkedId: 3 }),
        makeTile({ id: 3, row: 2, col: 2, dir: 'up', linkedId: 2 }),
        makeTile({ id: 4, row: 1, col: 0, dir: 'up', armor: 1 }),
        makeTile({ id: 5, row: 2, col: 0, dir: 'up', bossLocked: true }),
      ],
    };

    const outcome = shuffleBoardToSolvable(board, 999);
    expect(outcome.shuffled).toBe(true);
    expect(solveBoard(outcome.nextBoard, 1500)).not.toBeNull();
    expect(outcome.nextBoard.tiles.find((t) => t.id === 1)?.countdown).toBe(6);
    expect(outcome.nextBoard.tiles.find((t) => t.id === 4)?.armor).toBe(1);
    expect(outcome.nextBoard.tiles.find((t) => t.id === 5)?.bossLocked).toBe(true);
    // Linked pair preserved when solvable
    expect(outcome.nextBoard.tiles.find((t) => t.id === 2)?.linkedId).toBe(3);
    expect(outcome.nextBoard.tiles.find((t) => t.id === 3)?.linkedId).toBe(2);

    // Emergency fallback: frozen tile 2 is linked to thawed tile 1 on a 2-tile board where tile 2 cannot exit until thawed -> impossible while linked!
    const impossibleLinked: BoardState = {
      rows: 2,
      cols: 2,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'right', linkedId: 2 }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'left', frozen: 1, linkedId: 1 }),
      ],
    };
    const fallback = shuffleBoardToSolvable(impossibleLinked, 123);
    expect(fallback.shuffled).toBe(true);
    expect(solveBoard(fallback.nextBoard, 1500)).not.toBeNull();
    expect(fallback.nextBoard.tiles.find((t) => t.id === 1)?.linkedId).toBeNull();
  });
});
