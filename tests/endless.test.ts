import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CHASE_SPEED_MAX,
  CHASE_SPEED_START,
  ENDLESS_LIVES,
  RESTART_TICKS,
  RESULTS_MIN_TICKS,
  STAGE_CLEAR_TICKS,
} from '../src/sim/constants';
import { createModeGame, currentLevel, stepGame, type GameState } from '../src/sim/game';
import {
  PIECES,
  assembleStage,
  chaseSpeed,
  choosePieces,
  stageLevel,
} from '../src/sim/modes/endless';
import { loadEndlessRecord, recordDistance } from '../src/app/progress';
import { resultsOf, statusLines } from '../src/render/captions';
import { mixSeed } from '../src/sim/random';
import { NO_INPUT, createWorld, stepWorld, type PlayerInput } from '../src/sim/world';
import { JUMP, RIGHT, expectNoOverlaps } from './helpers';
import { OnlineSession } from './onlineSession';
import { decodeRecording } from './recording';
import { solveStage } from './recorder/pieces';
import { toInput } from './recorder/planner';
import { STAGE_CASES } from './recorder/stages';

const COUNTS = [2, 3, 4];

afterEach(() => {
  vi.useRealTimers();
});

describe('parkur parçaları', () => {
  it.each(PIECES.map((p) => [p.id, p] as const))('%s düz zeminde başlar ve biter', (_, piece) => {
    // Böylece her sırayla yan yana gelebilirler.
    const width = piece.map[0]!.length;
    for (const column of [0, 1, 2, width - 3, width - 2, width - 1]) {
      const cells = piece.map.map((row) => row[column]).join('');
      expect(cells).toBe(`${'.'.repeat(piece.map.length - 2)}##`);
    }
  });

  it.each(STAGE_CASES.flatMap(({ id }) => COUNTS.map((count) => [id, count] as const)))(
    '%s, %i oyuncu: rendenin en yüksek hızında geçilir',
    (id, count) => {
      const { pieces, speed } = STAGE_CASES.find((c) => c.id === id)!;
      expect(speed).toBe(CHASE_SPEED_MAX);
      const file = new URL(`./recordings/stages/${id}.json`, import.meta.url);
      const solutions = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
      const level = assembleStage(pieces, count, speed);
      const world = createWorld(level, count);
      for (const inputs of decodeRecording(solutions[count]!)) {
        if (world.status === 'complete') break;
        expect(world.status).toBe('playing');
        stepWorld(level, world, inputs);
        expectNoOverlaps(level, world);
      }
      expect(world).toMatchObject({ status: 'complete', attempt: 1 });
    },
  );

  it('her parçanın kaydı vardır', () => {
    const covered = new Set(STAGE_CASES.flatMap((c) => c.pieces.map((p) => p.id)));
    expect([...covered].sort()).toEqual(PIECES.map((p) => p.id).sort());
  });
});

describe('parkurun kurulması', () => {
  it('aynı tohum aynı, farklı tohum farklı parkur verir; bütün parçalar çıkar', () => {
    const ids = (seed: number, stage: number) => choosePieces(seed, stage).map((p) => p.id);
    expect(ids(5, 3)).toEqual(ids(5, 3));
    const layouts = new Set<string>();
    const seen = new Set<string>();
    for (let seed = 0; seed < 300; seed++) {
      const stage = ids(seed, seed % 7);
      expect(new Set(stage).size).toBe(4); // Etapta aynı parça iki kez gelmez.
      expect(choosePieces(seed, seed % 7).filter((p) => p.coop)).toHaveLength(2);
      layouts.add(stage.join());
      stage.forEach((id) => seen.add(id));
    }
    expect(layouts.size).toBeGreaterThan(150);
    expect(seen.size).toBe(PIECES.length);
  });

  it.each(COUNTS)('rastgele etaplar %i oyuncuyla hatasız kurulur, kanallar karışmaz', (count) => {
    for (let seed = 0; seed < 60; seed++) {
      const level = stageLevel(seed, seed, count);
      expect(level.finish).not.toBeNull();
      const boxes = level.buttons.map((b) => b.channel);
      for (const gate of level.gates) {
        // Kapıyı yalnızca kendi parçasının düğmeleri açar.
        const [piece] = gate.channels[0]!.split(':');
        expect(gate.channels.every((c) => c.startsWith(`${piece}:`))).toBe(true);
        expect(gate.channels.every((c) => boxes.includes(c))).toBe(true);
      }
    }
  });

  it('giderek hızlanır, üst sınırda durur', () => {
    const speeds = Array.from({ length: 30 }, (_, stage) => chaseSpeed(stage));
    expect(speeds[0]).toBe(CHASE_SPEED_START);
    speeds.slice(1).forEach((speed, i) => expect(speed).toBeGreaterThanOrEqual(speeds[i]!));
    expect(speeds[5]).toBeGreaterThan(speeds[0]!);
    expect(speeds.at(-1)).toBe(CHASE_SPEED_MAX);
  });
});

/** Etabı canlı çözüp tuşlarını oyuna verir. */
function clearStage(game: GameState): void {
  const { run, levelIndex, world } = game;
  const pieces = choosePieces(run!.seed, levelIndex);
  const { log } = solveStage(pieces, world.players.length, chaseSpeed(levelIndex));
  for (const bits of log) stepGame(game, bits.map(toInput));
  expect(game.world.status).toBe('complete');
}

function idle(game: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) stepGame(game, []);
}

describe('koşu', () => {
  it('etaplar art arda gelir, mesafe birikir', () => {
    const game = createModeGame('endless', 3, 0, 7);
    clearStage(game);
    const first = game.run!.distance;
    expect(first).toBeGreaterThan(80);
    idle(game, STAGE_CLEAR_TICKS);
    expect(game).toMatchObject({ levelIndex: 1, run: { cleared: first, lives: ENDLESS_LIVES } });
    expect(game.world.status).toBe('playing');
    clearStage(game);
    expect(game.run!.distance).toBeGreaterThan(first + 80);
  });

  it('rende duranı yakalar; can gider, etap baştan başlar, canlar bitince koşu biter', () => {
    const game = createModeGame('endless', 2, 0, 7);
    const { seed } = game.run!;
    for (let life = ENDLESS_LIVES - 1; life >= 0; life--) {
      for (let t = 0; t < 900 && game.world.status === 'playing'; t++) stepGame(game, []);
      expect(game.world.status).toBe('dead');
      expect(game.run!.lives).toBe(life);
      idle(game, RESTART_TICKS);
      expect(game.run!.over).toBe(life === 0);
    }
    expect(game.world.status).toBe('complete');
    expect(game.world.players.reduce((sum, p) => sum + p.stats.deaths, 0)).toBeGreaterThanOrEqual(3);

    const { tick } = game.world;
    idle(game, RESULTS_MIN_TICKS);
    stepGame(game, [JUMP]);
    expect(game.run).toMatchObject({ lives: ENDLESS_LIVES, distance: 0, over: false });
    expect(game.run!.seed).not.toBe(seed);
    expect(game.world.tick).toBeGreaterThan(tick); // Online için hiç geri gitmez.
  });

  it('mesafe en geride kalana göre sayılır', () => {
    const game = createModeGame('endless', 2, 0, 7);
    for (let t = 0; t < 60; t++) stepGame(game, [undefined, RIGHT]);
    expect(game.run!.distance).toBe(0);
    for (let t = 0; t < 30; t++) stepGame(game, [RIGHT]);
    expect(game.run!.distance).toBeGreaterThan(0);
  });
});

describe('rekor ve sonuç', () => {
  it('yalnızca daha uzağı kaydeder, oyuncu sayısına göre ayrıdır, bozuk kayda dayanır', () => {
    let saved: string | null = '{bozuk';
    const storage = { getItem: () => saved, setItem: (_: string, value: string) => (saved = value) };
    expect(loadEndlessRecord(storage, 2)).toBeNull();
    expect(recordDistance(storage, 2, 0)).toEqual({ previous: null, isRecord: false });
    expect(recordDistance(storage, 2, 120)).toEqual({ previous: null, isRecord: true });
    expect(recordDistance(storage, 2, 90)).toEqual({ previous: 120, isRecord: false });
    expect(recordDistance(storage, 2, 200)).toEqual({ previous: 120, isRecord: true });
    recordDistance(storage, 4, 50);
    expect([2, 3, 4].map((n) => loadEndlessRecord(storage, n))).toEqual([200, null, 50]);
  });

  it('sonuç paneli etap arasında değil, koşu bitince çıkar', () => {
    const game = createModeGame('endless', 2, 0, 7);
    game.world.status = 'complete';
    expect(resultsOf(game, [], undefined)).toBeNull();
    game.run!.over = true;
    game.run!.distance = 77;
    expect(resultsOf(game, [], undefined)).toMatchObject({ subtitle: 'Mesafe: 77 m' });
    expect(statusLines(game)[1]).toBe('77 m');
  });
});

describe('online', () => {
  /** Oda sahibinin tuşları misafirlerinki kadar geç işlenir; çözüm birebir oynar. */
  const LAG_TICKS = 6;
  const NETWORK = { delay: LAG_TICKS * (1000 / 60) - 8, jitter: 0, loss: 0 };

  it.each([2, 4])('%i oyuncu etabı ağ üzerinden bitirir, mesafe herkeste aynıdır', async (count) => {
    vi.useFakeTimers();
    const session = await OnlineSession.open(count - 1, NETWORK);
    session.host.selectMode('endless');
    await session.begin();
    for (const guest of session.guests) {
      expect(guest.room!.mode).toBe('endless');
      expect(guest.game!.run!.seed).toBe(session.game.run!.seed);
    }

    // Yeniden başlatılınca gelecek parkur baştan bellidir; çözümü ona göre hazırlanır.
    const { run, world } = session.game;
    const pieces = choosePieces(mixSeed(run!.seed, world.tick + LAG_TICKS), 0);
    const { log } = solveStage(pieces, count, chaseSpeed(0));
    const at = (t: number): PlayerInput[] =>
      Array.from({ length: count }, (_, i) => toInput(log[t]?.[i] ?? 0));
    for (let t = -LAG_TICKS; t < log.length; t++) {
      if (t === 0) session.host.restartLevel();
      session.tick(at(t + LAG_TICKS).map((input, i) => (i === 0 ? (at(t)[0] ?? NO_INPUT) : input)));
    }
    expect(session.game.world.status).toBe('complete');
    await session.wait(1500);
    expect(session.game.levelIndex).toBe(1);
    for (const guest of session.guests) {
      expect(guest.game!.run).toEqual(session.game.run);
      expect(guest.game!.levelIndex).toBe(1);
      expect(currentLevel(guest.game!)).toBe(currentLevel(session.game));
    }
  });
});
