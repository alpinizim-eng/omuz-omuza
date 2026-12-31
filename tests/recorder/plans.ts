import { TILE } from '../../src/sim/constants';
import { levelFor } from '../../src/sim/levels';
import type { WorldState } from '../../src/sim/world';
import { Planner, type Goal } from './planner';

/** Karo sütununun ortası (px). */
export const mid = (column: number): number => (column + 0.5) * TILE;

/** Bölüm çözümlerinin ortak hamleleri. */
export class Team extends Planner {
  /** Soldan sağa başlangıç sırası; sonuncusu en önde. */
  readonly all = Array.from({ length: this.count }, (_, i) => i);
  /** En öndekinden arkaya. */
  readonly front = [...this.all].reverse();
  readonly last = this.count - 1;

  center(i: number, w: WorldState = this.world): number {
    const p = w.players[i]!;
    return p.x + p.w / 2;
  }

  private resting(i: number, w: WorldState): boolean {
    const p = w.players[i]!;
    return p.grounded && Math.abs(p.vx) < 1;
  }

  /** Ayakları karonun üstünde ve yerde. */
  standsOn(i: number, row: number): Goal {
    return (w) => {
      const p = w.players[i]!;
      return p.grounded && Math.abs(p.y + p.h - row * TILE) < 1;
    };
  }

  /** Herkes aynı anda yürür; hedefler `players` sırasıyla sağdan sola dizilir. */
  walkTogether(players: readonly number[], column: number, spacing = 0.9): void {
    this.together(
      `yürüyüş → ${column}`,
      players.map((player, k) => {
        const x = mid(column - k * spacing);
        return {
          player,
          aim: { x },
          goal: (w) => this.resting(player, w) && Math.abs(this.center(player, w) - x) < 14,
        };
      }),
    );
  }

  /** Sütunun ortasına gidip durur. `row` verilirse ayakları o karonun üstünde olmalı. */
  go(i: number, column: number, row?: number, keepStill: readonly number[] = []): void {
    const x = mid(column);
    const y = row === undefined ? undefined : row * TILE;
    this.move(`${i} → ${column}`, {
      player: i,
      aim: y === undefined ? { x } : { x, y },
      keepStill,
      goal: (w) => {
        const p = w.players[i]!;
        const level = y === undefined || Math.abs(p.y + p.h - y) < 1;
        return this.resting(i, w) && level && Math.abs(this.center(i, w) - x) < 9;
      },
    });
  }

  channelOn(channel: string, w: WorldState = this.world): boolean {
    return this.level.buttons.every((b, i) => b.channel !== channel || w.buttons[i]!.pressed);
  }

  /** Kanalın bu oyuncu sayısında var olan düğmelerinin sütunları, sağdan sola. */
  buttons(channel: string): number[] {
    return this.level.buttons
      .filter((b) => b.channel === channel)
      .map((b) => (b.box.x + b.box.w / 2) / TILE - 0.5)
      .sort((a, b) => b - a);
  }

  /** Düğmelerin durduğu zeminin satırı; omuzda duran düğmeye basmış sayılmaz. */
  private floorOf(channel: string): number {
    const { box } = this.level.buttons.find((b) => b.channel === channel)!;
    return (box.y + box.h) / TILE;
  }

  /**
   * Oyuncular kanalın düğmelerine çıkıp orada kalır; `players` sağdan sola düğmelere karşılık
   * gelir. Uzaktaki düğme önce tutulur ki kimse kimsenin üstünden geçmesin.
   */
  occupy(channel: string, players: readonly number[], from: 'sol' | 'sağ' = 'sol'): void {
    const seats = this.buttons(channel).map((column, k) => ({ column, player: players[k]! }));
    if (from === 'sağ') seats.reverse();
    const seated: number[] = [];
    for (const { column, player } of seats) {
      this.go(player, column, this.floorOf(channel), [...seated]);
      seated.push(player);
    }
  }

  board(i: number, platform: number, offset: number): void {
    const id = this.count + this.world.blocks.length + platform;
    const target = (w: WorldState): number => w.platforms[platform]!.x + offset;
    this.move(`${i} platforma`, {
      player: i,
      aim: { x: target(this.world), y: this.world.platforms[platform]!.y },
      goal: (w) =>
        w.players[i]!.standingOn === id &&
        Math.abs(w.players[i]!.vx) < 1 &&
        Math.abs(this.center(i, w) - target(w)) < 12,
    });
  }

  arrived(platform: number, forward: boolean): Goal {
    const { box, axis, travel } = this.level.platforms[platform]!;
    const goal = box[axis] + (forward ? travel : 0);
    return (w) => Math.abs(w.platforms[platform]![axis] - goal) < 0.5;
  }

  /** Herkes sağa yüklenir. */
  pushUntil(goal: Goal): void {
    this.until('itme', goal, this.all.map(() => 2), 2500);
    this.rest(20);
  }

  /**
   * Alttan üste `order` sırasıyla kule kurar, alttaki kuleyi `edge` sütununun sol kenarına taşır
   * ve en üstteki hedefe atlar.
   */
  tower(order: readonly number[], baseColumn: number, edge: number, goal: Goal, aimRow: number) {
    const [base, ...riders] = order;
    this.go(base!, baseColumn);
    riders.forEach((rider, k) => {
      const under = order[k]!;
      this.move(`${rider}, ${under} omzuna`, {
        player: rider,
        aim: { x: this.center(under), y: this.world.players[under]!.y },
        goal: (w) =>
          w.players[rider]!.standingOn === under &&
          Math.abs(w.players[rider]!.vx) < 1 &&
          Math.abs(this.center(rider, w) - this.center(under, w)) < 16,
      });
    });
    const carry: number[] = [];
    carry[base!] = 2;
    this.until('kuleyi taşıma', (w) => w.players[base!]!.x >= edge * TILE - 40, carry);
    this.rest(25);
    this.move('tepeye atlama', {
      player: order.at(-1)!,
      aim: { x: mid(edge), y: aimRow * TILE },
      goal,
    });
  }

  takeKey(i: number): void {
    const key = this.world.key!;
    if (key.holder !== -1) return;
    this.move(`${i} anahtarı alır`, {
      player: i,
      aim: { x: key.x + 12, y: key.y + 40 },
      goal: (w) => w.key!.holder !== -1 && w.players[w.key!.holder]!.grounded,
    });
  }

  /** Önce anahtarı taşıyan, sonra `order` sırasıyla herkes kapıdan girer. */
  leave(exitColumn: number, order: readonly number[] = this.front): void {
    for (let trip = 0; trip < 20 && this.world.status === 'playing'; trip++) {
      const { exitOpen, key, players } = this.world;
      const holder = key!.holder;
      const next = exitOpen ? order.find((i) => !players[i]!.inside)! : holder;
      this.move(`${next} çıkışa`, {
        player: next,
        aim: { x: mid(exitColumn) },
        goal: (w) => w.players[next]!.inside || (!w.exitOpen && w.key!.holder !== holder),
      });
    }
    if (this.world.status !== 'complete') throw new Error(`Bitmedi: ${this.where()}`);
  }
}

const RIGHT_OF = (block: number, column: number): Goal => (w) => {
  const b = w.blocks[block]!;
  return b.x + b.w >= column * TILE - 0.5;
};

/** Blok dikenli çukura oturana dek itilir. */
function layQuilt(t: Team): void {
  t.pushUntil((w) => w.blocks[0]!.y >= 16 * TILE - 0.5);
}

/** Kule duvarı aşar, aşan içerideki kalıcı düğmeye basar. */
function overTheWall(t: Team, step: number, wall: number): void {
  const top = t.front.at(-1)!;
  const row = 15 - t.count;
  t.tower(t.front, step + 1, wall, t.standsOn(top, row), row);
  t.go(top, t.buttons('tepe')[0]!);
}

/** Bir kişi karşıya geçer, sonra o platformu diğerlerine yollar. */
function ferry(
  t: Team,
  platform: number,
  operators: readonly number[],
  rider: number,
  keyOnTheWay = false,
): void {
  const [hold] = t.buttons('sag');
  t.board(rider, platform, 90);
  t.occupy('sol', operators);
  if (keyOnTheWay) t.takeKey(rider);
  t.until('platform karşıda', t.arrived(platform, true));
  t.go(rider, hold! + 2);
  // Kıyıdakiler düğmeden inince platform döner.
  const shore = t.level.platforms[platform]!.box.x / TILE;
  operators.forEach((i, k) => t.go(i, shore - 1 - k));
  t.until('platform döndü', t.arrived(platform, false));
  operators.forEach((i, k) => t.board(i, platform, 100 - k * 36));
  t.go(rider, hold!);
  t.until('herkes karşıda', t.arrived(platform, true));
  operators.forEach((i, k) => t.go(i, hold! - 1 - k * 0.8));
}

/** Her bölümün takım planı; sıra `LEVELS` ile aynıdır. */
export const PLANS: readonly ((t: Team) => void)[] = [
  // 1. Omuz Ver
  (t) => {
    const top = t.front.at(-1)!;
    t.tower(t.front, 22, 25, (w) => w.key!.holder === top && w.players[top]!.grounded, 11);
    t.leave(10, [...t.all]);
  },
  // 2. Ağır Abi
  (t) => {
    t.pushUntil(RIGHT_OF(0, 20));
    t.front.forEach((i, k) => t.go(i, 25 - k, 16));
    t.takeKey(t.last);
    t.leave(36);
  },
  // 3. Basılı Tut
  (t) => {
    t.go(t.last, 19);
    t.occupy('tut', t.front.slice(1));
    t.go(t.last, 27);
    t.takeKey(t.last);
    t.leave(36);
  },
  // 4. Kapı Stoperi
  (t) => {
    t.pushUntil(RIGHT_OF(0, 21));
    t.front.forEach((i, k) => t.go(i, 32 - k, 16));
    t.takeKey(t.last);
    t.leave(43);
  },
  // 5. Börek Tartısı
  (t) => {
    t.front.forEach((i, k) => t.board(i, 0, 138 - k * 38));
    t.until('asansör yukarıda', t.arrived(0, true));
    t.walkTogether(t.front, 23);
    const top = t.front.at(-1)!;
    t.tower(t.front, 27, 30, (w) => w.key!.holder === top && w.players[top]!.grounded, 4);
    t.leave(40, [...t.all]);
  },
  // 6. Köprücüler
  (t) => {
    ferry(t, 0, t.front.slice(1), t.last);
    t.takeKey(t.last);
    t.leave(44);
  },
  // 7. Duvarın Ardı
  (t) => {
    overTheWall(t, 14, 20);
    const passer = t.front.at(-1)!;
    t.go(passer, 34);
    t.occupy('tut', t.front.slice(0, -1));
    t.go(passer, 40);
    t.takeKey(passer);
    t.leave(46, [...t.all]);
  },
  // 8. Dikenlere Yorgan
  (t) => {
    layQuilt(t);
    t.front.forEach((i, k) => t.go(i, 32 - k, 16));
    t.takeKey(t.last);
    t.leave(42);
  },
  // 9. Nefes Nefese
  (t) => {
    const upper = 11;
    const [lowFar, lowNear, highNear, highFar] =
      t.count === 2 ? [0, -1, -1, 1] : t.count === 3 ? [0, 1, -1, 2] : [0, 1, 2, 3];
    const climb = (i: number, column: number): void => {
      t.go(i, 21.5, 14);
      t.go(i, 18.5, 12);
      t.go(i, column, upper);
    };
    climb(highFar!, 2);
    if (highNear! >= 0) climb(highNear!, 5);
    t.go(lowFar!, 2, 16);
    if (lowNear! >= 0) t.go(lowNear!, 5, 16);
    const runners = [lowNear!, highNear!, lowFar!, highFar!].filter((i) => i >= 0);
    t.walkTogether(runners, 32, 1);
    t.takeKey(runners[0]!);
    t.leave(42, runners);
  },
  // 10. Uzaktan Kumanda
  (t) => {
    const rider = t.last;
    const operators = t.front.slice(1);
    t.board(rider, 0, 90);
    t.go(operators[0]!, 8);
    t.until('ilk platform ortada', t.arrived(0, true));
    t.board(rider, 1, 60);
    t.occupy('sol-iki', operators);
    t.until('ikinci platform karşıda', t.arrived(1, true));
    t.go(rider, 46);
    operators.forEach((i, k) => t.board(i, 0, 100 - k * 36));
    t.until('ikinci platform döndü', t.arrived(1, false));
    t.go(rider, 41);
    t.until('takım ortada', t.arrived(0, true));
    operators.forEach((i, k) => t.board(i, 1, 100 - k * 36));
    t.go(rider, 44);
    t.until('takım karşıda', t.arrived(1, true));
    operators.forEach((i, k) => t.go(i, 42 - k, 16));
    t.takeKey(rider);
    t.leave(52);
  },
  // 11. Karanlık Kat
  (t) => {
    t.pushUntil(RIGHT_OF(0, 17));
    t.front.forEach((i, k) => t.go(i, 24.5 - k * 0.8, 16));
    t.front.forEach((i, k) => t.board(i, 0, 138 - k * 38));
    t.until('asansör yukarıda', t.arrived(0, true));
    t.walkTogether(t.front, 42);
    t.go(t.last, 50, 9);
    t.occupy('sure', t.front.slice(1), 'sağ');
    t.go(t.last, 56, 9);
    t.front.slice(1).forEach((i, k) => t.go(i, 55 - k * 0.8, 9));
    t.until('platform yanaşır', t.arrived(1, false));
    t.board(t.last, 1, 60);
    t.takeKey(t.last);
    t.front.forEach((i, k) => {
      if (i !== t.last) t.until('platform yanaşır', t.arrived(1, false));
      t.go(i, 71 - k * 0.8, 9);
    });
    t.leave(72);
  },
  // 12. Omuz Omuza
  (t) => {
    layQuilt(t);
    t.front.forEach((i, k) => t.go(i, 27 - k, 16));
    overTheWall(t, 28, 34);
    const climber = t.front.at(-1)!;
    const rest = t.front.slice(0, -1);
    t.go(climber, 48);
    ferry(t, 0, rest, climber, true);
    [climber, ...rest].forEach((i, k) => t.board(i, 1, 138 - k * 38));
    t.until('asansör yukarıda', t.arrived(1, true));
    t.walkTogether([climber, ...rest], 78);
    t.leave(86, [climber, ...rest]);
  },
];

/** Planı oynatıp bölümü bitirir. */
export function play(levelIndex: number, count: number): Team {
  const team = new Team(levelFor(levelIndex, count), count);
  PLANS[levelIndex]!(team);
  return team;
}
