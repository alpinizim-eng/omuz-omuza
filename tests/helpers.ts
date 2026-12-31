import type { Level } from '../src/sim/level';
import { NO_INPUT, stepWorld, type PlayerInput, type WorldState } from '../src/sim/world';

export const LEFT: PlayerInput = { ...NO_INPUT, left: true };
export const RIGHT: PlayerInput = { ...NO_INPUT, right: true };
export const JUMP: PlayerInput = { ...NO_INPUT, jump: true };

/** Dünyayı `ticks` kez, hep aynı girdilerle ilerletir. */
export function run(
  level: Level,
  world: WorldState,
  ticks: number,
  inputs: readonly (PlayerInput | undefined)[] = [],
): void {
  for (let i = 0; i < ticks; i++) stepWorld(level, world, inputs);
}

/** Koşul sağlanana dek ilerletir; sağlanmazsa testi düşürür. */
export function runUntil(
  level: Level,
  world: WorldState,
  inputs: readonly (PlayerInput | undefined)[],
  done: () => boolean,
  limit = 600,
): void {
  for (let i = 0; i < limit; i++) {
    if (done()) return;
    stepWorld(level, world, inputs);
  }
  throw new Error(`Koşul ${limit} tick içinde sağlanmadı`);
}

/** Tekrarlanabilir sözde rastgele sayı üreteci (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
