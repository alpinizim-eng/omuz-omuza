import { currentLevel, type GameState } from '../sim/game';
import type { Level } from '../sim/level';
import { cloneWorld } from '../sim/world';
import { Animator } from './animator';
import { stepCamera } from './camera';
import { detectEvents, type GameEvent } from './events';
import { Particles } from './particles';
import type { Snapshot } from './renderer';

/** Bölüm değişirken eski sahnenin kapanması ve toplam geçiş süresi (tick). */
export const TRANSITION_CLOSE = 18;
export const TRANSITION_TICKS = 84;

export interface Transition {
  /** Kapanan sahne; ilk açılışta yoktur. */
  from: { level: Level; snapshot: Snapshot } | null;
  tick: number;
}

const MAX_SHAKE = 9;

/**
 * Oyunun ekrana giden hâli: son iki an, kamera ve yalnızca görüntüye ait her şey (animasyon,
 * parçacık, sarsıntı, geçiş). Simülasyona dokunmaz.
 */
export class GameView {
  previous: Snapshot | null = null;
  current: Snapshot | null = null;
  level: Level | null = null;
  levelIndex = 0;
  transition: Transition | null = null;
  readonly animator = new Animator();
  readonly particles = new Particles();
  /** Ayarlardan kapatılabilir. */
  shakeEnabled = true;
  private shakeAmount = 0;
  private scene = '';
  private levelKey = '';

  /**
   * Her tick'ten sonra çağrılır; olan biteni (ses için) döndürür. `session` değişince (menüden
   * oyuna, oyundan oyuna) sahne geçişle açılır.
   */
  push(game: GameState, session: string): GameEvent[] {
    const level = currentLevel(game);
    const world = cloneWorld(game.world);
    const levelKey = `${session}/${game.levelIndex}/${world.players.length}`;
    // Bölüm başında ya da yeniden denemede eski konumlardan kayarak geçilmez, doğrudan oturulur.
    const scene = `${levelKey}/${world.attempt}`;
    const continuing = scene === this.scene ? this.current : null;

    if (levelKey !== this.levelKey) {
      const from = this.current && this.level && { level: this.level, snapshot: this.current };
      this.transition = { from, tick: 0 };
      this.particles.clear();
      this.shakeAmount = 0;
    } else if (this.transition && ++this.transition.tick >= TRANSITION_TICKS) {
      this.transition = null;
    }
    this.scene = scene;
    this.levelKey = levelKey;
    this.level = level;
    this.levelIndex = game.levelIndex;

    const events = continuing ? detectEvents(continuing.world, world, level) : [];
    this.animator.step(world, events);
    this.particles.step();
    for (const event of events) {
      this.particles.react(event);
      this.shake(event);
    }
    // Sonuç ekranı durdukça konfeti sürsün.
    if (world.status === 'complete' && world.statusTicks % 40 === 39) this.particles.confetti(26);
    this.shakeAmount *= 0.87;

    // Kapıdan girenler kadrajı tutmaz; herkes girdiyse kamera olduğu yerde kalır.
    const visible = world.players.filter((p) => !p.inside);
    const boxes = continuing ? visible : world.players;
    this.current = { world, camera: stepCamera(continuing?.camera ?? null, boxes, level) };
    this.previous = continuing ?? this.current;
    return events;
  }

  /** O anki sarsıntı kayması (ekran px'i). */
  get shakeOffset(): { x: number; y: number } {
    if (!this.shakeEnabled || this.shakeAmount < 0.3) return { x: 0, y: 0 };
    const jolt = (): number => (Math.random() * 2 - 1) * this.shakeAmount;
    return { x: jolt(), y: jolt() };
  }

  private shake(event: GameEvent): void {
    const strength =
      event.type === 'death'
        ? 8
        : event.type === 'thud'
          ? 6
          : event.type === 'land' && event.power > 0.85
            ? 2.5
            : event.type === 'exit'
              ? 2
              : 0;
    this.shakeAmount = Math.min(MAX_SHAKE, Math.max(this.shakeAmount, strength));
  }
}
