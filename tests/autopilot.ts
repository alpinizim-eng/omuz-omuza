import { createGame, currentLevel, stepGame, type GameState } from '../src/sim/game';
import { overlaps, type Aabb } from '../src/sim/physics';
import { NO_INPUT, type PlayerInput, type PlayerState, type WorldState } from '../src/sim/world';
import { expectNoOverlaps } from './helpers';

/** Oyuncunun varmak istediği yer (gövdenin ortası, px); `null` olduğu yerde durur. */
export type Target = number | null;

/** Bölümleri yalnızca tuşlara basarak oynayan basit bot. Dünyayı asla elle değiştirmez. */
export class Autopilot {
  readonly game: GameState;
  private readonly stuck: number[];
  private readonly jumped: boolean[];

  constructor(playerCount: number, levelIndex: number) {
    this.game = createGame(playerCount, levelIndex);
    this.stuck = Array.from({ length: playerCount }, () => 0);
    this.jumped = this.stuck.map(() => false);
  }

  get world(): WorldState {
    return this.game.world;
  }

  center(i: number): number {
    const p = this.world.players[i]!;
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
    const level = currentLevel(this.game);
    stepGame(this.game, inputs);
    if (currentLevel(this.game) === level) expectNoOverlaps(level, this.world);
  }

  /** Verilen oyuncuya zıplama tuşuna bir kez dokundurur. */
  tapJump(player: number): void {
    const jump = this.world.players.map((_, i) => ({ ...NO_INPUT, jump: i === player }));
    this.tick(this.world.players.map(() => NO_INPUT));
    this.tick(jump);
  }

  /** Hedefe yürür; önü tıkalıysa ya da ilerisi tehlikeliyse zıplar. */
  private steer(i: number, target: Target): PlayerInput {
    const p = this.world.players[i]!;
    const distance = target === null ? 0 : target - this.center(i);
    if (Math.abs(distance) < 8) {
      this.stuck[i] = 0;
      this.jumped[i] = false;
      return NO_INPUT;
    }
    const direction = Math.sign(distance);
    this.stuck[i] = Math.abs(p.vx) < 5 ? this.stuck[i]! + 1 : 0;
    const wantsJump = p.grounded && (this.stuck[i]! > 4 + i * 7 || this.dangerAhead(p, direction));
    // Takılanlar aynı anda zıplayıp havada yine çarpışmasın diye sabırları farklıdır.
    // Havadayken basılı tutmak zararsız; yerdeyken yeni bir basış için önce bırakmak gerekir.
    const jump = wantsJump && !this.jumped[i];
    this.jumped[i] = jump;
    return { left: direction < 0, right: direction > 0, jump };
  }

  private dangerAhead(p: PlayerState, direction: number): boolean {
    const level = currentLevel(this.game);
    const probe: Aabb = { x: direction > 0 ? p.x + p.w : p.x - 14, y: p.y, w: 14, h: p.h };
    if (level.spikes.some((s) => overlaps(s, probe))) return true;
    const edge = { x: direction > 0 ? p.x + 6 : p.x + p.w - 10, y: p.y, w: 4, h: level.height };
    const ground = [...level.solids, ...this.world.platforms, ...this.world.blocks];
    return !ground.some((g) => overlaps(g, edge));
  }
}
