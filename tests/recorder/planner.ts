import type { Level } from '../../src/sim/level';
import {
  cloneWorld,
  createWorld,
  stepWorld,
  type PlayerInput,
  type WorldState,
} from '../../src/sim/world';

/** Bir oyuncunun tuşları: 1 sol, 2 sağ, 4 zıpla. */
type Bits = number;

export const toInput = (bits: Bits): PlayerInput => ({
  left: (bits & 1) !== 0,
  right: (bits & 2) !== 0,
  jump: (bits & 4) !== 0,
});

export type Goal = (world: WorldState) => boolean;

export interface Task {
  player: number;
  goal: Goal;
  /** Aramayı yönlendiren kaba hedef: gövde ortası x, isteğe bağlı ayak yüksekliği y. */
  aim: { x: number; y?: number };
  /** Yerinden oynatılmaması gerekenler (ör. düğmede bekleyenler). */
  keepStill?: readonly number[];
}

const ACTIONS: readonly Bits[] = [2, 1, 0, 6, 5, 4];
/** Her tuş kararı bu kadar tick sürer. */
const HOLD = 4;
/**
 * Diğerleri de hareket ederken durum sayısı çok artar; kısa yol yerine çabuk bulunan yol yeğlenir.
 * Biri tıkanırsa sıradaki açgözlülük denenir.
 */
const TIMED_GREEDS = [4, 2.4, 8];
const MIN_TIMED_GREED = 2;
const NODE_LIMIT = Number(process.env.SINIR ?? 40_000);

interface Node {
  world: WorldState;
  parent: Node | null;
  bits: Bits;
  ticks: number;
  cost: number;
  score: number;
}

/** Küçükten büyüğe öncelik kuyruğu. */
class Heap {
  private readonly items: Node[] = [];

  get size(): number {
    return this.items.length;
  }
  push(node: Node): void {
    const { items } = this;
    let i = items.push(node) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (items[up]!.score <= node.score) break;
      items[i] = items[up]!;
      i = up;
    }
    items[i] = node;
  }
  pop(): Node {
    const { items } = this;
    const top = items[0]!;
    const last = items.pop()!;
    if (items.length === 0) return top;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= items.length) break;
      if (child + 1 < items.length && items[child + 1]!.score < items[child]!.score) child++;
      if (items[child]!.score >= last.score) break;
      items[i] = items[child]!;
      i = child;
    }
    items[i] = last;
    return top;
  }
}

function isPlaying(world: WorldState): boolean {
  return world.status === 'playing';
}

/** Birbirine çok benzeyen durumlar bir sayılır; arama böylece biter. */
function fingerprint(world: WorldState, me: number, time: number): string {
  const p = world.players[me]!;
  const parts = [
    Math.round(p.x / 7),
    Math.round(p.y / 7),
    Math.round(p.vx / 65),
    Math.round(p.vy / 110),
    Number(p.grounded) + 2 * Number(p.jumpHeld),
    time,
  ];
  for (const f of world.platforms) {
    parts.push(Math.round(f.x / 10), Math.round(f.y / 10), Number(f.forward));
  }
  for (const g of world.gates) parts.push(Math.round(g.h / 20));
  return parts.join();
}

/**
 * Tek oyuncuyu hedefe götüren tuşları simülasyonun kendisinde arar (A*). Diğerleri `others`ın
 * verdiği tuşlara basar. Kimse ölmeden varılan yolu döndürür.
 */
export function search(
  level: Level,
  start: WorldState,
  { player, goal, aim, keepStill = [] }: Task,
  others: (tick: number) => readonly Bits[] = () => [],
  greed = 1.6,
  intact: (world: WorldState, tick: number) => boolean = () => true,
): Bits[] | null {
  const timed = greed > MIN_TIMED_GREED;
  const estimate = (world: WorldState): number => {
    const p = world.players[player]!;
    const dx = Math.abs(p.x + p.w / 2 - aim.x) / 4.33;
    const dy = aim.y === undefined ? 0 : Math.abs(p.y + p.h - aim.y) / 8;
    return dx + dy;
  };
  const open = new Heap();
  open.push({ world: start, parent: null, bits: 0, ticks: 0, cost: 0, score: estimate(start) });
  const seen = new Set<string>();

  for (let visited = 0; open.size > 0 && visited < NODE_LIMIT; visited++) {
    const node = open.pop();
    for (const bits of ACTIONS) {
      const world = cloneWorld(node.world);
      let ticks = 0;
      let reached = false;
      while (ticks < HOLD && !reached && isPlaying(world)) {
        const inputs = [...others(node.cost + ticks)];
        inputs[player] = bits;
        stepWorld(level, world, Array.from(inputs, (b) => toInput(b ?? 0)));
        ticks++;
        reached = world.status !== 'dead' && goal(world);
      }
      const cost = node.cost + ticks;
      const next: Node = { world, parent: node, bits, ticks, cost, score: 0 };
      if (reached) {
        const path: Bits[] = [];
        for (let n: Node | null = next; n; n = n.parent) {
          for (let i = 0; i < n.ticks; i++) path.push(n.bits);
        }
        return path.reverse();
      }
      if (world.status !== 'playing') continue;
      if (!intact(world, cost)) continue;
      if (keepStill.some((i) => Math.abs(world.players[i]!.x - start.players[i]!.x) > 6)) continue;
      const key = fingerprint(world, player, timed ? cost >> 2 : 0);
      if (seen.has(key)) continue;
      seen.add(key);
      next.score = cost + greed * estimate(world);
      open.push(next);
    }
  }
  return null;
}

/** Takım hâlinde bir bölümü oynayıp basılan her tuşu kaydeder. */
export class Planner {
  readonly world: WorldState;
  /** Her tick'te basılan tuşlar, oyuncu başına. */
  readonly log: Bits[][] = [];
  /**
   * Yollar rende yokmuş gibi aranır: sırası gelmemiş oyuncular yerinde beklerken yakalanmış
   * sayılmasın. Bulunan yol gerçek bölümde oynanır; rende yetişirse orada anlaşılır.
   */
  private readonly calm: Level;

  constructor(
    readonly level: Level,
    readonly count: number,
  ) {
    this.world = createWorld(level, count);
    this.calm = { ...level, chaseSpeed: 0 };
  }

  step(bits: readonly Bits[]): void {
    const all = Array.from({ length: this.count }, (_, i) => bits[i] ?? 0);
    this.log.push(all);
    stepWorld(this.level, this.world, all.map(toInput));
    if (this.world.status === 'dead') throw new Error('Biri öldü');
  }

  /** Koşul sağlanana dek aynı tuşlar basılı tutulur. */
  until(label: string, goal: Goal, bits: readonly Bits[] = [], limit = 1200): void {
    for (let t = 0; t < limit; t++) {
      if (goal(this.world)) return;
      this.step(bits);
    }
    throw new Error(`"${label}" ${limit} tick'te olmadı: ${this.where()}`);
  }

  rest(ticks: number): void {
    for (let t = 0; t < ticks; t++) this.step([]);
  }

  /** Bir oyuncu hedefe gider, diğerleri durur. */
  move(label: string, task: Task): void {
    if (task.goal(this.world)) return;
    const path = search(this.calm, this.world, task);
    if (!path) throw new Error(`"${label}" için yol yok: ${this.where()}`);
    for (const bits of path) {
      const all: Bits[] = [];
      all[task.player] = bits;
      this.step(all);
    }
  }

  /** Herkes aynı anda yola çıkar; her yol, öncekilerin hareketi bilinerek aranır. */
  together(label: string, tasks: readonly Task[]): void {
    const paths: Bits[][] = [];
    const at = (tick: number): Bits[] => {
      const all: Bits[] = [];
      paths.forEach((path, k) => (all[tasks[k]!.player] = path[tick] ?? 0));
      return all;
    };
    for (const task of tasks) {
      // Sonra planlanan, öncekilere çarpıp yollarını bozmamalı.
      const planned = tasks.slice(0, paths.length).map((other) => other.player);
      const course = this.rehearse(at, Math.max(0, ...paths.map((p) => p.length)), planned);
      const intact = (world: WorldState, tick: number): boolean => {
        const expected = course[Math.min(tick, course.length - 1)]!;
        return planned.every((player, k) => Math.abs(world.players[player]!.x - expected[k]!) < 4);
      };
      let path: Bits[] | null = null;
      for (const greed of TIMED_GREEDS) {
        path ??= search(this.calm, this.world, task, at, greed, intact);
      }
      if (!path) throw new Error(`"${label}": ${task.player}. oyuncuya yol yok: ${this.where()}`);
      paths.push(path);
    }
    const length = Math.max(...paths.map((p) => p.length));
    for (let t = 0; t < length; t++) this.step(at(t));
  }

  /** Planlanmış yolları dener; oyuncuların her tick'teki x konumunu döndürür. */
  private rehearse(
    at: (tick: number) => readonly Bits[],
    length: number,
    players: readonly number[],
  ): number[][] {
    const world = cloneWorld(this.world);
    const positions = (): number[] => players.map((player) => world.players[player]!.x);
    const course = [positions()];
    for (let tick = 0; tick < length; tick++) {
      stepWorld(this.calm, world, Array.from(at(tick), (bits) => toInput(bits ?? 0)));
      course.push(positions());
    }
    return course;
  }

  where(): string {
    return this.world.players
      .map((p) => `${(p.x / 40).toFixed(1)},${(p.y / 40).toFixed(1)}${p.inside ? '*' : ''}`)
      .join(' | ');
  }
}
