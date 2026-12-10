import { describe, it, expect } from 'vitest';
import {
  DIRECTIONS,
  rotateDirectionCW,
  cloneBoard,
  type BoardState,
} from '../src/game/types';

describe('game types helpers', () => {
  it('rotates directions clockwise in order', () => {
    expect(DIRECTIONS).toEqual(['up', 'right', 'down', 'left']);
    expect(rotateDirectionCW('up')).toBe('right');
    expect(rotateDirectionCW('right')).toBe('down');
    expect(rotateDirectionCW('down')).toBe('left');
    expect(rotateDirectionCW('left')).toBe('up');
  });

  it('deep-clones BoardState and its tiles', () => {
    const original: BoardState = {
      rows: 2,
      cols: 2,
      tiles: [
        {
          id: 1,
          row: 0,
          col: 0,
          dir: 'up',
          color: 'jade',
          kind: 'arrow',
          frozen: 1,
          spinner: true,
          keyColor: 'gold',
        },
        {
          id: 2,
          row: 1,
          col: 1,
          dir: null,
          color: 'gold',
          kind: 'seal',
          frozen: 0,
          spinner: false,
          sealColor: 'gold',
        },
      ],
      portals: [
        {
          id: 1,
          a: { row: 0, col: 1 },
          b: { row: 1, col: 0 },
          color: 'violet',
        },
      ],
    };

    const cloned = cloneBoard(original);
    expect(cloned).toEqual(original);
    expect(cloned).not.toBe(original);
    expect(cloned.tiles).not.toBe(original.tiles);
    expect(cloned.tiles[0]).not.toBe(original.tiles[0]);
    expect(cloned.portals).not.toBe(original.portals);
    expect(cloned.portals![0]).not.toBe(original.portals![0]);
    expect(cloned.portals![0].a).not.toBe(original.portals![0].a);

    cloned.tiles[0].dir = 'right';
    cloned.tiles[0].frozen = 0;
    cloned.portals![0].a.row = 99;
    expect(original.tiles[0].dir).toBe('up');
    expect(original.tiles[0].frozen).toBe(1);
    expect(original.portals![0].a.row).toBe(0);
  });
});
