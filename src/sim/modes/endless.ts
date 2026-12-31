import {
  CHASE_SPEED_MAX,
  CHASE_SPEED_START,
  CHASE_SPEED_STEP,
  ENDLESS_LIVES,
  RESTART_TICKS,
  RESULTS_MIN_TICKS,
  COMPLETE_TICKS,
  STAGE_CLEAR_TICKS,
  STAGES_PER_LIFE,
  TILE,
} from '../constants';
import type { GameState } from '../game';
import { joinLevels, parseLevel, type EntityDef, type Level } from '../level';
import asansor from '../levels/pieces/asansor.json';
import baslangic from '../levels/pieces/baslangic.json';
import basamak from '../levels/pieces/basamak.json';
import dikenler from '../levels/pieces/dikenler.json';
import hendek from '../levels/pieces/hendek.json';
import kapi from '../levels/pieces/kapi.json';
import kopru from '../levels/pieces/kopru.json';
import omuz from '../levels/pieces/omuz.json';
import sureli from '../levels/pieces/sureli.json';
import taslar from '../levels/pieces/taslar.json';
import tunel from '../levels/pieces/tunel.json';
import varis from '../levels/pieces/varis.json';
import yorgan from '../levels/pieces/yorgan.json';
import { mixSeed, nextRandom } from '../random';
import { carryOver, createWorld, stepWorld, type PlayerInput } from '../world';

/** Sonsuz Mod'da bir koşunun, etaplar arasında taşınan durumu. */
export interface RunState {
  seed: number;
  lives: number;
  /** Bitirilen etapların ve bütün koşunun mesafesi (metre; 1 karo = 1 m). */
  cleared: number;
  distance: number;
  over: boolean;
}

/** Parkurun yapı taşı. Düz zeminde başlar ve biter; bu yüzden her sırayla birleşebilir. */
export interface PieceData {
  id: string;
  /** Birlikte çözülmesi gerekiyor mu. */
  coop: boolean;
  /** Haritanın alt satırları; eksik kalan üst satırlar ilk satırın aynısıdır. */
  map: readonly string[];
  legend: Readonly<Record<string, EntityDef>>;
}

const START = baslangic as unknown as PieceData;
const END = varis as unknown as PieceData;

export const PIECES = [
  hendek,
  dikenler,
  taslar,
  basamak,
  tunel,
  sureli,
  omuz,
  kapi,
  yorgan,
  kopru,
  asansor,
] as unknown as readonly PieceData[];

const ROWS = 18;
/** Etaptaki parçalar; koşu ve iş birliği parçaları dönüşümlü gelir. */
const PATTERN: readonly boolean[] = [false, true, false, true];
/** Varış alanı, son parçanın bu kadar karo içinden başlar. */
const FINISH_INSET = 3;

export function chaseSpeed(stage: number): number {
  return Math.min(CHASE_SPEED_START + CHASE_SPEED_STEP * stage, CHASE_SPEED_MAX);
}

function buildPiece({ id, map, legend }: PieceData, playerCount: number, isPiece = true): Level {
  const padding = Array.from({ length: ROWS - map.length }, () => map[0]!);
  return parseLevel(id, [...padding, ...map], legend, { playerCount, isPiece });
}

/** Verilen parçalardan, başlangıç ve varışıyla birlikte oynanabilir bir etap kurar. */
export function assembleStage(
  pieces: readonly PieceData[],
  playerCount: number,
  speed: number,
  name = 'Etap',
): Level {
  const parts = [
    buildPiece(START, playerCount, false),
    ...pieces.map((piece) => buildPiece(piece, playerCount)),
    buildPiece(END, playerCount),
  ];
  const level = joinLevels(name, 'Dev Rende geliyor! Kimseyi geride bırakmayın.', parts);
  const finishX = level.width - (END.map[0]!.length - FINISH_INSET) * TILE;
  return {
    ...level,
    finish: { x: finishX, y: 0, w: level.width - finishX, h: level.height },
    chaseSpeed: speed,
  };
}

/** Tohum ve etap sırasından parçaları seçer. Aynı girdi hep aynı parkuru verir. */
export function choosePieces(seed: number, stage: number): PieceData[] {
  let rng = mixSeed(seed, stage + 1);
  const chosen: PieceData[] = [];
  for (const coop of PATTERN) {
    const options = PIECES.filter((p) => p.coop === coop && !chosen.includes(p));
    const { value, state } = nextRandom(rng);
    rng = state;
    chosen.push(options[Math.floor(value * options.length)]!);
  }
  return chosen;
}

const CACHE_LIMIT = 40;
const cache = new Map<string, Level>();

export function stageLevel(seed: number, stage: number, playerCount: number): Level {
  const key = `${seed}/${stage}/${playerCount}`;
  let level = cache.get(key);
  if (!level) {
    if (cache.size >= CACHE_LIMIT) cache.clear();
    const pieces = choosePieces(seed, stage);
    level = assembleStage(pieces, playerCount, chaseSpeed(stage), `Etap ${stage + 1}`);
    cache.set(key, level);
  }
  return level;
}

export function createEndless(playerCount: number, seed: number): GameState {
  return {
    mode: 'endless',
    levelIndex: 0,
    run: { seed, lives: ENDLESS_LIVES, cleared: 0, distance: 0, over: false },
    match: null,
    world: createWorld(stageLevel(seed, 0, playerCount), playerCount),
  };
}

/** Takımın etapta aldığı yol: en geride kalanın başlangıçtan uzaklığı (metre). */
function stageProgress(game: GameState, level: Level): number {
  const last = Math.min(...game.world.players.map((p) => p.x));
  const goal = level.finish!.x - level.spawns[0]!.x;
  return Math.floor(Math.max(0, Math.min(last - level.spawns[0]!.x, goal)) / TILE);
}

export function stepEndless(
  game: GameState,
  run: RunState,
  inputs: readonly (PlayerInput | undefined)[],
): void {
  const { world } = game;
  const level = stageLevel(run.seed, game.levelIndex, world.players.length);
  const pressed = world.players.some((p, i) => inputs[i]?.jump && !p.jumpHeld);

  if (world.status === 'dead' && run.lives === 0 && world.statusTicks + 1 >= RESTART_TICKS) {
    // Son can da gitti: yeniden denemek yerine koşunun sonucu gösterilir.
    world.tick++;
    world.status = 'complete';
    world.statusTicks = 0;
    run.over = true;
    return;
  }

  const wasPlaying = world.status === 'playing';
  stepWorld(level, world, inputs);
  if (wasPlaying) run.distance = Math.max(run.distance, run.cleared + stageProgress(game, level));
  if (wasPlaying && world.status === 'dead') run.lives--;
  if (world.status !== 'complete') return;

  if (!run.over) {
    if (world.statusTicks >= STAGE_CLEAR_TICKS) nextStage(game, run);
  } else if (
    world.statusTicks >= COMPLETE_TICKS ||
    (pressed && world.statusTicks >= RESULTS_MIN_TICKS)
  ) {
    restartEndless(game, run);
  }
}

function nextStage(game: GameState, run: RunState): void {
  const { world } = game;
  const stage = game.levelIndex + 1;
  run.cleared = run.distance;
  if (stage % STAGES_PER_LIFE === 0) run.lives = Math.min(run.lives + 1, ENDLESS_LIVES);
  const count = world.players.length;
  const next = createWorld(stageLevel(run.seed, stage, count), count);
  next.tick = world.tick;
  carryOver(world.players, next);
  Object.assign(game, { levelIndex: stage, world: next });
}

/** Aynı kadroyla, başka bir parkurda yeni koşu. */
export function restartEndless(game: GameState, run: RunState): void {
  const { world } = game;
  const next = createEndless(world.players.length, mixSeed(run.seed, world.tick));
  next.world.tick = world.tick;
  next.world.players.forEach((p, i) => (p.jumpHeld = world.players[i]!.jumpHeld));
  Object.assign(game, next);
}
