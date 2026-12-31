import type { Mode } from '../sim/game';

/** Mesaj biçimi değişince artırılır; eski sekmeyle yeni sekme aynı odaya girmesin. */
export const PROTOCOL_VERSION = 4;

/** Oyun sırasında gönderilebilen hızlı tepki sayısı. */
export const EMOTE_COUNT = 4;
/** Aynı oyuncunun iki tepkisi arasında geçmesi gereken en az süre. */
export const EMOTE_GAP_MS = 400;

export const NAME_MAX = 14;
export const DEFAULT_NAME = 'Misafir';

export type Phase = 'lobby' | 'playing';

export interface RoomPlayer {
  name: string;
  ready: boolean;
  connected: boolean;
  /** Oda sahibine gidiş-dönüş süresi (ms); bilinmiyorsa `null`. */
  ping: number | null;
}

/** Odanın herkesçe görülen durumu. Oyuncu sırası karakteri de belirler; ilk sıra oda sahibidir. */
export interface RoomState {
  code: string;
  phase: Phase;
  /** Her oyun başlatılışında değişir; önceki oyundan kalan paketleri ayıklar. */
  epoch: number;
  players: RoomPlayer[];
  /** Oda sahibinin seçtiği, oynanan ya da başlatılınca açılacak bölüm. */
  levelIndex: number;
  mode: Mode;
  /** Oda sahibinin sekmesi arka planda mı. */
  hostHidden: boolean;
  /** Oda sahibi oyunu herkes için duraklattı. */
  paused: boolean;
}

export type RejectReason = 'full' | 'started' | 'version' | 'replaced';

export type ClientMessage =
  | { type: 'hello'; version: number; token: string; name: string }
  | { type: 'name'; name: string }
  | { type: 'ready'; ready: boolean }
  | { type: 'emote'; emote: number }
  | { type: 'bye' };

export type HostMessage =
  /** `you`: alıcının oyuncu sırası. */
  | { type: 'room'; you: number; room: RoomState }
  | { type: 'emote'; player: number; emote: number }
  | { type: 'reject'; reason: RejectReason }
  | { type: 'bye' };

export function cleanName(name: unknown): string {
  if (typeof name !== 'string') return DEFAULT_NAME;
  const text = name.replace(/[\p{C}\s]+/gu, ' ').trim();
  return [...text].slice(0, NAME_MAX).join('').trim() || DEFAULT_NAME;
}

/** Karşıdan gelen metni mesaja çevirir; biçimi bozuksa `null`. */
export function parseMessage<T extends { type: string }>(text: string): T | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && 'type' in value ? (value as T) : null;
  } catch {
    return null;
  }
}
