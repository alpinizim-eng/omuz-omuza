import { describe, expect, it } from 'vitest';
import {
  COYOTE_TICKS,
  JUMP_BUFFER_TICKS,
  MAX_FALL_SPEED,
  PLAYER_H,
  PLAYER_W,
  RUN_SPEED,
  TILE,
} from '../src/sim/constants';
import { parseLevel } from '../src/sim/level';
import { TEST_ROOM } from '../src/sim/levels/testRoom';
import { overlaps } from '../src/sim/physics';
import {
  cloneWorld,
  createWorld,
  stepWorld,
  type PlayerInput,
  type WorldState,
} from '../src/sim/world';
import { JUMP, LEFT, RIGHT, run, runUntil, seededRandom } from './helpers';

const WIDE = parseLevel('geniş', [
  '#..............................#',
  '#..............................#',
  '#..............................#',
  '#..............................#',
  '#..............................#',
  '#..............................#',
  '#1.2.3.4.......................#',
  '################################',
]);
const FLOOR = 7 * TILE;

/** Oyuncuları yere oturmuş dünya. */
function settled(level = WIDE, count = 2): WorldState {
  const world = createWorld(level, count);
  run(level, world, 2);
  return world;
}

/** 2. oyuncuyu 1.nin omzuna oturtur. */
function stacked(level = WIDE): WorldState {
  const world = settled(level);
  const [base, rider] = world.players;
  rider!.x = base!.x;
  rider!.y = base!.y - PLAYER_H;
  run(level, world, 1);
  expect(rider!.standingOn).toBe(0);
  return world;
}

describe('createWorld', () => {
  it('2-4 oyuncu kabul eder', () => {
    for (const n of [2, 3, 4]) expect(createWorld(WIDE, n).players).toHaveLength(n);
    for (const n of [0, 1, 5, 2.5]) expect(() => createWorld(WIDE, n)).toThrow();
  });
});

describe('koşma', () => {
  it('azami hıza çıkar, bırakınca durur', () => {
    const world = settled();
    const p = world.players[1]!;
    run(WIDE, world, 30, [undefined, RIGHT]);
    expect(p.vx).toBe(RUN_SPEED);
    expect(p.facing).toBe(1);
    run(WIDE, world, 30);
    expect(p.vx).toBe(0);
  });

  it('duvarda tam sınırda durur', () => {
    const world = settled();
    run(WIDE, world, 60, [LEFT]);
    expect(world.players[0]).toMatchObject({ x: TILE, vx: 0, facing: -1 });
  });

  it('sol ve sağ birlikte basılıysa kıpırdamaz', () => {
    const world = settled();
    const { x } = world.players[0]!;
    run(WIDE, world, 20, [{ left: true, right: true, jump: false }]);
    expect(world.players[0]!.x).toBe(x);
  });
});

describe('yerçekimi ve zıplama', () => {
  it('düşer, hız sınırını aşmaz ve zemine oturur', () => {
    const world = createWorld(WIDE, 2);
    const p = world.players[0]!;
    p.y = -2000;
    let fastest = 0;
    runUntil(WIDE, world, [], () => {
      fastest = Math.max(fastest, p.vy);
      return p.grounded;
    });
    expect(fastest).toBe(MAX_FALL_SPEED);
    expect(p).toMatchObject({ y: FLOOR - PLAYER_H, vy: 0 });
  });

  it('zıplama yüksekliği 2 karodan fazla, 3 karodan azdır', () => {
    const world = settled();
    const p = world.players[0]!;
    let top = p.y;
    run(WIDE, world, 1, [JUMP]);
    runUntil(WIDE, world, [JUMP], () => {
      top = Math.min(top, p.y);
      return p.grounded;
    });
    const height = FLOOR - PLAYER_H - top;
    expect(height).toBeGreaterThan(2 * TILE);
    expect(height).toBeLessThan(3 * TILE);
  });

  it('tuş basılı tutulunca yeniden zıplamaz, havada ikinci kez zıplanmaz', () => {
    const world = settled();
    const p = world.players[0]!;
    run(WIDE, world, 1, [JUMP]);
    runUntil(WIDE, world, [JUMP], () => p.grounded);
    run(WIDE, world, 10, [JUMP]);
    expect(p.grounded).toBe(true);

    run(WIDE, world, 1);
    run(WIDE, world, 1, [JUMP]);
    run(WIDE, world, 1);
    const { vy } = p;
    run(WIDE, world, 1, [JUMP]);
    expect(p.vy).toBeGreaterThan(vy);
  });

  it('kafasını tavana vurunca yükselmesi biter', () => {
    const low = parseLevel('alçak', ['########', '#......#', '#1234..#', '########']);
    const world = settled(low);
    const p = world.players[0]!;
    run(low, world, 1, [JUMP]);
    runUntil(low, world, [], () => p.vy >= 0, 20);
    expect(p.y).toBe(TILE);
  });
});

describe('coyote time', () => {
  const ledge = parseLevel('kenar', [
    '........',
    '4321....',
    '####....',
    '........',
    '........',
    '........',
    '........',
    '########',
  ]);

  /** 1. oyuncuyu kenardan düşürür ve yere son bastığı tick'ten `delay` tick sonra zıplatır. */
  function jumpAfterLeaving(delay: number): number {
    const world = settled(ledge);
    const p = world.players[0]!;
    runUntil(ledge, world, [RIGHT], () => !p.grounded);
    run(ledge, world, delay - 1, [RIGHT]);
    run(ledge, world, 1, [{ ...RIGHT, jump: true }]);
    return p.vy;
  }

  it('kenardan düştükten hemen sonra zıplanabilir', () => {
    expect(jumpAfterLeaving(1)).toBeLessThan(0);
    expect(jumpAfterLeaving(COYOTE_TICKS - 1)).toBeLessThan(0);
  });

  it('süre dolunca zıplanamaz', () => {
    expect(jumpAfterLeaving(COYOTE_TICKS)).toBeGreaterThan(0);
  });
});

describe('jump buffer', () => {
  /** Yere değmeden `early` tick önce zıplamaya dokunur; yerden sekip sekmediğini döndürür. */
  function bounces(early: number): boolean {
    const start = settled();
    start.players[0]!.y -= 150;
    const probe = cloneWorld(start);
    runUntil(WIDE, probe, [], () => probe.players[0]!.grounded && probe.tick > start.tick);
    const airTicks = probe.tick - start.tick;

    // Havadan başladığı için coyote hakkı olmamalı.
    start.players[0]!.grounded = false;
    start.players[0]!.coyote = 0;
    run(WIDE, start, airTicks - early);
    run(WIDE, start, 1, [JUMP]);
    run(WIDE, start, early);
    return start.players[0]!.vy < 0;
  }

  it('yere değmeden az önce basılan zıplama yerde gerçekleşir', () => {
    expect(bounces(1)).toBe(true);
    expect(bounces(JUMP_BUFFER_TICKS - 1)).toBe(true);
  });

  it('çok erken basılan zıplama unutulur', () => {
    expect(bounces(JUMP_BUFFER_TICKS)).toBe(false);
  });
});

describe('omuz omuza', () => {
  it('oyuncular birbirinin içinden geçemez', () => {
    const world = settled();
    run(WIDE, world, 60, [RIGHT]);
    const [a, b] = world.players;
    expect(a!.x + PLAYER_W).toBeCloseTo(b!.x);
    expect(a!.vx).toBe(0);
  });

  it('art arda koşanlar birbirini yavaşlatmaz', () => {
    const world = settled();
    const [a, b] = world.players;
    a!.x = b!.x - PLAYER_W;
    for (let i = 0; i < 60; i++) {
      run(WIDE, world, 1, [RIGHT, RIGHT]);
      expect(a!.x + PLAYER_W).toBeCloseTo(b!.x);
    }
    expect(a!.vx).toBe(RUN_SPEED);
  });

  it('alttaki koşarken üstündekini taşır', () => {
    const world = stacked();
    const [base, rider] = world.players;
    const startX = base!.x;
    run(WIDE, world, 60, [RIGHT]);
    expect(base!.x).toBeGreaterThan(startX + 200);
    expect(rider!.x).toBeCloseTo(base!.x);
    expect(rider!.standingOn).toBe(0);
  });

  it('dört kişilik kule birlikte taşınır', () => {
    const world = settled(WIDE, 4);
    world.players.forEach((p, i) => {
      p.x = world.players[0]!.x;
      p.y = FLOOR - PLAYER_H * (i + 1);
    });
    run(WIDE, world, 1);
    run(WIDE, world, 60, [RIGHT]);
    expect(world.players.map((p) => p.standingOn)).toEqual([-1, 0, 1, 2]);
    for (const p of world.players) expect(p.x).toBeCloseTo(world.players[0]!.x);
  });

  it('alttaki zıplayınca üstündeki de kalkar ve birlikte inerler', () => {
    const world = stacked();
    const [base, rider] = world.players;
    run(WIDE, world, 1, [JUMP]);
    runUntil(WIDE, world, [], () => {
      expect(rider!.y).toBeCloseTo(base!.y - PLAYER_H);
      expect(rider!.standingOn).toBe(0);
      return base!.grounded;
    });
  });

  it('üstteki tavana değince alttaki de durur', () => {
    const low = parseLevel('alçak', ['######', '#....#', '#....#', '#1234#', '######']);
    const world = stacked(low);
    const [base, rider] = world.players;
    run(low, world, 1, [JUMP]);
    runUntil(low, world, [], () => base!.vy >= 0, 20);
    expect(rider!.y).toBeCloseTo(TILE);
    expect(base!.y).toBeCloseTo(TILE + PLAYER_H);
  });

  it('3 karoluk rafa tek başına çıkılamaz, omuzdan çıkılır', () => {
    const shelfTop = 13 * TILE;
    const shelfRight = 5 * TILE;
    const onShelf = (p: WorldState['players'][number]): boolean =>
      p.grounded && p.y + PLAYER_H === shelfTop && p.x < shelfRight;

    const solo = settled(TEST_ROOM);
    solo.players[0]!.x = shelfRight + 10;
    for (let i = 0; i < 300; i++) {
      run(TEST_ROOM, solo, 1, [{ left: true, right: false, jump: i % 2 === 0 }]);
      expect(onShelf(solo.players[0]!)).toBe(false);
    }

    const team = stacked(TEST_ROOM);
    const [base, climber] = team.players;
    runUntil(TEST_ROOM, team, [LEFT], () => base!.x < shelfRight + 10);
    run(TEST_ROOM, team, 1, [undefined, { left: true, right: false, jump: true }]);
    runUntil(TEST_ROOM, team, [undefined, LEFT], () => onShelf(climber!), 120);
  });
});

describe('determinizm ve sağlamlık', () => {
  function randomInputs(random: () => number, count: number): PlayerInput[] {
    return Array.from({ length: count }, () => ({
      left: random() < 0.4,
      right: random() < 0.4,
      jump: random() < 0.3,
    }));
  }

  it.each([1, 2, 3, 4, 5, 6])('rastgele girdide kimse iç içe geçmez (tohum %i)', (seed) => {
    const random = seededRandom(seed);
    const world = createWorld(TEST_ROOM, 4);
    let inputs = randomInputs(random, 4);
    let sharedShoulder = false;

    for (let t = 0; t < 6000; t++) {
      if (t % 8 === 0) inputs = randomInputs(random, 4);
      stepWorld(TEST_ROOM, world, inputs);
      const { players } = world;
      players.forEach((p, i) => {
        const others = players.slice(i + 1);
        if ([...TEST_ROOM.solids, ...others].some((o) => overlaps(p, o))) {
          throw new Error(`tick ${t}: ${i + 1}. oyuncu iç içe geçti`);
        }
        sharedShoulder ||= p.standingOn !== -1;
      });
    }
    // Test, asıl zor durumu gerçekten denemiş olmalı.
    expect(sharedShoulder).toBe(true);
  });

  it('JSON ile kaydedilen durumdan devam etmek aynı sonucu verir', () => {
    const random = seededRandom(42);
    const script = Array.from({ length: 1200 }, () => randomInputs(random, 4));
    const original = createWorld(TEST_ROOM, 4);
    script.slice(0, 600).forEach((inputs) => stepWorld(TEST_ROOM, original, inputs));

    const restored = JSON.parse(JSON.stringify(original)) as WorldState;
    for (const inputs of script.slice(600)) {
      stepWorld(TEST_ROOM, original, inputs);
      stepWorld(TEST_ROOM, restored, inputs);
    }
    expect(restored).toEqual(original);
  });

  it('cloneWorld bağımsız kopya verir', () => {
    const world = settled();
    const copy = cloneWorld(world);
    run(WIDE, world, 10, [RIGHT]);
    expect(copy.players[0]!.x).not.toBe(world.players[0]!.x);
    expect(copy.tick).toBe(world.tick - 10);
  });
});
