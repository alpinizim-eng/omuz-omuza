import type { Level } from '../src/sim/level';
import { cloneWorld, createWorld, stepWorld, type WorldState } from '../src/sim/world';
import { toInput } from './recorder/planner';

const ACTIONS = [0, 1, 2, 4, 5, 6];
const HOLD = 6;
/** Bu kadar yakın konumlar bir sayılır (px); denetim odası bunun yeterince ince olduğunu sınar. */
const CELL = 16;

/** Aynı sayılacak kadar benzer durumlar aynı metni verir. */
function fingerprint(world: WorldState, me: number): string {
  const p = world.players[me]!;
  return [
    Math.round(p.x / CELL),
    Math.round(p.y / CELL),
    Math.round(p.vx / 130),
    Math.round(p.vy / 220),
    Number(p.grounded) + 2 * Number(p.jumpHeld),
    world.key?.holder,
    ...world.buttons.map((b) => (b.pressed ? 1 + Math.ceil(b.left / 150) : 0)),
    // Uzaktaki platformun nerede olduğu henüz önemsizdir; yaklaşınca ayırt edilir.
    ...world.platforms.map((f) =>
      Math.abs(f.x - p.x) > 320 ? '' : `${Math.round((f.x + f.y) / 40)}${f.forward ? '>' : '<'}`,
    ),
    ...world.gates.map((g) => Math.round(g.h / 40)),
    ...world.blocks.map((b) => Math.round(b.x / 20)),
  ].join();
}

export interface Exploration {
  /** Denenen farklı durum sayısı. */
  states: number;
  /** Sınıra takılmadan her şey denendi mi. */
  exhausted: boolean;
  /** Kapı hiç açılabildi mi. */
  opened: boolean;
}

/**
 * Yalnızca bir oyuncu hareket ederken (diğerleri başlangıçta dururken) ulaşılabilen bütün
 * durumları tarar.
 */
export function exploreAlone(level: Level, count: number, me: number, limit = 60_000): Exploration {
  const start = createWorld(level, count);
  stepWorld(level, start, []);
  const queue = [start];
  const seen = new Set([fingerprint(start, me)]);
  for (let at = 0; at < queue.length; at++) {
    if (at >= limit) return { states: at, exhausted: false, opened: false };
    for (const bits of ACTIONS) {
      const world = cloneWorld(queue[at]!);
      const inputs = world.players.map((_, i) => toInput(i === me ? bits : 0));
      for (let t = 0; t < HOLD && world.status === 'playing'; t++) {
        stepWorld(level, world, inputs);
        if (world.exitOpen) return { states: at, exhausted: false, opened: true };
      }
      if (world.status !== 'playing') continue;
      const key = fingerprint(world, me);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push(world);
    }
    queue[at] = null!; // Bellekte tutmaya gerek kalmadı.
  }
  return { states: queue.length, exhausted: true, opened: false };
}
