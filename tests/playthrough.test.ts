import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMPLETE_TICKS, RESULTS_MIN_TICKS, TILE } from '../src/sim/constants';
import { createGame, currentLevel, goToLevel, stepGame } from '../src/sim/game';
import { LEVELS } from '../src/sim/levels';
import { NO_INPUT } from '../src/sim/world';
import { Autopilot } from './autopilot';
import { BAD, OnlineSession } from './onlineSession';

const at = (column: number): number => (column + 0.5) * TILE;

afterEach(() => {
  vi.useRealTimers();
});

/** Kötü ağda, kendi ekranına bakarak oynayan botlar. */
async function connect(count: number, levelIndex: number): Promise<Autopilot> {
  vi.useFakeTimers();
  const session = await OnlineSession.open(count - 1, BAD);
  session.host.selectLevel(levelIndex);
  await session.begin();
  return new Autopilot(session);
}

/** Oyuncu anahtarın altına gidip zıplayarak alır. */
function takeKey(bot: Autopilot, player: number, column: number): void {
  for (let attempt = 0; attempt < 5 && bot.world.key!.holder === -1; attempt++) {
    bot.until(
      'anahtarın altı',
      () => bot.world.players.map((_, i) => (i === player ? at(column) : null)),
      () =>
        bot.world.key!.holder !== -1 ||
        (Math.abs(bot.center(player) - at(column)) < 10 && bot.world.players[player]!.grounded),
    );
    bot.tapJump(player);
    bot.rest(60);
  }
  expect(bot.world.key!.holder).not.toBe(-1);
}

/** Önce anahtarı taşıyan, sonra diğerleri sırayla çıkışa yürüyüp kapıdan girer. */
function everyoneExits(bot: Autopilot, exitColumn: number): void {
  const { world } = bot;
  const exit = at(exitColumn);
  for (let trip = 0; trip < 20 && world.status !== 'complete'; trip++) {
    // Anahtar yolda çarpılan birine geçebilir; o zaman sıra ona gelir.
    const carrier = world.exitOpen ? -1 : world.key!.holder;
    const player = carrier !== -1 ? carrier : world.players.findIndex((p) => !p.inside);
    const handedOver = (): boolean => !world.exitOpen && world.key!.holder !== player;
    bot.until(
      `${player}. oyuncu çıkışa`,
      () => world.players.map((_, i) => (i === player ? exit : null)),
      () => {
        const p = world.players[player]!;
        const atDoor = Math.abs(bot.center(player) - exit) < 12 && Math.abs(p.vx) < 30;
        return (atDoor && p.grounded) || handedOver();
      },
    );
    if (handedOver()) continue;
    bot.tapJump(player);
    bot.rest(40); // Online'da sonucun görünmesi zaman alır; hemen yine basmak geri çıkarırdı.
  }
  expect(world.status).toBe('complete');
}

describe('150 ms gecikme ve %10 kayıpla oynanır', () => {
  it.each([2, 4])('Ağır Abi, %i oyuncu', async (count) => {
    const bot = await connect(count, 1);
    const all = bot.world.players.map((_, i) => i);
    const rank = (i: number): number => count - 1 - i;
    const [block] = bot.world.blocks;
    for (let t = 0; t < 1500 && block!.x + block!.w < 20 * TILE; t++) {
      bot.tick(all.map(() => ({ ...NO_INPUT, right: true })));
    }
    expect(block!.x + block!.w).toBe(20 * TILE);
    bot.until(
      'duvarı aşma',
      () => all.map((i) => at(30 - rank(i))),
      () => all.every((i) => bot.center(i) > 22 * TILE && bot.world.players[i]!.grounded),
      3000,
    );
    takeKey(bot, count - 1, 26);
    everyoneExits(bot, 36);
  });

  it.each([2, 4])('Basılı Tut, %i oyuncu', async (count) => {
    const bot = await connect(count, 2);
    const { world } = bot;
    const all = world.players.map((_, i) => i);
    const seats = [10, 13, 16];
    const passer = count - 1;
    bot.until(
      'düğmeler ve kapı',
      () => all.map((i) => (i === passer ? at(27) : at(seats[i]!))),
      () => world.buttons.at(-1)!.pressed,
      3000,
    );
    takeKey(bot, passer, 31);
    everyoneExits(bot, 36);
  });
});

describe('bölüm geçişi', () => {
  it('biten bölümün ardından sonrakine, sonuncudan başa geçer', () => {
    const game = createGame(3);
    for (const expected of [...LEVELS.keys()].slice(1).concat(0)) {
      game.world.status = 'complete';
      game.world.statusTicks = 0;
      const { tick } = game.world;
      for (let i = 0; i < COMPLETE_TICKS; i++) stepGame(game, []);
      expect(game.levelIndex).toBe(expected);
      expect(game.world).toMatchObject({ status: 'playing', tick: tick + COMPLETE_TICKS });
      expect(game.world.players).toHaveLength(3);
      expect(game.world.key).toMatchObject({ holder: -1, x: currentLevel(game).key!.x });
    }
  });

  it('sonuçlar bir süre göründükten sonra zıplayan herkesi sonraki bölüme geçirir', () => {
    const game = createGame(2);
    game.world.status = 'complete';
    const jump = [undefined, { ...NO_INPUT, jump: true }];
    stepGame(game, jump);
    stepGame(game, []);
    for (let i = 0; i < 30; i++) stepGame(game, []);
    stepGame(game, jump); // Daha erken.
    expect(game.levelIndex).toBe(0);
    for (let i = 0; i < RESULTS_MIN_TICKS; i++) stepGame(game, jump); // Basılı tutmak yetmez.
    expect(game.levelIndex).toBe(0);
    stepGame(game, []);
    stepGame(game, jump);
    expect(game.levelIndex).toBe(1);
  });

  it('istatistikler yeniden denemede birikir, yeni bölümde sıfırlanır', () => {
    const game = createGame(2);
    game.world.players[1]!.stats.deaths = 3;
    goToLevel(game, 0);
    expect(game.world.players[1]!.stats.deaths).toBe(3);
    goToLevel(game, 1);
    expect(game.world.players[1]!.stats.deaths).toBe(0);
  });
});
