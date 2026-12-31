import { vi } from 'vitest';
import type { GameState } from '../src/sim/game';
import { NO_INPUT, type PlayerInput, type WorldState } from '../src/sim/world';
import { ClientRoom } from '../src/net/client';
import { NetError } from '../src/net/errors';
import { HostRoom } from '../src/net/host';
import { degradeLink, type Link, type NetworkConditions } from '../src/net/link';
import type { Driver } from './autopilot';
import { seededRandom } from './helpers';

export const PERFECT: NetworkConditions = { delay: 0, jitter: 0, loss: 0 };
/** İstenen zorluk: tek yön 150 ms (gidiş-dönüş 300 ms), dalgalanma ve %10 kayıp. */
export const BAD: NetworkConditions = { delay: 150, jitter: 30, loss: 0.1 };

export const TICK_MS = 1000 / 60;

/** Fişi çekilebilen sahte kablo. */
export interface Cable {
  /** Haber vermeden iki yönü de keser; karşı taraf ancak sessizlikten anlar. */
  cut(): void;
  /** Bağlantıyı iki uçta da kopmuş olarak bildirir. */
  drop(): void;
}

function createCable(): { host: Link; guest: Link; cable: Cable } {
  let alive = true;
  const end = (): Link => ({
    send: () => {},
    sendFast: () => {},
    close: () => {},
    onMessage: () => {},
    onFast: () => {},
    onClose: () => {},
  });
  const host = end();
  const guest = end();
  const join = (from: Link, to: Link): void => {
    from.send = (message) => {
      if (alive) to.onMessage(message);
    };
    from.sendFast = (data) => {
      if (alive) to.onFast(data);
    };
    from.close = () => {
      if (!alive) return;
      alive = false;
      to.onClose();
    };
  };
  join(host, guest);
  join(guest, host);
  return {
    host,
    guest,
    cable: {
      cut: () => (alive = false),
      drop: () => {
        if (!alive) return;
        alive = false;
        host.onClose();
        guest.onClose();
      },
    },
  };
}

/**
 * Bir oda ve misafirleri, sanal saatle. Gerçek oda mantığını ve gerçek ağ simülasyonunu
 * kullanır; yalnızca WebRTC'nin yerine sahte kablo koyar. `vi.useFakeTimers()` gerektirir.
 */
export class OnlineSession implements Driver {
  readonly host: HostRoom;
  readonly guests: ClientRoom[] = [];
  readonly cables: Cable[] = [];
  /** Oda sahibine ulaşılabiliyor mu. */
  hostOnline = true;
  private readonly random = seededRandom(99);

  private constructor(private readonly conditions: NetworkConditions) {
    this.host = new HostRoom('TEST', 'Ayşe', () => performance.now());
  }

  /** Oda kurar; misafirler sırayla katılır. */
  static async open(guestCount: number, conditions = PERFECT): Promise<OnlineSession> {
    const session = new OnlineSession(conditions);
    for (let i = 0; i < guestCount; i++) {
      session.addGuest(`Misafir ${i + 1}`);
      await session.wait(2 * (conditions.delay + conditions.jitter) + 50);
    }
    return session;
  }

  addGuest(name: string, token = `belirteç-${this.guests.length}`): ClientRoom {
    const index = this.guests.length;
    const guest = new ClientRoom(
      () => {
        if (!this.hostOnline) return Promise.reject(new NetError('no-room'));
        const { host, guest: end, cable } = createCable();
        this.cables[index] = cable;
        this.host.accept(degradeLink(host, this.conditions, this.random));
        return Promise.resolve(degradeLink(end, this.conditions, this.random));
      },
      name,
      token,
      () => performance.now(),
    );
    this.guests.push(guest);
    return guest;
  }

  get playerCount(): number {
    return 1 + this.guests.length;
  }

  get game(): GameState {
    return this.host.game!;
  }

  viewOf(player: number): WorldState {
    return player === 0 ? this.game.world : this.guests[player - 1]!.game!.world;
  }

  /** Bir tick: herkes tuşuna basar, sonra ağ 1/60 sn çalışır. */
  tick(inputs: readonly PlayerInput[] = []): void {
    this.host.step(inputs[0] ?? NO_INPUT);
    this.host.update();
    this.guests.forEach((guest, i) => {
      guest.step(inputs[i + 1] ?? NO_INPUT);
      guest.update();
    });
    vi.advanceTimersByTime(TICK_MS);
  }

  async wait(ms: number): Promise<void> {
    for (let t = 0; t < ms; t += TICK_MS) {
      this.tick();
      await vi.advanceTimersByTimeAsync(0); // Bekleyen Promise'ler işlesin.
    }
  }

  /** Herkes odaya girip hazır olur, oyun başlar ve misafirler ilk durumu alır. */
  async begin(levelIndex = 0): Promise<void> {
    for (const guest of this.guests) guest.setReady(true);
    await this.wait(1000);
    this.host.start();
    for (let i = 0; i < levelIndex; i++) this.host.nextLevel();
    await this.wait(1000);
  }
}
