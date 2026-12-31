import { TILE } from '../../src/sim/constants';
import { assembleStage, type PieceData } from '../../src/sim/modes/endless';
import type { Task } from './planner';
import { Team, mid } from './plans';

/** Başlangıç parçasının genişliği (karo). */
const START_WIDTH = 12;

/** Parça çözerken gereken bağlam. */
interface Place {
  t: Team;
  /** Parçanın ilk sütunu ve genişliği. */
  at: number;
  width: number;
  /** Parçanın kanalının birleşik bölümdeki adı (0. sırada başlangıç vardır). */
  channel(name: string): string;
}

/** Belirli bir sütunda, zeminde (kimsenin omzunda değil) durma görevi. */
function stand(t: Team, player: number, column: number, tolerance = 12): Task {
  const x = mid(column);
  return {
    player,
    aim: { x },
    goal: (w) => {
      const p = w.players[player]!;
      return (
        p.grounded &&
        p.standingOn === -1 &&
        Math.abs(p.vx) < 1 &&
        Math.abs(t.center(player, w) - x) < tolerance
      );
    },
  };
}

/** Verilen sütundan sonraki ilk platformun sırası. */
function platformAfter(t: Team, column: number): number {
  return t.level.platforms.findIndex((p) => p.box.x >= column * TILE);
}

/** O an en öndekinden en geridekine. Roller buna göre dağıtılır; kimse kimsenin üstünden geçmez. */
function inOrder(t: Team): number[] {
  return [...t.all].sort((a, b) => t.center(b) - t.center(a));
}

/** Herkes aynı anda parçanın çıkışındaki düzlüğe koşar. */
function runOut({ t, at, width }: Place): void {
  gather(t, at + width + 1.4);
}

/** Herkes, en öndeki `column` sütununda olacak şekilde yan yana dizilir. */
function gather(t: Team, column: number): void {
  t.together(
    `toplanma → ${column}`,
    inOrder(t).map((player, k) => stand(t, player, column - k * 0.9)),
  );
}

/**
 * Bekçiler düğmelere, geçecek olan `ready` sütununa gider; yol açılınca o geçip `latch`teki
 * kalıcı düğmeye basar. Kalanlar `waiting` sütununda bekler.
 */
function holdAndPass(place: Place, waiting: number, ready: number, latch: number): void {
  const { t, at, channel } = place;
  const seats = t.buttons(channel('tut'));
  const [passer, ...rest] = inOrder(t);
  const holders = rest.slice(0, seats.length);
  const others = rest.slice(seats.length);
  t.together('bekçiler ve geçen', [
    stand(t, passer!, at + ready),
    ...holders.map((player, k) => stand(t, player, seats[k]!)),
    ...others.map((player, k) => stand(t, player, at + waiting - k)),
  ]);
  t.together('geçen', [stand(t, passer!, at + latch)]);
}

const PIECE_PLANS: Readonly<Record<string, (place: Place) => void>> = {
  omuz: (place) => {
    const { t, at } = place;
    gather(t, at + 7);
    const [base, top] = inOrder(t) as [number, number];
    t.tower([base, top], at + 7, at + 9, t.standsOn(top, 13), 13);
    t.go(top, at + 14);
    runOut(place);
  },
  kapi: (place) => {
    holdAndPass(place, 2, 12.4, 18);
    runOut(place);
  },
  kopru: (place) => {
    holdAndPass(place, 2.6, 7.3, 21);
    runOut(place);
  },
  yorgan: (place) => {
    const { t, at } = place;
    const block = t.world.blocks.findIndex((b) => b.x > at * TILE);
    t.until('itme', (w) => w.blocks[block]!.y >= 16 * TILE - 0.5, t.all.map(() => 2), 900);
    runOut(place);
  },
  asansor: (place) => {
    const { t, at } = place;
    const lift = platformAfter(t, at);
    const { box } = t.level.platforms[lift]!;
    t.together(
      'biniş',
      inOrder(t).map((player, k) => {
        const task = stand(t, player, box.x / TILE + 2.95 - k * 0.95);
        return {
          ...task,
          aim: { ...task.aim, y: box.y },
          goal: (w) => {
            const p = w.players[player]!;
            const onLift = p.standingOn === t.count + w.blocks.length + lift;
            return onLift && Math.abs(p.vx) < 1 && Math.abs(t.center(player, w) - task.aim.x) < 12;
          },
        };
      }),
    );
    t.until('asansör yukarıda', t.arrived(lift, true));
    runOut(place);
  },
};

/** Parçaları sırayla çözüp varışa ulaşır; rende yetişirse ya da biri ölürse hata atar. */
export function solveStage(pieces: readonly PieceData[], count: number, speed: number): Team {
  const t = new Team(assembleStage(pieces, count, speed), count);
  let at = START_WIDTH;
  pieces.forEach((piece, index) => {
    const width = piece.map[0]!.length;
    const place: Place = { t, at, width, channel: (name) => `${index + 1}:${name}` };
    try {
      (PIECE_PLANS[piece.id] ?? runOut)(place);
    } catch (error) {
      const lead = Math.round((Math.min(...t.world.players.map((p) => p.x)) - t.world.chaser) / 40);
      throw new Error(`${index + 1}. ${piece.id} (rende ${lead} karo geride): ${(error as Error).message}`);
    }
    at += width;
  });
  if (t.world.status === 'playing') gather(t, at + 7);
  if (t.world.status === 'playing') t.rest(2);
  if (t.world.status !== 'complete') throw new Error(`Bitmedi: ${t.where()}`);
  return t;
}
