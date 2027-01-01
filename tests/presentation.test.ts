import { describe, expect, it } from 'vitest';
import { loadSettings, saveSettings } from '../src/app/settings';
import { EmoteBoard } from '../src/app/emoteBoard';
import { LOOP_SECONDS, MUSIC, frequency } from '../src/audio/music';
import { describeSound, type SoundName } from '../src/audio/sounds';
import { Animator } from '../src/render/animator';
import { giveAwards } from '../src/render/awards';
import { CHARACTERS } from '../src/render/characters';
import { act, type Action, type Rig, type Who } from '../src/render/rig';
import { EMOTES, EMOTE_TICKS } from '../src/render/emotes';
import { detectEvents, type GameEvent } from '../src/render/events';
import { Particles } from '../src/render/particles';
import { TRANSITION_TICKS, GameView } from '../src/render/view';
import { EMOTE_COUNT } from '../src/net/protocol';
import { PLAYER_H } from '../src/sim/constants';
import { createGame, currentLevel, stepGame } from '../src/sim/game';
import { parseLevel, type Level } from '../src/sim/level';
import { cloneWorld, createWorld, stepWorld, type PlayerInput } from '../src/sim/world';
import { JUMP, RIGHT, randomInputs, seededRandom } from './helpers';

const YARD = parseLevel(
  'bahçe',
  ['#..............#', '#..............#', '#1234K.B..^....#', '################'],
  { B: { type: 'block', players: 2 } },
);

/** Dünyayı oynatıp çıkan bütün olayları toplar. */
function play(level: Level, script: [number, (PlayerInput | undefined)[]][], count = 2) {
  const world = createWorld(level, count);
  const animator = new Animator();
  const events: GameEvent[] = [];
  const heights: number[] = [];
  for (const [ticks, inputs] of script) {
    for (let i = 0; i < ticks; i++) {
      const before = cloneWorld(world);
      stepWorld(level, world, inputs);
      const now = detectEvents(before, world, level);
      animator.step(world, now);
      heights.push(animator.rig(0).sy);
      events.push(...now);
    }
  }
  return { world, events, heights, animator, types: events.map((e) => e.type) };
}

describe('olay algılama', () => {
  it('zıplama, iniş, adım, anahtar ve itmeyi yakalar', () => {
    const { types, world } = play(YARD, [
      [5, []],
      [1, [JUMP]],
      [60, []],
      [60, [undefined, RIGHT]],
      [60, [RIGHT, RIGHT]],
    ]);
    expect(types.filter((t) => t === 'jump')).toHaveLength(1);
    expect(types.filter((t) => t === 'land')).toHaveLength(1);
    expect(types.filter((t) => t === 'key').length).toBeGreaterThanOrEqual(1);
    for (const type of ['step', 'strain', 'slide']) expect(types).toContain(type);
    expect(world.players[1]!.stats.pushing).toBeGreaterThan(0);
  });

  it('ölümü bir kez bildirir, yeniden başlamayı olay saymaz', () => {
    const world = createWorld(YARD, 2);
    Object.assign(world.players[0]!, { x: 10 * 40 + 6 });
    const events: GameEvent[] = [];
    for (let i = 0; i < 100; i++) {
      const before = cloneWorld(world);
      stepWorld(YARD, world, []);
      events.push(...detectEvents(before, world, YARD));
    }
    expect(world.attempt).toBe(2);
    expect(events.filter((e) => e.type === 'death')).toEqual([
      expect.objectContaining({ player: 0, fell: false }),
    ]);
  });
});

describe('animasyon', () => {
  it('zıplarken uzar, inince ezilir, sonra normale döner', () => {
    const { heights } = play(YARD, [
      [10, []],
      [1, [JUMP]],
      [120, []],
    ]);
    expect(Math.max(...heights)).toBeGreaterThan(1.12);
    expect(Math.min(...heights)).toBeLessThan(0.85);
    expect(heights.at(-1)).toBeCloseTo(1, 1);
  });

  it('iterken zorlanır, ölünce yalnızca ölen devrilir, kalanlar donakalır', () => {
    const { animator, world } = play(YARD, [[90, [undefined, RIGHT]]]);
    expect(animator.rig(1).action).toBe('push');
    expect(animator.rig(1).flush).toBeGreaterThan(0.4);
    world.players[1]!.dead = true;
    world.status = 'dead';
    for (let t = 0; t < 30; t++) animator.step({ ...world, statusTicks: t }, []);
    expect(animator.rig(1)).toMatchObject({ action: 'dead' });
    expect(Math.abs(animator.rig(1).tilt)).toBeGreaterThan(1);
    expect(animator.rig(0).action).toBe('shock');
  });

  it('dört karakterin adı, rengi ve son sözü farklıdır', () => {
    expect(CHARACTERS.map((c) => c.name)).toEqual(['Domates', 'Havuç', 'Patlıcan', 'Mısır']);
    expect(new Set(CHARACTERS.map((c) => c.color)).size).toBe(4);
    expect(new Set(CHARACTERS.map((c) => c.lastWords)).size).toBe(4);
  });

  it('kulede herkesin ayağı alttakinin tam tepesine basar; hangi sırayla dizilseler de', () => {
    for (const order of [[0, 1, 2, 3], [1, 2, 3, 0], [2, 3, 0, 1], [3, 0, 1, 2], [3, 2, 1, 0]]) {
      const world = createWorld(YARD, 4);
      const floor = world.players[0]!.y;
      order.forEach((who, i) => Object.assign(world.players[who]!, { x: 200, y: floor - PLAYER_H * i }));
      const animator = new Animator();
      for (let t = 0; t < 260; t++) {
        const before = cloneWorld(world);
        // Son bölümde en alttaki yürür; üsttekiler onunla taşınır.
        stepWorld(YARD, world, t > 200 ? world.players.map((_, i) => (i === order[0] ? RIGHT : undefined)) : []);
        animator.step(world, detectEvents(before, world, YARD));
        if (t < 90) continue;
        order.slice(1).forEach((who, i) => {
          const below = order[i]!;
          expect(world.players[who]!.standingOn).toBe(below);
          const { size, crown } = CHARACTERS[below]!;
          const rig = animator.rig(below);
          const top = world.players[below]!.y + PLAYER_H + animator.rise(world, below) - (crown * rig.sy + rig.lift) * size;
          const sole = world.players[who]!.y + PLAYER_H + animator.rise(world, who);
          expect(Math.abs(sole - top)).toBeLessThan(0.6);
        });
      }
    }
  });

  it('yapraklar başı gecikmeyle izler, ışınlanınca savrulmaz', () => {
    const { animator, world } = play(YARD, [[20, []], [12, [undefined, RIGHT]]]);
    expect(Math.abs(animator.rig(1).sway[2])).toBeGreaterThan(0.05);
    world.players[1]!.x += 300;
    animator.step(world, []);
    expect(animator.rig(1).sway).toEqual([0, 0, 0]);
  });
});

describe('oyunculuk', () => {
  const ACTIONS: Action[] = ['idle', 'run', 'air', 'push', 'dance', 'shock', 'dead'];
  const numbers = (value: unknown): number[] =>
    typeof value === 'number' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(numbers) : [];
  const film = (who: number, action: Action, seconds = 7): Rig[] =>
    Array.from({ length: seconds * 60 }, (_, t) =>
      act(who as Who, { action, time: t / 60, step: t * 0.4, fall: Math.sin(t / 20) }),
    );

  it('her karakterin her hareketinde bütün değerler geçerlidir', () => {
    for (let who = 0; who < 4; who++) {
      for (const action of ACTIONS) {
        for (const rig of film(who, action)) {
          expect(numbers(rig).every(Number.isFinite)).toBe(true);
          expect(rig.lift).toBeGreaterThanOrEqual(0);
          expect(Math.min(rig.sx, rig.sy)).toBeGreaterThan(0.1);
        }
      }
    }
  });

  it('duruş kişiliği verir: patlıcan uykulu, mısır heyecanlı, domates asık, havuç sırıtkan', () => {
    const [tomato, carrot, eggplant, corn] = [0, 1, 2, 3].map((who) => act(who as Who, { action: 'idle', time: 0 })) as [Rig, Rig, Rig, Rig];
    for (const other of [tomato, carrot, corn]) expect(eggplant.lids[0]).toBeGreaterThan(other.lids[0]);
    for (const other of [tomato, carrot, eggplant]) expect(corn.mouth.open).toBeGreaterThan(other.mouth.open);
    expect(tomato.mouth.curve).toBeLessThan(0);
    expect(carrot.mouth.skew).toBeGreaterThan(0.5);
  });

  it('hepsi göz kırpar; her ölüm kendine özgüdür', () => {
    for (let who = 0; who < 4; who++) {
      expect(Math.max(...film(who, 'idle').map((r) => r.lids[0]))).toBeGreaterThan(0.85);
    }
    const last = [0, 1, 2, 3].map((who) => act(who as Who, { action: 'dead', time: 0.7 })) as [Rig, Rig, Rig, Rig];
    expect(last[0].flat).toBe(1);
    expect(last[1].tilt).toBeLessThan(-1.2);
    expect(last[2]).toMatchObject({ mark: 'zzz', lying: 1 });
    expect(last[3]).toMatchObject({ bare: 1, dizzy: true });
  });
});

describe('görünüm', () => {
  it('bölüm değişince geçiş oynar, parçacıklar sınırsız birikmez', () => {
    const view = new GameView();
    const game = createGame(4, 7);
    const random = seededRandom(3);
    let most = 0;
    view.push(game, 'a');
    expect(view.transition).toMatchObject({ from: null, tick: 0 });
    for (let t = 0; t < 1500; t++) {
      if (t % 8 === 0) stepGame(game, randomInputs(random, 4));
      else stepGame(game, []);
      view.push(game, 'a');
      most = Math.max(most, view.particles.count);
    }
    expect(view.transition).toBeNull();
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(500);

    const next = createGame(4, 8);
    view.push(next, 'a');
    expect(view.transition!.from!.level).toBe(currentLevel(game));
    for (let t = 0; t < TRANSITION_TICKS; t++) view.push(next, 'a');
    expect(view.transition).toBeNull();
  });

  it('parçacıklar ömrünü tamamlayınca kaybolur', () => {
    const particles = new Particles(seededRandom(1));
    for (let player = 0; player < 4; player++) {
      particles.react({ type: 'death', player, x: 0, y: 0, fell: false });
    }
    particles.react({ type: 'complete' });
    expect(particles.count).toBeGreaterThan(200);
    for (let t = 0; t < 600; t++) particles.step();
    expect(particles.count).toBe(0);
  });
});

describe('unvanlar', () => {
  const stats = (deaths = 0, jumps = 0, riding = 0, pushing = 0) => ({ deaths, jumps, riding, pushing });

  it('herkese istatistiğine uyan, birbirinden farklı bir unvan verir', () => {
    const awards = giveAwards([
      stats(5, 40),
      stats(0, 60),
      stats(0, 3, 1200),
      stats(0, 2, 0, 900),
    ]);
    expect(awards.map((a) => a.title)).toEqual([
      'Salata Malzemesi',
      'Yaylı Tohum',
      'Bedava Yolcu',
      'Pazar Hamalı',
    ]);
    expect(awards[0]!.detail).toContain('5 kez');
  });

  it('hiçbir şey yapmayanlar da unvansız ve aynı unvanlı kalmaz', () => {
    const awards = giveAwards([stats(), stats(), stats(), stats()]);
    expect(new Set(awards.map((a) => a.title)).size).toBe(4);
  });
});

describe('ses', () => {
  const NAMES: SoundName[] = [
    'jump', 'land', 'step', 'strain', 'death', 'enter', 'leave', 'press', 'release', 'gateOpen',
    'gateClose', 'key', 'pass', 'exit', 'slide', 'thud', 'surprise', 'complete', 'emote', 'click',
  ];

  it('her efektin her çeşidi duyulur aralıkta, kısa ve ölçülü seslidir', () => {
    for (const name of NAMES) {
      for (let variant = 0; variant < 4; variant++) {
        const { tones = [], noises = [] } = describeSound(name, variant, 1);
        const parts = [...tones, ...noises];
        expect(parts.length).toBeGreaterThan(0);
        for (const part of parts) {
          expect(part.from).toBeGreaterThan(30);
          expect(part.from).toBeLessThan(12_000);
          expect(part.gain).toBeGreaterThan(0);
          expect(part.gain).toBeLessThanOrEqual(0.6);
          expect((part.at ?? 0) + part.duration).toBeLessThan(1.3);
        }
      }
    }
  });

  it('müzik döngüsü sırayla dizilir ve döngüye sığar', () => {
    expect(LOOP_SECONDS).toBeGreaterThan(12);
    expect(LOOP_SECONDS).toBeLessThan(30);
    MUSIC.forEach((note, i) => {
      expect(note.time).toBeGreaterThanOrEqual(MUSIC[i - 1]?.time ?? 0);
      expect(note.time).toBeLessThan(LOOP_SECONDS);
    });
    expect(frequency('A4')).toBeCloseTo(440);
    expect(frequency('C4')).toBeCloseTo(261.63, 1);
  });
});

describe('tepkiler', () => {
  it('protokoldeki sayı kadar çizim vardır', () => {
    expect(EMOTES).toHaveLength(EMOTE_COUNT);
  });

  it('bir süre durur, yenisi eskisinin yerine geçer', () => {
    const board = new EmoteBoard();
    board.show(1, 0);
    expect(board.ready(1)).toBe(false);
    for (let i = 0; i < 40; i++) board.step();
    expect(board.ready(1)).toBe(true);
    board.show(1, 2);
    expect(board.active).toEqual([{ player: 1, emote: 2, age: 0 }]);
    for (let i = 0; i < EMOTE_TICKS; i++) board.step();
    expect(board.active).toEqual([]);
  });
});

describe('ayarlar', () => {
  const storage = (value: string | null) => ({ getItem: () => value, setItem: () => {} });

  it('kaydedileni geri okur, bozuk alanları varsayılana çevirir', () => {
    let saved = '';
    saveSettings({ setItem: (_, v) => (saved = v) }, { music: 0, sfx: 1, shake: false });
    expect(loadSettings(storage(saved), false)).toEqual({ music: 0, sfx: 1, shake: false });
    for (const broken of [null, '{', 'null', '{"music":7,"sfx":"x","shake":1}']) {
      expect(loadSettings(storage(broken), false)).toEqual({ music: 0.5, sfx: 0.8, shake: true });
    }
  });

  it('hareketi azaltmak isteyenlerde sarsıntı kapalı başlar', () => {
    expect(loadSettings(storage(null), true).shake).toBe(false);
  });
});
