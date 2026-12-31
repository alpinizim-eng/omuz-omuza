import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYER_H, PLAYER_W } from '../src/sim/constants';
import { createGame, stepGame } from '../src/sim/game';
import { SURPRISES, type Level } from '../src/sim/level';
import { LEVELS, levelFor } from '../src/sim/levels';
import { overlaps } from '../src/sim/physics';
import { NO_INPUT, type PlayerInput } from '../src/sim/world';
import { expectNoOverlaps } from './helpers';
import { OnlineSession } from './onlineSession';
import { decodeRecording } from './recording';

const COUNTS = [2, 3, 4];
const CASES = LEVELS.flatMap((level, index) =>
  COUNTS.map((count) => [`${index + 1}. ${level.name}`, count, index] as const),
);

function recordingOf(index: number, count: number): PlayerInput[][] {
  const file = new URL(`./recordings/${LEVELS[index]!.id}.json`, import.meta.url);
  const solutions = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
  return decodeRecording(solutions[count] ?? '');
}

describe('bölüm listesi', () => {
  it('12 bölümün kimliği, adı ve sürprizi birbirinden farklıdır', () => {
    expect(LEVELS).toHaveLength(12);
    for (const field of ['id', 'name', 'surprise', 'hint'] as const) {
      expect(new Set(LEVELS.map((l) => l[field])).size).toBe(12);
    }
    expect([...LEVELS.map((l) => l.surprise)].sort()).toEqual([...SURPRISES].sort());
  });

  it.each(CASES)('%s, %i oyuncu: kurulur, başlangıçlar boş, her şey yerinde', (_, count, index) => {
    const level = levelFor(index, count);
    expect(level.key).not.toBeNull();
    expect(level.exit).not.toBeNull();
    expect(level.surprise).not.toBeNull();
    for (const spawn of level.spawns) {
      const box = { ...spawn, w: PLAYER_W, h: PLAYER_H };
      const obstacles = [...level.solids, ...level.spikes, ...level.blocks.map((b) => b.box)];
      expect(obstacles.some((o) => overlaps(box, o))).toBe(false);
    }
  });

  /** Oyuncu sayısıyla değişmesi istenen üç şey. */
  const demands = (level: Level) => ({
    push: Math.max(0, ...level.blocks.map((b) => b.players)),
    lift: Math.max(0, ...level.platforms.map((p) => ('players' in p.drive ? p.drive.players : 0))),
    buttons: level.buttons.length,
    tiles: JSON.stringify(level.tiles),
  });

  it.each(LEVELS.map((level, index) => [level.name, index] as const))(
    '%s: 2, 3 ve 4 oyuncuda isteneni farklıdır',
    (_, index) => {
      const [two, three, four] = COUNTS.map((count) => JSON.stringify(demands(levelFor(index, count))));
      expect(two).not.toBe(three);
      expect(three).not.toBe(four);
    },
  );

  it('itme gücü, düğme sayısı ve kule yüksekliği oyuncuyla artar', () => {
    const heights = COUNTS.map((n) => Math.min(...levelFor(0, n).tiles.filter((t) => t.x > 960 && t.x < 1200 && t.y > 0).map((t) => t.y)));
    expect(heights).toEqual([13 * 40, 12 * 40, 11 * 40]);
    expect(COUNTS.map((n) => demands(levelFor(1, n)).push)).toEqual([2, 3, 4]);
    expect(COUNTS.map((n) => demands(levelFor(2, n)).buttons)).toEqual([2, 3, 4]);
  });
});

describe('kayıtlı çözümler', () => {
  it.each(CASES)('%s, %i oyuncuyla bitirilir', (_, count, index) => {
    const game = createGame(count, index);
    const level = levelFor(index, count);
    for (const inputs of recordingOf(index, count)) {
      expect(game.world.status).toBe('playing');
      stepGame(game, inputs);
      expectNoOverlaps(level, game.world);
    }
    expect(game.world).toMatchObject({ status: 'complete', attempt: 1 });
    expect(game.world.players.every((p) => p.inside)).toBe(true);
    // Bölümü bitiren herkes şakasını da görmüş olmalı.
    expect(game.world.surprise).toBeGreaterThanOrEqual(0);
  });
});

describe('online', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Oda sahibinin tuşları, misafirlerinki kadar geç işlensin ki kayıt birebir oynasın. */
  const LAG_TICKS = 6;
  const NETWORK = { delay: LAG_TICKS * (1000 / 60) - 8, jitter: 0, loss: 0 };

  it.each(CASES)('%s, %i oyuncu: kayıt ağ üzerinden de bitirir', async (_, count, index) => {
    const session = await OnlineSession.open(count - 1, NETWORK);
    session.host.selectLevel(index);
    await session.begin();
    for (const guest of session.guests) expect(guest.game!.levelIndex).toBe(index);

    const recording = recordingOf(index, count);
    const at = (t: number): PlayerInput[] => recording[t] ?? recording[0]!.map(() => NO_INPUT);
    // Misafirler, bölüm yeniden başladığı an ilk tuşları varacak kadar önce basmaya başlar.
    for (let t = -LAG_TICKS; t < recording.length; t++) {
      if (t === 0) session.host.restartLevel();
      session.tick(at(t + LAG_TICKS).map((input, i) => (i === 0 ? at(t)[0]! : input)));
    }
    expect(session.game.world.status).toBe('complete');
    await session.wait(300);
    for (const guest of session.guests) {
      expect(guest.game!.world).toMatchObject({
        status: 'complete',
        time: session.game.world.time,
      });
    }
  });
});
