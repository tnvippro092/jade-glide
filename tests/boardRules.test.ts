import { describe, it, expect } from 'vitest';
import { type BoardState, type TileState } from '../src/game/types';
import {
  reflectDirection,
  isTileClearable,
  computeTileExitWaypoints,
  getValidMoveIds,
  isBoardWon,
  isDeadlocked,
  applyTileTap,
  applyHammerToTile,
} from '../src/game/boardRules';
import { solveBoard, shuffleBoardToSolvable } from '../src/game/solver';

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

describe('boardRules', () => {
  it('clears an unobstructed arrow tile, counts newlyFreedCount, and never mutates input board', () => {
    // Row 0: tile 1 at (0,0) pointing 'right' is blocked by tile 2 at (0,2) pointing 'up'
    // Tile 3 at (1,0) pointing 'up' is blocked by tile 1 at (0,0)
    // Clearing tile 2 ('up' is clear) frees tile 1!
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'right' }),
        makeTile({ id: 2, row: 0, col: 2, dir: 'up' }),
        makeTile({ id: 3, row: 1, col: 0, dir: 'up' }),
      ],
    };

    const snapshot = JSON.stringify(board);

    expect(isTileClearable(board, 2)).toBe(true);
    expect(isTileClearable(board, 1)).toBe(false);
    expect(isTileClearable(board, 3)).toBe(false);
    expect(getValidMoveIds(board)).toEqual([2]);
    expect(isBoardWon(board)).toBe(false);
    expect(isDeadlocked(board)).toBe(false);

    const outcome = applyTileTap(board, 2);
    expect(outcome.status).toBe('cleared');
    expect(outcome.thawedIds).toEqual([]);
    expect(outcome.shatteredSealIds).toEqual([]);
    expect(outcome.rotatedSpinnerIds).toEqual([]);
    expect(outcome.newlyFreedCount).toBe(1);
    expect(outcome.nextBoard.tiles.map((t) => t.id)).toEqual([1, 3]);
    expect(isTileClearable(outcome.nextBoard, 1)).toBe(true);
    expect(isTileClearable(outcome.nextBoard, 3)).toBe(false);

    // Input board must remain completely untouched
    expect(JSON.stringify(board)).toBe(snapshot);
  });

  it('returns invalid for missing tile and blocked for obstructed arrow without mutation', () => {
    const board: BoardState = {
      rows: 2,
      cols: 2,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'right' }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'down' }),
      ],
    };
    const snapshot = JSON.stringify(board);

    const invalid = applyTileTap(board, 999);
    expect(invalid.status).toBe('invalid');
    expect(invalid.newlyFreedCount).toBe(0);
    expect(invalid.nextBoard).not.toBe(board);
    expect(invalid.nextBoard).toEqual(board);

    const blocked = applyTileTap(board, 1);
    expect(blocked.status).toBe('blocked');
    expect(blocked.newlyFreedCount).toBe(0);
    expect(blocked.nextBoard).toEqual(board);

    expect(JSON.stringify(board)).toBe(snapshot);
  });

  it('handles frozen_tap without mutation and decrements global frozen counters on valid clears', () => {
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up', frozen: 0 }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'up', frozen: 0 }),
        makeTile({ id: 3, row: 1, col: 0, dir: 'left', frozen: 1 }),
        makeTile({ id: 4, row: 2, col: 0, dir: 'down', frozen: 2 }),
      ],
    };

    expect(isTileClearable(board, 3)).toBe(false);
    expect(isTileClearable(board, 4)).toBe(false);

    const frozenTap = applyTileTap(board, 3);
    expect(frozenTap.status).toBe('frozen_tap');
    expect(frozenTap.thawedIds).toEqual([]);
    expect(frozenTap.nextBoard).toEqual(board);

    // First valid clear (tile 1): tile 3 thaws (1 -> 0), tile 4 becomes frozen: 1
    const step1 = applyTileTap(board, 1);
    expect(step1.status).toBe('cleared');
    expect(step1.thawedIds).toEqual([3]);
    expect(step1.newlyFreedCount).toBe(1); // tile 3 is now clearable
    const tile4After1 = step1.nextBoard.tiles.find((t) => t.id === 4);
    expect(tile4After1?.frozen).toBe(1);

    // Second valid clear (tile 2): tile 4 thaws (1 -> 0)
    const step2 = applyTileTap(step1.nextBoard, 2);
    expect(step2.status).toBe('cleared');
    expect(step2.thawedIds).toEqual([4]);
    expect(step2.newlyFreedCount).toBe(1); // tile 4 is now clearable
    expect(step2.nextBoard.tiles.find((t) => t.id === 4)?.frozen).toBe(0);
  });

  it('handles seal_tap, shatters multiple matching seals on Key exit, and detects win condition', () => {
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up', color: 'gold', keyColor: 'gold' }),
        makeTile({ id: 2, row: 1, col: 0, dir: null, color: 'gold', kind: 'seal', sealColor: 'gold' }),
        makeTile({ id: 3, row: 1, col: 2, dir: null, color: 'gold', kind: 'seal', sealColor: 'gold' }),
        makeTile({ id: 4, row: 1, col: 1, dir: 'right', color: 'jade' }),
      ],
    };

    expect(isTileClearable(board, 2)).toBe(false);
    expect(isTileClearable(board, 4)).toBe(false); // blocked by seal 3 at (1, 2)

    const sealTap = applyTileTap(board, 2);
    expect(sealTap.status).toBe('seal_tap');
    expect(sealTap.nextBoard).toEqual(board);

    const keyOutcome = applyTileTap(board, 1);
    expect(keyOutcome.status).toBe('cleared');
    expect(keyOutcome.shatteredSealIds).toEqual([2, 3]);
    expect(keyOutcome.newlyFreedCount).toBe(1); // tile 4 unblocked after seal 3 shattered
    expect(keyOutcome.nextBoard.tiles.map((t) => t.id)).toEqual([4]);
    expect(isBoardWon(keyOutcome.nextBoard)).toBe(false);

    const finalOutcome = applyTileTap(keyOutcome.nextBoard, 4);
    expect(finalOutcome.status).toBe('cleared');
    expect(isBoardWon(finalOutcome.nextBoard)).toBe(true);
    expect(isDeadlocked(finalOutcome.nextBoard)).toBe(false);
  });

  it('rotates spinner tiles 90 degrees CW on clear and detects mid-game spinner deadlock', () => {
    // Tile 1 at (0,0) pointing 'up' is clear.
    // Tile 2 at (1,1) is a spinner pointing 'up' (currently clear, but tapping 1 first rotates it CW to 'right'!)
    // Tile 3 at (1,2) is a seal blocking (1,1)'s 'right' ray.
    // After clearing tile 1, tile 2 points 'right' directly into seal 3 -> mid-game deadlock!
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
        makeTile({ id: 2, row: 1, col: 1, dir: 'up', spinner: true }),
        makeTile({ id: 3, row: 1, col: 2, dir: null, color: 'azure', kind: 'seal', sealColor: 'azure' }),
      ],
    };

    expect(isDeadlocked(board)).toBe(false);
    const outcome = applyTileTap(board, 1);
    expect(outcome.status).toBe('cleared');
    expect(outcome.rotatedSpinnerIds).toEqual([2]);

    const rotatedTile2 = outcome.nextBoard.tiles.find((t) => t.id === 2);
    expect(rotatedTile2?.dir).toBe('right');
    expect(getValidMoveIds(outcome.nextBoard)).toEqual([]);
    expect(isBoardWon(outcome.nextBoard)).toBe(false);
    expect(isDeadlocked(outcome.nextBoard)).toBe(true);
  });

  it('warps exit ray through a twin portal past a blocker, guards against portal cycles, and preserves portals', () => {
    // 4x4 board:
    // - Tile 1 at (2,0) pointing 'right' would be blocked by Seal 2 at (2,2),
    //   EXCEPT Portal 1 has endpoint a at (2,1) and endpoint b at (0,2)!
    // - Stepping right from (2,0) hits a=(2,1), warps to b=(0,2), continues 'right' to (0,3) -> off board!
    // - Tile 3 at (1,0) pointing 'down' hits (2,0) (occupied by Tile 1) before reaching a portal -> blocked.
    const board: BoardState = {
      rows: 4,
      cols: 4,
      tiles: [
        makeTile({ id: 1, row: 2, col: 0, dir: 'right', color: 'azure' }),
        makeTile({ id: 2, row: 2, col: 2, dir: null, color: 'gold', kind: 'seal', sealColor: 'gold' }),
        makeTile({ id: 3, row: 1, col: 0, dir: 'down', color: 'jade' }),
      ],
      portals: [
        {
          id: 1,
          a: { row: 2, col: 1 },
          b: { row: 0, col: 2 },
          color: 'violet',
        },
      ],
    };

    expect(isTileClearable(board, 1)).toBe(true);
    expect(isTileClearable(board, 3)).toBe(false);

    const outcome = applyTileTap(board, 1);
    expect(outcome.status).toBe('cleared');
    expect(outcome.usedPortalId).toBe(1);
    expect(outcome.lightningStrikeIds).toEqual([]);
    expect(outcome.nextBoard.portals).toEqual(board.portals);
    expect(outcome.nextBoard.portals).not.toBe(board.portals);
    expect(isTileClearable(outcome.nextBoard, 3)).toBe(true);

    // Cycle guard: two portals chaining back onto each other must terminate without infinite loop
    const cyclicBoard: BoardState = {
      rows: 1,
      cols: 5,
      tiles: [makeTile({ id: 10, row: 0, col: 0, dir: 'right' })],
      portals: [
        { id: 1, a: { row: 0, col: 1 }, b: { row: 0, col: 2 }, color: 'azure' },
        { id: 2, a: { row: 0, col: 3 }, b: { row: 0, col: 1 }, color: 'violet' },
      ],
    };
    // Ray from (0,0) right -> (0,1) warps via P1 to (0,2) -> steps to (0,3) warps via P2 to (0,1)
    // -> P1 already visited (cycle guard!), steps to (0,2) -> (0,3) (P2 already visited) -> (0,4) -> exits!
    expect(isTileClearable(cyclicBoard, 10)).toBe(true);
    const cyclicOutcome = applyTileTap(cyclicBoard, 10);
    expect(cyclicOutcome.status).toBe('cleared');
    expect(cyclicOutcome.usedPortalId).not.toBeNull();
  });

  it('triggers Chain Lightning on clear to double-thaw orthogonally adjacent frozen tiles without duplicate thawedIds', () => {
    // Tile 1 at (1,1) has lightning: true and points 'up' (clear).
    // Adjacent (|dr|+|dc|===1) frozen tiles:
    // - Tile 2 at (1,2) with frozen: 2 -> global -1 -> 1, lightning -1 -> 0! (zapped & thawed)
    // - Tile 3 at (2,1) with frozen: 1 -> global -1 -> 0 (thawed normally, NOT zapped since already 0)
    // Diagonal (not adjacent):
    // - Tile 4 at (2,2) with frozen: 2 -> global -1 -> 1 (remains frozen: 1)
    const board: BoardState = {
      rows: 4,
      cols: 4,
      tiles: [
        makeTile({ id: 1, row: 1, col: 1, dir: 'up', lightning: true }),
        makeTile({ id: 2, row: 1, col: 2, dir: 'right', frozen: 2 }),
        makeTile({ id: 3, row: 2, col: 1, dir: 'down', frozen: 1 }),
        makeTile({ id: 4, row: 2, col: 2, dir: 'right', frozen: 2 }),
      ],
    };

    const outcome = applyTileTap(board, 1);
    expect(outcome.status).toBe('cleared');
    expect(outcome.usedPortalId).toBeNull();
    expect(outcome.lightningStrikeIds).toEqual([2]);
    expect(outcome.thawedIds).toHaveLength(2);
    expect(new Set(outcome.thawedIds)).toEqual(new Set([2, 3]));
    expect(outcome.newlyFreedCount).toBe(2);

    const tile2After = outcome.nextBoard.tiles.find((t) => t.id === 2);
    const tile3After = outcome.nextBoard.tiles.find((t) => t.id === 3);
    const tile4After = outcome.nextBoard.tiles.find((t) => t.id === 4);
    expect(tile2After?.frozen).toBe(0);
    expect(tile3After?.frozen).toBe(0);
    expect(tile4After?.frozen).toBe(1);
  });

  it('reflects directions across / and \\ Jade Mirror Prisms, records waypoints, and guards against mirror cycles', () => {
    expect(reflectDirection('up', '/')).toBe('right');
    expect(reflectDirection('right', '/')).toBe('up');
    expect(reflectDirection('down', '/')).toBe('left');
    expect(reflectDirection('left', '/')).toBe('down');

    expect(reflectDirection('up', '\\')).toBe('left');
    expect(reflectDirection('left', '\\')).toBe('up');
    expect(reflectDirection('down', '\\')).toBe('right');
    expect(reflectDirection('right', '\\')).toBe('down');

    // Tile 1 at (2,0) points 'right'; Seal 2 at (2,3) would block straight line,
    // EXCEPT Mirror 1 ('/') at (2,2) bounces it 'up', and Mirror 2 ('\\') at (0,2) bounces it 'left' off board!
    const board: BoardState = {
      rows: 4,
      cols: 4,
      tiles: [
        makeTile({ id: 1, row: 2, col: 0, dir: 'right' }),
        makeTile({ id: 2, row: 2, col: 3, dir: null, kind: 'seal', color: 'gold', sealColor: 'gold' }),
      ],
      mirrors: [
        { id: 1, row: 2, col: 2, kind: '/' },
        { id: 2, row: 0, col: 2, kind: '\\' },
      ],
    };

    expect(isTileClearable(board, 1)).toBe(true);
    expect(computeTileExitWaypoints(board, 1)).toEqual([
      { row: 2, col: 0 },
      { row: 2, col: 2 },
      { row: 0, col: 2 },
      { row: 0, col: -1 },
    ]);

    const outcome = applyTileTap(board, 1);
    expect(outcome.status).toBe('cleared');
    expect(outcome.usedMirrorIds).toEqual([1, 2]);
    expect(outcome.rayWaypoints).toEqual([
      { row: 2, col: 2 },
      { row: 0, col: 2 },
      { row: 0, col: -1 },
    ]);
    expect(outcome.nextBoard.mirrors).toEqual(board.mirrors);
    expect(outcome.nextBoard.mirrors).not.toBe(board.mirrors);

    // Portal warping into a 4-mirror closed square loop must terminate via cycle guard and return clear: false
    const loopBoard: BoardState = {
      rows: 4,
      cols: 4,
      tiles: [makeTile({ id: 1, row: 3, col: 3, dir: 'up' })],
      portals: [{ id: 1, a: { row: 2, col: 3 }, b: { row: 1, col: 2 }, color: 'azure' }],
      mirrors: [
        { id: 1, row: 0, col: 2, kind: '\\' }, // up -> left
        { id: 2, row: 0, col: 0, kind: '/' }, // left -> down
        { id: 3, row: 2, col: 0, kind: '\\' }, // down -> right
        { id: 4, row: 2, col: 2, kind: '/' }, // right -> up -> repeats (0,2,up)!
      ],
    };
    expect(isTileClearable(loopBoard, 1)).toBe(false);
    expect(computeTileExitWaypoints(loopBoard, 1)).toBeNull();
    const blocked = applyTileTap(loopBoard, 1);
    expect(blocked.status).toBe('blocked');
    expect(blocked.usedMirrorIds).toEqual([]);
    expect(blocked.rayWaypoints).toEqual([]);
  });

  it('applies Jade Hammer to thaw 2-layer frost or shatter blocked arrows/seals without mutating input', () => {
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up', frozen: 2 }),
        makeTile({ id: 2, row: 1, col: 0, dir: 'right' }),
        makeTile({ id: 3, row: 1, col: 2, dir: null, kind: 'seal', color: 'gold', sealColor: 'gold' }),
      ],
      mirrors: [{ id: 1, row: 2, col: 2, kind: '/' }],
    };
    const snapshot = JSON.stringify(board);

    expect(applyHammerToTile(board, 999).status).toBe('invalid');

    // Hammer on 2-layer frozen tile thaws immediately to 0 and frees it
    const thawed = applyHammerToTile(board, 1);
    expect(thawed.status).toBe('thawed');
    expect(thawed.targetTileId).toBe(1);
    expect(thawed.newlyFreedCount).toBe(1);
    expect(thawed.nextBoard.tiles.find((t) => t.id === 1)?.frozen).toBe(0);
    expect(thawed.nextBoard.mirrors).toEqual(board.mirrors);

    // Hammer on stone seal shatters it and frees blocked tile 2
    const shatteredSeal = applyHammerToTile(board, 3);
    expect(shatteredSeal.status).toBe('shattered');
    expect(shatteredSeal.newlyFreedCount).toBe(1);
    expect(shatteredSeal.nextBoard.tiles.some((t) => t.id === 3)).toBe(false);
    expect(isTileClearable(shatteredSeal.nextBoard, 2)).toBe(true);

    // Input board untouched
    expect(JSON.stringify(board)).toBe(snapshot);
  });

  it('shuffles deadlocked boards into guaranteed-solvable orientations deterministically via shuffleBoardToSolvable', () => {
    const deadlocked: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 1, col: 0, dir: 'right' }),
        makeTile({ id: 2, row: 1, col: 2, dir: 'left' }),
        makeTile({ id: 3, row: 0, col: 1, dir: 'down' }),
        makeTile({ id: 4, row: 2, col: 1, dir: 'up' }),
      ],
    };
    const snapshot = JSON.stringify(deadlocked);
    expect(isDeadlocked(deadlocked)).toBe(true);

    const resA = shuffleBoardToSolvable(deadlocked, 12345);
    const resB = shuffleBoardToSolvable(deadlocked, 12345);
    expect(resA).toEqual(resB);
    expect(resA.shuffled).toBe(true);
    expect(resA.changedTileIds.length).toBeGreaterThan(0);
    expect(isDeadlocked(resA.nextBoard)).toBe(false);
    expect(solveBoard(resA.nextBoard, 1500)).not.toBeNull();
    expect(JSON.stringify(deadlocked)).toBe(snapshot);

    // Already-won board returns shuffled: false
    const wonBoard: BoardState = { rows: 2, cols: 2, tiles: [] };
    expect(shuffleBoardToSolvable(wonBoard, 42).shuffled).toBe(false);
  });
});
