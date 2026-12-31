import { describe, expect, it } from 'vitest';
import { PLAYER_H, PLAYER_W, TILE } from '../src/sim/constants';
import { parseLevel, type EntityDef } from '../src/sim/level';
import { LEVELS } from '../src/sim/levels';
import { overlaps } from '../src/sim/physics';

describe('parseLevel', () => {
  it('yan yana karoları birleştirir ve başlangıçları zemine oturtur', () => {
    const level = parseLevel('t', ['1234', '##.#']);
    expect(level.tiles).toEqual([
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
    ['iki anahtar', ['1234KK', '######']],
  ])('hatalı haritayı reddeder: %s', (_, rows) => {
    expect(() => parseLevel('t', rows)).toThrow();
  });

  const hold: EntityDef = { type: 'button', kind: 'hold', channel: 'a' };
  const gate: EntityDef = { type: 'gate', channels: ['a'] };

  it('harfleri nesnelere çevirir', () => {
    const level = parseLevel('t', ['.....#.', '1234BGP', '....BGP', '#a#####'], {
      B: { type: 'block', players: 3 },
      G: gate,
      a: hold,
      P: { type: 'platform', axis: 'y', travel: -1, drive: { type: 'auto' } },
    });
    expect(level.blocks).toEqual([{ box: { x: 162, y: 40, w: 36, h: 80 }, players: 3 }]);
    expect(level.gates[0]!.box).toEqual({ x: 200, y: 40, w: 40, h: 80 });
    expect(level.buttons[0]!.box.y + level.buttons[0]!.box.h).toBe(4 * TILE);
    expect(level.platforms[0]).toMatchObject({ travel: -TILE, box: { x: 240, y: 40, w: 40 } });
  });

  it.each<[string, string[], Record<string, EntityDef>]>([
    ['haritada olmayan nesne', ['1234', '####'], { a: hold }],
    ['dolu dikdörtgen olmayan nesne', ['1234B.B'], { B: { type: 'block', players: 2 } }],
    ['üstü açık kapı', ['......', '1234Ga'], { G: gate, a: hold }],
    ['düğmesi olmayan kanal', ['....#', '1234G'], { G: gate }],
    [
      'yolu kapalı platform',
      ['1234P#'],
      { P: { type: 'platform', axis: 'x', travel: 1, drive: { type: 'auto' } } },
    ],
  ])('hatalı nesneyi reddeder: %s', (_, rows, legend) => {
    expect(() => parseLevel('t', rows, legend)).toThrow();
  });
});

describe.each(LEVELS.map((level) => [level.name, level] as const))('%s', (_, level) => {
  it('başlangıçları boş alandadır, anahtarı ve çıkışı vardır', () => {
    for (const spawn of level.spawns) {
      const box = { ...spawn, w: PLAYER_W, h: PLAYER_H };
      expect([...level.solids, ...level.spikes].some((s) => overlaps(box, s))).toBe(false);
    }
    expect(level.key).not.toBeNull();
    expect(level.exit).not.toBeNull();
  });
});
