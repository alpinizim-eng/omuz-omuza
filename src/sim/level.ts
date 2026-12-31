import {
  BUTTON_H,
  DROP_SIZE,
  KEY_SIZE,
  MAX_PLAYERS,
  PLATFORM_SPEED,
  PLATFORM_THICKNESS,
  PLAYER_H,
  PLAYER_W,
  TICK_RATE,
  TILE,
} from './constants';
import { overlaps, type Aabb } from './physics';

export interface Point {
  x: number;
  y: number;
}

/** Oyuncu sayısına göre değişebilen değer: tek sayı ya da `{ "2": …, "3": …, "4": … }`. */
export type Scaled = number | Readonly<Record<'2' | '3' | '4', number>>;

/** Platformu neyin yürüttüğü. */
export type PlatformDrive<N = number> =
  /** İki uç arasında durmadan gidip gelir. */
  | { type: 'auto' }
  /** Kanallardan biri açıkken karşı uca gider, kapanınca geri döner. */
  | { type: 'channel'; channels: readonly string[] }
  /** Asansör: üstünde en az bu kadar oyuncu varken karşı uca gider, inince geri döner. */
  | { type: 'riders'; players: N };

/**
 * Haritadaki bir harfin ne olduğu.
 *
 * Düğmeler kanalları açar: aynı kanaldaki düğmelerin HEPSİ basılıyken kanal açıktır.
 * Kapı ve platformlar birden çok kanal dinleyebilir; HERHANGİ BİRİ açıksa çalışırlar.
 *
 * `only` verilirse nesne yalnızca o oyuncu sayılarında vardır; diğerlerinde yeri boş kalır.
 */
export type EntityDef = { only?: readonly number[] } & (
  /** `onlyRight`: yalnızca sağa itilir; sola, duvara dayanıp bölümü kilitleyemez. */
  | { type: 'block'; players: Scaled; onlyRight?: boolean }
  /** `hold` üstünde biri varken, `latch` bir kez basılınca hep, `timed` bırakıldıktan sonra da
   * `seconds` saniye basılı kalır. */
  | { type: 'button'; kind: 'hold' | 'latch'; channel: string }
  | { type: 'button'; kind: 'timed'; channel: string; seconds: number }
  | { type: 'gate'; channels: readonly string[] }
  | {
      type: 'platform';
      axis: 'x' | 'y';
      /** Karşı uca karo cinsinden işaretli uzaklık. */
      travel: number;
      drive: PlatformDrive<Scaled>;
      speed?: number;
    }
  /** Belirli oyuncu sayılarında katı karo; duvar ve kule yüksekliklerini değiştirmek için. */
  | { type: 'tiles' }
  /** Bölümün sürprizini başlatan görünmez alan. */
  | { type: 'surprise' }
);

/** Her bölümün kendine ait şakası. */
export const SURPRISES = [
  'kacan-kapi',
  'uykucu-blok',
  'dusen-ay',
  'hapsiran-anahtar',
  'soylenen-asansor',
  'kiler-kapisi',
  'disko',
  'cicek-diken',
  'sahte-son',
  'kaplumbaga',
  'karanlik',
  'balon-kafa',
] as const;
export type SurpriseKind = (typeof SURPRISES)[number];

/** Savaş Modu'nun mini oyunları. */
export type VersusKind =
  /** Anahtarı en uzun süre taşıyan kazanır. */
  | 'kapmaca'
  /** Basılan zemin çöker; son kalan kazanır. */
  | 'zemin'
  /** Çıkan damlaları en çok toplayan kazanır. */
  | 'damla';

/** Bir bölüm dosyasının (`levels/data/*.json`) içeriği. */
export interface LevelData {
  /** Kayıtlı ilerlemede kullanılır; yayınlandıktan sonra değiştirilmez. */
  id: string;
  name: string;
  /** Bölüm başında görünen ipucu. */
  hint: string;
  surprise: SurpriseKind;
  map: readonly string[];
  legend: Readonly<Record<string, EntityDef>>;
}

export interface BlockDef {
  readonly box: Aabb;
  readonly players: number;
  readonly onlyRight?: boolean | undefined;
}

export interface ButtonDef {
  /** Değince basılan alan. */
  readonly box: Aabb;
  readonly kind: 'hold' | 'latch' | 'timed';
  /** `timed` düğmenin bırakıldıktan sonra basılı kaldığı süre. */
  readonly ticks: number;
  readonly channel: string;
}

export interface GateDef {
  readonly box: Aabb;
  readonly channels: readonly string[];
}

export interface PlatformDef {
  readonly box: Aabb;
  readonly axis: 'x' | 'y';
  /** Karşı uca px cinsinden işaretli uzaklık. */
  readonly travel: number;
  readonly speed: number;
  readonly drive: PlatformDrive;
}

/** Bölümün oyun boyunca değişmeyen verisi. */
export interface Level {
  readonly name: string;
  readonly hint: string;
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly Aabb[];
  /** Karolar ve haritanın iki yanındaki görünmez duvarlar. */
  readonly solids: readonly Aabb[];
  readonly spikes: readonly Aabb[];
  /** Oyuncu sırasına göre başlangıç konumları (kutunun sol üst köşesi). */
  readonly spawns: readonly Point[];
  readonly key: Aabb | null;
  readonly exit: Aabb | null;
  readonly blocks: readonly BlockDef[];
  readonly buttons: readonly ButtonDef[];
  readonly gates: readonly GateDef[];
  readonly platforms: readonly PlatformDef[];
  readonly surprise: { readonly kind: SurpriseKind; readonly area: Aabb } | null;
  /** Basılınca çöken karolar; her biri ayrıdır. */
  readonly crumbles: readonly Aabb[];
  /** Damlaların çıkabileceği yerler (kutunun sol üst köşesi). */
  readonly drops: readonly Point[];
  /** Mini oyunsa türü. */
  readonly versus: VersusKind | null;
  /** Herkes bu alana varınca biter (Sonsuz Mod etapları). */
  readonly finish: Aabb | null;
  /** Soldan yaklaşan rendenin hızı (px/sn); yoksa 0. */
  readonly chaseSpeed: number;
}

const EXIT_H = 60;
const FAR = 100_000;

export interface LevelOptions {
  /** `only` ve oyuncu sayısına göre değişen değerler buna göre seçilir. */
  playerCount?: number;
  hint?: string;
  surprise?: SurpriseKind | null;
  versus?: VersusKind | null;
  /** Tek başına oynanmayan parça; başlangıç yerleri aranmaz. */
  isPiece?: boolean;
}

/** Bölüm dosyasını verilen oyuncu sayısı için kurar. */
export function buildLevel(data: LevelData, playerCount: number): Level {
  const { name, map, legend, hint, surprise } = data;
  return parseLevel(name, map, legend, { playerCount, hint, surprise });
}

/**
 * Metin haritasını bölüme çevirir.
 *
 * `#` katı karo, `.` boşluk, `^` diken, `1`-`4` başlangıçlar, `K` anahtar, `E` çıkış kapısı,
 * `=` basılınca çöken karo, `o` damla yeri.
 * Başka her harf `legend` içinde tanımlanır; aynı harfin karoları tek bir dolu dikdörtgen,
 * yani tek bir nesne oluşturmalıdır.
 */
export function parseLevel(
  name: string,
  rows: readonly string[],
  legend: Readonly<Record<string, EntityDef>> = {},
  {
    playerCount = MAX_PLAYERS,
    hint = '',
    surprise = null,
    versus = null,
    isPiece = false,
  }: LevelOptions = {},
): Level {
  const scaled = (value: Scaled): number =>
    typeof value === 'number' ? value : value[String(playerCount) as '2' | '3' | '4'];
  const fail = (message: string): never => {
    throw new Error(`${name}: ${message}`);
  };
  const cols = rows[0]?.length ?? 0;
  if (cols === 0) fail('harita boş');

  const width = cols * TILE;
  const height = rows.length * TILE;
  const tiles: Aabb[] = [];
  const spikes: Aabb[] = [];
  const spawns: Point[] = [];
  const areas = new Map<string, { box: Aabb; cells: number }>();
  let key: Aabb | null = null;
  let exit: Aabb | null = null;
  let surpriseArea: Aabb | null = null;
  const crumbles: Aabb[] = [];
  const drops: Point[] = [];
  /** Bu oyuncu sayısında bulunmayan ama haritada yeri olan nesneler. */
  const seen = new Set<string>();

  rows.forEach((row, r) => {
    if (row.length !== cols) fail(`${r}. satır ${row.length} karo, ${cols} olmalı`);
    let run: Aabb | null = null;
    [...row].forEach((raw, c) => {
      const def = legend[raw];
      const absent = def?.only !== undefined && !def.only.includes(playerCount);
      if (def && absent) seen.add(raw);
      const ch = absent ? '.' : def?.type === 'tiles' ? '#' : raw;
      const x = c * TILE;
      const y = r * TILE;
      if (ch === '#') {
        // Yan yana karolar tek kutuda birleşir.
        if (run) run.w += TILE;
        else tiles.push((run = { x, y, w: TILE, h: TILE }));
        return;
      }
      run = null;
      if (ch === '.') return;
      if (ch === '^') {
        // Kutu çizimden biraz küçüktür: sıyırıp geçmek öldürmez.
        spikes.push({ x: x + 6, y: y + 20, w: TILE - 12, h: TILE - 20 });
      } else if (ch === '=') {
        crumbles.push({ x, y, w: TILE, h: TILE / 2 });
      } else if (ch === 'o') {
        const inset = (TILE - DROP_SIZE) / 2;
        drops.push({ x: x + inset, y: y + inset });
      } else if (ch === 'K') {
        if (key) fail('birden çok anahtar var');
        const inset = (TILE - KEY_SIZE) / 2;
        key = { x: x + inset, y: y + inset, w: KEY_SIZE, h: KEY_SIZE };
      } else if (ch === 'E') {
        if (exit) fail('birden çok çıkış var');
        exit = { x, y: y + TILE - EXIT_H, w: TILE, h: EXIT_H };
      } else if ('1234'.includes(ch)) {
        const player = Number(ch) - 1;
        if (spawns[player]) fail(`${ch}. oyuncunun iki başlangıcı var`);
        spawns[player] = { x: x + (TILE - PLAYER_W) / 2, y: y + TILE - PLAYER_H };
      } else if (legend[ch]) {
        const area = areas.get(ch);
        if (!area) {
          areas.set(ch, { box: { x, y, w: TILE, h: TILE }, cells: 1 });
          return;
        }
        const { box } = area;
        const left = Math.min(box.x, x);
        box.w = Math.max(box.x + box.w, x + TILE) - left;
        box.x = left;
        box.h = y + TILE - box.y;
        area.cells++;
      } else {
        fail(`bilinmeyen karo "${ch}" (${r}, ${c})`);
      }
    });
  });

  for (let i = 0; i < MAX_PLAYERS && !isPiece; i++) {
    if (!spawns[i]) fail(`${i + 1}. oyuncunun başlangıcı yok`);
  }

  const blocks: BlockDef[] = [];
  const buttons: ButtonDef[] = [];
  const gates: GateDef[] = [];
  const platforms: PlatformDef[] = [];

  for (const [ch, def] of Object.entries(legend)) {
    if (def.type === 'tiles' || seen.has(ch)) continue;
    const area = areas.get(ch);
    if (!area) {
      fail(`"${ch}" tanımlı ama haritada yok`);
      continue;
    }
    const { box, cells } = area;
    if (cells * TILE * TILE !== box.w * box.h) fail(`"${ch}" dolu bir dikdörtgen olmalı`);

    switch (def.type) {
      case 'block':
        // Yanlardan dar: kendi genişliğindeki çukurun üstünden atlamadan içine düşebilsin.
        blocks.push({
          box: { ...box, x: box.x + 2, w: box.w - 4 },
          players: scaled(def.players),
          onlyRight: def.onlyRight,
        });
        break;
      case 'button':
        buttons.push({
          box: { x: box.x + 4, y: box.y + box.h - BUTTON_H, w: box.w - 8, h: BUTTON_H },
          kind: def.kind,
          ticks: def.kind === 'timed' ? Math.round(def.seconds * TICK_RATE) : 0,
          channel: def.channel,
        });
        break;
      case 'gate': {
        // Kapı yukarıdaki yuvasına çekilir; üstü boşsa kapanırken birinin içine girebilirdi.
        const above = { ...box, y: box.y - TILE, h: TILE };
        const cover = tiles
          .filter((s) => overlaps(s, above))
          .reduce((sum, s) => sum + Math.min(s.x + s.w, box.x + box.w) - Math.max(s.x, box.x), 0);
        if (cover < box.w) fail(`"${ch}" kapısının üstü katı karo olmalı`);
        gates.push({ box, channels: def.channels });
        break;
      }
      case 'platform': {
        const thin = { ...box, h: PLATFORM_THICKNESS };
        const travel = def.travel * TILE;
        const path = { ...thin };
        path[def.axis] += Math.min(travel, 0);
        path[def.axis === 'x' ? 'w' : 'h'] += Math.abs(travel);
        if (tiles.some((s) => overlaps(s, path))) fail(`"${ch}" platformunun yolu kapalı`);
        platforms.push({
          box: thin,
          axis: def.axis,
          travel,
          speed: def.speed ?? PLATFORM_SPEED,
          drive:
            def.drive.type === 'riders'
              ? { type: 'riders', players: scaled(def.drive.players) }
              : def.drive,
        });
        break;
      }
      case 'surprise':
        surpriseArea = box;
        break;
      default:
        fail(`"${ch}" için bilinmeyen nesne türü`);
    }
  }

  const listened = [
    ...gates.flatMap((g) => g.channels),
    ...platforms.flatMap((p) => (p.drive.type === 'channel' ? p.drive.channels : [])),
  ];
  for (const channel of listened) {
    if (!buttons.some((b) => b.channel === channel)) fail(`"${channel}" kanalının düğmesi yok`);
  }

  return {
    name,
    hint,
    width,
    height,
    tiles,
    solids: [...tiles, ...sideWalls(width)],
    spikes,
    spawns,
    key,
    exit,
    blocks,
    buttons,
    gates,
    platforms,
    surprise: surprise && surpriseArea ? { kind: surprise, area: surpriseArea } : null,
    crumbles,
    drops,
    versus,
    finish: null,
    chaseSpeed: 0,
  };
}

/** Haritanın iki yanındaki görünmez duvarlar. */
function sideWalls(width: number): Aabb[] {
  return [-TILE, width].map((x) => ({ x, y: -FAR, w: TILE, h: 2 * FAR }));
}

/**
 * Bölümleri soldan sağa tek bölümde birleştirir. Kanal adları parçaya özel olur; aynı parça iki
 * kez gelse bile düğmeleri karışmaz. Başlangıç yerleri ilk parçadan alınır.
 */
export function joinLevels(name: string, hint: string, parts: readonly Level[]): Level {
  const joined = {
    tiles: [] as Aabb[],
    spikes: [] as Aabb[],
    blocks: [] as BlockDef[],
    buttons: [] as ButtonDef[],
    gates: [] as GateDef[],
    platforms: [] as PlatformDef[],
  };
  let offset = 0;
  parts.forEach((part, index) => {
    const dx = offset;
    const move = (box: Aabb): Aabb => ({ ...box, x: box.x + dx });
    const own = (channel: string): string => `${index}:${channel}`;
    for (const tile of part.tiles.map(move)) {
      // Parça sınırında yan yana gelen karolar tek kutu olur; zeminde ek yeri görünmez.
      const left = joined.tiles.find((t) => t.x + t.w === tile.x && t.y === tile.y);
      if (left) left.w += tile.w;
      else joined.tiles.push(tile);
    }
    joined.spikes.push(...part.spikes.map(move));
    joined.blocks.push(...part.blocks.map((b) => ({ ...b, box: move(b.box) })));
    joined.buttons.push(
      ...part.buttons.map((b) => ({ ...b, box: move(b.box), channel: own(b.channel) })),
    );
    joined.gates.push(
      ...part.gates.map((g) => ({ box: move(g.box), channels: g.channels.map(own) })),
    );
    joined.platforms.push(
      ...part.platforms.map((p) => ({
        ...p,
        box: move(p.box),
        drive:
          p.drive.type === 'channel'
            ? { type: 'channel' as const, channels: p.drive.channels.map(own) }
            : p.drive,
      })),
    );
    offset += part.width;
  });
  const first = parts[0]!;
  return {
    ...first,
    ...joined,
    name,
    hint,
    width: offset,
    solids: [...joined.tiles, ...sideWalls(offset)],
  };
}
