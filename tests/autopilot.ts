import { createGame, currentLevel, stepGame, type GameState } from '../src/sim/game';
import { overlaps, type Aabb } from '../src/sim/physics';
import { NO_INPUT, type PlayerInput, type PlayerState, type WorldState } from '../src/sim/world';
import { expectNoOverlaps } from './helpers';

/** Oyuncunun varmak istediği yer (gövdenin ortası, px); `null` olduğu yerde durur. */
export type Target = number | null;

/** Botun oynadığı oyun: aynı ekranda ya da ağ üzerinden. */
export interface Driver {
  readonly playerCount: number;
  /** Oyunun gerçek durumu (online'da oda sahibininki). */
  readonly game: GameState;
  /** Oyuncunun kendi ekranında gördüğü durum. */
  viewOf(player: number): WorldState;
  tick(inputs: PlayerInput[]): void;
}

export class LocalDriver implements Driver {
  readonly game: GameState;

  constructor(
    readonly playerCount: number,
    levelIndex: number,
  ) {
    this.game = createGame(playerCount, levelIndex);
  }
  viewOf(): WorldState {
    return this.game.world;
  }
  tick(inputs: PlayerInput[]): void {
    stepGame(this.game, inputs);
  }
}

/**
 * Bölümleri yalnızca tuşlara basarak oynayan basit bot. Dünyayı asla elle değiştirmez; her
 * oyuncu, insan gibi kendi ekranında gördüğüne göre davranır.
 */
export class Autopilot {
  private readonly stuck: number[];
  private readonly jumped: boolean[];

  constructor(private readonly driver: Driver) {
    this.stuck = Array.from({ length: driver.playerCount }, () => 0);
    this.jumped = this.stuck.map(() => false);
  }

  get world(): WorldState {
    return this.driver.game.world;
  }

  viewOf(player: number): WorldState {
    return this.driver.viewOf(player);
  }

  center(i: number): number {
    const p = this.viewOf(i).players[i]!;
    return p.x + p.w / 2;
  }

  /** Koşul sağlanana dek oynar. Biri ölür ya da süre dolarsa hata atar. */
  until(label: string, targets: () => Target[], done: () => boolean, limit = 1500): void {
    for (let t = 0; t < limit; t++) {
      if (done()) return;
      const goals = targets();
      this.tick(this.world.players.map((_, i) => this.steer(i, goals[i] ?? null)));
      if (this.world.status === 'dead') throw new Error(`"${label}" sırasında biri öldü`);
    }
    const where = this.world.players.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`);
    throw new Error(`"${label}" ${limit} tick'te bitmedi: ${where.join(' | ')}`);
  }

  tick(inputs: PlayerInput[]): void {
    this.driver.tick(inputs);
    expectNoOverlaps(currentLevel(this.driver.game), this.world);
  }

  /** Herkes tuşları bırakıp bekler. */
  rest(ticks: number): void {
    for (let t = 0; t < ticks; t++) this.tick(this.world.players.map(() => NO_INPUT));
  }

  /** Verilen oyuncuya zıplama tuşuna bir kez dokundurur. */
  tapJump(player: number): void {
    const jump = this.world.players.map((_, i) => ({ ...NO_INPUT, jump: i === player }));
    this.tick(this.world.players.map(() => NO_INPUT));
    this.tick(jump);
  }

  /** Hedefe yürür; önü tıkalıysa ya da ilerisi tehlikeliyse zıplar. */
  private steer(i: number, target: Target): PlayerInput {
    const p = this.viewOf(i).players[i]!;
    const distance = target === null ? 0 : target - this.center(i);
    if (Math.abs(distance) < 8) {
      this.stuck[i] = 0;
      this.jumped[i] = false;
      return NO_INPUT;
    }
    const direction = Math.sign(distance);
    this.stuck[i] = Math.abs(p.vx) < 5 ? this.stuck[i]! + 1 : 0;
    const wantsJump = p.grounded && (this.stuck[i]! > 4 + i * 7 || this.dangerAhead(i, p, direction));
    // Takılanlar aynı anda zıplayıp havada yine çarpışmasın diye sabırları farklıdır.
    // Havadayken basılı tutmak zararsız; yerdeyken yeni bir basış için önce bırakmak gerekir.
    const jump = wantsJump && !this.jumped[i];
    this.jumped[i] = jump;
    return { left: direction < 0, right: direction > 0, jump };
  }

  private dangerAhead(i: number, p: PlayerState, direction: number): boolean {
    const level = currentLevel(this.driver.game);
    const { platforms, blocks } = this.viewOf(i);
    const probe: Aabb = { x: direction > 0 ? p.x + p.w : p.x - 14, y: p.y, w: 14, h: p.h };
    if (level.spikes.some((s) => overlaps(s, probe))) return true;
    const edge = { x: direction > 0 ? p.x + 6 : p.x + p.w - 10, y: p.y, w: 4, h: level.height };
    const ground = [...level.solids, ...platforms, ...blocks];
    return !ground.some((g) => overlaps(g, edge));
  }
}
