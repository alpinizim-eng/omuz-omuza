import {
  CRUMBLE_STORM_EVERY,
  CRUMBLE_STORM_TICKS,
  CRUMBLE_TICKS,
  DROP_GOAL,
  DROP_SIZE,
  KEY_HOLD_GOAL,
  ROUND_LIMIT_TICKS,
} from './constants';
import { presentPlayers } from './mechanisms';
import type { Scene } from './motion';
import { EPS, overlaps, overlapsX } from './physics';
import { nextRandom } from './random';
import type { VersusState } from './state';

/** Mini oyunu bir tick ilerletir; tur bittiyse `true` döndürür ve kazananı yazar. */
export function stepVersus(scene: Scene): boolean {
  const { level, state } = scene;
  const { versus } = state;
  if (!versus) return false;
  switch (level.versus) {
    case 'kapmaca':
      return stepKeepAway(scene, versus);
    case 'damla':
      return stepDrops(scene, versus);
    case 'zemin':
      return stepCrumbles(scene, versus);
    default:
      return false;
  }
}

/** Puanı hedefe ulaşan kazanır; süre dolduysa tek başına önde olan. */
function decide({ state }: Scene, versus: VersusState, goal: number): boolean {
  const best = Math.max(...versus.scores);
  if (best < goal && state.time < ROUND_LIMIT_TICKS) return false;
  const leaders = versus.scores.flatMap((score, i) => (score === best ? [i] : []));
  versus.winner = leaders.length === 1 ? leaders[0]! : -1;
  return true;
}

function stepKeepAway(scene: Scene, versus: VersusState): boolean {
  const holder = scene.state.key?.holder ?? -1;
  if (holder !== -1) versus.scores[holder]!++;
  return decide(scene, versus, KEY_HOLD_GOAL);
}

function stepDrops(scene: Scene, versus: VersusState): boolean {
  const { level, state } = scene;
  const players = presentPlayers(scene);
  // Aynı anda değenlerden hep aynı oyuncu kazanmasın.
  const first = state.tick % players.length;
  const order = [...players.slice(first), ...players.slice(0, first)];
  versus.items.forEach((spot, k) => {
    const box = { ...level.drops[spot]!, w: DROP_SIZE, h: DROP_SIZE };
    const taker = order.find(({ p }) => overlaps(p, box));
    if (!taker) return;
    versus.scores[taker.i]!++;
    const free = level.drops.map((_, i) => i).filter((i) => !versus.items.includes(i));
    versus.items[k] = free[roll(versus, free.length)]!;
  });
  return decide(scene, versus, DROP_GOAL);
}

function stepCrumbles(scene: Scene, versus: VersusState): boolean {
  const { level, state } = scene;
  const players = presentPlayers(scene);
  level.crumbles.forEach((box, i) => {
    const left = state.crumbles[i]!;
    if (left > 0) {
      state.crumbles[i] = left - 1;
    } else if (left < 0) {
      const stepped = players.some(
        ({ p }) => p.grounded && Math.abs(p.y + p.h - box.y) <= EPS && overlapsX(p, box),
      );
      if (stepped) state.crumbles[i] = CRUMBLE_TICKS;
    }
  });
  if (state.time > CRUMBLE_STORM_TICKS && state.time % CRUMBLE_STORM_EVERY === 0) {
    const intact = state.crumbles.flatMap((left, i) => (left < 0 ? [i] : []));
    if (intact.length > 0) state.crumbles[intact[roll(versus, intact.length)]!] = CRUMBLE_TICKS;
  }

  if (players.length > 1) return false;
  versus.winner = players[0]?.i ?? -1;
  return true;
}

/** 0 ile `count - 1` arası rastgele sıra. */
function roll(versus: VersusState, count: number): number {
  const { value, state } = nextRandom(versus.rng);
  versus.rng = state;
  return Math.floor(value * count);
}
