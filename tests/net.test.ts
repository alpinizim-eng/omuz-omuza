import { describe, expect, it } from 'vitest';
import { decodeFast, encodeInputs, encodePing, encodeSnapshot } from '../src/net/codec';
import { ERROR_TEXTS } from '../src/net/errors';
import { InputQueue } from '../src/net/inputQueue';
import { cleanName, parseMessage } from '../src/net/protocol';
import {
  codeFromUrl,
  createRoomCode,
  inviteLink,
  isRoomCode,
  normalizeRoomCode,
} from '../src/net/roomCode';
import { createGame, stepGame } from '../src/sim/game';
import { LEVELS } from '../src/sim/levels';
import { NO_INPUT } from '../src/sim/world';
import { JUMP, LEFT, RIGHT, randomInputs, seededRandom } from './helpers';

describe('oda kodu ve davet linki', () => {
  it('4 harflidir ve kendi denetiminden geçer', () => {
    const random = seededRandom(1);
    for (let i = 0; i < 200; i++) expect(isRoomCode(createRoomCode(random))).toBe(true);
  });

  it('elle yazılan kodu düzeltir', () => {
    expect(normalizeRoomCode(' ab-cd ')).toBe('ABCD');
    expect(normalizeRoomCode('abcdef')).toBe('ABCD');
    expect(isRoomCode('ABC')).toBe(false);
  });

  it('link sayfanın alt klasörünü korur ve kodu geri verir', () => {
    const link = inviteLink('https://ornek.github.io/omuz-omuza/?gecikme=5#x', 'ABCD');
    expect(link).toBe('https://ornek.github.io/omuz-omuza/?oda=ABCD');
    expect(codeFromUrl(link)).toBe('ABCD');
    expect(codeFromUrl('https://ornek.github.io/?oda=a')).toBeNull();
    expect(codeFromUrl('https://ornek.github.io/')).toBeNull();
  });
});

describe('mesajlar', () => {
  it('ismi temizler', () => {
    expect(cleanName('  Ayşe \n  Nur ')).toBe('Ayşe Nur');
    expect(cleanName('')).toBe('Misafir');
    expect(cleanName(42)).toBe('Misafir');
    expect(cleanName('ş'.repeat(50))).toHaveLength(14);
  });

  it('bozuk mesajı yok sayar', () => {
    expect(parseMessage('{')).toBeNull();
    expect(parseMessage('null')).toBeNull();
    expect(parseMessage('{"a":1}')).toBeNull();
    expect(parseMessage('{"type":"bye"}')).toEqual({ type: 'bye' });
  });

  it('her hata için neden ve en az bir öneri vardır', () => {
    for (const text of Object.values(ERROR_TEXTS)) {
      expect(text.reason).not.toBe('');
      expect(text.steps.length).toBeGreaterThan(0);
    }
  });
});

describe('ikili paketler', () => {
  it.each(LEVELS.map((level, i) => [level.name, i] as const))(
    '%s: dünya durumu eksiksiz gidip gelir',
    (_, levelIndex) => {
      const random = seededRandom(levelIndex + 3);
      const game = createGame(4, levelIndex);
      let largest = 0;
      for (let t = 0; t < 2000; t++) {
        const inputs = randomInputs(random, 4);
        stepGame(game, inputs);
        const data = encodeSnapshot(7, t, inputs, game);
        largest = Math.max(largest, data.byteLength);
        expect(decodeFast(data)).toEqual({ kind: 'snapshot', epoch: 7, ack: t, inputs, game });
      }
      // Tek bir ağ paketine sığmalı; parçalanırsa kayıp ihtimali katlanır.
      expect(largest).toBeLessThan(1100);
    },
  );

  it('girdi ve ping paketleri gidip gelir', () => {
    const inputs = [LEFT, RIGHT, JUMP, NO_INPUT];
    expect(decodeFast(encodeInputs(3, 70_000, inputs))).toEqual({
      kind: 'inputs',
      epoch: 3,
      firstSeq: 70_000,
      inputs,
    });
    expect(decodeFast(encodePing('ping', 12.5))).toEqual({ kind: 'ping', time: 12.5 });
  });

  it('bozuk paket hata atmaz', () => {
    const data = encodeSnapshot(1, 1, [NO_INPUT, NO_INPUT], createGame(2));
    expect(decodeFast(data.slice(0, 60))).toBeNull();
    expect(decodeFast(new ArrayBuffer(0))).toBeNull();
    expect(decodeFast(new Uint8Array([99, 1, 2]).buffer)).toBeNull();
  });
});

describe('girdi kuyruğu', () => {
  it('sırayla ve birer kez kullanır, yinelenenleri atlar', () => {
    const queue = new InputQueue();
    queue.receive(1, [LEFT, RIGHT]);
    queue.receive(1, [LEFT, RIGHT, JUMP]);
    expect([queue.next(), queue.next(), queue.next()]).toEqual([LEFT, RIGHT, JUMP]);
    expect(queue.ack).toBe(3);
  });

  it('girdi gecikirse sonuncuyu sürdürür, uzarsa tuşları bırakır', () => {
    const queue = new InputQueue();
    queue.receive(1, [RIGHT]);
    for (let i = 0; i < 20; i++) expect(queue.next()).toEqual(RIGHT);
    for (let i = 0; i < 20; i++) queue.next();
    expect(queue.next()).toEqual(NO_INPUT);
    expect(queue.ack).toBe(1);
  });

  it('uzun takılmadan sonra birikeni atar ama zıplamayı kaybetmez', () => {
    const queue = new InputQueue();
    queue.receive(1, [JUMP, ...Array.from({ length: 40 }, () => NO_INPUT)]);
    expect(queue.next().jump).toBe(true);
    expect(queue.ack).toBeGreaterThan(25);
  });

  it('kalıcı fazlalığı zamanla eritir', () => {
    const queue = new InputQueue();
    let seq = 1;
    queue.receive(seq, Array.from({ length: 8 }, () => NO_INPUT));
    seq += 8;
    for (let i = 0; i < 900; i++) {
      queue.receive(seq++, [NO_INPUT]);
      queue.next();
    }
    expect(seq - 1 - queue.ack).toBeLessThanOrEqual(2);
  });
});
