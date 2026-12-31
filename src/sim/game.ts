import { COMPLETE_TICKS, RESULTS_MIN_TICKS } from './constants';
import type { Level } from './level';
import { LEVELS, levelFor } from './levels';
import {
  arenaFor,
  createBattle,
  restartBattle,
  stepBattle,
  type MatchState,
} from './modes/battle';
import {
  createEndless,
  restartEndless,
  stageLevel,
  stepEndless,
  type RunState,
} from './modes/endless';
import {
  carryOver,
  cloneWorld,
  createWorld,
  stepWorld,
  type PlayerInput,
  type WorldState,
} from './world';

export const MODES = ['story', 'endless', 'battle'] as const;
/** Bölümler, Sonsuz Mod ya da Savaş Modu. */
export type Mode = (typeof MODES)[number];

/** Bölümler arası ilerleme dahil oyunun tamamı. Düz JSON verisidir. */
export interface GameState {
  mode: Mode;
  /** Bölüm, etap ya da tur sırası. */
  levelIndex: number;
  /** Yalnızca Sonsuz Mod'da. */
  run: RunState | null;
  /** Yalnızca Savaş Modu'nda. */
  match: MatchState | null;
  world: WorldState;
}

/** Bölümlü oyun. `levelIndex` son bölümü aşarsa başa sarar. */
export function createGame(playerCount: number, levelIndex = 0): GameState {
  const index = levelIndex % LEVELS.length;
  return {
    mode: 'story',
    levelIndex: index,
    run: null,
    match: null,
    world: createWorld(levelFor(index, playerCount), playerCount),
  };
}

/** Verilen modda yeni oyun. `seed` parkurun ve mini oyunların rastgeleliğini belirler. */
export function createModeGame(
  mode: Mode,
  playerCount: number,
  levelIndex: number,
  seed: number,
): GameState {
  switch (mode) {
    case 'story':
      return createGame(playerCount, levelIndex);
    case 'endless':
      return createEndless(playerCount, seed);
    case 'battle':
      return createBattle(playerCount, seed);
  }
}

export function currentLevel(game: GameState): Level {
  return levelOf(game, game.world.players.length);
}

/** Dünya henüz kurulmamışken de çalışır; ağdan gelen durum böyle açılır. */
export function levelOf(
  { levelIndex, run, match }: Omit<GameState, 'world'>,
  playerCount: number,
): Level {
  if (run) return stageLevel(run.seed, levelIndex, playerCount);
  if (match) return arenaFor(match.seed, levelIndex);
  return levelFor(levelIndex, playerCount);
}

export function cloneGame(game: GameState): GameState {
  return {
    ...game,
    run: game.run && { ...game.run },
    match: game.match && { ...game.match, wins: [...game.match.wins] },
    world: cloneWorld(game.world),
  };
}

/**
 * Oyunu yerinde bir tick ilerletir. Bölüm bitince sonuçlar bir süre durur; süre dolunca ya da
 * biri zıplayınca sonraki bölüme geçilir.
 */
export function stepGame(game: GameState, inputs: readonly (PlayerInput | undefined)[]): void {
  if (game.run) return stepEndless(game, game.run, inputs);
  if (game.match) return stepBattle(game, game.match, inputs);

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
  const retrying =
    game.mode === 'story' && next.levelIndex === game.levelIndex && world.status !== 'complete';
  if (retrying) {
    next.world.attempt = world.attempt + 1;
    carryOver(world.players, next.world);
  }
  switchGame(game, next);
}

/** Süren oyunun yerine aynı kadroyla başka bir oyun koyar; tick sayacı sürer. */
export function switchGame(game: GameState, next: GameState): void {
  const { world } = game;
  next.world.tick = world.tick;
  next.world.players.forEach((p, i) => (p.jumpHeld = world.players[i]!.jumpHeld));
  Object.assign(game, next);
}

/** Bölümü, koşuyu ya da maçı baştan başlatır. */
export function restartGame(game: GameState): void {
  if (game.run) restartEndless(game, game.run);
  else if (game.match) restartBattle(game, game.match);
  else goToLevel(game, game.levelIndex);
}
