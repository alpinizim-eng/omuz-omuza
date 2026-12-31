import {
  COMPLETE_TICKS,
  RESULTS_MIN_TICKS,
  ROUND_RESULT_TICKS,
  WINS_FOR_MATCH,
} from '../constants';
import type { GameState } from '../game';
import { parseLevel, type EntityDef, type Level, type VersusKind } from '../level';
import damla from '../levels/arenas/damla.json';
import kapmaca from '../levels/arenas/kapmaca.json';
import zemin from '../levels/arenas/zemin.json';
import { mixSeed, nextRandom } from '../random';
import { createWorld, stepWorld, type PlayerInput } from '../world';

/** Savaş Modu'nda bir maçın, turlar arasında taşınan durumu. */
export interface MatchState {
  seed: number;
  /** Oyuncuların kazandığı turlar. */
  wins: number[];
}

interface ArenaData {
  id: VersusKind;
  name: string;
  hint: string;
  map: readonly string[];
  legend: Readonly<Record<string, EntityDef>>;
}

export const ARENAS: readonly Level[] = ([kapmaca, zemin, damla] as unknown as ArenaData[]).map(
  ({ id, name, hint, map, legend }) => parseLevel(name, map, legend, { hint, versus: id }),
);

/** Turun mini oyunu. Her üç turda üçü de birer kez, karışık sırayla oynanır. */
export function arenaFor(seed: number, round: number): Level {
  const remaining = [...ARENAS];
  let rng = mixSeed(seed, Math.floor(round / ARENAS.length) + 1);
  let arena = remaining[0]!;
  for (let i = 0; i <= round % ARENAS.length; i++) {
    const { value, state } = nextRandom(rng);
    rng = state;
    [arena] = remaining.splice(Math.floor(value * remaining.length), 1) as [Level];
  }
  return arena;
}

function roundWorld(seed: number, round: number, playerCount: number) {
  return createWorld(arenaFor(seed, round), playerCount, mixSeed(seed, 1000 + round));
}

export function createBattle(playerCount: number, seed: number): GameState {
  return {
    mode: 'battle',
    levelIndex: 0,
    run: null,
    match: { seed, wins: Array.from({ length: playerCount }, () => 0) },
    world: roundWorld(seed, 0, playerCount),
  };
}

/** Maçı kazanan oyuncu; henüz kimse kazanmadıysa -1. */
export function matchWinner({ wins }: MatchState): number {
  return wins.findIndex((count) => count >= WINS_FOR_MATCH);
}

export function stepBattle(
  game: GameState,
  match: MatchState,
  inputs: readonly (PlayerInput | undefined)[],
): void {
  const { world } = game;
  const pressed = world.players.some((p, i) => inputs[i]?.jump && !p.jumpHeld);
  const wasPlaying = world.status === 'playing';
  stepWorld(arenaFor(match.seed, game.levelIndex), world, inputs);
  if (world.status !== 'complete') return;

  const winner = world.versus!.winner;
  if (wasPlaying && winner !== -1) match.wins[winner]!++;
  const over = matchWinner(match) !== -1;
  const limit = over ? COMPLETE_TICKS : ROUND_RESULT_TICKS;
  if (world.statusTicks < limit && !(pressed && world.statusTicks >= RESULTS_MIN_TICKS)) return;
  if (over) restartBattle(game, match);
  else startRound(game, match, game.levelIndex + 1);
}

function startRound(game: GameState, match: MatchState, round: number): void {
  const { world } = game;
  const next = roundWorld(match.seed, round, world.players.length);
  next.tick = world.tick;
  next.players.forEach((p, i) => (p.jumpHeld = world.players[i]!.jumpHeld));
  Object.assign(game, { levelIndex: round, world: next });
}

/** Aynı kadroyla rövanş: galibiyetler sıfırlanır, mini oyunlar yeniden karılır. */
export function restartBattle(game: GameState, match: MatchState): void {
  match.seed = mixSeed(match.seed, game.world.tick);
  match.wins = match.wins.map(() => 0);
  startRound(game, match, 0);
}
