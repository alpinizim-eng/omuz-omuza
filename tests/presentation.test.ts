import { describe, expect, it } from 'vitest';
import { loadSettings, saveSettings } from '../src/app/settings';
import { EmoteBoard } from '../src/app/emoteBoard';
import { LOOP_SECONDS, MUSIC, frequency } from '../src/audio/music';
import { describeSound, type SoundName } from '../src/audio/sounds';
import { Animator } from '../src/render/animator';
import { giveAwards } from '../src/render/awards';
import { CHARACTERS } from '../src/render/characters';
import { EMOTES, EMOTE_TICKS } from '../src/render/emotes';
import { detectEvents, type GameEvent } from '../src/render/events';
import { Particles } from '../src/render/particles';
import { TRANSITION_TICKS, GameView } from '../src/render/view';
import { EMOTE_COUNT } from '../src/net/protocol';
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
  const animator = new Animator(() => 0.5);
  const events: GameEvent[] = [];
  const heights: number[] = [];
  for (const [ticks, inputs] of script) {
    for (let i = 0; i < ticks; i++) {
      const before = cloneWorld(world);
      stepWorld(level, world, inputs);
      const now = detectEvents(before, world, level);
      animator.step(world, now);
      heights.push(animator.pose(world, 0).scaleY);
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

  it('iterken zorlanır, tepesine çıkılınca bunu bilir', () => {
    const { animator, world } = play(YARD, [[90, [undefined, RIGHT]]]);
    expect(animator.pose(world, 1)).toMatchObject({ mood: 'strain', arms: 'push' });
    world.players[0]!.standingOn = 1;
    expect(animator.pose(world, 1).loaded).toBe(true);
  });

  it('dört karakterin adı ve rengi farklıdır', () => {
    expect(CHARACTERS.map((c) => c.name)).toEqual(['Domates', 'Havuç', 'Patlıcan', 'Mısır']);
    expect(new Set(CHARACTERS.map((c) => c.body)).size).toBe(4);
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
