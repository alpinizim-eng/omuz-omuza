import { COMPLETE_TICKS, RESULTS_MIN_TICKS } from './constants';
import type { Level } from './level';
import { LEVELS, levelFor } from './levels';
import { carryOver, createWorld, stepWorld, type PlayerInput, type WorldState } from './world';

/** Bölümler arası ilerleme dahil oyunun tamamı. Düz JSON verisidir. */
export interface GameState {
  levelIndex: number;
  world: WorldState;
}

/** `levelIndex` son bölümü aşarsa başa sarar. */
export function createGame(playerCount: number, levelIndex = 0): GameState {
  const index = levelIndex % LEVELS.length;
  return { levelIndex: index, world: createWorld(levelFor(index, playerCount), playerCount) };
}

export function currentLevel(game: GameState): Level {
  return levelFor(game.levelIndex, game.world.players.length);
}

/**
 * Oyunu yerinde bir tick ilerletir. Bölüm bitince sonuçlar bir süre durur; süre dolunca ya da
 * biri zıplayınca sonraki bölüme geçilir.
 */
export function stepGame(game: GameState, inputs: readonly (PlayerInput | undefined)[]): void {
  const { world } = game;
  const pressed = world.players.some((p, i) => inputs[i]?.jump && !p.jumpHeld);
  stepWorld(currentLevel(game), world, inputs);
  if (world.status !== 'complete') return;
  const skipped = pressed && world.statusTicks >= RESULTS_MIN_TICKS;
  if (skipped || world.statusTicks >= COMPLETE_TICKS) goToLevel(game, game.levelIndex + 1);
}

/**
 * Oyuncu sayısını koruyarak bölümü değiştirir; aynı bölüm verilirse baştan başlatır. Tick sayacı
 * geri gitmez, böylece online'da hangi durumun yeni olduğu hep bellidir.
 */
export function goToLevel(game: GameState, levelIndex: number): void {
  const { world } = game;
  const next = createGame(world.players.length, levelIndex);
  next.world.tick = world.tick;
  if (next.levelIndex === game.levelIndex && world.status !== 'complete') {
    next.world.attempt = world.attempt + 1;
    carryOver(world.players, next.world);
  } else {
    next.world.players.forEach((p, i) => (p.jumpHeld = world.players[i]!.jumpHeld));
  }
  Object.assign(game, next);
}
