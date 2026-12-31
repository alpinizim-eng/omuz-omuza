import {
  CHASE_DELAY_TICKS,
  DT,
  ELEVATOR_GRACE_TICKS,
  ELEVATOR_UNLOAD_TICKS,
  GATE_SPEED,
  KEY_PASS_TICKS,
  PLATFORM_WAIT_TICKS,
  PUSH_CONTACT,
  PUSH_SPEED,
  SNEEZE_EVERY_TICKS,
  TILE,
} from './constants';
import { isPresent, moveAndCarry, pushMove, type Scene } from './motion';
import { EPS, overlaps, overlapsY, sweep, type Aabb } from './physics';
import type { Level } from './level';
import { requiredPlayers, type PlayerState, type WorldState } from './state';

export function presentPlayers({ state }: Scene): { p: PlayerState; i: number }[] {
  return state.players.map((p, i) => ({ p, i })).filter(({ p }) => !p.inside && !p.out);
}

/** Kanallardan en az birinin bütün düğmeleri basılı mı? */
function anyChannelOn({ level, state }: Scene, channels: readonly string[]): boolean {
  return channels.some((channel) =>
    level.buttons.every((b, i) => b.channel !== channel || state.buttons[i]!.pressed),
  );
}

// --- Platformlar ve asansörler ---

/** Platformun üstündeki oyuncular; omuzda ya da platformdaki blokta duranlar da sayılır. */
function countRiders(scene: Scene, platformId: number): number {
  const isOn = (id: number): boolean => {
    const support = scene.actors[id]?.standingOn ?? -1;
    return support === platformId || (support !== -1 && isOn(support));
  };
  return presentPlayers(scene).filter(({ i }) => isOn(i)).length;
}

export function stepPlatforms(scene: Scene): void {
  const { level, state, actors } = scene;
  state.platforms.forEach((p, index) => {
    const { box, axis, travel, speed, drive } = level.platforms[index]!;
    const id = actors.length + index;
    const remaining = (): number => box[axis] + (p.forward ? travel : 0) - p[axis];
    p.riders = countRiders(scene, id);

    switch (drive.type) {
      case 'auto':
        if (Math.abs(remaining()) > EPS) break;
        if (p.timer > 0) {
          p.timer--;
        } else {
          p.forward = !p.forward;
          p.timer = PLATFORM_WAIT_TICKS;
        }
        break;
      case 'channel':
        p.forward = anyChannelOn(scene, drive.channels);
        break;
      case 'riders':
        if (p.riders >= requiredPlayers(drive.players, state)) {
          p.forward = true;
          p.timer =
            Math.abs(remaining()) > EPS ? ELEVATOR_GRACE_TICKS : ELEVATOR_UNLOAD_TICKS;
        } else if (p.timer > 0) {
          p.timer--;
        } else {
          p.forward = false;
        }
        break;
    }

    const step = speed * DT;
    const left = remaining();
    const wanted = Math.abs(left) <= EPS ? 0 : Math.max(-step, Math.min(step, left));
    // Aşağı inerken altındakine değince bekler, diğer yönlerde önündekini iter.
    const moved =
      axis === 'y' && wanted > 0
        ? moveAndCarry(scene, id, axis, wanted).moved
        : pushMove(scene, id, axis, wanted, () => true);
    p.vx = axis === 'x' ? moved / DT + 0 : 0;
    p.vy = axis === 'y' ? moved / DT + 0 : 0;
  });
}

// --- Düğmeler ve kapılar ---

export function stepButtons({ level, state }: Scene): void {
  const weights: Aabb[] = [
    ...state.players.filter((p) => !p.inside && !p.out),
    ...state.blocks,
  ];
  level.buttons.forEach(({ box, kind, ticks }, i) => {
    const button = state.buttons[i]!;
    const touched = weights.some((w) => overlaps(w, box));
    button.left = touched ? ticks : Math.max(0, button.left - 1);
    button.pressed = touched || button.left > 0 || (kind === 'latch' && button.pressed);
  });
}

export function stepGates(scene: Scene): void {
  const { level, state, bodies } = scene;
  state.gates.forEach((gate, i) => {
    const { box, channels } = level.gates[i]!;
    const step = GATE_SPEED * DT;
    if (anyChannelOn(scene, channels)) {
      gate.h = Math.max(0, gate.h - step);
    } else {
      // Altında biri varsa kapı onu ezmez, çekilmesini bekler.
      const wanted = Math.min(step, box.h - gate.h);
      const below = bodies.filter((_, id) => isPresent(scene, id));
      gate.h += sweep(gate, 'y', wanted, below).moved;
    }
  });
}

// --- Ağır bloklar ---

/**
 * Bloğu verilen yönde iten oyuncular. Bloğa değenlerin yanında, itenlerin arkasına
 * dizilip onları itenler de sayılır; zincirdeki herkes o yöne basıyor olmalı.
 */
function findPushers(
  scene: Scene,
  block: Aabb,
  direction: number,
  intents: readonly number[],
): PlayerState[] {
  const candidates = new Set(
    presentPlayers(scene).filter(({ p, i }) => p.grounded && intents[i] === direction),
  );
  const pushers: PlayerState[] = [];
  const fronts: Aabb[] = [block];
  for (const front of fronts) {
    for (const candidate of candidates) {
      const { p } = candidate;
      const gap = direction > 0 ? front.x - (p.x + p.w) : p.x - (front.x + front.w);
      if (Math.abs(gap) > PUSH_CONTACT || !overlapsY(p, front)) continue;
      pushers.push(p);
      fronts.push(p);
      candidates.delete(candidate);
    }
  }
  return pushers;
}

/** `intents`: her oyuncunun bastığı yatay yön (-1, 0, 1). */
export function stepBlocks(scene: Scene, intents: readonly number[]): void {
  const { level, state } = scene;
  for (const p of state.players) p.pushing = false;
  state.blocks.forEach((block, i) => {
    const def = level.blocks[i]!;
    block.vx = 0;

    if (block.y > level.height + TILE) {
      // Boşluğa düşen blok bölümü çözümsüz bırakmasın: yeri boşalınca başa döner.
      const occupied = scene.bodies.some(
        (b, id) => b !== block && isPresent(scene, id) && overlaps(b, def.box),
      );
      if (!occupied) Object.assign(block, def.box, { vy: 0 });
      return;
    }

    const right = findPushers(scene, block, 1, intents);
    const left = def.onlyRight ? [] : findPushers(scene, block, -1, intents);
    const [direction, pushers] = right.length > left.length ? [1, right] : [-1, left];
    block.pushers = pushers.length;
    for (const p of pushers) p.pushing = true;
    if (!block.grounded || right.length === left.length) return;
    if (pushers.length < requiredPlayers(def.players, state)) return;

    const id = state.players.length + i;
    const { moved } = moveAndCarry(scene, id, 'x', direction * PUSH_SPEED * DT);
    block.vx = moved / DT + 0;
    // İtenler bloktan geri kalırsa temas kopar ve blok takıla takıla ilerler.
    for (const p of pushers) p.vx = direction * Math.max(direction * p.vx, PUSH_SPEED);
  });
}

// --- Anahtar ve çıkış ---

function inflate(box: Aabb, by: number): Aabb {
  return { x: box.x - by, y: box.y - by, w: box.w + 2 * by, h: box.h + 2 * by };
}

/** Taşıyana değen diğer oyuncular. Süren temas, ufak sarsıntıda kopmuş sayılmaz. */
function touching(scene: Scene, holder: number, ongoing: readonly number[]): number[] {
  const box = scene.state.players[holder]!;
  return presentPlayers(scene)
    .filter(({ p, i }) => i !== holder && overlaps(p, inflate(box, ongoing.includes(i) ? 6 : 1)))
    .map(({ i }) => i);
}

function giveKey(scene: Scene, to: number): void {
  const { key, players } = scene.state;
  if (!key) return;
  key.holder = to;
  key.contacts = touching(scene, to, players.map((_, i) => i));
  key.cooldown = KEY_PASS_TICKS;
}

export function stepKey(scene: Scene): void {
  const { level, state } = scene;
  const { key, players } = state;
  if (!key || key.used) return;

  if (key.holder === -1) {
    const finder = presentPlayers(scene).find(({ p }) => overlaps(p, key));
    if (!finder) return;
    giveKey(scene, finder.i);
  } else {
    const contacts = touching(scene, key.holder, key.contacts);
    const newcomer = contacts.find((i) => !key.contacts.includes(i));
    key.contacts = contacts;
    if (key.cooldown > 0) key.cooldown--;
    else if (newcomer !== undefined) giveKey(scene, newcomer);
  }

  // Taşıyanın arkasında, omuz hizasında süzülür.
  const holder = players[key.holder]!;
  const targetX = holder.x + (holder.w - key.w) / 2 - holder.facing * 30;
  const targetY = holder.y - 6;
  key.x += (targetX - key.x) * 0.18;
  key.y += (targetY - key.y) * 0.18;

  const exit = exitBox(level, state);
  if (exit && overlaps(holder, exit)) {
    key.used = true;
    state.exitOpen = true;
  }
}

/** Oyuncu açık çıkış kapısının önünde mi? */
export function isAtOpenExit({ level, state }: Scene, p: PlayerState): boolean {
  const exit = exitBox(level, state);
  if (!exit || !state.exitOpen) return false;
  const center = p.x + p.w / 2;
  return center > exit.x && center < exit.x + exit.w && overlapsY(p, exit);
}

// --- Sürprizler ---

/** Kaçan kapının aldığı yol ve süresi. */
const RUNAWAY_DISTANCE = -7 * TILE;
const RUNAWAY_TICKS = 100;

/** Çıkış kapısının o anki yeri. Kaçan kapı dışında hep haritadaki yeridir. */
export function exitBox(level: Level, state: WorldState): Aabb | null {
  if (!level.exit || level.surprise?.kind !== 'kacan-kapi' || state.surprise < 0) return level.exit;
  const progress = Math.min(1, state.surprise / RUNAWAY_TICKS);
  return { ...level.exit, x: level.exit.x + RUNAWAY_DISTANCE * progress };
}

/** Oyuncular alana girince bölümün şakasını başlatır. Çoğu yalnızca çizimdir. */
export function stepSurprise(scene: Scene): void {
  const { level, state } = scene;
  if (!level.surprise) return;
  const { area, kind } = level.surprise;
  if (state.surprise >= 0) state.surprise++;
  else if (presentPlayers(scene).some(({ p }) => overlaps(p, area))) state.surprise = 0;

  // Anahtar arada bir hapşırıp sıradaki oyuncuya uçar.
  const { key } = state;
  if (kind !== 'hapsiran-anahtar' || !key || key.used || key.holder === -1) return;
  if (state.surprise <= 0 || state.surprise % SNEEZE_EVERY_TICKS !== 0) return;
  const others = presentPlayers(scene).filter(({ i }) => i !== key.holder);
  const next = others.find(({ i }) => i > key.holder) ?? others[0];
  if (next) giveKey(scene, next.i);
}

// --- Tehlikeler ---

/** Dev Rende, kısa bir bekleyişten sonra sabit hızla sağa ilerler. */
export function stepChaser({ level, state }: Scene): void {
  if (level.chaseSpeed > 0 && state.time > CHASE_DELAY_TICKS) state.chaser += level.chaseSpeed * DT;
}

/** Dikene değen ya da boşluğa düşen oyuncuları işaretler; ölen oldu mu döndürür. */
export function applyHazards(scene: Scene): boolean {
  const { level, state } = scene;
  for (const { p } of presentPlayers(scene)) {
    const caught = level.chaseSpeed > 0 && p.x + p.w / 2 < state.chaser;
    p.dead = p.y > level.height || caught || level.spikes.some((s) => overlaps(p, s));
  }
  return state.players.some((p) => p.dead);
}

