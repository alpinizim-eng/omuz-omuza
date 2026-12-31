import { COMPLETE_TICKS } from './constants';
import type { Level } from './level';
import { LEVELS } from './levels';
import { createWorld, stepWorld, type PlayerInput, type WorldState } from './world';

/** Bölümler arası ilerleme dahil oyunun tamamı. Düz JSON verisidir. */
export interface GameState {
  levelIndex: number;
  world: WorldState;
}

/** `levelIndex` son bölümü aşarsa başa sarar. */
export function createGame(playerCount: number, levelIndex = 0): GameState {
  const index = levelIndex % LEVELS.length;
  return { levelIndex: index, world: createWorld(LEVELS[index]!, playerCount) };
}

export function currentLevel(game: GameState): Level {
  return LEVELS[game.levelIndex]!;
}

/** Oyunu yerinde bir tick ilerletir; biten bölümün ardından sonrakine geçer. */
export function stepGame(game: GameState, inputs: readonly (PlayerInput | undefined)[]): void {
  const { world } = game;
  stepWorld(currentLevel(game), world, inputs);
  if (world.status !== 'complete' || world.statusTicks < COMPLETE_TICKS) return;

  const next = createGame(world.players.length, game.levelIndex + 1);
  next.world.tick = world.tick;
  next.world.players.forEach((p, i) => (p.jumpHeld = world.players[i]!.jumpHeld));
  Object.assign(game, next);
}
