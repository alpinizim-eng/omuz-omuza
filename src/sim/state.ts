import {
  CHASE_START_X,
  DROP_COUNT,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLATFORM_WAIT_TICKS,
  PLAYER_H,
  PLAYER_W,
} from './constants';
import type { Level } from './level';
import type { Aabb } from './physics';

/** Hareket edebilen katı cisim. Hızlar px/sn. */
export interface Body extends Aabb {
  vx: number;
  vy: number;
}

/** Yerçekiminden etkilenen, bir şeyin üstünde durabilen gövde. */
export interface Actor extends Body {
  grounded: boolean;
  /**
   * Üstünde durulan gövdenin numarası; karo üstünde ya da havadaysa -1.
   * Numaralar sırayla oyuncular, bloklar, platformlardır.
   */
  standingOn: number;
}

/** Bölüm sonundaki istatistikler. Yeniden denemelerde sıfırlanmaz, birikir. */
export interface PlayerStats {
  deaths: number;
  jumps: number;
  /** Birinin omzunda geçen tick. */
  riding: number;
  /** Ağır blok iterek geçen tick. */
  pushing: number;
}

export interface PlayerState extends Actor {
  facing: -1 | 1;
  coyote: number;
  jumpBuffer: number;
  /** Önceki tick'te zıplama basılı mıydı; basma anını bulmak için. */
  jumpHeld: boolean;
  /** Çıkış kapısından girdi; geri çıkana dek dünyada yer kaplamaz. */
  inside: boolean;
  dead: boolean;
  /** Şu an ağır bir bloğu itiyor; yeterince kişi olmasa da. */
  pushing: boolean;
  /** Mini oyunda elendi; tur bitene dek dünyada yer kaplamaz. */
  out: boolean;
  stats: PlayerStats;
}

export interface BlockState extends Actor {
  /** Şu an iten oyuncu sayısı (gösterge için). */
  pushers: number;
}

export interface PlatformState extends Body {
  /** Karşı uca mı gidiyor, başlangıca mı dönüyor. */
  forward: boolean;
  /** Uçta bekleme ya da asansör sabrı için kalan tick. */
  timer: number;
  /** Üstündeki oyuncu sayısı, omuzda duranlar dahil. */
  riders: number;
}

export interface KeyState extends Aabb {
  /** Taşıyan oyuncu; henüz alınmadıysa -1. */
  holder: number;
  /** Taşıyana hâlihazırda değenler. Anahtar yalnızca yeni bir temasla geçer. */
  contacts: number[];
  cooldown: number;
  used: boolean;
}

/** Mini oyunun puan durumu. */
export interface VersusState {
  /** Kapmacada anahtarla geçen tick, damlada toplanan sayı. */
  scores: number[];
  /** Görünen damlaların `level.drops` içindeki sıraları. */
  items: number[];
  /** Rastgele sayı üretecinin durumu. */
  rng: number;
  /** Turu kazanan; berabere bittiyse ya da sürüyorsa -1. */
  winner: number;
}

export type WorldStatus = 'playing' | 'dead' | 'complete';

/** Tick'ten tick'e değişen her şey. Düz JSON verisi olarak kalmalı. */
export interface WorldState {
  tick: number;
  status: WorldStatus;
  /** `status` son değiştiğinden beri geçen tick. */
  statusTicks: number;
  /** Bölüm kaçıncı kez deneniyor, 1'den başlar. */
  attempt: number;
  /** Bu denemede oynanan tick; bölüm bitince durur ve bitirme süresi olur. */
  time: number;
  players: PlayerState[];
  blocks: BlockState[];
  platforms: PlatformState[];
  /** Kutu, kapının o anki görünen kısmıdır; tam açıkken yüksekliği 0. */
  gates: Aabb[];
  /** `left`: süreli düğmenin kalan tick'i. */
  buttons: { pressed: boolean; left: number }[];
  key: KeyState | null;
  exitOpen: boolean;
  /** Sürprizin başlamasından beri geçen tick; başlamadıysa -1. */
  surprise: number;
  /** Rendenin ağzının x konumu; önünde kalan ölür. Kovalamaca yoksa kullanılmaz. */
  chaser: number;
  /** Çöken karolar: -1 sağlam, 0 düştü, artı ise düşmesine kalan tick. */
  crumbles: number[];
  versus: VersusState | null;
}

/** `seed` yalnızca mini oyunların rastgeleliği içindir. */
export function createWorld(level: Level, playerCount: number, seed = 0): WorldState {
  if (!Number.isInteger(playerCount) || playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    throw new Error(`Oyuncu sayısı ${MIN_PLAYERS}-${MAX_PLAYERS} olmalı: ${playerCount}`);
  }
  const atRest = { vx: 0, vy: 0, grounded: false, standingOn: -1 };
  return {
    tick: 0,
    status: 'playing',
    statusTicks: 0,
    attempt: 1,
    time: 0,
    players: level.spawns.slice(0, playerCount).map(({ x, y }) => ({
      x,
      y,
      w: PLAYER_W,
      h: PLAYER_H,
      ...atRest,
      facing: 1,
      coyote: 0,
      jumpBuffer: 0,
      jumpHeld: false,
      inside: false,
      dead: false,
      pushing: false,
      out: false,
      stats: { deaths: 0, jumps: 0, riding: 0, pushing: 0 },
    })),
    blocks: level.blocks.map(({ box }) => ({ ...box, ...atRest, pushers: 0 })),
    platforms: level.platforms.map(({ box, drive }) => ({
      ...box,
      vx: 0,
      vy: 0,
      forward: false,
      timer: drive.type === 'auto' ? PLATFORM_WAIT_TICKS : 0,
      riders: 0,
    })),
    gates: level.gates.map(({ box }) => ({ ...box })),
    buttons: level.buttons.map(() => ({ pressed: false, left: 0 })),
    key: level.key && { ...level.key, holder: -1, contacts: [], cooldown: 0, used: false },
    exitOpen: level.key === null,
    surprise: -1,
    chaser: CHASE_START_X,
    crumbles: level.crumbles.map(() => -1),
    versus: level.versus && {
      scores: Array.from({ length: playerCount }, () => 0),
      // Arenanın ilk iki damla yeri simetriktir; kimse avantajlı başlamaz.
      items: level.versus === 'damla' ? Array.from({ length: DROP_COUNT }, (_, i) => i) : [],
      rng: seed,
      winner: -1,
    },
  };
}

export function cloneWorld(state: WorldState): WorldState {
  const copy = <T extends object>(items: readonly T[]): T[] => items.map((item) => ({ ...item }));
  return {
    ...state,
    players: state.players.map((p) => ({ ...p, stats: { ...p.stats } })),
    blocks: copy(state.blocks),
    platforms: copy(state.platforms),
    gates: copy(state.gates),
    buttons: copy(state.buttons),
    key: state.key && { ...state.key, contacts: [...state.key.contacts] },
    crumbles: [...state.crumbles],
    versus: state.versus && {
      ...state.versus,
      scores: [...state.versus.scores],
      items: [...state.versus.items],
    },
  };
}

/** Blok ve asansörlerde istenen sayı, oyundaki kişi sayısını aşamaz. */
export function requiredPlayers(wanted: number, state: WorldState): number {
  return Math.min(wanted, state.players.length);
}
