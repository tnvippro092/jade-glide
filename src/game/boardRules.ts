import {
  type BoardState,
  type Direction,
  type MirrorCell,
  type MirrorKind,
  type PortalPair,
  type TileColor,
  type TileState,
  cloneBoard,
  rotateDirectionCW,
} from './types';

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

const REFLECT_SLASH: Record<Direction, Direction> = {
  up: 'right',
  right: 'up',
  down: 'left',
  left: 'down',
};

const REFLECT_BACKSLASH: Record<Direction, Direction> = {
  up: 'left',
  left: 'up',
  down: 'right',
  right: 'down',
};

/** Reflect a cardinal ray direction 90 degrees off a diagonal Jade Mirror Prism ('/' or '\\'). */
export function reflectDirection(dir: Direction, mirror: MirrorKind): Direction {
  return mirror === '/' ? REFLECT_SLASH[dir] : REFLECT_BACKSLASH[dir];
}

/** Result status for tapping a tile on the board. */
export type MoveStatus =
  | 'cleared'
  | 'blocked'
  | 'frozen_tap'
  | 'seal_tap'
  | 'armored_tap'
  | 'boss_locked_tap'
  | 'invalid';

/** Deterministic outcome returned by applying a tile tap to a BoardState. */
export interface MoveOutcome {
  status: MoveStatus;
  nextBoard: BoardState;
  thawedIds: number[];
  lightningStrikeIds: number[];
  shatteredSealIds: number[];
  rotatedSpinnerIds: number[];
  newlyFreedCount: number;
  usedPortalId: number | null;
  usedMirrorIds: number[];
  rayWaypoints: Array<{ row: number; col: number }>;
  linkedClearedId: number | null;
  linkedRayWaypoints: Array<{ row: number; col: number }>;
  armorCrackedIds: number[];
  countdownExplodedIds: number[];
  bossUnlockedIds: number[];
  clearedRows: number[];
  clearedCols: number[];
}

/** Deterministic outcome returned by applying a Jade Hammer power-up to a tile. */
export interface HammerOutcome {
  status: 'shattered' | 'thawed' | 'invalid';
  nextBoard: BoardState;
  targetTileId: number;
  newlyFreedCount: number;
}

interface RayTraceResult {
  clear: boolean;
  usedPortalId: number | null;
  usedMirrorIds: number[];
  rayWaypoints: Array<{ row: number; col: number }>;
}

function buildOccupiedCellSet(board: BoardState): Set<number> {
  const occupied = new Set<number>();
  for (const tile of board.tiles) {
    if (tile.row >= 0 && tile.row < board.rows && tile.col >= 0 && tile.col < board.cols) {
      occupied.add(tile.row * board.cols + tile.col);
    }
  }
  return occupied;
}

function findUnvisitedPortalAt(
  portals: readonly PortalPair[],
  row: number,
  col: number,
  visitedPortals: Set<number>,
): { portal: PortalPair; destRow: number; destCol: number } | null {
  for (const portal of portals) {
    if (visitedPortals.has(portal.id)) {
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

function findMirrorAt(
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

function traceTileRayWithOccupancy(
  board: BoardState,
  tile: TileState,
  occupied: Set<number>,
): RayTraceResult {
  if (
    tile.kind !== 'arrow' ||
    tile.frozen > 0 ||
    (tile.armor ?? 0) > 0 ||
    tile.bossLocked ||
    tile.dir === null
  ) {
    return { clear: false, usedPortalId: null, usedMirrorIds: [], rayWaypoints: [] };
  }

  let dir: Direction = tile.dir;
  let [dr, dc] = DIRECTION_DELTAS[dir];
  let r = tile.row + dr;
  let c = tile.col + dc;
  const portals = board.portals;
  const mirrors = board.mirrors;
  const hasPortals = Boolean(portals && portals.length > 0);
  const hasMirrors = Boolean(mirrors && mirrors.length > 0);
  const visitedPortals = hasPortals ? new Set<number>() : null;
  const visitedStates = hasMirrors ? new Set<number>() : null;
  let usedPortalId: number | null = null;
  const usedMirrorIds: number[] = [];
  const rayWaypoints: Array<{ row: number; col: number }> = [];

  while (r >= 0 && r < board.rows && c >= 0 && c < board.cols) {
    const cellIdx = r * board.cols + c;
    if (visitedStates) {
      const stateKey = (cellIdx << 2) | DIRECTION_INDEX[dir];
      if (visitedStates.has(stateKey)) {
        return { clear: false, usedPortalId: null, usedMirrorIds: [], rayWaypoints: [] };
      }
      visitedStates.add(stateKey);
    }

    if (occupied.has(cellIdx)) {
      return { clear: false, usedPortalId: null, usedMirrorIds: [], rayWaypoints: [] };
    }

    if (hasMirrors && mirrors) {
      const mirror = findMirrorAt(mirrors, r, c);
      if (mirror) {
        usedMirrorIds.push(mirror.id);
        rayWaypoints.push({ row: r, col: c });
        dir = reflectDirection(dir, mirror.kind);
        [dr, dc] = DIRECTION_DELTAS[dir];
      }
    }

    if (visitedPortals && portals) {
      const hit = findUnvisitedPortalAt(portals, r, c, visitedPortals);
      if (hit) {
        visitedPortals.add(hit.portal.id);
        usedPortalId = hit.portal.id;
        r = hit.destRow;
        c = hit.destCol;
        if (visitedStates) {
          visitedStates.clear();
        }
        if (occupied.has(r * board.cols + c)) {
          return { clear: false, usedPortalId: null, usedMirrorIds: [], rayWaypoints: [] };
        }
      }
    }

    r += dr;
    c += dc;
  }

  rayWaypoints.push({ row: r, col: c });
  return { clear: true, usedPortalId, usedMirrorIds, rayWaypoints };
}

function isTileClearableWithOccupancy(
  board: BoardState,
  tile: TileState,
  occupied: Set<number>,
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

  if (!traceTileRayWithOccupancy(board, tile, occupied).clear) {
    return false;
  }

  if (tile.linkedId != null) {
    const partner = board.tiles.find((t) => t.id === tile.linkedId);
    if (partner) {
      if (
        partner.kind !== 'arrow' ||
        partner.frozen > 0 ||
        (partner.armor ?? 0) > 0 ||
        partner.bossLocked ||
        partner.dir === null
      ) {
        return false;
      }
      if (!traceTileRayWithOccupancy(board, partner, occupied).clear) {
        return false;
      }
    }
  }

  return true;
}

function emptyOutcome(
  status: Exclude<MoveStatus, 'cleared'>,
  board: BoardState,
): MoveOutcome {
  return {
    status,
    nextBoard: cloneBoard(board),
    thawedIds: [],
    lightningStrikeIds: [],
    shatteredSealIds: [],
    rotatedSpinnerIds: [],
    newlyFreedCount: 0,
    usedPortalId: null,
    usedMirrorIds: [],
    rayWaypoints: [],
    linkedClearedId: null,
    linkedRayWaypoints: [],
    armorCrackedIds: [],
    countdownExplodedIds: [],
    bossUnlockedIds: [],
    clearedRows: [],
    clearedCols: [],
  };
}

function doesSealMatchKey(seal: TileState, keyColor: TileColor): boolean {
  if (seal.kind !== 'seal' || seal.sealColor === null) {
    return false;
  }
  return (seal.sealColor ?? seal.color) === keyColor;
}

/** Return true iff tile exists, is a thawed arrow, and its exit ray is unobstructed. */
export function isTileClearable(board: BoardState, tileId: number): boolean {
  const tile = board.tiles.find((t) => t.id === tileId);
  if (!tile) {
    return false;
  }
  return isTileClearableWithOccupancy(board, tile, buildOccupiedCellSet(board));
}

/**
 * Compute the full grid waypoint polyline (tile origin -> mirror bends -> off-board exit)
 * for a clearable arrow tile, or null if the tile cannot exit.
 */
export function computeTileExitWaypoints(
  board: BoardState,
  tileId: number,
): Array<{ row: number; col: number }> | null {
  const tile = board.tiles.find((t) => t.id === tileId);
  if (!tile) {
    return null;
  }
  const occupied = buildOccupiedCellSet(board);
  if (!isTileClearableWithOccupancy(board, tile, occupied)) {
    return null;
  }
  const trace = traceTileRayWithOccupancy(board, tile, occupied);
  if (!trace.clear) {
    return null;
  }
  return [{ row: tile.row, col: tile.col }, ...trace.rayWaypoints];
}

/** Return the IDs of all tiles on the board that can currently exit unobstructed. */
export function getValidMoveIds(board: BoardState): number[] {
  const occupied = buildOccupiedCellSet(board);
  const validIds: number[] = [];

  for (const tile of board.tiles) {
    if (isTileClearableWithOccupancy(board, tile, occupied)) {
      validIds.push(tile.id);
    }
  }

  return validIds;
}

/** Return true iff no arrow tiles remain on the board. */
export function isBoardWon(board: BoardState): boolean {
  return board.tiles.every((tile) => tile.kind !== 'arrow');
}

/** Return true iff the board is not yet won and has zero valid moves. */
export function isDeadlocked(board: BoardState): boolean {
  return !isBoardWon(board) && getValidMoveIds(board).length === 0;
}

/** Purely apply a player tap on tileId and return the resulting MoveOutcome without mutating board. */
export function applyTileTap(board: BoardState, tileId: number): MoveOutcome {
  const target = board.tiles.find((t) => t.id === tileId);
  if (!target) {
    return emptyOutcome('invalid', board);
  }
  if (target.kind === 'seal') {
    return emptyOutcome('seal_tap', board);
  }
  if (target.bossLocked) {
    return emptyOutcome('boss_locked_tap', board);
  }
  if ((target.armor ?? 0) > 0) {
    return emptyOutcome('armored_tap', board);
  }
  if (target.frozen > 0) {
    return emptyOutcome('frozen_tap', board);
  }

  const beforeOccupied = buildOccupiedCellSet(board);
  const targetRay = traceTileRayWithOccupancy(board, target, beforeOccupied);
  if (!targetRay.clear) {
    return emptyOutcome('blocked', board);
  }

  let partner: TileState | null = null;
  let partnerRay: RayTraceResult | null = null;
  if (target.linkedId != null) {
    const foundPartner = board.tiles.find((t) => t.id === target.linkedId) ?? null;
    if (foundPartner) {
      if (
        foundPartner.kind !== 'arrow' ||
        foundPartner.frozen > 0 ||
        (foundPartner.armor ?? 0) > 0 ||
        foundPartner.bossLocked ||
        foundPartner.dir === null
      ) {
        return emptyOutcome('blocked', board);
      }
      partnerRay = traceTileRayWithOccupancy(board, foundPartner, beforeOccupied);
      if (!partnerRay.clear) {
        return emptyOutcome('blocked', board);
      }
      partner = foundPartner;
    }
  }

  const wasClearableIds = new Set<number>();
  for (const tile of board.tiles) {
    if (isTileClearableWithOccupancy(board, tile, beforeOccupied)) {
      wasClearableIds.add(tile.id);
    }
  }

  const clearedTiles: TileState[] = partner ? [target, partner] : [target];
  const clearedIdSet = new Set<number>(clearedTiles.map((t) => t.id));
  const activeKeyColors = new Set<TileColor>();
  for (const ct of clearedTiles) {
    if (ct.keyColor != null) {
      activeKeyColors.add(ct.keyColor);
    }
  }

  const thawedIds: number[] = [];
  const lightningStrikeIds: number[] = [];
  const shatteredSealIds: number[] = [];
  const rotatedSpinnerIds: number[] = [];
  const armorCrackedIds: number[] = [];
  const countdownExplodedIds: number[] = [];
  const bossUnlockedIds: number[] = [];
  const remainingTiles: TileState[] = [];

  for (const tile of board.tiles) {
    if (clearedIdSet.has(tile.id)) {
      continue;
    }
    let matchedSeal = false;
    for (const keyColor of activeKeyColors) {
      if (doesSealMatchKey(tile, keyColor)) {
        matchedSeal = true;
        break;
      }
    }
    if (matchedSeal) {
      shatteredSealIds.push(tile.id);
      continue;
    }

    const nextTile: TileState = { ...tile };
    if (nextTile.linkedId != null && clearedIdSet.has(nextTile.linkedId)) {
      nextTile.linkedId = null;
    }
    if (nextTile.frozen > 0) {
      nextTile.frozen -= 1;
      if (nextTile.frozen === 0) {
        thawedIds.push(nextTile.id);
      }
    }
    if (nextTile.spinner && nextTile.kind === 'arrow' && nextTile.dir !== null) {
      nextTile.dir = rotateDirectionCW(nextTile.dir);
      rotatedSpinnerIds.push(nextTile.id);
    }

    const isAdjacentToCleared = clearedTiles.some(
      (ct) => Math.abs(nextTile.row - ct.row) + Math.abs(nextTile.col - ct.col) === 1,
    );
    if (isAdjacentToCleared) {
      if ((nextTile.armor ?? 0) > 0) {
        nextTile.armor = (nextTile.armor ?? 0) - 1;
        armorCrackedIds.push(nextTile.id);
      }
      if (nextTile.bossLocked) {
        nextTile.bossLocked = false;
        bossUnlockedIds.push(nextTile.id);
      }
    }

    if (nextTile.countdown != null && nextTile.countdown > 0) {
      nextTile.countdown -= 1;
      if (nextTile.countdown <= 0) {
        countdownExplodedIds.push(nextTile.id);
        nextTile.countdown = 4;
      }
    }

    remainingTiles.push(nextTile);
  }

  for (const ct of clearedTiles) {
    if (!ct.lightning) {
      continue;
    }
    for (const nextTile of remainingTiles) {
      const manhattan = Math.abs(nextTile.row - ct.row) + Math.abs(nextTile.col - ct.col);
      if (manhattan !== 1) {
        continue;
      }
      let struck = false;
      if (nextTile.frozen > 0) {
        nextTile.frozen -= 1;
        struck = true;
        if (nextTile.frozen === 0 && !thawedIds.includes(nextTile.id)) {
          thawedIds.push(nextTile.id);
        }
      }
      if ((nextTile.armor ?? 0) > 0) {
        nextTile.armor = (nextTile.armor ?? 0) - 1;
        struck = true;
        if (!armorCrackedIds.includes(nextTile.id)) {
          armorCrackedIds.push(nextTile.id);
        }
      }
      if (nextTile.bossLocked) {
        nextTile.bossLocked = false;
        struck = true;
        if (!bossUnlockedIds.includes(nextTile.id)) {
          bossUnlockedIds.push(nextTile.id);
        }
      }
      if (struck && !lightningStrikeIds.includes(nextTile.id)) {
        lightningStrikeIds.push(nextTile.id);
      }
    }
  }

  const touchedRows = new Set<number>();
  const touchedCols = new Set<number>();
  for (const ct of clearedTiles) {
    touchedRows.add(ct.row);
    touchedCols.add(ct.col);
  }
  const clearedRows = Array.from(touchedRows)
    .filter(
      (row) =>
        board.tiles.some((t) => t.kind === 'arrow' && t.row === row) &&
        !remainingTiles.some((t) => t.kind === 'arrow' && t.row === row),
    )
    .sort((a, b) => a - b);
  const clearedCols = Array.from(touchedCols)
    .filter(
      (col) =>
        board.tiles.some((t) => t.kind === 'arrow' && t.col === col) &&
        !remainingTiles.some((t) => t.kind === 'arrow' && t.col === col),
    )
    .sort((a, b) => a - b);

  const nextBoard: BoardState = {
    rows: board.rows,
    cols: board.cols,
    tiles: remainingTiles,
  };
  if (board.portals) {
    nextBoard.portals = board.portals.map((portal) => ({
      ...portal,
      a: { ...portal.a },
      b: { ...portal.b },
    }));
  }
  if (board.mirrors) {
    nextBoard.mirrors = board.mirrors.map((mirror) => ({ ...mirror }));
  }

  const afterOccupied = buildOccupiedCellSet(nextBoard);
  let newlyFreedCount = 0;
  for (const tile of nextBoard.tiles) {
    if (!wasClearableIds.has(tile.id) && isTileClearableWithOccupancy(nextBoard, tile, afterOccupied)) {
      newlyFreedCount += 1;
    }
  }

  return {
    status: 'cleared',
    nextBoard,
    thawedIds,
    lightningStrikeIds,
    shatteredSealIds,
    rotatedSpinnerIds,
    newlyFreedCount,
    usedPortalId: targetRay.usedPortalId,
    usedMirrorIds: targetRay.usedMirrorIds,
    rayWaypoints: targetRay.rayWaypoints,
    linkedClearedId: partner ? partner.id : null,
    linkedRayWaypoints: partnerRay ? partnerRay.rayWaypoints : [],
    armorCrackedIds,
    countdownExplodedIds,
    bossUnlockedIds,
    clearedRows,
    clearedCols,
  };
}

/**
 * Purely apply the Jade Hammer power-up to tileId:
 * - Boss-locked tile -> clears bossLocked ('thawed')
 * - Armored tile (armor > 0) -> strips all armor layers ('thawed')
 * - Frozen tile (frozen > 0) -> immediately thawed ('thawed')
 * - Any unlocked/unarmored/thawed arrow or stone seal -> shattered/removed ('shattered')
 */
export function applyHammerToTile(board: BoardState, tileId: number): HammerOutcome {
  const target = board.tiles.find((t) => t.id === tileId);
  if (!target) {
    return {
      status: 'invalid',
      nextBoard: cloneBoard(board),
      targetTileId: tileId,
      newlyFreedCount: 0,
    };
  }

  const beforeOccupied = buildOccupiedCellSet(board);
  const wasClearableIds = new Set<number>();
  for (const tile of board.tiles) {
    if (isTileClearableWithOccupancy(board, tile, beforeOccupied)) {
      wasClearableIds.add(tile.id);
    }
  }

  const nextBoard = cloneBoard(board);
  let status: 'shattered' | 'thawed';

  if (target.bossLocked) {
    const nextTarget = nextBoard.tiles.find((t) => t.id === tileId)!;
    nextTarget.bossLocked = false;
    status = 'thawed';
  } else if ((target.armor ?? 0) > 0) {
    const nextTarget = nextBoard.tiles.find((t) => t.id === tileId)!;
    nextTarget.armor = 0;
    status = 'thawed';
  } else if (target.frozen > 0) {
    const nextTarget = nextBoard.tiles.find((t) => t.id === tileId)!;
    nextTarget.frozen = 0;
    status = 'thawed';
  } else {
    nextBoard.tiles = nextBoard.tiles.filter((t) => t.id !== tileId);
    for (const remaining of nextBoard.tiles) {
      if (remaining.linkedId === tileId) {
        remaining.linkedId = null;
      }
    }
    status = 'shattered';
  }

  const afterOccupied = buildOccupiedCellSet(nextBoard);
  let newlyFreedCount = 0;
  for (const tile of nextBoard.tiles) {
    if (!wasClearableIds.has(tile.id) && isTileClearableWithOccupancy(nextBoard, tile, afterOccupied)) {
      newlyFreedCount += 1;
    }
  }

  return {
    status,
    nextBoard,
    targetTileId: tileId,
    newlyFreedCount,
  };
}

/**
 * Boss Counter-Attack helper: deterministically applies Thiên Kiếp Lôi Phù (bossLocked)
 * to 1 safe arrow tile without ever causing a deadlock (getValidMoveIds > 0 guaranteed).
 */
export function applyBossCounterLock(
  board: BoardState,
  seed: number,
): { lockedTileId: number | null; nextBoard: BoardState } {
  const candidates = board.tiles.filter((t) => t.kind === 'arrow' && !t.bossLocked);
  const safeCandidates: TileState[] = [];

  for (const candidate of candidates) {
    const testBoard = cloneBoard(board);
    const testTile = testBoard.tiles.find((t) => t.id === candidate.id)!;
    testTile.bossLocked = true;
    if (getValidMoveIds(testBoard).length > 0) {
      safeCandidates.push(candidate);
    }
  }

  if (safeCandidates.length === 0) {
    return { lockedTileId: null, nextBoard: cloneBoard(board) };
  }

  const index = (Math.floor(seed) >>> 0) % safeCandidates.length;
  const chosen = safeCandidates[index];
  const nextBoard = cloneBoard(board);
  const target = nextBoard.tiles.find((t) => t.id === chosen.id)!;
  target.bossLocked = true;

  return { lockedTileId: chosen.id, nextBoard };
}

/** Clear all active Boss Counter-Attack seals (bossLocked) across the board (e.g., on Fever activation). */
export function clearAllBossLocks(
  board: BoardState,
): { unlockedIds: number[]; nextBoard: BoardState } {
  const nextBoard = cloneBoard(board);
  const unlockedIds: number[] = [];
  for (const tile of nextBoard.tiles) {
    if (tile.bossLocked) {
      tile.bossLocked = false;
      unlockedIds.push(tile.id);
    }
  }
  return { unlockedIds, nextBoard };
}
