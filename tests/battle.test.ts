import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  COUNTDOWN_TICKS,
  CRUMBLE_TICKS,
  DROP_GOAL,
  KEY_HOLD_GOAL,
  ROUND_LIMIT_TICKS,
  ROUND_RESULT_TICKS,
  WINS_FOR_MATCH,
} from '../src/sim/constants';
import { decodeFast, encodeSnapshot } from '../src/net/codec';
import { MODES, createModeGame, currentLevel, stepGame, type GameState } from '../src/sim/game';
import type { VersusKind } from '../src/sim/level';
import { ARENAS, arenaFor, matchWinner } from '../src/sim/modes/battle';
import { resultsOf } from '../src/render/captions';
import { detectEvents } from '../src/render/events';
import { NO_INPUT, cloneWorld, createWorld, stepWorld, type WorldState } from '../src/sim/world';
import { JUMP, RIGHT, expectNoOverlaps, randomInputs, seededRandom } from './helpers';
import { BAD, OnlineSession } from './onlineSession';

afterEach(() => {
  vi.useRealTimers();
});

const arena = (kind: VersusKind) => ARENAS.find((a) => a.versus === kind)!;

/** Geri sayımı bitmiş arena. */
function open(kind: VersusKind, count = 2): WorldState {
  const world = createWorld(arena(kind), count, 5);
  for (let i = 0; i < COUNTDOWN_TICKS; i++) stepWorld(arena(kind), world, []);
  return world;
}

function wait(kind: VersusKind, world: WorldState, ticks: number): void {
  for (let i = 0; i < ticks && world.status === 'playing'; i++) stepWorld(arena(kind), world, []);
}

describe('mini oyunlar', () => {
  it('geri sayım bitmeden kimse kıpırdayamaz', () => {
    const level = arena('damla');
    const world = createWorld(level, 2, 1);
    for (let i = 0; i < 20; i++) stepWorld(level, world, []);
    const { x, y } = world.players[0]!;
    for (let i = 20; i < COUNTDOWN_TICKS; i++) stepWorld(level, world, [{ ...RIGHT, jump: true }]);
    expect(world.players[0]).toMatchObject({ x, y });
    stepWorld(level, world, [RIGHT]);
    expect(world.players[0]!.x).toBeGreaterThan(x);
  });

  it('kapmaca: anahtarı yeterince taşıyan kazanır, değen elinden alır', () => {
    const world = open('kapmaca');
    Object.assign(world.key!, { holder: 0 });
    wait('kapmaca', world, 100);
    expect(world.versus!.scores).toEqual([100, 0]);
    Object.assign(world.players[1]!, { x: world.players[0]!.x + 28.5 });
    wait('kapmaca', world, 2);
    expect(world.key!.holder).toBe(1);
    wait('kapmaca', world, KEY_HOLD_GOAL);
    expect(world).toMatchObject({ status: 'complete', versus: { winner: 1 } });
  });

  it('damla: ilk hedefe ulaşan kazanır; alınan damla başka yerde çıkar', () => {
    const level = arena('damla');
    const world = open('damla');
    for (let taken = 0; taken < DROP_GOAL; taken++) {
      const spot = world.versus!.items[0]!;
      const { x, y } = level.drops[spot]!;
      Object.assign(world.players[1]!, { x, y, vx: 0, vy: 0 });
      stepWorld(level, world, []);
      expect(world.versus!.scores[1]).toBe(taken + 1);
      expect(world.versus!.items).not.toContain(spot);
      expect(new Set(world.versus!.items).size).toBe(world.versus!.items.length);
    }
    expect(world).toMatchObject({ status: 'complete', versus: { winner: 1 } });
  });

  it('zemin: basılan yer çöker, düşen elenir, son kalan kazanır', () => {
    const level = arena('zemin');
    const world = open('zemin', 3);
    expect(world.crumbles.every((left) => left === -1)).toBe(true);
    wait('zemin', world, 1);
    expect(world.crumbles.filter((left) => left === CRUMBLE_TICKS).length).toBeGreaterThanOrEqual(3);
    wait('zemin', world, CRUMBLE_TICKS + 5);
    expect(world.players[0]!.grounded).toBe(false);

    // İki oyuncu düşürülür; üçüncüsü ayakta kalır.
    for (const i of [0, 1]) Object.assign(world.players[i]!, { y: level.height + 5 });
    stepWorld(level, world, []);
    expect(world.players.map((p) => p.out)).toEqual([true, true, false]);
    expect(world).toMatchObject({ status: 'complete', versus: { winner: 2 } });
  });

  it('zemin: herkes aynı anda düşerse berabere biter; oyalanan da sonunda düşer', () => {
    const level = arena('zemin');
    const world = open('zemin');
    for (const p of world.players) p.y = level.height + 5;
    stepWorld(level, world, []);
    expect(world).toMatchObject({ status: 'complete', versus: { winner: -1 } });

    const random = seededRandom(4);
    const long = createWorld(level, 4, 9);
    let ticks = 0;
    while (long.status === 'playing' && ticks++ < 60 * 60) {
      stepWorld(level, long, randomInputs(random, 4));
      expectNoOverlaps(level, long);
    }
    expect(long.status).toBe('complete');
  });

  it('süre dolunca önde olan kazanır, eşitlikte kimse kazanmaz', () => {
    for (const [scores, winner] of [
      [[3, 5], 1],
      [[4, 4], -1],
    ] as const) {
      const world = open('damla');
      world.versus!.scores = [...scores];
      world.time = ROUND_LIMIT_TICKS - 1;
      wait('damla', world, 1);
      expect(world).toMatchObject({ status: 'complete', versus: { winner } });
    }
  });
});

/** Turu istenen oyuncuya kazandırır. */
function win(game: GameState, player: number): void {
  const { world } = game;
  world.time = ROUND_LIMIT_TICKS - 1;
  if (currentLevel(game).versus === 'zemin') {
    world.players.forEach((p, i) => (p.out = p.dead = i !== player));
  } else {
    world.versus!.scores = world.players.map((_, i) => (i === player ? 5 : 1));
  }
  stepGame(game, []);
  expect(game.world.versus!.winner).toBe(player);
}

describe('maç', () => {
  it('her üç turda üç mini oyun da birer kez oynanır, sıra tohuma göre değişir', () => {
    const orders = new Set<string>();
    for (let seed = 0; seed < 50; seed++) {
      for (const cycle of [0, 1]) {
        const kinds = [0, 1, 2].map((i) => arenaFor(seed, cycle * 3 + i).versus);
        expect(new Set(kinds).size).toBe(3);
        orders.add(kinds.join());
      }
    }
    expect(orders.size).toBe(6);
  });

  it('3 tur kazanan maçı alır, rövanşta sayaç sıfırlanır', () => {
    const game = createModeGame('battle', 3, 0, 8);
    const winners = [1, 0, 1, 1];
    winners.forEach((player, round) => {
      expect(game.levelIndex).toBe(round);
      win(game, player);
      if (round < winners.length - 1) {
        expect(matchWinner(game.match!)).toBe(-1);
        for (let i = 0; i < ROUND_RESULT_TICKS; i++) stepGame(game, []);
      }
    });
    expect(game.match!.wins).toEqual([1, WINS_FOR_MATCH, 0]);
    expect(matchWinner(game.match!)).toBe(1);

    const { tick } = game.world;
    for (let i = 0; i < 100; i++) stepGame(game, []);
    expect(matchWinner(game.match!)).toBe(1); // Kutlama sürüyor.
    stepGame(game, [JUMP]);
    expect(game).toMatchObject({ levelIndex: 0, match: { wins: [0, 0, 0] } });
    expect(game.world.tick).toBeGreaterThan(tick);
  });

  it('beraberlik kimseye yazılmaz ama tur geçer', () => {
    const game = createModeGame('battle', 2, 0, 3);
    game.world.time = ROUND_LIMIT_TICKS - 1;
    if (currentLevel(game).versus === 'zemin') game.world.players.forEach((p) => (p.out = true));
    stepGame(game, []);
    expect(game.world).toMatchObject({ status: 'complete', versus: { winner: -1 } });
    for (let i = 0; i < ROUND_RESULT_TICKS; i++) stepGame(game, []);
    expect(game).toMatchObject({ levelIndex: 1, match: { wins: [0, 0] } });
  });
});

describe('ekrana yansıması', () => {
  it('tur ve maç sonucu doğru kişiyi yazar', () => {
    const names = ['Ayşe', 'Can'];
    const game = createModeGame('battle', 2, 0, 8);
    expect(resultsOf(game, names, undefined)).toBeNull();
    win(game, 1);
    expect(resultsOf(game, names, undefined)).toMatchObject({
      title: 'Turu Can aldı!',
      columns: [{ wins: 0, happy: false }, { wins: 1, happy: true }],
    });
    game.match!.wins = [0, 3];
    expect(resultsOf(game, names, undefined)!.title).toBe('Şampiyon: Can!');
  });

  it('geri sayım, damla ve çatlama olay olarak duyulur', () => {
    const types = new Set<string>();
    const counts: boolean[] = [];
    for (const level of ARENAS) {
      const world = createWorld(level, 2, 3);
      for (let t = 0; t < COUNTDOWN_TICKS + 60; t++) {
        const before = cloneWorld(world);
        if (level.versus === 'damla' && t === COUNTDOWN_TICKS + 5) {
          Object.assign(world.players[0]!, level.drops[world.versus!.items[0]!]);
        }
        stepWorld(level, world, []);
        for (const event of detectEvents(before, world, level)) {
          types.add(event.type);
          if (event.type === 'count' && level.versus === 'damla') counts.push(event.go);
        }
      }
    }
    expect(counts).toEqual([false, false, false, true]);
    for (const type of ['count', 'pickup', 'crumble']) expect(types).toContain(type);
  });
});

describe('online', () => {
  it.each(MODES)('%s: durum ağ paketinden eksiksiz geçer ve tek pakete sığar', (mode) => {
    const random = seededRandom(6);
    const game = createModeGame(mode, 4, 0, 1234567890);
    for (let t = 0; t < 4000; t++) {
      const inputs = randomInputs(random, 4);
      stepGame(game, inputs);
      const data = encodeSnapshot(1, t, inputs, game);
      expect(data.byteLength).toBeLessThan(1100);
      if (t % 7 === 0) expect(decodeFast(data)).toMatchObject({ kind: 'snapshot', game });
    }
  });

  it.each([2, 4])('%i oyuncu, kötü ağ: turlar ve maç sonucu herkeste aynıdır', async (count) => {
    vi.useFakeTimers();
    const session = await OnlineSession.open(count - 1, BAD);
    session.host.selectMode('battle');
    await session.begin();
    const random = seededRandom(count);
    let inputs = randomInputs(random, count);
    for (let round = 0; round < 3; round++) {
      expect(session.game.levelIndex).toBe(round);
      // Geri sayımdan sonra birkaç saniye oynanır, sonra tur süresi doldurulur.
      for (let t = 0; session.game.levelIndex === round; t++) {
        if (t % 12 === 0) inputs = randomInputs(random, count);
        if (t === COUNTDOWN_TICKS + 240) {
          const { world } = session.game;
          world.time = ROUND_LIMIT_TICKS - 1;
          // Çürük Zemin süreyle bitmez; ilk oyuncu dışındakiler elenir.
          if (world.crumbles.length > 0) world.players.forEach((p, i) => (p.out = i > 0));
        }
        if (t > 2000) throw new Error('Tur bitmedi');
        session.tick(inputs);
      }
    }
    // Herkes durur; gecikmeli ekranlar oda sahibine yetişir.
    for (let t = 0; t < 40; t++) session.tick(inputs.map(() => NO_INPUT));
    expect(session.game.match!.wins.some((wins) => wins > 0)).toBe(true);
    for (const guest of session.guests) {
      expect(guest.game!.match).toEqual(session.game.match);
      expect(guest.game!.levelIndex).toBe(session.game.levelIndex);
    }
  });

  it('oda sahibi modu lobide ve oyun sürerken değiştirebilir, bölüme dönebilir', async () => {
    vi.useFakeTimers();
    const session = await OnlineSession.open(1, BAD);
    session.host.selectLevel(4);
    session.host.selectMode('endless');
    await session.begin();
    const guest = session.guests[0]!;
    expect(guest.game!.mode).toBe('endless');
    session.host.selectMode('battle');
    await session.wait(700);
    expect(guest.game).toMatchObject({ mode: 'battle', levelIndex: 0 });
    session.host.selectMode('story');
    await session.wait(700);
    expect(guest.game).toMatchObject({ mode: 'story', levelIndex: 4 });
  });
});
