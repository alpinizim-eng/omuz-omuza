import type { GameState } from '../sim/game';
import { LEVELS, levelFor } from '../sim/levels';
import { createWorld, type PlayerInput, type WorldState } from '../sim/world';
import type { WorldStatus } from '../sim/state';

/**
 * Hızlı kanalın ikili biçimi. Konum ve hızlar tam hassasiyetle (float64) gider: yuvarlansaydı
 * temas eden kutular iç içe geçmiş sayılabilir, alıcının simülasyonu bozulurdu.
 */
const enum Kind {
  Snapshot = 1,
  Inputs = 2,
  Ping = 3,
  Pong = 4,
}

const STATUSES: readonly WorldStatus[] = ['playing', 'dead', 'complete'];

export interface SnapshotPacket {
  kind: 'snapshot';
  epoch: number;
  /** Alıcının işlenmiş son girdisinin sırası. */
  ack: number;
  /** Oyuncuların bu tick'te kullanılan girdileri. */
  inputs: PlayerInput[];
  game: GameState;
}

export interface InputsPacket {
  kind: 'inputs';
  epoch: number;
  /** İlk girdinin sırası; diğerleri art arda gelir. */
  firstSeq: number;
  inputs: PlayerInput[];
}

export type FastPacket =
  | SnapshotPacket
  | InputsPacket
  | { kind: 'ping' | 'pong'; time: number };

class Writer {
  private readonly view = new DataView(new ArrayBuffer(4096));
  private at = 0;

  u8(value: number): void {
    this.view.setUint8(this.at, value);
    this.at += 1;
  }
  i8(value: number): void {
    this.view.setInt8(this.at, value);
    this.at += 1;
  }
  u16(value: number): void {
    this.view.setUint16(this.at, value);
    this.at += 2;
  }
  u32(value: number): void {
    this.view.setUint32(this.at, value);
    this.at += 4;
  }
  f64(...values: number[]): void {
    for (const value of values) {
      this.view.setFloat64(this.at, value);
      this.at += 8;
    }
  }
  flags(...values: boolean[]): void {
    this.u8(values.reduce((bits, value, i) => bits | (Number(value) << i), 0));
  }
  finish(): ArrayBuffer {
    return this.view.buffer.slice(0, this.at) as ArrayBuffer;
  }
}

class Reader {
  private readonly view: DataView;
  private at = 0;

  constructor(data: ArrayBuffer) {
    this.view = new DataView(data);
  }
  u8(): number {
    return this.view.getUint8(this.at++);
  }
  i8(): number {
    return this.view.getInt8(this.at++);
  }
  u16(): number {
    this.at += 2;
    return this.view.getUint16(this.at - 2);
  }
  u32(): number {
    this.at += 4;
    return this.view.getUint32(this.at - 4);
  }
  f64(): number {
    this.at += 8;
    const value = this.view.getFloat64(this.at - 8);
    if (!Number.isFinite(value)) throw new RangeError('Geçersiz sayı');
    return value;
  }
  flag(bits: number, index: number): boolean {
    return ((bits >> index) & 1) === 1;
  }
}

function writeInput(w: Writer, input: PlayerInput): void {
  w.flags(input.left, input.right, input.jump);
}

function readInput(r: Reader): PlayerInput {
  const bits = r.u8();
  return { left: r.flag(bits, 0), right: r.flag(bits, 1), jump: r.flag(bits, 2) };
}

export function encodeInputs(
  epoch: number,
  firstSeq: number,
  inputs: readonly PlayerInput[],
): ArrayBuffer {
  const w = new Writer();
  w.u8(Kind.Inputs);
  w.u8(epoch);
  w.u32(firstSeq);
  w.u8(inputs.length);
  for (const input of inputs) writeInput(w, input);
  return w.finish();
}

export function encodePing(kind: 'ping' | 'pong', time: number): ArrayBuffer {
  const w = new Writer();
  w.u8(kind === 'ping' ? Kind.Ping : Kind.Pong);
  w.f64(time);
  return w.finish();
}

export function encodeSnapshot(
  epoch: number,
  ack: number,
  inputs: readonly PlayerInput[],
  { levelIndex, world }: GameState,
): ArrayBuffer {
  const w = new Writer();
  w.u8(Kind.Snapshot);
  w.u8(epoch);
  w.u32(ack);
  w.u8(levelIndex);
  w.u8(world.players.length);
  inputs.forEach((input) => writeInput(w, input));

  w.u32(world.tick);
  w.u8(STATUSES.indexOf(world.status));
  w.u32(world.statusTicks);
  w.u32(world.attempt);
  w.u32(world.time);
  w.f64(world.surprise);
  w.flags(world.exitOpen);

  for (const p of world.players) {
    w.f64(p.x, p.y, p.vx, p.vy);
    w.i8(p.standingOn);
    w.u8(p.coyote);
    w.u8(p.jumpBuffer);
    w.flags(p.facing === 1, p.grounded, p.jumpHeld, p.inside, p.dead, p.pushing);
    w.u16(p.stats.deaths);
    w.u16(p.stats.jumps);
    w.u32(p.stats.riding);
    w.u32(p.stats.pushing);
  }
  for (const b of world.blocks) {
    w.f64(b.x, b.y, b.vx, b.vy);
    w.i8(b.standingOn);
    w.u8(b.pushers);
    w.flags(b.grounded);
  }
  for (const p of world.platforms) {
    w.f64(p.x, p.y, p.vx, p.vy);
    w.u8(p.timer);
    w.u8(p.riders);
    w.flags(p.forward);
  }
  for (const g of world.gates) w.f64(g.h);
  for (const b of world.buttons) {
    w.flags(b.pressed);
    w.u32(b.left);
  }
  if (world.key) {
    const { key } = world;
    w.f64(key.x, key.y);
    w.i8(key.holder);
    w.u8(key.cooldown);
    w.flags(...world.players.map((_, i) => key.contacts.includes(i)));
    w.flags(key.used);
  }
  return w.finish();
}

function readWorld(r: Reader, levelIndex: number, playerCount: number): WorldState {
  if (!LEVELS[levelIndex]) throw new RangeError('Bilinmeyen bölüm');
  // Boyut gibi değişmeyenler bölümden gelir; ağdan yalnızca değişenler okunur.
  const world = createWorld(levelFor(levelIndex, playerCount), playerCount);
  world.tick = r.u32();
  world.status = STATUSES[r.u8()] ?? 'playing';
  world.statusTicks = r.u32();
  world.attempt = r.u32();
  world.time = r.u32();
  world.surprise = r.f64();
  world.exitOpen = r.flag(r.u8(), 0);

  const body = () => ({ x: r.f64(), y: r.f64(), vx: r.f64(), vy: r.f64() });
  for (const p of world.players) {
    Object.assign(p, body(), { standingOn: r.i8(), coyote: r.u8(), jumpBuffer: r.u8() });
    const bits = r.u8();
    p.facing = r.flag(bits, 0) ? 1 : -1;
    p.grounded = r.flag(bits, 1);
    p.jumpHeld = r.flag(bits, 2);
    p.inside = r.flag(bits, 3);
    p.dead = r.flag(bits, 4);
    p.pushing = r.flag(bits, 5);
    p.stats = { deaths: r.u16(), jumps: r.u16(), riding: r.u32(), pushing: r.u32() };
  }
  for (const b of world.blocks) {
    Object.assign(b, body(), { standingOn: r.i8(), pushers: r.u8() });
    b.grounded = r.flag(r.u8(), 0);
  }
  for (const p of world.platforms) {
    Object.assign(p, body(), { timer: r.u8(), riders: r.u8() });
    p.forward = r.flag(r.u8(), 0);
  }
  for (const g of world.gates) g.h = r.f64();
  for (const b of world.buttons) {
    b.pressed = r.flag(r.u8(), 0);
    b.left = r.u32();
  }
  if (world.key) {
    Object.assign(world.key, { x: r.f64(), y: r.f64(), holder: r.i8(), cooldown: r.u8() });
    const bits = r.u8();
    world.key.contacts = world.players.map((_, i) => i).filter((i) => r.flag(bits, i));
    world.key.used = r.flag(r.u8(), 0);
  }
  return world;
}

/** Paketi çözer; bozuk ya da tanınmayan paket için `null` döndürür. */
export function decodeFast(data: ArrayBuffer): FastPacket | null {
  try {
    const r = new Reader(data);
    const kind = r.u8() as Kind;
    switch (kind) {
      case Kind.Ping:
        return { kind: 'ping', time: r.f64() };
      case Kind.Pong:
        return { kind: 'pong', time: r.f64() };
      case Kind.Inputs: {
        const epoch = r.u8();
        const firstSeq = r.u32();
        const count = r.u8();
        return {
          kind: 'inputs',
          epoch,
          firstSeq,
          inputs: Array.from({ length: count }, () => readInput(r)),
        };
      }
      case Kind.Snapshot: {
        const epoch = r.u8();
        const ack = r.u32();
        const levelIndex = r.u8();
        const playerCount = r.u8();
        const inputs = Array.from({ length: playerCount }, () => readInput(r));
        const world = readWorld(r, levelIndex, playerCount);
        return { kind: 'snapshot', epoch, ack, inputs, game: { levelIndex, world } };
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}
