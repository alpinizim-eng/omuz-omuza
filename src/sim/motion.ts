import { DT } from './constants';
import type { Level } from './level';
import { EPS, overlapsX, overlapsY, sweep, type Aabb } from './physics';
import type { Actor, Body, WorldState } from './state';

/** Bir tick boyunca kullanılan, gövdelere numarayla erişim sağlayan görünüm. */
export interface Scene {
  readonly level: Level;
  readonly state: WorldState;
  /** Oyuncular ve bloklar; sıraları gövde numaralarıdır. */
  readonly actors: readonly Actor[];
  /** `actors` ve ardından platformlar. */
  readonly bodies: readonly Body[];
}

type Axis = 'x' | 'y';
type Filter = (id: number) => boolean;

export function createScene(level: Level, state: WorldState): Scene {
  const actors = [...state.players, ...state.blocks];
  return { level, state, actors, bodies: [...actors, ...state.platforms] };
}

export function isPlayer(scene: Scene, id: number): boolean {
  return id >= 0 && id < scene.state.players.length;
}

/** Kapıdan girmiş ya da elenmiş oyuncular dünyada yer kaplamaz. */
export function isPresent(scene: Scene, id: number): boolean {
  const player = scene.state.players[id];
  return !player || !(player.inside || player.out);
}

/** Tam açık kapılar hariç, o an yer kaplayan kapılar. */
export function closedGates(scene: Scene): Aabb[] {
  return scene.state.gates.filter((g) => g.h > EPS);
}

/**
 * Gövdeyi engellere dek kaydırınca ne kadar gidebileceğini ve neye çarpacağını bulur.
 * Eşit uzaklıkta en sağlam olan kazanır: karo, kapı, platform, blok, oyuncu.
 */
function sweepBody(
  scene: Scene,
  id: number,
  axis: Axis,
  delta: number,
  blocks: Filter = () => true,
): { moved: number; hit: boolean; other: number } {
  const body = scene.bodies[id]!;
  // Yalnızca yolun değdiği kutular denetlenir; uzaktakileri baştan elemek belirgin hız kazandırır.
  const reachX = axis === 'x' ? Math.abs(delta) + 1 : 1;
  const reachY = axis === 'y' ? Math.abs(delta) + 1 : 1;
  const near = (o: Aabb): boolean =>
    o.x < body.x + body.w + reachX &&
    o.x + o.w > body.x - reachX &&
    o.y < body.y + body.h + reachY &&
    o.y + o.h > body.y - reachY;

  const boxes: Aabb[] = [];
  for (const solid of scene.level.solids) if (near(solid)) boxes.push(solid);
  for (const gate of scene.state.gates) if (gate.h > EPS && near(gate)) boxes.push(gate);
  scene.level.crumbles.forEach((box, i) => {
    if (scene.state.crumbles[i] !== 0 && near(box)) boxes.push(box);
  });
  const staticCount = boxes.length;
  const ids: number[] = [];
  for (let i = scene.bodies.length - 1; i >= 0; i--) {
    const other = scene.bodies[i]!;
    if (i === id || !near(other) || !isPresent(scene, i) || !blocks(i)) continue;
    ids.push(i);
    boxes.push(other);
  }
  const { moved, hit } = sweep(body, axis, delta, boxes);
  return { moved, hit: hit !== -1, other: ids[hit - staticCount] ?? -1 };
}

/** Gövdeyi engele dek taşır, üstündekileri de götürür. Önündekileri itmez. */
export function moveAndCarry(scene: Scene, id: number, axis: Axis, delta: number) {
  const result = sweepBody(scene, id, axis, delta);
  scene.bodies[id]![axis] += result.moved;
  carry(scene, id, axis, result.moved);
  return result;
}

function carry(scene: Scene, id: number, axis: Axis, moved: number): void {
  if (moved === 0) return;
  const direction = Math.sign(moved);
  scene.actors
    .map((_, i) => i)
    .filter((i) => scene.actors[i]!.standingOn === id && isPresent(scene, i))
    // Oyuncu, başına düşen ağır bloğu yanında sürükleyemez; altından çıkıp gider.
    .filter((i) => axis === 'y' || isPlayer(scene, i) || !isPlayer(scene, id))
    .sort((a, b) => direction * (scene.actors[b]![axis] - scene.actors[a]![axis]))
    .forEach((rider) => moveAndCarry(scene, rider, axis, moved));
}

/** Verilen yönde `distance` gidilirse çarpılacak itilebilir gövdeler ve aradaki boşluklar. */
function pushedBy(
  scene: Scene,
  id: number,
  axis: Axis,
  direction: number,
  distance: number,
  movable: Filter,
): { i: number; gap: number }[] {
  const body = scene.bodies[id]!;
  const size = axis === 'x' ? 'w' : 'h';
  const inPath = axis === 'x' ? overlapsY : overlapsX;
  return scene.actors.flatMap((o, i) => {
    if (i === id || !movable(i) || !isPresent(scene, i) || !inPath(body, o)) return [];
    const gap =
      direction > 0 ? o[axis] - (body[axis] + body[size]) : body[axis] - (o[axis] + o[size]);
    return gap >= -EPS && gap < distance ? [{ i, gap: Math.max(gap, 0) }] : [];
  });
}

/** Önündeki itilebilirleri de iterek en fazla ne kadar gidilebilir. */
function pushRoom(
  scene: Scene,
  id: number,
  axis: Axis,
  direction: number,
  wanted: number,
  movable: Filter,
): number {
  const immovable: Filter = (i) => !movable(i);
  let distance = Math.abs(sweepBody(scene, id, axis, direction * wanted, immovable).moved);
  for (const { i, gap } of pushedBy(scene, id, axis, direction, distance, movable)) {
    if (gap >= distance) continue; // Önceki komşu mesafeyi kısalttı.
    const room = pushRoom(scene, i, axis, direction, distance - gap, movable);
    distance = Math.min(distance, gap + room);
  }
  return distance;
}

function applyPush(
  scene: Scene,
  id: number,
  axis: Axis,
  direction: number,
  distance: number,
  movable: Filter,
): void {
  for (const { i, gap } of pushedBy(scene, id, axis, direction, distance, movable)) {
    applyPush(scene, i, axis, direction, distance - gap, movable);
  }
  scene.bodies[id]![axis] += direction * distance;
  // Yukarı itişte üstündekiler zaten itilenlerin arasında.
  if (axis === 'x') carry(scene, id, axis, direction * distance);
}

/**
 * Gövdeyi, önündeki itilebilirleri iterek taşır. İtilenlerden biri sıkışırsa hepsi durur;
 * böylece hiçbir şey ezilmez ya da iç içe geçmez. Gidilen işaretli mesafeyi döndürür.
 */
export function pushMove(
  scene: Scene,
  id: number,
  axis: Axis,
  delta: number,
  movable: Filter,
): number {
  const direction = Math.sign(delta);
  if (direction === 0) return 0;
  const distance = pushRoom(scene, id, axis, direction, Math.abs(delta), movable);
  applyPush(scene, id, axis, direction, distance, movable);
  return direction * distance;
}

/** Oyuncuların kendi yatay hareketi. */
export function movePlayersHorizontally(scene: Scene): void {
  const { players } = scene.state;
  // Öndeki önce hareket eder; yoksa arkadaki, birazdan boşalacak yere çarpıp takılır.
  const present = players.map((_, i) => i).filter((i) => isPresent(scene, i));
  const x = (i: number): number => players[i]!.x;
  const rightward = present.filter((i) => players[i]!.vx > 0).sort((a, b) => x(b) - x(a));
  const leftward = present.filter((i) => players[i]!.vx < 0).sort((a, b) => x(a) - x(b));

  for (const i of [...rightward, ...leftward]) {
    const p = players[i]!;
    const { hit, other } = moveAndCarry(scene, i, 'x', p.vx * DT);
    if (!hit) continue;
    // Aynı yöne giden bir şeyin arkasında onun hızına uyulur, kalan her engelde durulur.
    const otherVx = scene.bodies[other]?.vx ?? 0;
    p.vx = otherVx * p.vx > 0 ? otherVx : 0;
  }
}

/** Oyuncuların zıplaması, oyuncuların ve blokların düşmesi. */
export function moveActorsVertically(scene: Scene): void {
  const { actors } = scene;
  // Yükselenler üstten alta, sonra düşenler alttan üste: herkes son hâlini almış zemine iner.
  const present = actors.map((_, i) => i).filter((i) => isPresent(scene, i));
  const bottom = (i: number): number => actors[i]!.y + actors[i]!.h;
  const rising = present.filter((i) => actors[i]!.vy < 0).sort((a, b) => bottom(a) - bottom(b));
  const falling = present.filter((i) => actors[i]!.vy >= 0).sort((a, b) => bottom(b) - bottom(a));

  for (const i of rising) {
    const p = actors[i]!;
    const wanted = p.vy * DT;
    // Zıplayan, omzundakileri kaldırır ama ağır bloğu kaldıramaz.
    const moved = pushMove(scene, i, 'y', wanted, (id) => isPlayer(scene, id));
    if (moved > wanted + EPS) p.vy = 0;
    p.grounded = false;
    p.standingOn = -1;
  }

  for (const i of falling) {
    const p = actors[i]!;
    const { moved, hit, other } = sweepBody(scene, i, 'y', p.vy * DT);
    p.y += moved;
    p.grounded = hit;
    p.standingOn = other;
    // Düşen birinin üstündeysek onunla aynı hızda düşeriz ki temas kopmasın.
    if (hit) p.vy = Math.max(0, scene.bodies[other]?.vy ?? 0);
  }
}
