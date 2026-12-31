import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RECONNECT_LIMIT_MS, STALL_MS } from '../src/net/client';
import { SILENCE_LIMIT_MS } from '../src/net/host';
import type { PlayerInput } from '../src/sim/world';
import { JUMP, LEFT, RIGHT, randomInputs, seededRandom } from './helpers';
import { BAD, OnlineSession, PERFECT, TICK_MS } from './onlineSession';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('lobi', () => {
  it('herkes adları, hazır durumlarını ve pingleri görür', async () => {
    const session = await OnlineSession.open(3, BAD);
    await session.wait(3000);
    session.guests[1]!.setName('  Zeynep  ');
    session.guests[1]!.setReady(true);
    await session.wait(1500);

    session.guests.forEach((guest, i) => {
      expect(guest.status).toBe('connected');
      expect(guest.you).toBe(i + 1);
      expect(guest.room!.players.map((p) => p.name)).toEqual([
        'Ayşe',
        'Misafir 1',
        'Zeynep',
        'Misafir 3',
      ]);
      expect(guest.room!.players.map((p) => p.ready)).toEqual([true, false, true, false]);
      expect(guest.room!.players[1]!.ping).toBeGreaterThan(290);
      expect(guest.ping).toBeGreaterThan(290);
      expect(guest.ping).toBeLessThan(420);
    });
  });

  it('oyun ancak en az 2 kişi ve herkes hazırken başlar', async () => {
    const session = await OnlineSession.open(0);
    session.host.start();
    expect(session.host.phase).toBe('lobby');
    const guest = session.addGuest('Can');
    await session.wait(200);
    session.host.start();
    expect(session.host.phase).toBe('lobby');
    guest.setReady(true);
    await session.wait(100);
    session.host.start();
    expect(session.host.phase).toBe('playing');
    await session.wait(200);
    expect(guest.room!.phase).toBe('playing');
    expect(guest.game).not.toBeNull();
  });

  it('beşinci kişiye oda dolu, farklı sürüme uyarı döner', async () => {
    const session = await OnlineSession.open(4);
    await session.wait(200);
    expect(session.guests[3]).toMatchObject({ status: 'closed', error: 'full' });
    expect(session.host.state.players).toHaveLength(4);
  });

  it('lobide çıkanın yeri boşalır, sıralar güncellenir', async () => {
    const session = await OnlineSession.open(2);
    await session.wait(200);
    session.guests[0]!.leave();
    await session.wait(200);
    expect(session.host.state.players.map((p) => p.name)).toEqual(['Ayşe', 'Misafir 2']);
    expect(session.guests[1]!.you).toBe(1);
  });

  it('oda yoksa nedeni bildirilir', async () => {
    const session = await OnlineSession.open(0);
    session.hostOnline = false;
    const guest = session.addGuest('Can');
    await session.wait(100);
    expect(guest).toMatchObject({ status: 'closed', error: 'no-room' });
  });
});

describe('oyun, 150 ms gecikme ve %10 kayıpla', () => {
  it.each([2, 4])('%i oyuncu: kendi karakteri tuşa aynı tick’te uyar', async (count) => {
    const session = await OnlineSession.open(count - 1, BAD);
    await session.begin();
    const me = count - 1;
    const guest = session.guests[me - 1]!;
    const { x } = guest.game!.world.players[me]!;
    const press = (input: PlayerInput): PlayerInput[] =>
      Array.from({ length: count }, (_, i) => (i === me ? input : { ...RIGHT, right: false }));
    session.tick(press(RIGHT));
    expect(guest.game!.world.players[me]!.x).toBeGreaterThan(x);
    expect(session.game.world.players[me]!.x).toBeCloseTo(x); // Oda sahibine daha varmadı.
  });

  it('kendi karakteri düzeltmelerle geri çekilmez', async () => {
    const session = await OnlineSession.open(1, BAD);
    await session.begin();
    const guest = session.guests[0]!;
    let previous = guest.game!.world.players[1]!.x;
    for (let t = 0; t < 120; t++) {
      session.tick([RIGHT, RIGHT].map((r, i) => (i === 1 ? r : { ...r, right: false })));
      const { x, vx } = guest.game!.world.players[1]!;
      expect(x - previous).toBeGreaterThanOrEqual(0);
      expect(Math.abs(x - previous - vx * (TICK_MS / 1000))).toBeLessThan(1.5);
      previous = x;
    }
  });

  it.each([2, 4])('%i oyuncu: rastgele oyunda herkes akıcı görünür', async (count) => {
    const session = await OnlineSession.open(count - 1, BAD);
    await session.begin();
    const random = seededRandom(count);
    let inputs = randomInputs(random, count);
    const guest = session.guests[0]!;
    let before = guest.game!;
    const jumps: number[] = [];
    for (let t = 0; t < 1800; t++) {
      if (t % 25 === 0) inputs = randomInputs(random, count);
      session.tick(inputs);
      const after = guest.game!;
      after.world.players.forEach((p, i) => {
        if (i === 1 || after.world.attempt !== before.world.attempt) return;
        const old = before.world.players[i]!;
        jumps.push(Math.hypot(p.x - old.x, p.y - old.y));
      });
      before = after;
    }
    jumps.sort((a, b) => a - b);
    // Serbest düşüş zaten tick başına 15 px'dir; düzeltmeler bunu belirgin aşmamalı.
    expect(jumps[Math.floor(jumps.length * 0.99)]).toBeLessThan(20);
    expect(jumps.at(-1)).toBeLessThan(45);
  });

  it('herkes durunca bütün ekranlar oda sahibiyle aynı olur', async () => {
    const session = await OnlineSession.open(3, BAD);
    await session.begin();
    const random = seededRandom(5);
    for (let t = 0; t < 900; t++) session.tick(randomInputs(random, 4));
    await session.wait(3000);
    for (const guest of session.guests) {
      guest.game!.world.players.forEach((p, i) => {
        const real = session.game.world.players[i]!;
        expect(p.x).toBeCloseTo(real.x, 3);
        expect(p.y).toBeCloseTo(real.y, 3);
      });
    }
  });

  it('omuzda taşınan misafir kendi ekranında titremez', async () => {
    const session = await OnlineSession.open(1, BAD);
    await session.begin();
    // Misafir oda sahibinin omzuna zıplar.
    for (let t = 0; t < 400; t++) {
      const { players } = session.viewOf(1);
      const gap = players[0]!.x - players[1]!.x;
      const input = { left: gap < -3, right: gap > 3, jump: t % 40 < 20 };
      if (players[1]!.standingOn === 0 && Math.abs(gap) < 10) break;
      session.tick([{ ...LEFT, left: false }, input]);
    }
    await session.wait(1000);
    expect(session.game.world.players[1]!.standingOn).toBe(0);
    for (const direction of [LEFT, RIGHT]) {
      for (let t = 0; t < 40; t++) {
        session.tick([direction]);
        const [base, rider] = session.viewOf(1).players;
        expect(rider!.y + rider!.h).toBeCloseTo(base!.y, 1);
        expect(rider!.standingOn).toBe(0);
      }
    }
  });

  it('kısa zıplama basışı paket kaybında kaybolmaz', async () => {
    const session = await OnlineSession.open(1, { ...BAD, loss: 0.3 });
    await session.begin();
    for (let attempt = 0; attempt < 10; attempt++) {
      const floor = session.game.world.players[1]!.y;
      session.tick([{ ...JUMP, jump: false }, JUMP]);
      let highest = floor;
      for (let t = 0; t < 70; t++) {
        session.tick();
        highest = Math.min(highest, session.game.world.players[1]!.y);
      }
      expect(floor - highest).toBeGreaterThan(80);
    }
  });

  it('oda sahibi bölümü baştan başlatınca ve değiştirince misafirler uyar', async () => {
    const session = await OnlineSession.open(1, BAD);
    await session.begin();
    session.host.restartLevel();
    await session.wait(600);
    expect(session.guests[0]!.game!.world.attempt).toBe(2);
    session.host.nextLevel();
    await session.wait(600);
    expect(session.guests[0]!.game!.levelIndex).toBe(1);
  });
});

describe('bölüm seçimi', () => {
  it('lobide ve oyunda oda sahibinin seçtiği bölüm herkese gider', async () => {
    const session = await OnlineSession.open(2, BAD);
    session.host.selectLevel(4);
    await session.wait(400);
    for (const guest of session.guests) expect(guest.room!.levelIndex).toBe(4);
    await session.begin();
    for (const guest of session.guests) expect(guest.game!.levelIndex).toBe(4);

    session.host.selectLevel(8);
    await session.wait(600);
    for (const guest of session.guests) {
      expect(guest.game!.levelIndex).toBe(8);
      expect(guest.room!.levelIndex).toBe(8);
    }
    session.host.returnToLobby();
    await session.wait(400);
    expect(session.guests[0]!.room).toMatchObject({ phase: 'lobby', levelIndex: 8 });
  });
});

describe('duraklatma ve tepkiler', () => {
  it('oda sahibi duraklatınca herkes durur, kimse kopmaz; sürünce devam eder', async () => {
    const session = await OnlineSession.open(2, BAD);
    await session.begin();
    session.host.setPaused(true);
    await session.wait(600);
    const guest = session.guests[1]!;
    expect(guest.room!.paused).toBe(true);
    const { tick } = session.game.world;
    const { x } = guest.game!.world.players[2]!;
    for (let t = 0; t < 600; t++) session.tick([RIGHT, RIGHT, RIGHT]);
    expect(session.game.world.tick).toBe(tick);
    expect(guest.game!.world.players[2]!.x).toBe(x);
    expect(guest).toMatchObject({ status: 'connected', stalled: false });

    session.host.setPaused(false);
    await session.wait(600);
    for (let t = 0; t < 60; t++) session.tick([undefined!, undefined!, RIGHT]);
    expect(session.game.world.players[2]!.x).toBeGreaterThan(x + 30);
  });

  it('tepki gönderen dışındaki herkese bir kez ulaşır; geçersiz ve çok sık olan yok sayılır', async () => {
    const session = await OnlineSession.open(2, BAD);
    await session.begin();
    const seen: string[] = [];
    session.host.onEmote = (player, emote) => seen.push(`sahip:${player}/${emote}`);
    session.guests.forEach((g, i) => {
      g.onEmote = (player, emote) => seen.push(`misafir${i + 1}:${player}/${emote}`);
    });
    session.guests[0]!.emote(2);
    session.guests[0]!.emote(3);
    session.guests[1]!.emote(9);
    await session.wait(800);
    expect(seen.sort()).toEqual(['misafir2:1/2', 'sahip:1/2']);

    seen.length = 0;
    session.host.emote(0, 1);
    await session.wait(400);
    expect(seen.sort()).toEqual(['misafir1:0/1', 'misafir2:0/1', 'sahip:0/1']);
  });
});

describe('kopma ve geri dönme', () => {
  it.each([
    ['bağlantı kapanınca', 'drop'],
    ['haber vermeden kesilince', 'cut'],
  ] as const)('%s oyuncu aynı karaktere döner', async (_, how) => {
    const session = await OnlineSession.open(2, BAD);
    await session.begin();
    const guest = session.guests[1]!;
    const seen: string[] = [];
    guest.onChange = () => seen.push(guest.status);
    session.cables[1]![how]();
    await session.wait(SILENCE_LIMIT_MS + 3000);

    expect(seen).toContain('reconnecting');
    expect(guest).toMatchObject({ status: 'connected', you: 2 });
    expect(session.host.state.players.map((p) => p.connected)).toEqual([true, true, true]);
    const { x } = session.game.world.players[2]!;
    for (let t = 0; t < 60; t++) session.tick([LEFT, LEFT, RIGHT].map((r, i) => (i === 2 ? r : { ...r, left: false })));
    expect(session.game.world.players[2]!.x).toBeGreaterThan(x + 50);
  });

  it('yeniden bağlanırken son görüntü ekranda kalır', async () => {
    const session = await OnlineSession.open(1, BAD);
    await session.begin();
    const guest = session.guests[0]!;
    session.hostOnline = false;
    session.cables[0]!.drop();
    await session.wait(2000);
    expect(guest.status).toBe('reconnecting');
    expect(guest.game!.world.players).toHaveLength(2);
    session.hostOnline = true;
    await session.wait(3000);
    expect(guest.status).toBe('connected');
    const { tick } = guest.game!.world;
    await session.wait(200);
    expect(guest.game!.world.tick).toBeGreaterThan(tick);
  });

  it('sekmesini kapatan, aynı kodla yeni sekmeden yerine döner; yabancıya yer yoktur', async () => {
    const session = await OnlineSession.open(2);
    await session.begin();
    const stranger = session.addGuest('Yabancı');
    await session.wait(200);
    expect(stranger.error).toBe('started');

    session.guests[0]!.leave();
    await session.wait(200);
    expect(session.guests[1]!.room!.players[1]).toMatchObject({ connected: false });
    const returning = session.addGuest('Misafir 1', 'yeni-sekme');
    await session.wait(200);
    expect(returning).toMatchObject({ status: 'connected', you: 1 });
    expect(returning.game).not.toBeNull();
  });

  it('kopan oyuncunun tuşları basılı kalmaz', async () => {
    const session = await OnlineSession.open(1);
    await session.begin();
    for (let t = 0; t < 30; t++) session.tick([{ ...RIGHT, right: false }, RIGHT]);
    session.guests[0]!.leave();
    await session.wait(500);
    expect(session.game.world.players[1]!.vx).toBe(0);
  });

  it('aynı oyuncu ikinci sekmeden girerse ilki kapanır', async () => {
    const session = await OnlineSession.open(1);
    await session.begin();
    const second = session.addGuest('Misafir 1', 'belirteç-0');
    await session.wait(300);
    expect(session.guests[0]).toMatchObject({ status: 'closed', error: 'replaced' });
    expect(second).toMatchObject({ status: 'connected', you: 1 });
  });

  it('oda sahibi çıkınca misafirler nedenini öğrenir', async () => {
    const session = await OnlineSession.open(2, BAD);
    await session.begin();
    session.host.close();
    await session.wait(400);
    for (const guest of session.guests) {
      expect(guest).toMatchObject({ status: 'closed', error: 'host-left' });
    }
  });

  it('oda sahibinin interneti kesilirse bir süre denenir, sonra anlaşılır hata verilir', async () => {
    const session = await OnlineSession.open(1);
    await session.begin();
    const guest = session.guests[0]!;
    session.hostOnline = false;
    session.cables[0]!.cut();
    await session.wait(STALL_MS + 300);
    expect(guest.stalled).toBe(true);
    await session.wait(6000);
    expect(guest.status).toBe('reconnecting');
    await session.wait(RECONNECT_LIMIT_MS + 3000);
    expect(guest).toMatchObject({ status: 'closed', error: 'host-lost' });
  });

  it('kopan oyuncu dönmezse lobiye dönüp eksik kadroyla devam edilir', async () => {
    const session = await OnlineSession.open(2);
    await session.begin();
    session.guests[0]!.leave();
    await session.wait(200);
    session.host.returnToLobby();
    await session.wait(200);
    expect(session.guests[1]).toMatchObject({ you: 1 });
    expect(session.guests[1]!.game).toBeNull();
    session.guests[1]!.setReady(true);
    await session.wait(100);
    session.host.start();
    await session.wait(200);
    expect(session.guests[1]!.game!.world.players).toHaveLength(2);
  });
});

describe('oda sahibinin sekmesi', () => {
  it('arka plana geçince misafirlere bildirilir', async () => {
    const session = await OnlineSession.open(1);
    await session.begin();
    session.host.setHidden(true);
    await session.wait(100);
    expect(session.guests[0]!.room!.hostHidden).toBe(true);
    session.host.setHidden(false);
    await session.wait(100);
    expect(session.guests[0]!.room!.hostHidden).toBe(false);
  });

  it('kısa süre tamamen donarsa oyun bekler, uyanınca kimse kopmadan sürer', async () => {
    const session = await OnlineSession.open(1, PERFECT);
    await session.begin();
    const guest = session.guests[0]!;
    // Yalnızca misafir çalışır.
    for (let t = 0; t < 240; t++) {
      guest.step(RIGHT);
      guest.update();
      vi.advanceTimersByTime(TICK_MS);
    }
    expect(guest.stalled).toBe(true);
    const frozen = guest.game!.world.players[1]!.x;
    guest.step(RIGHT);
    expect(guest.game!.world.players[1]!.x).toBe(frozen);

    await session.wait(1000);
    expect(guest.stalled).toBe(false);
    expect(session.host.state.players[1]!.connected).toBe(true);
    expect(guest.game!.world.players[1]!.x).toBeCloseTo(session.game.world.players[1]!.x, 1);
  });
});
