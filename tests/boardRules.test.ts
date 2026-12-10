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
  applyBossCounterLock,
  clearAllBossLocks,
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

  it('enforces Song Liên Tiễn (Linked Twins): blocks if either twin is obstructed/locked and clears both simultaneously when clear', () => {
    // Tile 1 (0,0) 'up' linked to Tile 2 (1,2) 'right' (blocked by Tile 3 at (1,3))
    const board: BoardState = {
      rows: 4,
      cols: 4,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up', linkedId: 2 }),
        makeTile({ id: 2, row: 1, col: 2, dir: 'right', linkedId: 1, keyColor: 'gold' }),
        makeTile({ id: 3, row: 1, col: 3, dir: 'right' }),
        makeTile({ id: 4, row: 3, col: 3, dir: null, kind: 'seal', color: 'gold', sealColor: 'gold' }),
      ],
    };

    // Tile 1's own ray is clear, but partner Tile 2 is blocked by Tile 3 -> neither is clearable!
    expect(isTileClearable(board, 1)).toBe(false);
    expect(isTileClearable(board, 2)).toBe(false);
    expect(computeTileExitWaypoints(board, 1)).toBeNull();
    expect(applyTileTap(board, 1).status).toBe('blocked');

    // Clear blocker Tile 3 first -> both twins become clearable
    const after3 = applyTileTap(board, 3);
    expect(after3.status).toBe('cleared');
    expect(isTileClearable(after3.nextBoard, 1)).toBe(true);
    expect(isTileClearable(after3.nextBoard, 2)).toBe(true);

    // Tapping Tile 1 clears BOTH Tile 1 and Tile 2 simultaneously and shatters partner's gold seal!
    const twinClear = applyTileTap(after3.nextBoard, 1);
    expect(twinClear.status).toBe('cleared');
    expect(twinClear.linkedClearedId).toBe(2);
    expect(twinClear.linkedRayWaypoints).toEqual([{ row: 1, col: 4 }]);
    expect(twinClear.shatteredSealIds).toEqual([4]);
    expect(twinClear.nextBoard.tiles).toHaveLength(0);
    expect(isBoardWon(twinClear.nextBoard)).toBe(true);
  });

  it('handles Huyền Thiết Giáp (armor): armored_tap, orthogonal adjacent cracking, Chain Lightning double-crack, and Hammer strip', () => {
    const board: BoardState = {
      rows: 4,
      cols: 4,
      tiles: [
        makeTile({ id: 1, row: 1, col: 1, dir: 'up', armor: 2 }), // armored target
        makeTile({ id: 2, row: 0, col: 0, dir: 'up' }), // diagonal from (1,1) -> must NOT crack
        makeTile({ id: 3, row: 1, col: 0, dir: 'left' }), // orthogonal -> cracks 2 -> 1
        makeTile({ id: 4, row: 1, col: 2, dir: 'right', lightning: true }), // orthogonal lightning -> double-crack
        makeTile({ id: 5, row: 2, col: 2, dir: 'down', armor: 2 }), // orthogonal to tile 4 -> 2 -> 1 -> 0 in 1 shot!
      ],
    };

    expect(isTileClearable(board, 1)).toBe(false);
    const armTap = applyTileTap(board, 1);
    expect(armTap.status).toBe('armored_tap');
    expect(armTap.nextBoard).toEqual(board);

    // Diagonal clear (tile 2) does not crack armor on tile 1
    const afterDiag = applyTileTap(board, 2);
    expect(afterDiag.armorCrackedIds).toEqual([]);
    expect(afterDiag.nextBoard.tiles.find((t) => t.id === 1)?.armor).toBe(2);

    // Orthogonal clear (tile 3) cracks tile 1 armor 2 -> 1
    const afterAdj = applyTileTap(afterDiag.nextBoard, 3);
    expect(afterAdj.armorCrackedIds).toEqual([1]);
    expect(afterAdj.nextBoard.tiles.find((t) => t.id === 1)?.armor).toBe(1);
    expect(isTileClearable(afterAdj.nextBoard, 1)).toBe(false);

    // Chain Lightning tile 4 at (1,2) is adjacent to tile 1 (armor 1 -> 0) and tile 5 (armor 2 -> 1 -> 0!)
    const afterLight = applyTileTap(afterAdj.nextBoard, 4);
    expect(new Set(afterLight.armorCrackedIds)).toEqual(new Set([1, 5]));
    expect(afterLight.lightningStrikeIds).toContain(5);
    expect(afterLight.nextBoard.tiles.find((t) => t.id === 1)?.armor).toBe(0);
    expect(afterLight.nextBoard.tiles.find((t) => t.id === 5)?.armor).toBe(0);
    expect(isTileClearable(afterLight.nextBoard, 1)).toBe(true);
    expect(isTileClearable(afterLight.nextBoard, 5)).toBe(true);

    // Jade Hammer strips full armor immediately ('thawed')
    const hammered = applyHammerToTile(board, 1);
    expect(hammered.status).toBe('thawed');
    expect(hammered.nextBoard.tiles.find((t) => t.id === 1)?.armor).toBe(0);
  });

  it('ticks Tâm Ma Đếm Ngược (countdown) on clears, explodes & resets to 4 at 0, and defuses when cleared', () => {
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
        makeTile({ id: 3, row: 2, col: 2, dir: 'down', countdown: 2 }),
      ],
    };

    const step1 = applyTileTap(board, 1);
    expect(step1.countdownExplodedIds).toEqual([]);
    expect(step1.nextBoard.tiles.find((t) => t.id === 3)?.countdown).toBe(1);

    // Clearing tile 2 drives tile 3 countdown 1 -> 0 -> explodes and resets to 4!
    const step2 = applyTileTap(step1.nextBoard, 2);
    expect(step2.countdownExplodedIds).toEqual([3]);
    expect(step2.nextBoard.tiles.find((t) => t.id === 3)?.countdown).toBe(4);

    // Clearing tile 3 directly defuses it cleanly
    const defuse = applyTileTap(step1.nextBoard, 3);
    expect(defuse.status).toBe('cleared');
    expect(defuse.countdownExplodedIds).toEqual([]);
  });

  it('handles Thiên Kiếp Lôi Phù (bossLocked), anti-deadlock applyBossCounterLock, clearAllBossLocks, and Hammer unlink', () => {
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'up', bossLocked: true }),
        makeTile({ id: 3, row: 2, col: 0, dir: 'down', linkedId: 4 }),
        makeTile({ id: 4, row: 2, col: 2, dir: 'down', linkedId: 3 }),
      ],
    };

    expect(isTileClearable(board, 2)).toBe(false);
    expect(applyTileTap(board, 2).status).toBe('boss_locked_tap');

    // Clearing adjacent tile 1 unlocks bossLocked on tile 2
    const afterAdj = applyTileTap(board, 1);
    expect(afterAdj.bossUnlockedIds).toEqual([2]);
    expect(afterAdj.nextBoard.tiles.find((t) => t.id === 2)?.bossLocked).toBe(false);

    // Hammer clears bossLocked first ('thawed')
    const hammerLock = applyHammerToTile(board, 2);
    expect(hammerLock.status).toBe('thawed');
    expect(hammerLock.nextBoard.tiles.find((t) => t.id === 2)?.bossLocked).toBe(false);

    // Hammer shattering a linked tile clears partner's linkedId cleanly
    const hammerLinked = applyHammerToTile(board, 3);
    expect(hammerLinked.status).toBe('shattered');
    expect(hammerLinked.nextBoard.tiles.find((t) => t.id === 4)?.linkedId).toBeNull();

    // applyBossCounterLock deterministically picks a safe candidate and NEVER deadlocks
    const multiClearBoard: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
        makeTile({ id: 2, row: 0, col: 2, dir: 'up' }),
      ],
    };
    const lockA = applyBossCounterLock(multiClearBoard, 7);
    const lockB = applyBossCounterLock(multiClearBoard, 7);
    expect(lockA).toEqual(lockB);
    expect(lockA.lockedTileId).not.toBeNull();
    expect(getValidMoveIds(lockA.nextBoard).length).toBeGreaterThan(0);

    // clearAllBossLocks unlocks all boss-locked tiles
    const cleared = clearAllBossLocks(lockA.nextBoard);
    expect(cleared.unlockedIds).toEqual([lockA.lockedTileId!]);
    expect(cleared.nextBoard.tiles.every((t) => !t.bossLocked)).toBe(true);

    // Anti-deadlock guarantee: if only 1 valid move exists, locking it would deadlock -> returns null!
    const singleValidBoard: BoardState = {
      rows: 2,
      cols: 2,
      tiles: [makeTile({ id: 1, row: 0, col: 0, dir: 'up' })],
    };
    const noDeadlock = applyBossCounterLock(singleValidBoard, 42);
    expect(noDeadlock.lockedTileId).toBeNull();
    expect(getValidMoveIds(noDeadlock.nextBoard)).toEqual([1]);
  });

  it('detects clearedRows and clearedCols accurately on row clear, column clear, cross clear, and partial clear', () => {
    // 3x3 board:
    // Row 0: Tile 1 (0,0) 'up', Tile 2 (0,1) 'up', Seal 9 (0,2)
    // Row 1: Tile 3 (1,0) 'left'
    // Row 2: Tile 4 (2,0) 'down', Tile 5 (2,2) 'right'
    const board: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 1, row: 0, col: 0, dir: 'up' }),
        makeTile({ id: 2, row: 0, col: 1, dir: 'up' }),
        makeTile({ id: 9, row: 0, col: 2, dir: null, kind: 'seal', color: 'gold', sealColor: 'gold' }),
        makeTile({ id: 3, row: 1, col: 0, dir: 'left' }),
        makeTile({ id: 4, row: 2, col: 0, dir: 'down' }),
        makeTile({ id: 5, row: 2, col: 2, dir: 'right' }),
      ],
    };

    // Non-cleared tap has empty clearedRows and clearedCols
    const invalidOutcome = applyTileTap(board, 999);
    expect(invalidOutcome.clearedRows).toEqual([]);
    expect(invalidOutcome.clearedCols).toEqual([]);

    // Clearing Tile 1 at (0,0): Row 0 still has Tile 2, Col 0 still has Tiles 3 & 4 -> neither cleared!
    const step1 = applyTileTap(board, 1);
    expect(step1.status).toBe('cleared');
    expect(step1.clearedRows).toEqual([]);
    expect(step1.clearedCols).toEqual([]);

    // Clearing Tile 2 at (0,1): last arrow in Row 0 (even with Seal 9 in Row 0) AND last arrow in Col 1 -> cross clear!
    const step2 = applyTileTap(step1.nextBoard, 2);
    expect(step2.status).toBe('cleared');
    expect(step2.clearedRows).toEqual([0]);
    expect(step2.clearedCols).toEqual([1]);

    // Clearing Tile 3 at (1,0): last arrow in Row 1, but Col 0 still has Tile 4 -> row-only clear!
    const step3 = applyTileTap(step2.nextBoard, 3);
    expect(step3.status).toBe('cleared');
    expect(step3.clearedRows).toEqual([1]);
    expect(step3.clearedCols).toEqual([]);

    // Clearing Tile 4 at (2,0): Row 2 still has Tile 5, but Col 0 now has 0 arrows -> col-only clear!
    const step4 = applyTileTap(step3.nextBoard, 4);
    expect(step4.status).toBe('cleared');
    expect(step4.clearedRows).toEqual([]);
    expect(step4.clearedCols).toEqual([0]);

    // Linked twins clearing two distinct rows and columns return sorted ascending deduplicated arrays
    const twinBoard: BoardState = {
      rows: 3,
      cols: 3,
      tiles: [
        makeTile({ id: 10, row: 2, col: 2, dir: 'right', linkedId: 11 }),
        makeTile({ id: 11, row: 0, col: 1, dir: 'up', linkedId: 10 }),
      ],
    };
    const twinOutcome = applyTileTap(twinBoard, 10);
    expect(twinOutcome.status).toBe('cleared');
    expect(twinOutcome.clearedRows).toEqual([0, 2]);
    expect(twinOutcome.clearedCols).toEqual([1, 2]);
  });
});
