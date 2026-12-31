import { COMPLETE_TICKS } from './constants';
import type { Level } from './level';
import { LEVELS, levelFor } from './levels';
import { createWorld, stepWorld, type PlayerInput, type WorldState } from './world';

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

/** Oyunu yerinde bir tick ilerletir; biten bölümün ardından sonrakine geçer. */
export function stepGame(game: GameState, inputs: readonly (PlayerInput | undefined)[]): void {
  const { world } = game;
  stepWorld(currentLevel(game), world, inputs);
  if (world.status !== 'complete' || world.statusTicks < COMPLETE_TICKS) return;

  goToLevel(game, game.levelIndex + 1);
}

/**
 * Oyuncu sayısını koruyarak bölümü değiştirir; aynı bölüm verilirse baştan başlatır. Tick sayacı
 * geri gitmez, böylece online'da hangi durumun yeni olduğu hep bellidir.
 */
export function goToLevel(game: GameState, levelIndex: number): void {
  const { world } = game;
  const next = createGame(world.players.length, levelIndex);
  next.world.tick = world.tick;
  if (next.levelIndex === game.levelIndex) next.world.attempt = world.attempt + 1;
  next.world.players.forEach((p, i) => (p.jumpHeld = world.players[i]!.jumpHeld));
  Object.assign(game, next);
}
