import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMPLETE_TICKS, TILE } from '../src/sim/constants';
import { createGame, currentLevel, stepGame } from '../src/sim/game';
import { NO_INPUT } from '../src/sim/world';
import { Autopilot, LocalDriver, type Driver } from './autopilot';
import { BAD, OnlineSession } from './onlineSession';

const at = (column: number): number => (column + 0.5) * TILE;

/** Bölümler hem aynı ekranda hem de kötü bir ağ üzerinden oynanır. */
const RUNS: [string, number, (levelIndex: number) => Promise<Driver>][] = [
  ...[2, 3, 4].map((count): (typeof RUNS)[number] => [
    'aynı ekran',
    count,
    (levelIndex) => Promise.resolve(new LocalDriver(count, levelIndex)),
  ]),
  ...[2, 4].map((count): (typeof RUNS)[number] => [
    'online, 150 ms ve %10 kayıp',
    count,
    async (levelIndex) => {
      vi.useFakeTimers();
      const session = await OnlineSession.open(count - 1, BAD);
      await session.begin(levelIndex);
      return session;
    },
  ]),
];

afterEach(() => {
  vi.useRealTimers();
});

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

describe('bölümler yalnızca tuşlarla bitirilebilir', () => {
  it.each(RUNS)('Test Odası, %s, %i oyuncu', async (_, _count, connect) => {
    const bot = new Autopilot(await connect(0));
    const base = 0;
    const climber = 1;
    const only = (player: number, x: number) => () =>
      bot.world.players.map((_, i) => (i === player ? x : null));

    // Diğerleri yoldan çekilir, 1. oyuncu rafın kenarına geçer, 2. omzuna basıp rafa çıkar.
    bot.until(
      'dağılma',
      () => bot.world.players.map((_, i) => [at(5.6), at(8), at(17), at(19)][i]!),
      () => bot.world.players.every((p) => p.grounded && p.vx === 0) && bot.world.tick > 120,
    );
    bot.until('omuza', only(climber, bot.center(base)), () => {
      const p = bot.world.players[climber]!;
      return p.standingOn === base && Math.abs(p.vx) < 5;
    });
    for (let t = 0; t < 10; t++) {
      bot.tick(bot.world.players.map((_, i) => ({ left: i === climber, right: false, jump: i === climber })));
    }
    bot.until('anahtar', only(climber, at(2)), () => bot.world.key!.holder !== -1);
    expect(bot.world.key!.holder).toBe(climber);
    everyoneExits(bot, 29);
  });

  it.each(RUNS)('Mekanik Atölyesi, %s, %i oyuncu', async (_, count, connect) => {
    const bot = new Autopilot(await connect(1));
    const { world } = bot;
    const all = world.players.map((_, i) => i);
    // En sağda başlayan hep önde gider; kimse kimsenin üstünden atlamak zorunda kalmaz.
    const order = [...all].reverse();
    const rank = (i: number): number => count - 1 - i;
    const everyone = (column: number) => () => all.map((i) => at(column - rank(i)));
    const passed = (column: number) => () =>
      all.every((i) => bot.center(i) > column * TILE && world.players[i]!.grounded);

    // Tehlikeden birer birer geçilir; çarpışan iki kişi dikene düşebilir.
    for (const player of order) {
      const goal = at(23.5 - rank(player));
      bot.until(
        `${player}. oyuncu diken ve çukurdan`,
        () => all.map((i) => (i === player ? goal : null)),
        () => Math.abs(bot.center(player) - goal) < 10 && world.players[player]!.grounded,
      );
    }
    expect(passed(20)()).toBe(true);

    const block = world.blocks[0]!;
    // İtme: en az iki kişi sağa basar, blok duvara dayanınca biter.
    for (let t = 0; t < 900 && block.x + block.w < 32 * TILE; t++) {
      bot.tick(all.map(() => ({ ...NO_INPUT, right: true })));
    }
    expect(block.x + block.w).toBe(32 * TILE);
    bot.until('duvarı aşma', everyone(37.5), passed(34));

    // En arkadaki düğmede bekler, diğerleri geçip kalıcı düğmeye basar.
    bot.until(
      'düğme ve kapı',
      () => all.map((i) => (i === 0 ? at(38) : at(48 - rank(i)))),
      () => world.buttons[1]!.pressed,
    );
    bot.until('bekleyen de geçer', everyone(50), passed(44));

    // Platform yanaşınca binilir, öbür uçta inilir; anahtar yoldayken zıplanarak alınır.
    const ferry = world.platforms[0]!;
    const FLOOR = 16 * TILE;
    const start = 52 * TILE;
    const docked = (x: number) => Math.abs(ferry.x - x) < 1;
    const carried = new Set<number>();
    for (let trip = 0; trip < count && carried.size < count; trip++) {
      const crew = order.filter((i) => !carried.has(i)).slice(0, 2);
      const crewTargets = (x: (place: number) => number) => () =>
        all.map((i) => (crew.includes(i) ? x(crew.indexOf(i)) : null));
      // Kıyıda beklenir; platform yanaşır yanaşmaz binilir.
      bot.until(
        'platformu bekleme',
        crewTargets((place) => at(51 - place)),
        () => docked(start) && ferry.timer > 40 && bot.center(crew[0]!) > at(50.5),
      );
      bot.until(
        'platforma binme',
        crewTargets((place) => ferry.x + 85 - place * 45),
        () => crew.every((i) => world.players[i]!.standingOn >= count),
      );
      while (!docked(59 * TILE)) {
        const overKey =
          world.key!.holder === -1 && Math.abs(bot.center(crew[0]!) - at(57)) < 4;
        bot.tick(all.map((i) => ({ ...NO_INPUT, jump: overKey && i === crew[0] })));
        expect(world.status).toBe('playing');
      }
      crew.forEach((i) => carried.add(i));
      bot.until(
        'platformdan inme',
        () => all.map((i) => (carried.has(i) ? at(65.5 - rank(i) * 0.9) : null)),
        () =>
          crew.every((i) => bot.center(i) > 62 * TILE && world.players[i]!.y + 36 === FLOOR),
      );
    }
    expect(world.key!.holder).not.toBe(-1);

    const lift = world.platforms[1]!;
    bot.until(
      'asansör',
      () => all.map((i) => lift.x + 142 - rank(i) * 36),
      () => Math.abs(lift.y - 8 * TILE) < 1,
    );
    bot.until('köprü düğmesi', everyone(77), () => world.buttons[2]!.pressed && passed(71)());
    const bridge = world.platforms[2]!;
    bot.until('köprüyü bekleme', everyone(77), () => Math.abs(bridge.y - 8 * TILE) < 1);
    bot.until('köprüden geçme', everyone(93.5), passed(89));
    everyoneExits(bot, 95);
    expect(world.attempt).toBe(1);
  });
});

describe('bölüm geçişi', () => {
  it('biten bölümün ardından sonrakine, sonuncudan başa geçer', () => {
    const game = createGame(3);
    for (const expected of [1, 0]) {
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
});
