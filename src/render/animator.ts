import { DT } from '../sim/constants';
import type { WorldState } from '../sim/state';
import { REST, type Pose } from './characters';
import type { GameEvent } from './events';

interface Motion {
  /** Boydaki yaylanma: 0 normal, eksi ezik, artı uzamış. */
  stretch: number;
  speed: number;
  step: number;
  /** Göz kırpmaya kalan tick. */
  blink: number;
}

const STIFFNESS = 0.16;
const DAMPING = 0.2;
const BLINK_TICKS = 7;

/** Oyuncuların duruşlarını hareketlerinden türetir. Simülasyonu etkilemez. */
export class Animator {
  private motions: Motion[] = [];

  constructor(private readonly random: () => number = Math.random) {}

  step(world: WorldState, events: readonly GameEvent[]): void {
    this.motions = world.players.map(
      (_, i) => this.motions[i] ?? { stretch: 0, speed: 0, step: 0, blink: 60 + i * 37 },
    );
    for (const event of events) {
      if (event.type === 'jump') this.motions[event.player]!.speed += 0.11;
      if (event.type === 'land') this.motions[event.player]!.speed -= 0.07 + 0.16 * event.power;
      if (event.type === 'land') {
        // Omzuna inilen de ezilir.
        const below = this.motions[world.players[event.player]!.standingOn];
        if (below) below.speed -= 0.12;
      }
    }
    world.players.forEach((p, i) => {
      const m = this.motions[i]!;
      const loaded = world.players.some((o) => !o.inside && o.standingOn === i);
      const rest = loaded ? -0.07 : p.grounded ? 0 : Math.min(0.12, Math.abs(p.vy) / 6000);
      m.speed += (rest - m.stretch) * STIFFNESS - m.speed * DAMPING;
      m.stretch = Math.max(-0.38, Math.min(0.32, m.stretch + m.speed));
      // Adım, gidilen yola bağlıdır; ayaklar yerde kaymaz.
      const moving = p.grounded && Math.abs(p.vx) > 15;
      m.step = moving || p.pushing ? m.step + (Math.abs(p.vx) + (p.pushing ? 60 : 0)) * DT * 0.13 : 0;
      if (--m.blink < 0) m.blink = 90 + this.random() * 200;
    });
  }

  pose(world: WorldState, index: number): Pose {
    const p = world.players[index]!;
    const m = this.motions[index];
    if (!m) return { ...REST, facing: p.facing };
    const someoneDied = world.status === 'dead';
    const running = p.grounded && Math.abs(p.vx) > 15;
    const strain = p.pushing;
    return {
      scaleY: 1 + m.stretch,
      scaleX: 1 - m.stretch * 0.75,
      tilt: strain
        ? p.facing * (0.2 + Math.sin(world.tick * 1.3) * 0.02)
        : running
          ? p.facing * 0.07
          : 0,
      lift: running ? Math.abs(Math.sin(m.step)) * 1.5 : 0,
      step: m.step,
      airborne: !p.grounded,
      arms: strain ? 'push' : 'idle',
      mood: someoneDied ? 'shock' : strain ? 'strain' : m.blink < BLINK_TICKS ? 'blink' : 'normal',
      facing: p.facing,
      look: p.grounded ? 0 : Math.sign(p.vy),
      loaded: world.players.some((o) => !o.inside && o.standingOn === index),
    };
  }
}

/** Sevinç dansı; bölüm sonunda ve menüde kullanılır. Her karakterin ritmi biraz farklıdır. */
export function dancePose(tick: number, index: number): Pose {
  const beat = tick / 8 + index * 0.9;
  const hop = Math.abs(Math.sin(beat));
  return {
    ...REST,
    lift: hop * 9,
    scaleY: 1 + (hop - 0.45) * 0.2,
    scaleX: 1 - (hop - 0.45) * 0.16,
    tilt: Math.sin(beat) * 0.14,
    step: beat,
    airborne: hop > 0.35,
    arms: 'up',
    mood: 'joy',
    facing: Math.sin(beat / 2) > 0 ? 1 : -1,
  };
}
