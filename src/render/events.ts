import type { Level } from '../sim/level';
import { exitBox } from '../sim/mechanisms';
import type { WorldState } from '../sim/state';

/** Bir tick'te olan, ses ya da efekt gerektiren şey. Konumlar dünya koordinatıdır. */
export type GameEvent =
  | { type: 'jump' | 'step' | 'strain' | 'enter' | 'leave'; player: number; x: number; y: number }
  /** `power`: 0 (hafif) - 1 (en hızlı düşüş). */
  | { type: 'land'; player: number; x: number; y: number; power: number }
  | { type: 'death'; player: number; x: number; y: number; fell: boolean }
  | { type: 'button'; pressed: boolean; x: number; y: number }
  | { type: 'gate'; opening: boolean }
  | { type: 'key'; x: number; y: number; first: boolean }
  | { type: 'exit'; x: number; y: number }
  | { type: 'slide' | 'thud'; x: number; y: number }
  | { type: 'surprise' | 'complete' };

/** Koşarken ve iterken seslerin tekrarlanma aralığı (tick). */
const STEP_EVERY = 13;
const SLIDE_EVERY = 9;
const STRAIN_EVERY = 45;

/**
 * İki ardışık durumu karşılaştırıp olan biteni çıkarır. Simülasyon olay üretmez; böylece online'da
 * misafir de ek veri almadan aynı sesleri ve efektleri görür.
 */
export function detectEvents(before: WorldState, after: WorldState, level: Level): GameEvent[] {
  if (before.attempt !== after.attempt || before.players.length !== after.players.length) return [];
  const events: GameEvent[] = [];
  const { tick } = after;

  after.players.forEach((p, player) => {
    const old = before.players[player]!;
    const x = p.x + p.w / 2;
    const y = p.y + p.h;
    const at = { player, x, y };
    if (p.dead && !old.dead) {
      events.push({ type: 'death', ...at, fell: p.y > level.height });
      return;
    }
    if (p.inside !== old.inside) {
      events.push({ type: p.inside ? 'enter' : 'leave', ...at });
      return;
    }
    if (p.inside || after.status !== 'playing') return;
    if (p.stats.jumps > old.stats.jumps) events.push({ type: 'jump', ...at });
    if (p.grounded && !old.grounded && old.vy > 120) {
      events.push({ type: 'land', ...at, power: Math.min(1, old.vy / 900) });
    }
    if (p.grounded && Math.abs(p.vx) > 60 && !p.pushing && (tick + player * 3) % STEP_EVERY === 0) {
      events.push({ type: 'step', ...at });
    }
    if (p.pushing && (!old.pushing || (tick + player * 11) % STRAIN_EVERY === 0)) {
      events.push({ type: 'strain', ...at });
    }
  });

  after.buttons.forEach((b, i) => {
    if (b.pressed === before.buttons[i]?.pressed) return;
    const { box } = level.buttons[i]!;
    events.push({ type: 'button', pressed: b.pressed, x: box.x + box.w / 2, y: box.y });
  });

  after.gates.forEach((g, i) => {
    const full = level.gates[i]!.box.h;
    const old = before.gates[i]!;
    // Yalnızca hareketin başladığı an.
    if (g.h < old.h && old.h === full) events.push({ type: 'gate', opening: true });
    if (g.h > old.h && old.h === 0) events.push({ type: 'gate', opening: false });
  });

  after.blocks.forEach((b, i) => {
    const old = before.blocks[i]!;
    const at = { x: b.x + b.w / 2, y: b.y + b.h };
    if (b.grounded && !old.grounded && old.vy > 100) events.push({ type: 'thud', ...at });
    if (b.vx !== 0 && tick % SLIDE_EVERY === 0) events.push({ type: 'slide', ...at });
  });

  if (after.key && before.key && after.key.holder !== before.key.holder) {
    const { x, y, w, h } = after.key;
    const first = before.key.holder === -1;
    events.push({ type: 'key', x: x + w / 2, y: y + h / 2, first });
  }
  if (after.exitOpen && !before.exitOpen) {
    const exit = exitBox(level, after);
    if (exit) events.push({ type: 'exit', x: exit.x + exit.w / 2, y: exit.y + exit.h / 2 });
  }
  if (after.surprise >= 0 && before.surprise < 0) events.push({ type: 'surprise' });
  if (after.status === 'complete' && before.status !== 'complete') events.push({ type: 'complete' });
  return events;
}
