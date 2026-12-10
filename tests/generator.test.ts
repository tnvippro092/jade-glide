import { describe, it, expect } from 'vitest';
import { type BoardState, type TileColor } from '../src/game/types';
import { applyTileTap, getValidMoveIds, isBoardWon, isTileClearable } from '../src/game/boardRules';
import { solveBoard } from '../src/game/solver';
import { ONBOARDING_LEVELS } from '../src/game/onboardingLevels';
import { generateDailyLevel, generateLevel } from '../src/game/generator';

function replaySolution(board: BoardState, moveIds: number[]): BoardState {
  let current = board;
  for (const id of moveIds) {
    const outcome = applyTileTap(current, id);
    expect(outcome.status).toBe('cleared');
    current = outcome.nextBoard;
  }
  return current;
}

function assertBoardInvariants(board: BoardState): void {
  expect(board.rows).toBeGreaterThanOrEqual(3);
  expect(board.rows).toBeLessThanOrEqual(8);
  expect(board.cols).toBe(board.rows);
  expect(board.tiles.length).toBeGreaterThan(0);

  const ids = new Set<number>();
  const cells = new Set<string>();
  const keyColors = new Set<TileColor>();
  const sealColors = new Set<TileColor>();

  for (const tile of board.tiles) {
    expect(tile.id).toBeGreaterThan(0);
    expect(ids.has(tile.id)).toBe(false);
    ids.add(tile.id);

    expect(tile.row).toBeGreaterThanOrEqual(0);
    expect(tile.row).toBeLessThan(board.rows);
    expect(tile.col).toBeGreaterThanOrEqual(0);
    expect(tile.col).toBeLessThan(board.cols);

    const cellKey = `${tile.row},${tile.col}`;
    expect(cells.has(cellKey)).toBe(false);
    cells.add(cellKey);

    if (tile.kind === 'seal') {
      expect(tile.dir).toBeNull();
      expect(tile.frozen).toBe(0);
      expect(tile.spinner).toBe(false);
      expect(tile.sealColor).toBeTruthy();
      expect(tile.keyColor ?? null).toBeNull();
      sealColors.add(tile.sealColor!);
    } else {
      expect(tile.dir).not.toBeNull();
      expect(tile.frozen).toBeGreaterThanOrEqual(0);
      expect(tile.frozen).toBeLessThanOrEqual(2);
      expect(tile.sealColor ?? null).toBeNull();
      if (tile.keyColor) {
        keyColors.add(tile.keyColor);
      }
    }
  }

  // Every seal color must have a matching key arrow tile, and vice versa
  expect(sealColors).toEqual(keyColors);

  // Portals (when present) must lie in bounds on distinct empty cells not overlapping any tile
  if (board.portals) {
    const portalIds = new Set<number>();
    for (const portal of board.portals) {
      expect(portalIds.has(portal.id)).toBe(false);
      portalIds.add(portal.id);

      for (const ep of [portal.a, portal.b]) {
        expect(ep.row).toBeGreaterThanOrEqual(0);
        expect(ep.row).toBeLessThan(board.rows);
        expect(ep.col).toBeGreaterThanOrEqual(0);
        expect(ep.col).toBeLessThan(board.cols);
        const key = `${ep.row},${ep.col}`;
        expect(cells.has(key)).toBe(false);
        cells.add(key);
      }
    }
  }

  // Mirrors (when present) must lie in bounds on distinct empty cells not overlapping tiles or portals
  if (board.mirrors) {
    const mirrorIds = new Set<number>();
    for (const mirror of board.mirrors) {
      expect(mirrorIds.has(mirror.id)).toBe(false);
      mirrorIds.add(mirror.id);
      expect(mirror.kind === '/' || mirror.kind === '\\').toBe(true);
      expect(mirror.row).toBeGreaterThanOrEqual(0);
      expect(mirror.row).toBeLessThan(board.rows);
      expect(mirror.col).toBeGreaterThanOrEqual(0);
      expect(mirror.col).toBeLessThan(board.cols);
      const key = `${mirror.row},${mirror.col}`;
      expect(cells.has(key)).toBe(false);
      cells.add(key);
    }
  }
}

describe('onboardingLevels & generator', () => {
  it('provides 5 handcrafted onboarding levels escalating to 5x5 with Level 1 tutorialHintTileId', () => {
    expect(ONBOARDING_LEVELS).toHaveLength(5);

    const level1 = generateLevel(1);
    expect(level1.id).toBe(1);
    expect(level1.tutorialHintTileId).toBeDefined();
    expect(isTileClearable(level1.board, level1.tutorialHintTileId!)).toBe(true);

    // Tutorial hint move itself must keep the board solvable
    const afterHint = applyTileTap(level1.board, level1.tutorialHintTileId!);
    expect(afterHint.status).toBe('cleared');
    expect(solveBoard(afterHint.nextBoard, 6000)).not.toBeNull();

    // Escalate from <= 4x4 up to 5x5
    expect(ONBOARDING_LEVELS[0].board.rows).toBeLessThanOrEqual(4);
    expect(ONBOARDING_LEVELS[4].board.rows).toBe(5);

    // Returning level 1 clones the board safely
    const copyA = generateLevel(1);
    copyA.board.tiles[0].row = 99;
    const copyB = generateLevel(1);
    expect(copyB.board.tiles[0].row).not.toBe(99);
  });

  it('generates deterministic, solvable Levels 1-80 obeying the canonical mechanic unlock schedule', () => {
    const startMs = performance.now();

    for (let id = 1; id <= 80; id++) {
      const def = generateLevel(id);
      const defRepeat = generateLevel(id);
      expect(def).toEqual(defRepeat);
      expect(def.id).toBe(id);

      assertBoardInvariants(def.board);

      const solution = solveBoard(def.board, 6000);
      expect(solution, `Level ${id} should be solvable within 6000 nodes`).not.toBeNull();
      const validStartMoves = getValidMoveIds(def.board);
      const arrowCount = def.board.tiles.filter((t) => t.kind === 'arrow').length;
      expect(validStartMoves.length).toBeGreaterThanOrEqual(1);
      expect(validStartMoves.length).toBeLessThan(arrowCount);
      const endBoard = replaySolution(def.board, solution!);
      expect(isBoardWon(endBoard)).toBe(true);
      expect(endBoard.tiles).toHaveLength(0);

      const frozenCount = def.board.tiles.filter((t) => t.frozen > 0).length;
      const frost2Count = def.board.tiles.filter((t) => t.frozen === 2).length;
      const spinnerCount = def.board.tiles.filter((t) => t.spinner).length;
      const lightningCount = def.board.tiles.filter((t) => Boolean(t.lightning)).length;
      const portalCount = def.board.portals?.length ?? 0;
      const mirrorCount = def.board.mirrors?.length ?? 0;
      const linkedTiles = def.board.tiles.filter((t) => t.linkedId != null);
      const countdownTiles = def.board.tiles.filter((t) => t.countdown != null);
      const armoredTiles = def.board.tiles.filter((t) => (t.armor ?? 0) > 0);
      const sealTiles = def.board.tiles.filter((t) => t.kind === 'seal');
      const keyTiles = def.board.tiles.filter((t) => Boolean(t.keyColor));
      const distinctPairColors = new Set(sealTiles.map((t) => t.sealColor));

      if (id < 18) {
        expect(linkedTiles.length, `Level ${id} should not have Linked Twins before L18`).toBe(0);
      } else {
        expect(linkedTiles.length, `Level ${id} should include 1 Linked Twin pair`).toBe(2);
        const [twinA, twinB] = linkedTiles;
        expect(twinA.linkedId).toBe(twinB.id);
        expect(twinB.linkedId).toBe(twinA.id);
      }

      if (id < 30) {
        expect(countdownTiles.length, `Level ${id} should not have Countdown Cores before L30`).toBe(0);
      } else {
        expect(countdownTiles.length, `Level ${id} should include 1-2 Countdown Cores`).toBeGreaterThanOrEqual(1);
        expect(countdownTiles.length).toBeLessThanOrEqual(2);
        for (const cdTile of countdownTiles) {
          expect(cdTile.countdown).toBeGreaterThanOrEqual(5);
          expect(cdTile.countdown).toBeLessThanOrEqual(9);
        }
      }

      if (id < 40) {
        expect(armoredTiles.length, `Level ${id} should not have Armored Cores before L40`).toBe(0);
      } else {
        expect(armoredTiles.length, `Level ${id} should include 1-2 Armored Cores`).toBeGreaterThanOrEqual(1);
        expect(armoredTiles.length).toBeLessThanOrEqual(2);
        for (const armTile of armoredTiles) {
          expect(armTile.armor).toBe(2);
        }
      }

      if (id >= 28 && frozenCount > 0) {
        expect(frost2Count, `Level ${id} should include 2-layer frost`).toBeGreaterThanOrEqual(1);
      }
      if (id < 45) {
        expect(mirrorCount, `Level ${id} should not introduce mirrors before Level 45`).toBe(0);
      } else {
        expect(mirrorCount, `Level ${id} should include 1-2 Jade Mirror Prisms`).toBeGreaterThanOrEqual(1);
        expect(mirrorCount).toBeLessThanOrEqual(2);
      }

      if (id % 10 === 0) {
        expect(def.isBossStage, `Level ${id} should be marked isBossStage`).toBe(true);
      } else {
        expect(def.isBossStage).toBeFalsy();
      }

      if (id <= 10) {
        expect(frozenCount).toBe(0);
        expect(spinnerCount).toBe(0);
        expect(lightningCount).toBe(0);
        expect(portalCount).toBe(0);
        expect(sealTiles.length).toBe(0);
        expect(keyTiles.length).toBe(0);
        if (id >= 6) {
          expect(def.board.rows).toBeGreaterThanOrEqual(4);
          expect(def.board.rows).toBeLessThanOrEqual(5);
        }
      } else if (id <= 25) {
        expect(frozenCount).toBeGreaterThanOrEqual(1);
        expect(spinnerCount).toBe(0);
        expect(lightningCount).toBe(0);
        expect(portalCount).toBe(0);
        expect(sealTiles.length).toBe(0);
        expect(keyTiles.length).toBe(0);
      } else if (id <= 34) {
        expect(spinnerCount).toBeGreaterThanOrEqual(1);
        expect(spinnerCount).toBeLessThanOrEqual(5);
        expect(lightningCount).toBe(0);
        expect(portalCount).toBe(0);
        expect(sealTiles.length).toBe(0);
        expect(keyTiles.length).toBe(0);
      } else if (id <= 45) {
        expect(spinnerCount).toBeGreaterThanOrEqual(1);
        expect(spinnerCount).toBeLessThanOrEqual(5);
        expect(frozenCount).toBeGreaterThanOrEqual(1);
        expect(lightningCount).toBeGreaterThanOrEqual(1);
        expect(lightningCount).toBeLessThanOrEqual(2);
        expect(portalCount).toBe(0);
        expect(sealTiles.length).toBe(0);
        expect(keyTiles.length).toBe(0);
      } else if (id <= 54) {
        expect(distinctPairColors.size).toBeGreaterThanOrEqual(1);
        expect(distinctPairColors.size).toBeLessThanOrEqual(2);
        expect(lightningCount).toBeGreaterThanOrEqual(1);
        expect(portalCount).toBe(0);
      } else if (id <= 70) {
        expect(distinctPairColors.size).toBeGreaterThanOrEqual(1);
        expect(distinctPairColors.size).toBeLessThanOrEqual(2);
        expect(lightningCount).toBeGreaterThanOrEqual(1);
        expect(portalCount).toBe(1);
      } else {
        // Levels 71-80: combined mechanics scaling toward 8x8
        expect(def.board.rows).toBeGreaterThanOrEqual(7);
        expect(frozenCount).toBeGreaterThanOrEqual(1);
        expect(spinnerCount).toBeGreaterThanOrEqual(1);
        expect(lightningCount).toBeGreaterThanOrEqual(1);
        expect(portalCount).toBe(1);
        expect(distinctPairColors.size).toBeGreaterThanOrEqual(1);
      }
    }

    const elapsedMs = performance.now() - startMs;
    expect(elapsedMs).toBeLessThan(3000);
  });

  it('verifies Levels 81-100 include Linked Twins, Countdown Cores, Armored Cores, and zero-explosion solvability', () => {
    for (let id = 81; id <= 100; id++) {
      const def = generateLevel(id);
      assertBoardInvariants(def.board);
      const solution = solveBoard(def.board, 6000);
      expect(solution, `Level ${id} should be solvable`).not.toBeNull();
      expect(def.board.tiles.filter((t) => t.linkedId != null)).toHaveLength(2);
      expect(def.board.tiles.filter((t) => t.countdown != null).length).toBeGreaterThanOrEqual(1);
      expect(def.board.tiles.filter((t) => (t.armor ?? 0) === 2).length).toBeGreaterThanOrEqual(1);

      const endBoard = replaySolution(def.board, solution!);
      expect(isBoardWon(endBoard)).toBe(true);
      expect(endBoard.tiles).toHaveLength(0);
    }
  });

  it('supports infinite progression up to 8x8 beyond Level 200', () => {
    for (const id of [100, 200, 250, 500]) {
      const def = generateLevel(id);
      assertBoardInvariants(def.board);
      expect(def.board.rows).toBe(8);
      expect(def.board.cols).toBe(8);
      expect(def.isBossStage).toBe(true);
      expect(def.board.portals?.length).toBe(1);

      const solution = solveBoard(def.board, 6000);
      expect(solution, `Level ${id} should be solvable`).not.toBeNull();
      const endBoard = replaySolution(def.board, solution!);
      expect(isBoardWon(endBoard)).toBe(true);
      expect(endBoard.tiles).toHaveLength(0);
    }
  });

  it('generates deterministic, solvable Daily Challenge levels on 5x5 or 6x6 mid-tier boards', () => {
    const dailyA = generateDailyLevel('2026-12-10');
    const dailyB = generateDailyLevel('2026-12-10');
    const dailyOther = generateDailyLevel('2026-12-11');

    expect(dailyA).toEqual(dailyB);
    expect(dailyA.isDaily).toBe(true);
    expect(dailyA.dailyDate).toBe('2026-12-10');
    expect(dailyA.board.rows).toBeGreaterThanOrEqual(5);
    expect(dailyA.board.rows).toBeLessThanOrEqual(6);
    expect(dailyA.board).not.toEqual(dailyOther.board);

    assertBoardInvariants(dailyA.board);
    const solution = solveBoard(dailyA.board, 6000);
    expect(solution).not.toBeNull();
    const endBoard = replaySolution(dailyA.board, solution!);
    expect(isBoardWon(endBoard)).toBe(true);
    expect(endBoard.tiles).toHaveLength(0);

    // Clamping non-positive level IDs safely returns Level 1
    expect(generateLevel(0)).toEqual(generateLevel(1));
  });
});
