/** Mesaj biçimi değişince artırılır; eski sekmeyle yeni sekme aynı odaya girmesin. */
export const PROTOCOL_VERSION = 2;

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
  /** Oda sahibinin sekmesi arka planda mı. */
  hostHidden: boolean;
}

export type RejectReason = 'full' | 'started' | 'version' | 'replaced';

export type ClientMessage =
  | { type: 'hello'; version: number; token: string; name: string }
  | { type: 'name'; name: string }
  | { type: 'ready'; ready: boolean }
  | { type: 'bye' };

export type HostMessage =
  /** `you`: alıcının oyuncu sırası. */
  | { type: 'room'; you: number; room: RoomState }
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
