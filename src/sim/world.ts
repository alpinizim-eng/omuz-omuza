import {
  AIR_ACCEL,
  AIR_FRICTION,
  COUNTDOWN_TICKS,
  COYOTE_TICKS,
  DT,
  GRAVITY,
  GROUND_ACCEL,
  GROUND_FRICTION,
  JUMP_BUFFER_TICKS,
  JUMP_SPEED,
  MAX_FALL_SPEED,
  RESTART_TICKS,
  RUN_SPEED,
} from './constants';
import type { Level } from './level';
import {
  applyHazards,
  isAtOpenExit,
  stepBlocks,
  stepButtons,
  stepChaser,
  stepGates,
  stepKey,
  stepPlatforms,
  stepSurprise,
} from './mechanisms';
import {
  closedGates,
  createScene,
  isPresent,
  moveActorsVertically,
  movePlayersHorizontally,
  type Scene,
} from './motion';
import { approach, overlaps } from './physics';
import { stepVersus } from './versus';
import { createWorld, type Actor, type PlayerState, type WorldState } from './state';

export { cloneWorld, createWorld } from './state';
export type { PlayerState, WorldState } from './state';

/** Bir oyuncunun bir tick'teki tuş durumu: "şu an basılı mı". */
export interface PlayerInput {
  left: boolean;
  right: boolean;
  jump: boolean;
}

export const NO_INPUT: Readonly<PlayerInput> = { left: false, right: false, jump: false };

/**
 * Dünyayı yerinde bir tick ilerletir. Deterministiktir: sonuç yalnızca parametrelere bağlıdır.
 *
 * Biri ölünce kısa bir duraklamadan sonra bölüm kendiliğinden baştan başlar. Bölüm bitince
 * dünya durur; sonraki bölüme geçmek `game.ts`in işidir.
 */
export function stepWorld(
  level: Level,
  state: WorldState,
  inputs: readonly (PlayerInput | undefined)[],
): void {
  state.tick++;
  state.statusTicks++;
  const inputOf = (i: number): PlayerInput => inputs[i] ?? NO_INPUT;

  if (state.status !== 'playing') {
    state.players.forEach((p, i) => (p.jumpHeld = inputOf(i).jump));
    if (state.status === 'dead' && state.statusTicks >= RESTART_TICKS) restart(level, state);
    return;
  }

  state.time++;
  const scene = createScene(level, state);
  // Mini oyunlarda geri sayım bitene dek kimse kıpırdayamaz.
  const frozen = level.versus !== null && state.time <= COUNTDOWN_TICKS;
  const intents = state.players.map((_, i) =>
    frozen ? 0 : Number(inputOf(i).right) - Number(inputOf(i).left),
  );

  state.players.forEach((p, i) => {
    applyInput(scene, i, intents[i]!, !frozen && inputOf(i).jump);
    p.jumpHeld = inputOf(i).jump;
  });
  for (const block of state.blocks) fall(block);

  stepGates(scene);
  stepPlatforms(scene);
  stepBlocks(scene, intents);
  movePlayersHorizontally(scene);
  moveActorsVertically(scene);

  stepButtons(scene);
  for (const p of state.players) {
    if (p.standingOn >= 0 && p.standingOn < state.players.length) p.stats.riding++;
    if (p.pushing) p.stats.pushing++;
  }
  stepChaser(scene);
  if (level.versus) {
    applyHazards(scene);
    for (const p of state.players) {
      if (!p.dead || p.out) continue;
      p.out = true;
      p.stats.deaths++;
    }
    stepKey(scene);
    if (!frozen && stepVersus(scene)) setStatus(state, 'complete');
    return;
  }
  if (applyHazards(scene)) {
    for (const p of state.players) if (p.dead) p.stats.deaths++;
    setStatus(state, 'dead');
    return;
  }
  stepSurprise(scene);
  stepKey(scene);
  const { finish } = level;
  const arrived = finish
    ? state.players.every((p) => p.grounded && p.x + p.w / 2 > finish.x)
    : state.players.every((p) => p.inside);
  if (arrived) setStatus(state, 'complete');
}

/** Yeni denemeye taşınanlar: istatistikler ve basılı tutulan tuş (yoksa zıplayarak başlanırdı). */
export function carryOver(from: readonly PlayerState[], to: WorldState): void {
  to.players.forEach((p, i) => {
    p.jumpHeld = from[i]!.jumpHeld;
    p.stats = { ...from[i]!.stats };
  });
}

function setStatus(state: WorldState, status: WorldState['status']): void {
  state.status = status;
  state.statusTicks = 0;
}

function restart(level: Level, state: WorldState): void {
  const { tick, attempt, players } = state;
  Object.assign(state, createWorld(level, players.length), { tick, attempt: attempt + 1 });
  carryOver(players, state);
}

function fall(actor: Actor): void {
  actor.vy = Math.min(actor.vy + GRAVITY * DT, MAX_FALL_SPEED);
}

function applyInput(scene: Scene, id: number, direction: number, jump: boolean): void {
  const p = scene.state.players[id]!;
  const jumpPressed = jump && !p.jumpHeld;
  p.jumpHeld = jump;

  if (p.out) return;
  if (p.inside) {
    if (jumpPressed) leaveExit(scene, p);
    return;
  }
  if (jumpPressed && p.grounded && isAtOpenExit(scene, p)) {
    Object.assign(p, { inside: true, vx: 0, vy: 0, standingOn: -1, jumpBuffer: 0, coyote: 0, pushing: false });
    return;
  }

  if (direction !== 0) {
    p.facing = direction > 0 ? 1 : -1;
    p.vx = approach(p.vx, direction * RUN_SPEED, (p.grounded ? GROUND_ACCEL : AIR_ACCEL) * DT);
  } else {
    p.vx = approach(p.vx, 0, (p.grounded ? GROUND_FRICTION : AIR_FRICTION) * DT);
  }

  if (jumpPressed) p.jumpBuffer = JUMP_BUFFER_TICKS;
  else if (p.jumpBuffer > 0) p.jumpBuffer--;

  if (p.grounded) p.coyote = COYOTE_TICKS;
  else if (p.coyote > 0) p.coyote--;

  if (p.jumpBuffer > 0 && p.coyote > 0) {
    p.vy = -JUMP_SPEED;
    p.stats.jumps++;
    p.jumpBuffer = 0;
    p.coyote = 0;
    p.grounded = false;
    p.standingOn = -1;
  } else {
    fall(p);
  }
}

/** Kapıdan giren, arkadaşlarına yardım için geri çıkabilir; önü doluysa içeride kalır. */
function leaveExit(scene: Scene, p: PlayerState): void {
  const others = scene.bodies.filter((b, i) => b !== p && isPresent(scene, i));
  if ([...others, ...closedGates(scene)].some((o) => overlaps(p, o))) return;
  p.inside = false;
  p.grounded = false;
}
