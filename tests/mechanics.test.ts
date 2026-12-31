import { describe, expect, it } from 'vitest';
import {
  ELEVATOR_GRACE_TICKS,
  KEY_PASS_TICKS,
  PLAYER_H,
  PLAYER_W,
  RESTART_TICKS,
  RUN_SPEED,
  SNEEZE_EVERY_TICKS,
  TILE,
} from '../src/sim/constants';
import { parseLevel, type EntityDef, type Level, type SurpriseKind } from '../src/sim/level';
import { exitBox } from '../src/sim/mechanisms';
import { createWorld, stepWorld, type PlayerInput, type WorldState } from '../src/sim/world';
import {
  JUMP,
  LEFT,
  RIGHT,
  expectNoOverlaps,
  randomInputs,
  run,
  runUntil,
  seededRandom,
} from './helpers';

const IDLE = undefined;

function start(level: Level, count = 2): WorldState {
  const world = createWorld(level, count);
  run(level, world, 2);
  return world;
}

/** Oyuncuyu ayakları verilen yüksekliğe gelecek şekilde yerleştirir. */
function place(world: WorldState, player: number, x: number, feet: number): void {
  Object.assign(world.players[player]!, { x, y: feet - PLAYER_H, vx: 0, vy: 0, standingOn: -1 });
}

/** Bütün oyuncuları ilkinin üstüne dizer. */
function stack(level: Level, world: WorldState, x: number, feet: number): void {
  world.players.forEach((_, i) => place(world, i, x, feet - i * PLAYER_H));
  run(level, world, 1);
}

describe('kule', () => {
  const yard = parseLevel(
    'avlu',
    [
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '#1234.........PPP......LLL.....#',
      '################################',
    ],
    {
      P: { type: 'platform', axis: 'x', travel: 4, drive: { type: 'auto' } },
      L: { type: 'platform', axis: 'y', travel: -2, drive: { type: 'auto' } },
    },
  );

  /** Kule boyunca kimsenin kıpırdamadığını, temasın bir tick bile kopmadığını denetler. */
  function expectSteady(world: WorldState, support: number): void {
    const [base] = world.players;
    world.players.forEach((p, i) => {
      expect(p.standingOn).toBe(i === 0 ? support : i - 1);
      expect(p.x).toBeCloseTo(base!.x, 6);
      expect(p.y).toBeCloseTo(base!.y - i * PLAYER_H, 6);
    });
  }

  it('4 kişilik kule koşar, durur, döner ve zıplarken hiç titremez', () => {
    const world = start(yard, 4);
    stack(yard, world, 5 * TILE, 8 * TILE);
    const script: [number, PlayerInput | undefined][] = [
      [60, IDLE],
      [45, RIGHT],
      [20, IDLE],
      [40, LEFT],
      [15, RIGHT],
      [30, IDLE],
      [1, JUMP],
      [60, RIGHT],
      [60, IDLE],
    ];
    const top = world.players[3]!;
    let lowest = Infinity;
    for (const [ticks, input] of script) {
      for (let i = 0; i < ticks; i++) {
        run(yard, world, 1, [input]);
        expect(top.grounded).toBe(true);
        expectSteady(world, -1);
        lowest = Math.min(lowest, top.y);
      }
    }
    expect(lowest).toBeLessThan(8 * TILE - 4 * PLAYER_H - 2 * TILE); // Gerçekten zıpladı.
  });

  it.each([
    ['yatay giden', 14.8, 0],
    ['inip çıkan', 23.8, 1],
  ])('%s platformda da titremez', (_, column, platform) => {
    const world = start(yard, 4);
    stack(yard, world, column * TILE, 7 * TILE);
    const axis = platform === 0 ? 'x' : 'y';
    const p = world.platforms[platform]!;
    let travelled = 0;
    for (let i = 0; i < 400; i++) {
      const offset = world.players[0]![axis] - p[axis];
      const before = p[axis];
      run(yard, world, 1);
      travelled += Math.abs(p[axis] - before);
      expect(world.players[0]![axis] - p[axis]).toBeCloseTo(offset, 6);
      expectSteady(world, 4 + platform);
    }
    expect(travelled).toBeGreaterThan(3 * TILE);
  });
});

describe('ağır blok', () => {
  const field = (players: number): Level =>
    parseLevel(
      'blok',
      [
        '#......................#',
        '#......................#',
        '#..........BB..........#',
        '#.1234.....BB..........#',
        '########################',
      ],
      { B: { type: 'block', players } },
    );
  const FLOOR = 4 * TILE;

  /** İlk `count` oyuncuyu bloğun soluna, arka arkaya dizer. */
  function lineUp(level: Level, world: WorldState, count: number): void {
    const block = world.blocks[0]!;
    world.players.forEach((_, i) => {
      place(world, i, i < count ? block.x - PLAYER_W * (i + 1) : TILE + i * 30, FLOOR);
    });
    run(level, world, 1);
  }

  it.each([
    [2, 1, false],
    [2, 2, true],
    [3, 2, false],
    [3, 3, true],
    [4, 3, false],
    [4, 4, true],
  ])('%i sayılı bloğu %i kişi iterse hareket: %s', (needed, pushing, moves) => {
    const level = field(needed);
    const world = start(level, 4);
    lineUp(level, world, pushing);
    const block = world.blocks[0]!;
    const { x } = block;
    run(level, world, 60, Array.from({ length: pushing }, () => RIGHT));
    if (moves) expect(block.x).toBeGreaterThan(x + TILE);
    else expect(block.x).toBe(x);
    expect(block.pushers).toBe(pushing);
  });

  it('itme sayısı kesintisiz sürer, blok sabit hızla kayar', () => {
    const level = field(4);
    const world = start(level, 4);
    lineUp(level, world, 4);
    run(level, world, 10, [RIGHT, RIGHT, RIGHT, RIGHT]);
    for (let i = 0; i < 60; i++) {
      const before = world.blocks[0]!.x;
      run(level, world, 1, [RIGHT, RIGHT, RIGHT, RIGHT]);
      expect(world.blocks[0]!.x - before).toBeCloseTo(1.5);
    }
  });

  it('zincirde ortadaki itmezse arkadaki sayılmaz', () => {
    const level = field(2);
    const world = start(level, 3);
    lineUp(level, world, 3);
    const { x } = world.blocks[0]!;
    run(level, world, 60, [RIGHT, IDLE, RIGHT]);
    expect(world.blocks[0]!.x).toBe(x);
  });

  it('biri bırakınca durur', () => {
    const level = field(2);
    const world = start(level, 2);
    lineUp(level, world, 2);
    run(level, world, 30, [RIGHT, RIGHT]);
    const { x } = world.blocks[0]!;
    run(level, world, 30, [RIGHT, IDLE]);
    expect(world.blocks[0]!.x - x).toBeLessThan(3);
  });

  it('sola da itilir, duvarda durur', () => {
    const level = field(2);
    const world = start(level, 2);
    const block = world.blocks[0]!;
    place(world, 0, block.x + block.w, FLOOR);
    place(world, 1, block.x + block.w + PLAYER_W, FLOOR);
    run(level, world, 600, [LEFT, LEFT]);
    expect(block.x).toBe(TILE);
  });

  it('yalnızca sağa itilen blok sola kıpırdamaz, duvara dayanıp bölümü kilitleyemez', () => {
    const level = parseLevel('tek yön', ['#..........#', '#1234BB....#', '############'], {
      B: { type: 'block', players: 2, onlyRight: true },
    });
    const world = start(level, 2);
    const block = world.blocks[0]!;
    const { x } = block;
    place(world, 0, block.x + block.w, 2 * TILE);
    place(world, 1, block.x + block.w + PLAYER_W, 2 * TILE);
    run(level, world, 120, [LEFT, LEFT]);
    expect(block.x).toBe(x);
    place(world, 0, block.x - PLAYER_W, 2 * TILE);
    place(world, 1, block.x - 2 * PLAYER_W, 2 * TILE);
    run(level, world, 60, [RIGHT, RIGHT]);
    expect(block.x).toBeGreaterThan(x + TILE);
  });

  it('istenen sayı oyundaki kişi sayısını aşmaz', () => {
    const level = field(4);
    const world = start(level, 2);
    lineUp(level, world, 2);
    const { x } = world.blocks[0]!;
    run(level, world, 60, [RIGHT, RIGHT]);
    expect(world.blocks[0]!.x).toBeGreaterThan(x + TILE);
  });

  it('üstündeki oyuncuyu taşır', () => {
    const level = field(2);
    const world = start(level, 3);
    lineUp(level, world, 2);
    const block = world.blocks[0]!;
    place(world, 2, block.x + 20, block.y);
    run(level, world, 1);
    run(level, world, 60, [RIGHT, RIGHT]);
    expect(world.players[2]!.x - block.x).toBeCloseTo(20);
    expect(world.players[2]!.grounded).toBe(true);
  });

  it('oyuncunun başına düşünce ezmez; oyuncu zıplayamaz ama altından çıkar', () => {
    const level = field(2);
    const world = start(level, 2);
    const block = world.blocks[0]!;
    place(world, 0, block.x + 24, FLOOR);
    block.y = FLOOR - PLAYER_H - block.h - 20;
    run(level, world, 30);
    expect(block.y + block.h).toBeCloseTo(FLOOR - PLAYER_H);
    run(level, world, 10, [JUMP]);
    expect(world.players[0]!.y).toBeCloseTo(FLOOR - PLAYER_H);
    run(level, world, 60, [LEFT]);
    expect(block.y + block.h).toBe(FLOOR);
    expectNoOverlaps(level, world);
  });

  it('kendi genişliğindeki çukuru doldurur', () => {
    const level = parseLevel(
      'çukur',
      ['#..........#', '#1234B.....#', '#######.####', '############'],
      { B: { type: 'block', players: 2 } },
    );
    const world = start(level, 2);
    const block = world.blocks[0]!;
    place(world, 0, block.x - PLAYER_W, 2 * TILE);
    place(world, 1, block.x - 2 * PLAYER_W, 2 * TILE);
    run(level, world, 120, [RIGHT, RIGHT]);
    expect(block.y + block.h).toBe(3 * TILE);
    expect(block.x).toBeGreaterThanOrEqual(7 * TILE);
  });

  it('boşluğa düşerse başlangıç yerine döner', () => {
    const level = field(2);
    const world = start(level, 2);
    const block = world.blocks[0]!;
    const { x, y } = level.blocks[0]!.box;
    block.y = level.height + 100;
    run(level, world, 2);
    expect(block).toMatchObject({ x, y });
  });
});

describe('düğmeler ve kapılar', () => {
  const room = (buttons: string, channels: string[], legend: Record<string, EntityDef>): Level =>
    parseLevel(
      'kapı',
      [
        '#...............####',
        '#...............G..#',
        `#1234.${buttons.padEnd(10, '.')}G..#`,
        '####################',
      ],
      { G: { type: 'gate', channels }, ...legend },
    );
  const FLOOR = 3 * TILE;
  const HOLD: EntityDef = { type: 'button', kind: 'hold', channel: 'x' };
  const LATCH: EntityDef = { type: 'button', kind: 'latch', channel: 'x' };
  const OPEN = 0;
  const CLOSED = 2 * TILE;
  const cell = (c: number): number => c * TILE + 6;

  it('basılı tutulan düğme bırakılınca kapı kapanır', () => {
    const level = room('.a', ['x'], { a: HOLD });
    const world = start(level);
    expect(world.gates[0]!.h).toBe(CLOSED);
    place(world, 0, cell(7), FLOOR);
    run(level, world, 60);
    expect(world.buttons[0]!.pressed).toBe(true);
    expect(world.gates[0]!.h).toBe(OPEN);
    place(world, 0, cell(3), FLOOR);
    run(level, world, 60);
    expect(world.buttons[0]!.pressed).toBe(false);
    expect(world.gates[0]!.h).toBe(CLOSED);
  });

  it('kalıcı düğme bırakılsa da kapı açık kalır', () => {
    const level = room('.a', ['x'], { a: LATCH });
    const world = start(level);
    place(world, 0, cell(7), FLOOR);
    run(level, world, 2);
    place(world, 0, cell(3), FLOOR);
    run(level, world, 60);
    expect(world.gates[0]!.h).toBe(OPEN);
  });

  it('kapalı kapı geçirmez, açık kapı geçirir', () => {
    const level = room('.a', ['x'], { a: HOLD });
    const world = start(level);
    place(world, 1, cell(12), FLOOR);
    run(level, world, 60, [IDLE, RIGHT]);
    expect(world.players[1]!.x + PLAYER_W).toBe(16 * TILE);
    place(world, 0, cell(7), FLOOR);
    run(level, world, 60, [IDLE, RIGHT]);
    expect(world.players[1]!.x).toBeGreaterThan(17 * TILE);
  });

  it('aynı kanaldaki düğmelerin hepsi gerekir', () => {
    const level = room('.a.b', ['x'], { a: HOLD, b: HOLD });
    const world = start(level);
    place(world, 0, cell(7), FLOOR);
    run(level, world, 60);
    expect(world.gates[0]!.h).toBe(CLOSED);
    place(world, 1, cell(9), FLOOR);
    run(level, world, 60);
    expect(world.gates[0]!.h).toBe(OPEN);
  });

  it('birden çok kanal dinleyen kapıya biri yeter', () => {
    const level = room('.a.b', ['x', 'y'], { a: HOLD, b: { ...LATCH, channel: 'y' } });
    const world = start(level);
    place(world, 1, cell(9), FLOOR);
    run(level, world, 60);
    expect(world.gates[0]!.h).toBe(OPEN);
  });

  it('ağır blok düğmeyi basılı tutar', () => {
    const level = room('.a..B', ['x'], { a: HOLD, B: { type: 'block', players: 2 } });
    const world = start(level);
    world.blocks[0]!.x = cell(7);
    run(level, world, 60);
    expect(world.gates[0]!.h).toBe(OPEN);
  });

  it('kapanan kapı altındakini ezmez, çekilince kapanır', () => {
    const level = room('.a', ['x'], { a: HOLD });
    const world = start(level);
    place(world, 0, cell(7), FLOOR);
    run(level, world, 60);
    place(world, 1, 16 * TILE + 6, FLOOR);
    place(world, 0, cell(3), FLOOR);
    run(level, world, 60);
    expectNoOverlaps(level, world);
    expect(world.gates[0]!.h).toBeCloseTo(CLOSED - PLAYER_H);
    run(level, world, 60, [IDLE, RIGHT]);
    expect(world.gates[0]!.h).toBe(CLOSED);
  });

  it('düğme platformu getirir, bırakılınca platform döner', () => {
    const level = parseLevel('köprü', ['#.......PP.#', '#1234.a....#', '############'], {
      a: HOLD,
      P: {
        type: 'platform',
        axis: 'x',
        travel: -3,
        drive: { type: 'channel', channels: ['x'] },
      },
    });
    const world = start(level);
    const home = world.platforms[0]!.x;
    run(level, world, 60);
    expect(world.platforms[0]!.x).toBe(home);
    place(world, 0, cell(6), 2 * TILE);
    run(level, world, 120);
    expect(world.platforms[0]!.x).toBeCloseTo(home - 3 * TILE);
    place(world, 0, cell(2), 2 * TILE);
    run(level, world, 120);
    expect(world.platforms[0]!.x).toBeCloseTo(home);
  });
});

describe('hareketli platform', () => {
  const level = parseLevel(
    'platform',
    [
      '#..............#',
      '#..............#',
      '#..............#',
      '#1234..PPP.....#',
      '################',
    ],
    { P: { type: 'platform', axis: 'x', travel: 5, drive: { type: 'auto' } } },
  );

  it('iki uç arasında durmadan gidip gelir', () => {
    const world = start(level);
    const p = world.platforms[0]!;
    const seen = { home: 0, far: 0 };
    let at = '';
    for (let i = 0; i < 1000; i++) {
      run(level, world, 1);
      const now = Math.abs(p.x - 7 * TILE) < 0.01 ? 'home' : Math.abs(p.x - 12 * TILE) < 0.01 ? 'far' : at;
      if (now !== at && now !== '') seen[now as keyof typeof seen]++;
      at = now;
      expect(p.x).toBeGreaterThanOrEqual(7 * TILE - 0.01);
      expect(p.x).toBeLessThanOrEqual(12 * TILE + 0.01);
    }
    expect(seen.home).toBeGreaterThanOrEqual(3);
    expect(seen.far).toBeGreaterThanOrEqual(3);
  });

  it('önündeki oyuncuyu iter, duvara sıkıştırırsa ezmeden bekler', () => {
    const world = start(level);
    place(world, 0, 11 * TILE, 4 * TILE);
    for (let i = 0; i < 300; i++) {
      run(level, world, 1);
      expectNoOverlaps(level, world);
    }
    expect(world.players[0]!.x + PLAYER_W).toBeCloseTo(15 * TILE);
    expect(world.platforms[0]!.x + 3 * TILE).toBeCloseTo(15 * TILE - PLAYER_W);
    expect(world.status).toBe('playing');
  });
});

describe('asansör', () => {
  const shaft = (players: number): Level =>
    parseLevel(
      'asansör',
      [
        '#..............#',
        '#..............#',
        '#..............#',
        '#..............#',
        '#..............#',
        '#..............#',
        '#1234...LLLL...#',
        '################',
      ],
      { L: { type: 'platform', axis: 'y', travel: -3, drive: { type: 'riders', players } } },
    );
  const LOW = 6 * TILE;
  const HIGH = 3 * TILE;

  /** İlk `count` oyuncuyu asansöre yan yana bindirir. */
  function board(world: WorldState, count: number): void {
    for (let i = 0; i < count; i++) place(world, i, 8 * TILE + 4 + i * 32, LOW);
  }

  it.each([
    [2, 1, false],
    [2, 2, true],
    [3, 2, false],
    [3, 3, true],
    [4, 3, false],
    [4, 4, true],
  ])('%i kişilik asansöre %i kişi binince hareket: %s', (needed, riding, moves) => {
    const level = shaft(needed);
    const world = start(level, 4);
    board(world, riding);
    run(level, world, 200);
    expect(world.platforms[0]!.y).toBeCloseTo(moves ? HIGH : LOW);
    expect(world.platforms[0]!.riders).toBe(riding);
    for (const p of world.players.slice(0, riding)) expect(p.grounded).toBe(true);
  });

  it('omuzda duranlar da sayılır', () => {
    const level = shaft(4);
    const world = start(level, 4);
    stack(level, world, 9 * TILE, LOW);
    run(level, world, 200);
    expect(world.platforms[0]!.y).toBeCloseTo(HIGH);
  });

  it('biri zıplayınca durmaz, inilince aşağı döner', () => {
    const level = shaft(2);
    const world = start(level, 2);
    board(world, 2);
    run(level, world, 20);
    for (let i = 0; i < 30; i++) {
      const { y } = world.platforms[0]!;
      run(level, world, 1, [i === 0 ? JUMP : IDLE]);
      expect(world.platforms[0]!.y).toBeLessThan(y);
    }
    place(world, 0, 2 * TILE, 7 * TILE);
    run(level, world, ELEVATOR_GRACE_TICKS + 200);
    expect(world.platforms[0]!.y).toBeCloseTo(LOW);
  });

  it('yukarı varınca, inmeye başlayan olsa da kalanları bir süre bekler', () => {
    const level = shaft(2);
    const world = start(level, 2);
    board(world, 2);
    run(level, world, 200);
    place(world, 0, 2 * TILE, 7 * TILE);
    run(level, world, 120);
    expect(world.platforms[0]!.y).toBeCloseTo(HIGH);
    run(level, world, 300);
    expect(world.platforms[0]!.y).toBeCloseTo(LOW);
  });

  it('tavana sıkışan olursa ezmeden bekler', () => {
    const level = parseLevel(
      'alçak',
      ['#########', '#......##', '#......##', '#1234LL##', '#########'],
      { L: { type: 'platform', axis: 'y', travel: -2, drive: { type: 'riders', players: 2 } } },
    );
    const world = start(level);
    stack(level, world, 5 * TILE + 20, 3 * TILE);
    for (let i = 0; i < 120; i++) {
      run(level, world, 1);
      expectNoOverlaps(level, world);
    }
    expect(world.players[1]!.y).toBeCloseTo(TILE);
    expect(world.status).toBe('playing');
  });
});

const GOAL_ROOM = parseLevel('hedef', [
  '#......................#',
  '#......................#',
  '#..1234.....K.......E..#',
  '########################',
]);
const GOAL_FLOOR = 3 * TILE;
const EXIT_X = 20 * TILE + 6;

describe('anahtar', () => {
  /** 0. oyuncu anahtarı almış, diğerleri uzakta. */
  function withKey(count = 2): WorldState {
    const world = start(GOAL_ROOM, count);
    place(world, 0, 12 * TILE, GOAL_FLOOR);
    run(GOAL_ROOM, world, KEY_PASS_TICKS + 5);
    expect(world.key!.holder).toBe(0);
    return world;
  }

  it('dokunan alır ve anahtar onu takip eder', () => {
    const world = withKey();
    const [p] = world.players;
    run(GOAL_ROOM, world, 60, [LEFT]);
    run(GOAL_ROOM, world, 60);
    const distance = Math.abs(world.key!.x + world.key!.w / 2 - (p!.x + PLAYER_W / 2));
    expect(distance).toBeCloseTo(30, 0);
    expect(world.key!.x).toBeGreaterThan(p!.x); // Sola bakıyor, anahtar arkasında.
  });

  it('başka oyuncu değince ona geçer ve temas sürdükçe geri dönmez', () => {
    const world = withKey();
    place(world, 1, 10 * TILE, GOAL_FLOOR);
    runUntil(GOAL_ROOM, world, [IDLE, RIGHT], () => world.key!.holder === 1);
    for (let i = 0; i < 200; i++) {
      run(GOAL_ROOM, world, 1, [LEFT, RIGHT]);
      expect(world.key!.holder).toBe(1);
    }
  });

  it('ayrılıp yeniden değince geri geçer', () => {
    const world = withKey();
    place(world, 1, 10 * TILE, GOAL_FLOOR);
    runUntil(GOAL_ROOM, world, [IDLE, RIGHT], () => world.key!.holder === 1);
    run(GOAL_ROOM, world, 40, [RIGHT, LEFT]);
    expect(world.key!.holder).toBe(1);
    runUntil(GOAL_ROOM, world, [LEFT, RIGHT], () => world.key!.holder === 0);
  });

  it('anahtarsız oyuncu kapıyı açamaz, anahtarı taşıyan açar', () => {
    const world = withKey();
    place(world, 1, EXIT_X, GOAL_FLOOR);
    run(GOAL_ROOM, world, 10);
    expect(world.exitOpen).toBe(false);
    run(GOAL_ROOM, world, 1, [IDLE, JUMP]);
    expect(world.players[1]!.inside).toBe(false);

    place(world, 1, 2 * TILE, GOAL_FLOOR);
    place(world, 0, EXIT_X, GOAL_FLOOR);
    run(GOAL_ROOM, world, 1);
    expect(world.exitOpen).toBe(true);
    expect(world.key!.used).toBe(true);
  });
});

describe('çıkış', () => {
  function withOpenExit(count: number): WorldState {
    const world = start(GOAL_ROOM, count);
    world.exitOpen = true;
    return world;
  }

  /** Oyuncuyu kapının önüne koyup zıplama tuşuna dokundurur. */
  function enter(world: WorldState, player: number): void {
    place(world, player, EXIT_X, GOAL_FLOOR);
    run(GOAL_ROOM, world, 2);
    run(GOAL_ROOM, world, 1, world.players.map((_, i) => (i === player ? JUMP : IDLE)));
  }

  it.each([2, 3, 4])('%i oyuncunun hepsi girince bölüm biter, eksikken bitmez', (count) => {
    const world = withOpenExit(count);
    for (let i = 0; i < count; i++) {
      expect(world.status).toBe('playing');
      enter(world, i);
      expect(world.players[i]!.inside).toBe(true);
    }
    expect(world.status).toBe('complete');
  });

  it('giren yer kaplamaz ve yeniden basınca geri çıkar', () => {
    const world = withOpenExit(2);
    enter(world, 0);
    run(GOAL_ROOM, world, 30, [RIGHT]);
    expect(world.players[0]!.inside).toBe(true);
    place(world, 1, EXIT_X, GOAL_FLOOR);
    run(GOAL_ROOM, world, 1, [JUMP]);
    expect(world.players[0]!.inside).toBe(true); // Önü dolu.
    place(world, 1, 2 * TILE, GOAL_FLOOR);
    run(GOAL_ROOM, world, 1);
    run(GOAL_ROOM, world, 1, [JUMP]);
    expect(world.players[0]!.inside).toBe(false);
  });

  it('bölüm bitince dünya durur', () => {
    const world = withOpenExit(2);
    enter(world, 0);
    enter(world, 1);
    const positions = (): number[][] => world.players.map((p) => [p.x, p.y]);
    const before = positions();
    run(GOAL_ROOM, world, 30, [RIGHT, LEFT]);
    expect(positions()).toEqual(before);
    expect(world.status).toBe('complete');
  });
});

describe('dikenler ve boşluklar', () => {
  const level = parseLevel(
    'tehlike',
    ['#.............#', '#1234K..a.^...#', '######.########'],
    { a: { type: 'button', kind: 'latch', channel: 'x' } },
  );

  it.each([
    ['diken', 10 * TILE + 6, 2 * TILE],
    ['boşluk', 6 * TILE + 6, 2 * TILE],
  ])('%s: biri ölünce bölüm herkes için baştan başlar', (_, x, feet) => {
    const world = start(level, 3);
    place(world, 0, 8 * TILE + 6, 2 * TILE);
    run(level, world, 10, [IDLE, RIGHT]);
    expect(world.buttons[0]!.pressed).toBe(true);

    place(world, 2, x, feet);
    runUntil(level, world, [], () => world.status === 'dead', 60);
    expect(world.players.map((p) => p.dead)).toEqual([false, false, true]);

    run(level, world, RESTART_TICKS);
    const { tick } = world;
    // Her şey başa döner; yalnızca deneme sayısı ve istatistikler birikir.
    const fresh = createWorld(level, 3);
    fresh.players[2]!.stats.deaths = 1;
    expect(world).toEqual({ ...fresh, tick, attempt: 2 });
  });

  it('yeniden başlama bir saniyeden kısa sürer', () => {
    expect(RESTART_TICKS).toBeLessThan(60);
  });

  it('basılı tutulan zıplama yeni denemede zıplatmaz', () => {
    const world = start(level, 2);
    place(world, 0, 10 * TILE + 6, 2 * TILE);
    run(level, world, RESTART_TICKS + 10, [JUMP, JUMP]);
    expect(world.attempt).toBe(2);
    expect(world.players[1]!.y).toBe(2 * TILE - PLAYER_H);
  });

  it('dikenin kenarından sıyırmak öldürmez', () => {
    const world = start(level, 2);
    place(world, 0, 10 * TILE - PLAYER_W + 5, 2 * TILE);
    run(level, world, 5);
    expect(world.status).toBe('playing');
  });
});

describe('süreli düğme', () => {
  const level = parseLevel(
    'süreli',
    ['#........#####', '#1234.a..G...#', '##############'],
    {
      a: { type: 'button', kind: 'timed', seconds: 2, channel: 'x' },
      G: { type: 'gate', channels: ['x'] },
    },
  );

  it('bırakılınca süresi kadar basılı kalır, basıldıkça süresi yenilenir', () => {
    const world = start(level);
    const [button] = world.buttons;
    place(world, 0, 6 * TILE + 6, 2 * TILE);
    run(level, world, 200);
    expect(button).toEqual({ pressed: true, left: 120 });
    place(world, 0, 2 * TILE, 2 * TILE);
    run(level, world, 119);
    expect(button!.pressed).toBe(true);
    expect(world.gates[0]!.h).toBe(0);
    run(level, world, 1);
    expect(button!.pressed).toBe(false);
  });
});

describe('sürprizler', () => {
  const stage = (surprise: SurpriseKind, map: string[]): Level =>
    parseLevel('şaka', map, { S: { type: 'surprise' } }, { surprise });

  it('alana giren başlatır, bir kez başlar', () => {
    const level = stage('disko', ['#......#', '#1234S.#', '########']);
    const world = start(level);
    run(level, world, 30);
    expect(world.surprise).toBe(-1);
    place(world, 0, 5 * TILE, 2 * TILE);
    run(level, world, 10);
    expect(world.surprise).toBe(9);
    place(world, 0, TILE, 2 * TILE);
    run(level, world, 10);
    expect(world.surprise).toBe(19);
  });

  it('kaçan kapı yer değiştirir; eski yerinden girilmez, yenisinden girilir', () => {
    const level = stage('kacan-kapi', [
      '#..................#',
      '#1234..........SE..#',
      '####################',
    ]);
    const world = start(level);
    expect(exitBox(level, world)).toEqual(level.exit);
    place(world, 0, 15 * TILE, 2 * TILE);
    run(level, world, 200);
    const exit = exitBox(level, world)!;
    expect(exit.x).toBe(level.exit!.x - 7 * TILE);

    for (const [x, inside] of [
      [level.exit!.x, false],
      [exit.x, true],
    ] as const) {
      place(world, 0, x + 6, 2 * TILE);
      run(level, world, 60);
      run(level, world, 1, [JUMP]);
      expect(world.players[0]!.inside).toBe(inside);
    }
  });

  it('hapşıran anahtar sıradaki oyuncuya uçar', () => {
    const level = stage('hapsiran-anahtar', [
      '#.............#',
      '#1234..KS.....#',
      '###############',
    ]);
    const world = start(level, 3);
    place(world, 1, 7 * TILE, 2 * TILE);
    run(level, world, 10);
    expect(world.key!.holder).toBe(1);
    place(world, 1, 8 * TILE + 6, 2 * TILE);
    run(level, world, SNEEZE_EVERY_TICKS - 5);
    expect(world.key!.holder).toBe(1);
    run(level, world, 10);
    expect(world.key!.holder).toBe(2);
    run(level, world, SNEEZE_EVERY_TICKS);
    expect(world.key!.holder).toBe(0);
  });
});

describe('hepsi bir arada', () => {
  const arena = parseLevel(
    'arena',
    [
      '################################',
      '#...................#..........#',
      '#...................#..........#',
      '#......PPP..........#..........#',
      '#...................G..........#',
      '#...................G..........#',
      '#...........LLL.#############..#',
      '#..............................#',
      '#....######..................###',
      '#...............BB.............#',
      '#.1234..a.......BB..C..b....RR.#',
      '################################',
    ],
    {
      P: { type: 'platform', axis: 'x', travel: 7, drive: { type: 'auto' } },
      L: { type: 'platform', axis: 'y', travel: 3, drive: { type: 'riders', players: 2 } },
      R: { type: 'platform', axis: 'x', travel: -4, drive: { type: 'channel', channels: ['x'] } },
      G: { type: 'gate', channels: ['x', 'y'] },
      a: { type: 'button', kind: 'hold', channel: 'x' },
      b: { type: 'button', kind: 'hold', channel: 'y' },
      B: { type: 'block', players: 2 },
      C: { type: 'block', players: 1 },
    },
  );

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('rastgele girdide hiçbir şey iç içe geçmez (%i)', (seed) => {
    const random = seededRandom(seed);
    const world = createWorld(arena, 4);
    let inputs = randomInputs(random, 4);
    const seen = { shoulder: false, block: false, elevator: false, gate: false };
    const blockX = world.blocks.map((b) => b.x);

    for (let t = 0; t < 5000; t++) {
      if (t % 8 === 0) inputs = randomInputs(random, 4);
      // Ara sıra herkes aynı yöne basar ki bloklar itilsin, kuleler oluşsun.
      if (t % 400 < 160) {
        const direction = t % 800 < 400 ? LEFT : RIGHT;
        inputs = inputs.map((i) => ({ ...direction, jump: i.jump }));
      }
      stepWorld(arena, world, inputs);
      expectNoOverlaps(arena, world);
      for (const p of world.players) {
        expect(Math.abs(p.vx)).toBeLessThanOrEqual(RUN_SPEED);
        seen.shoulder ||= p.standingOn >= 0 && p.standingOn < 4;
      }
      seen.block ||= world.blocks.some((b, i) => b.x !== blockX[i]);
      seen.elevator ||= world.platforms[1]!.y > 6 * TILE;
      seen.gate ||= world.gates[0]!.h < 2 * TILE;
    }
    // Test, zor durumları gerçekten denemiş olmalı.
    expect(seen).toMatchObject({ shoulder: true, block: true, gate: true });
  });

  it('JSON ile kaydedilen durumdan devam etmek aynı sonucu verir', () => {
    const random = seededRandom(9);
    const world = createWorld(arena, 4);
    for (let t = 0; t < 1500; t++) stepWorld(arena, world, randomInputs(random, 4));
    const restored = JSON.parse(JSON.stringify(world)) as WorldState;
    for (let t = 0; t < 1500; t++) {
      const inputs = randomInputs(random, 4);
      stepWorld(arena, world, inputs);
      stepWorld(arena, restored, inputs);
    }
    expect(restored).toEqual(world);
  });
});
