import { type Direction, type LevelDefinition, type TileColor, type TileState } from './types';

function arrowTile(
  id: number,
  row: number,
  col: number,
  dir: Direction,
  color: TileColor,
): TileState {
  return {
    id,
    row,
    col,
    dir,
    color,
    kind: 'arrow',
    frozen: 0,
    spinner: false,
    keyColor: null,
    sealColor: null,
  };
}

/**
 * Five handcrafted onboarding levels introducing core exit-ray clearing
 * from a 3x3 board with a tutorial hint tile up to a 5x5 interlocking puzzle.
 */
export const ONBOARDING_LEVELS: readonly LevelDefinition[] = [
  {
    id: 1,
    seed: 101,
    tutorialHintTileId: 1,
    board: {
      rows: 3,
      cols: 3,
      tiles: [
        arrowTile(1, 0, 1, 'up', 'jade'),
        arrowTile(2, 1, 1, 'up', 'azure'),
        arrowTile(3, 1, 2, 'left', 'gold'),
        arrowTile(4, 2, 1, 'up', 'violet'),
      ],
    },
  },
  {
    id: 2,
    seed: 202,
    board: {
      rows: 4,
      cols: 4,
      tiles: [
        arrowTile(1, 0, 1, 'up', 'jade'),
        arrowTile(2, 1, 1, 'up', 'jade'),
        arrowTile(3, 1, 2, 'left', 'azure'),
        arrowTile(4, 2, 2, 'up', 'gold'),
        arrowTile(5, 2, 0, 'right', 'violet'),
        arrowTile(6, 3, 0, 'up', 'azure'),
        arrowTile(7, 0, 3, 'right', 'gold'),
      ],
    },
  },
  {
    id: 3,
    seed: 303,
    board: {
      rows: 4,
      cols: 4,
      tiles: [
        arrowTile(1, 0, 0, 'left', 'jade'),
        arrowTile(2, 0, 2, 'left', 'azure'),
        arrowTile(3, 1, 2, 'up', 'gold'),
        arrowTile(4, 1, 3, 'left', 'violet'),
        arrowTile(5, 2, 3, 'up', 'jade'),
        arrowTile(6, 2, 1, 'right', 'azure'),
        arrowTile(7, 3, 1, 'up', 'gold'),
        arrowTile(8, 3, 3, 'down', 'violet'),
        arrowTile(9, 1, 0, 'down', 'jade'),
      ],
    },
  },
  {
    id: 4,
    seed: 404,
    board: {
      rows: 5,
      cols: 5,
      tiles: [
        arrowTile(1, 0, 2, 'up', 'jade'),
        arrowTile(2, 1, 2, 'up', 'azure'),
        arrowTile(3, 1, 4, 'left', 'gold'),
        arrowTile(4, 3, 4, 'up', 'violet'),
        arrowTile(5, 3, 1, 'right', 'jade'),
        arrowTile(6, 2, 1, 'down', 'azure'),
        arrowTile(7, 2, 3, 'left', 'gold'),
        arrowTile(8, 4, 3, 'up', 'violet'),
        arrowTile(9, 4, 0, 'right', 'jade'),
        arrowTile(10, 0, 0, 'left', 'azure'),
        arrowTile(11, 0, 4, 'right', 'gold'),
        arrowTile(12, 2, 0, 'up', 'violet'),
      ],
    },
  },
  {
    id: 5,
    seed: 505,
    board: {
      rows: 5,
      cols: 5,
      tiles: [
        arrowTile(1, 0, 1, 'up', 'jade'),
        arrowTile(2, 2, 1, 'up', 'azure'),
        arrowTile(3, 2, 4, 'left', 'gold'),
        arrowTile(4, 4, 4, 'up', 'violet'),
        arrowTile(5, 4, 2, 'right', 'jade'),
        arrowTile(6, 1, 2, 'down', 'azure'),
        arrowTile(7, 1, 0, 'right', 'gold'),
        arrowTile(8, 3, 0, 'up', 'violet'),
        arrowTile(9, 3, 3, 'left', 'jade'),
        arrowTile(10, 0, 3, 'down', 'azure'),
        arrowTile(11, 0, 2, 'right', 'gold'),
        arrowTile(12, 0, 4, 'right', 'violet'),
        arrowTile(13, 4, 0, 'down', 'jade'),
        arrowTile(14, 4, 1, 'left', 'azure'),
        arrowTile(15, 3, 1, 'left', 'gold'),
      ],
    },
  },
];
