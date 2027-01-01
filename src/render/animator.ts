import { DT, PLAYER_H } from '../sim/constants';
import type { PlayerState, WorldState } from '../sim/state';
import { CHARACTERS } from './characters';
import type { GameEvent } from './events';
import { clamp, lerp } from './geom';
import { act, blend, type Action, type Rig, type Who } from './rig';

/** Hedefini gecikmeyle izleyen yay. */
class Spring {
  private speed = 0;

  constructor(
    public value: number,
    private readonly stiffness: number,
    private readonly damping: number,
  ) {}

  follow(target: number): number {
    this.speed += ((target - this.value) * this.stiffness - this.speed * this.damping) * DT;
    this.value += this.speed * DT;
    return this.value;
  }
}

/** Bir oyuncunun görüntüye ait geçmişi. */
interface Motion {
  /** Boydaki yaylanma: 0 normal, eksi ezik, artı uzamış. */
  stretch: number;
  speed: number;
  step: number;
  turn: number;
  load: number;
  action: Action;
  /** Harekete başlayalı geçen tick. */
  ticks: number;
  /** Başın ardından sürüklenen yapraklar: dipten uca üç halka ve dikey gecikme. */
  chain: [Spring, Spring, Spring];
  drop: Spring;
  /** Geçişi süren duruş ve üstüne yaylanma eklenmiş, çizilen hâli. */
  pose: Rig;
  rig: Rig;
}

const STIFFNESS = 0.16;
const DAMPING = 0.2;
/** Bir tick'te bundan uzağa giden ışınlanmıştır (px); yapraklar savrulmaz. */
const TELEPORT = 60;
/** Duruşlar arası geçiş: her tick kalan farkın bu kadarı alınır. */
const EASE = 0.42;

/**
 * Oyuncuların duruşlarını dünyanın durumundan türetir; simülasyonu etkilemez. Hareketin kendisi
 * `rig.ts`tedir, burada geçmişe bağlı olanlar eklenir: yaylanma, geçişler, geciken yapraklar.
 */
export class Animator {
  private motions: Motion[] = [];
  private attempt = -1;

  step(world: WorldState, events: readonly GameEvent[]): void {
    if (world.attempt !== this.attempt || world.players.length !== this.motions.length) {
      this.attempt = world.attempt;
      this.motions = world.players.map((p, i) => begin(i as Who, p));
    }
    for (const event of events) {
      if (event.type === 'jump') this.motions[event.player]!.speed += 0.11;
      if (event.type === 'land') {
        this.motions[event.player]!.speed -= 0.07 + 0.16 * event.power;
        // Omzuna inilen de ezilir.
        const below = this.motions[world.players[event.player]!.standingOn];
        if (below) below.speed -= 0.12;
      }
    }
    world.players.forEach((_, i) => this.advance(world, i));
  }

  /** Çizilecek duruş. */
  rig(index: number): Rig {
    return this.motions[index]?.rig ?? act(index as Who, { action: 'idle', time: 0 });
  }

  /**
   * Omza basanın, altındakinin o anki boyuna göre dikey kayması (px, eksi yukarı). Kulede
   * alttakilerin hepsi birikir: kimse havada durmaz, kimse aşağıdakine gömülmez.
   */
  rise(world: WorldState, index: number): number {
    const p = world.players[index]!;
    const below = world.players[p.standingOn];
    const motion = this.motions[p.standingOn];
    if (!below || !motion || below.inside || below.out || p.dead) return 0;
    const { size, crown } = CHARACTERS[p.standingOn]!;
    const top = (crown * motion.rig.sy + motion.rig.lift) * size;
    // Ağırlık tam binene dek aradaki fark kapanır.
    return clamp((PLAYER_H - top) * motion.load, -6, 12) + this.rise(world, p.standingOn);
  }

  private advance(world: WorldState, i: number): void {
    const p = world.players[i]!;
    const m = this.motions[i]!;
    const who = i as Who;
    const loaded = world.players.some((o) => !o.inside && !o.out && !o.dead && o.standingOn === i);
    const moving = p.grounded && Math.abs(p.vx) > 15;
    const action: Action = p.dead
      ? 'dead'
      : world.status === 'dead'
        ? 'shock'
        : p.pushing
          ? 'push'
          : !p.grounded
            ? 'air'
            : moving
              ? 'run'
              : 'idle';
    m.ticks = action === m.action ? m.ticks + 1 : 0;
    const changed = action !== m.action;
    m.action = action;
    // Adım, gidilen yola bağlıdır; ayaklar yerde kaymaz.
    m.step = moving || p.pushing ? m.step + (Math.abs(p.vx) + (p.pushing ? 60 : 0)) * DT * 0.11 : 0;
    m.turn += (p.facing - m.turn) * 0.4;
    m.load += (Number(loaded) - m.load) * 0.35;

    const target = act(who, {
      action,
      time: p.dead ? world.statusTicks * DT : m.ticks * DT,
      step: m.step,
      fall: clamp(p.vy / 600, -1, 1),
    });
    if (m.load > 0.01 && action !== 'dead') carry(target, m.load);
    // Ölüm ve donakalma ansızındır; kalan geçişler yumuşar.
    const snap = action === 'dead' || (changed && action === 'shock');
    m.pose = blend(m.pose, target, snap ? 1 : EASE);

    const rest = loaded ? -0.05 : p.grounded ? 0 : Math.min(0.12, Math.abs(p.vy) / 6000);
    m.speed += (rest - m.stretch) * STIFFNESS - m.speed * DAMPING;
    m.stretch = clamp(m.stretch + m.speed, -0.36, 0.3);
    const rig = { ...m.pose, turn: m.turn, load: m.load };
    rig.shadow = p.grounded && !p.dead && !world.players[p.standingOn];
    if (action !== 'dead') {
      const { size, crown } = CHARACTERS[who]!;
      // Omzunda biri varken tepesi tam çarpışma kutusunun üstüne gelir.
      rig.sy *= lerp(1, PLAYER_H / (size * crown), m.load) * (1 + m.stretch);
      rig.sx *= 1 - m.stretch * 0.75;
    }
    trail(m, rig, p);
    m.rig = rig;
  }
}

/** Başın dünyadaki yeri (çizim birimi). */
function headOf(rig: Rig, p: PlayerState): [number, number] {
  const { size } = CHARACTERS[rig.who]!;
  const reach = 100 * rig.sy;
  return [p.x / size + Math.sin(rig.tilt) * reach * rig.turn, p.y / size - rig.lift - Math.cos(rig.tilt) * reach];
}

/** Yapraklar başı geriden izler; uçtaki halka bir öncekinden de geç kalır. */
function trail(m: Motion, rig: Rig, p: PlayerState): void {
  const [x, y] = headOf(rig, p);
  const { chain, drop } = m;
  if (Math.hypot(x - chain[0].value, y - drop.value) * CHARACTERS[rig.who]!.size > TELEPORT) {
    m.chain = springs(x);
    m.drop = new Spring(y, 150, 8);
    return;
  }
  const facing = rig.turn < 0 ? -1 : 1;
  let ahead = x;
  const lags = chain.map((spring) => {
    const lag = spring.follow(ahead) - ahead;
    ahead = spring.value;
    return clamp(lag * 0.014 * facing, -0.8, 0.8);
  });
  rig.sway = lags as Rig['sway'];
  rig.flare = clamp((drop.follow(y) - y) * 0.012, -0.9, 0.9);
}

const springs = (x: number): Motion['chain'] => [new Spring(x, 170, 9), new Spring(x, 120, 7), new Spring(x, 85, 5.5)];

function begin(who: Who, p: PlayerState): Motion {
  const rig = act(who, { action: 'idle', time: 0 });
  const [x, y] = headOf(rig, p);
  return {
    stretch: 0,
    speed: 0,
    step: 0,
    turn: p.facing,
    load: 0,
    action: 'idle',
    ticks: 0,
    chain: springs(x),
    drop: new Spring(y, 150, 8),
    pose: rig,
    rig: { ...rig, turn: p.facing },
  };
}

/** Omzunda biri varken: dimdik durur, üsttekinin ayaklarını tutar, yukarı bakıp zorlanır. */
function carry(rig: Rig, load: number): void {
  const { crown } = CHARACTERS[rig.who]!;
  rig.tilt *= 1 - load;
  rig.lift *= 1 - load * 0.5;
  rig.mark = null;
  if (rig.action === 'push') return;
  const reach = rig.who === 0 ? 35 : 31;
  rig.hands = blend(rig.hands, [[-reach, 4 - crown], [reach, 4 - crown]], load);
  rig.look = blend(rig.look, [0.5, -2.2], load);
  rig.brows = blend(rig.brows, [{ lift: 3, angle: 0.3 }, { lift: 3, angle: 0.3 }], load * 0.7);
  if (rig.who === 2) rig.lids = blend(rig.lids, [0.35, 0.45], load);
}
