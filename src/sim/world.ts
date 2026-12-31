import {
  AIR_ACCEL,
  AIR_FRICTION,
  COYOTE_TICKS,
  DT,
  GRAVITY,
  GROUND_ACCEL,
  GROUND_FRICTION,
  JUMP_BUFFER_TICKS,
  JUMP_SPEED,
  MAX_FALL_SPEED,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_H,
  PLAYER_W,
  RUN_SPEED,
} from './constants';
import type { Level } from './level';
import { EPS, approach, overlapsX, sweep, type Aabb } from './physics';

/** Bir oyuncunun bir tick'teki tuş durumu: "şu an basılı mı". */
export interface PlayerInput {
  left: boolean;
  right: boolean;
  jump: boolean;
}

export const NO_INPUT: Readonly<PlayerInput> = { left: false, right: false, jump: false };

export interface PlayerState extends Aabb {
  vx: number;
  vy: number;
  facing: -1 | 1;
  grounded: boolean;
  /** Üstünde durulan oyuncunun sırası; zeminde ya da havadaysa -1. */
  standingOn: number;
  coyote: number;
  jumpBuffer: number;
  /** Önceki tick'te zıplama basılı mıydı; basma anını bulmak için. */
  jumpHeld: boolean;
}

/** Tick'ten tick'e değişen her şey. Düz JSON verisi olarak kalmalı. */
export interface WorldState {
  tick: number;
  players: PlayerState[];
}

export function createWorld(level: Level, playerCount: number): WorldState {
  if (!Number.isInteger(playerCount) || playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    throw new Error(`Oyuncu sayısı ${MIN_PLAYERS}-${MAX_PLAYERS} olmalı: ${playerCount}`);
  }
  return {
    tick: 0,
    players: level.spawns.slice(0, playerCount).map(({ x, y }) => ({
      x,
      y,
      w: PLAYER_W,
      h: PLAYER_H,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: false,
      standingOn: -1,
      coyote: 0,
      jumpBuffer: 0,
      jumpHeld: false,
    })),
  };
}

export function cloneWorld(state: WorldState): WorldState {
  return { tick: state.tick, players: state.players.map((p) => ({ ...p })) };
}

/**
 * Dünyayı yerinde bir tick ilerletir. Deterministiktir: sonuç yalnızca parametrelere bağlıdır.
 *
 * Oyuncular birbirine katıdır. Birinin üstünde duran onunla birlikte taşınır; alttaki
 * zıplarsa üstündekini de kaldırır.
 */
export function stepWorld(
  level: Level,
  state: WorldState,
  inputs: readonly (PlayerInput | undefined)[],
): void {
  const { players } = state;
  players.forEach((p, i) => applyInput(p, inputs[i] ?? NO_INPUT));

  // Öndeki önce hareket eder; yoksa arkadaki, birazdan boşalacak yere çarpıp takılır.
  const indices = players.map((_, i) => i);
  const at = (i: number): PlayerState => players[i]!;
  const rightward = indices.filter((i) => at(i).vx > 0).sort((a, b) => at(b).x - at(a).x);
  const leftward = indices.filter((i) => at(i).vx < 0).sort((a, b) => at(a).x - at(b).x);
  for (const i of [...rightward, ...leftward]) stepHorizontal(level, players, i);

  // Yükselenler üstten alta, sonra düşenler alttan üste: herkes son hâlini almış zemine iner.
  const rising = indices.filter((i) => at(i).vy < 0).sort((a, b) => at(a).y - at(b).y);
  const falling = indices.filter((i) => at(i).vy >= 0).sort((a, b) => at(b).y - at(a).y);
  for (const i of rising) stepUp(level, players, i);
  for (const i of falling) stepDown(level, players, i);

  state.tick++;
}

function applyInput(p: PlayerState, input: PlayerInput): void {
  const dir = Number(input.right) - Number(input.left);
  if (dir !== 0) {
    p.facing = dir > 0 ? 1 : -1;
    p.vx = approach(p.vx, dir * RUN_SPEED, (p.grounded ? GROUND_ACCEL : AIR_ACCEL) * DT);
  } else {
    p.vx = approach(p.vx, 0, (p.grounded ? GROUND_FRICTION : AIR_FRICTION) * DT);
  }

  if (input.jump && !p.jumpHeld) p.jumpBuffer = JUMP_BUFFER_TICKS;
  else if (p.jumpBuffer > 0) p.jumpBuffer--;
  p.jumpHeld = input.jump;

  if (p.grounded) p.coyote = COYOTE_TICKS;
  else if (p.coyote > 0) p.coyote--;

  if (p.jumpBuffer > 0 && p.coyote > 0) {
    p.vy = -JUMP_SPEED;
    p.jumpBuffer = 0;
    p.coyote = 0;
    p.grounded = false;
    p.standingOn = -1;
  } else {
    p.vy = Math.min(p.vy + GRAVITY * DT, MAX_FALL_SPEED);
  }
}

/** Zemin karoları önce, diğer oyuncular sonra; `players` ilgili sıraları verir. */
function obstaclesFor(level: Level, players: readonly PlayerState[], self: number) {
  const others = players.map((_, i) => i).filter((i) => i !== self);
  return {
    boxes: [...level.solids, ...others.map((i) => players[i]!)],
    playerAt: (hit: number): number => others[hit - level.solids.length] ?? -1,
  };
}

function stepHorizontal(level: Level, players: PlayerState[], index: number): void {
  const p = players[index]!;
  const { hit, other } = moveHorizontal(level, players, index, p.vx * DT);
  if (!hit) return;
  // Aynı yöne giden birinin arkasında onun hızına uyulur, kalan her engelde durulur.
  const otherVx = players[other]?.vx ?? 0;
  p.vx = otherVx * p.vx > 0 ? otherVx : 0;
}

/** Oyuncuyu ve üstündekileri yatayda taşır. */
function moveHorizontal(
  level: Level,
  players: PlayerState[],
  index: number,
  delta: number,
): { hit: boolean; other: number } {
  const p = players[index]!;
  const { boxes, playerAt } = obstaclesFor(level, players, index);
  const { moved, hit } = sweep(p, 'x', delta, boxes);
  p.x += moved;

  if (moved !== 0) {
    const direction = Math.sign(moved);
    players
      .map((_, i) => i)
      .filter((i) => players[i]!.standingOn === index)
      .sort((a, b) => direction * (players[b]!.x - players[a]!.x))
      .forEach((rider) => moveHorizontal(level, players, rider, moved));
  }
  return { hit: hit !== -1, other: playerAt(hit) };
}

function stepUp(level: Level, players: PlayerState[], index: number): void {
  const p = players[index]!;
  const wanted = -p.vy * DT;
  const distance = headroom(level, players, index, wanted);
  lift(players, index, distance);
  if (distance < wanted - EPS) p.vy = 0;
  p.grounded = false;
  p.standingOn = -1;
}

/** `distance` kadar yükselirken `index`in çarpacağı oyuncular ve aradaki boşluklar. */
function playersAbove(players: readonly PlayerState[], index: number, distance: number) {
  const p = players[index]!;
  return players.flatMap((o, i) => {
    const gap = p.y - (o.y + o.h);
    return i !== index && gap >= -EPS && gap < distance && overlapsX(p, o)
      ? [{ i, gap: Math.max(gap, 0) }]
      : [];
  });
}

/** Üsttekileri de iterek en fazla ne kadar yükselinebilir. */
function headroom(
  level: Level,
  players: readonly PlayerState[],
  index: number,
  wanted: number,
): number {
  let distance = -sweep(players[index]!, 'y', -wanted, level.solids).moved;
  for (const { i, gap } of playersAbove(players, index, distance)) {
    if (gap >= distance) continue; // Önceki komşu mesafeyi kısalttı.
    distance = Math.min(distance, gap + headroom(level, players, i, distance - gap));
  }
  return distance;
}

function lift(players: PlayerState[], index: number, distance: number): void {
  for (const { i, gap } of playersAbove(players, index, distance)) {
    lift(players, i, distance - gap);
  }
  players[index]!.y -= distance;
}

function stepDown(level: Level, players: PlayerState[], index: number): void {
  const p = players[index]!;
  const { boxes, playerAt } = obstaclesFor(level, players, index);
  const { moved, hit } = sweep(p, 'y', p.vy * DT, boxes);
  p.y += moved;
  p.grounded = hit !== -1;
  p.standingOn = playerAt(hit);
  // Düşen birinin üstündeysek onunla aynı hızda düşeriz ki temas kopmasın.
  if (p.grounded) p.vy = Math.max(0, players[p.standingOn]?.vy ?? 0);
}
