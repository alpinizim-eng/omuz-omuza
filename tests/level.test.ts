import { describe, expect, it } from 'vitest';
import { PLAYER_H, PLAYER_W, TILE } from '../src/sim/constants';
import { parseLevel } from '../src/sim/level';
import { TEST_ROOM } from '../src/sim/levels/testRoom';
import { overlaps } from '../src/sim/physics';

describe('parseLevel', () => {
  it('yan yana karoları birleştirir ve başlangıçları zemine oturtur', () => {
    const level = parseLevel('t', ['1234', '##.#']);
    expect(level.solids).toEqual([
      { x: 0, y: TILE, w: 2 * TILE, h: TILE },
      { x: 3 * TILE, y: TILE, w: TILE, h: TILE },
    ]);
    expect(level.spawns).toHaveLength(4);
    expect(level.spawns[0]!.y + PLAYER_H).toBe(TILE);
  });

  it.each([
    ['boş harita', []],
    ['eşit olmayan satır', ['1234', '###']],
    ['bilinmeyen karo', ['1234', '##?#']],
    ['eksik başlangıç', ['123.', '####']],
    ['yinelenen başlangıç', ['12341', '#####']],
  ])('hatalı haritayı reddeder: %s', (_, rows) => {
    expect(() => parseLevel('t', rows)).toThrow();
  });
});

describe('Test Odası', () => {
  it('16:9 oranındadır ve başlangıçlar boş alandadır', () => {
    expect(TEST_ROOM.width / TEST_ROOM.height).toBeCloseTo(16 / 9);
    for (const spawn of TEST_ROOM.spawns) {
      const box = { ...spawn, w: PLAYER_W, h: PLAYER_H };
      expect(TEST_ROOM.solids.some((s) => overlaps(box, s))).toBe(false);
    }
  });
});
