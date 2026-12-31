import type { Hud } from '../render/renderer';
import type { GameState, Mode } from '../sim/game';
import { ClientRoom } from '../net/client';
import { HostRoom } from '../net/host';
import { degradeLink, type Link, type NetworkConditions } from '../net/link';
import { randomId } from '../net/randomId';
import { joinRoom, openRoom, type HostPeer } from '../net/peer';
import type { RoomState } from '../net/protocol';
import type { Controls } from './controls';
import { EmoteBoard } from './emoteBoard';
import type { Session } from './session';
import { tabSaved } from './storage';

/** Deneme amaçlı kötü ağ (bkz. `debug.ts`); normalde `null`. */
export type Conditions = NetworkConditions | null;

const now = (): number => performance.now();

function shape(link: Link, conditions: Conditions): Link {
  return conditions ? degradeLink(link, conditions) : link;
}

/** Arayüzün online oturumdan bildiği her şey. */
export interface OnlineSession extends Session {
  readonly room: RoomState | null;
  /** Bu bilgisayardaki oyuncunun sırası. */
  readonly you: number;
  readonly isHost: boolean;
  /** Oyun sırasında gösterilecek uyarı; sorun yoksa `null`. */
  readonly notice: string | null;
  setName(name: string): void;
  readonly emotes: EmoteBoard;
  /** Hızlı tepki gönderir; kendi ekranında hemen görünür. */
  sendEmote(emote: number): void;
}

function hudFor(
  room: RoomState | null,
  you: number,
  hints: Hud['hints'],
  emotes: EmoteBoard,
): Hud {
  return {
    players: (room?.players ?? []).map((p, i) => ({
      name: p.name,
      you: i === you,
      detail: !p.connected ? 'Koptu' : i === 0 ? 'Oda sahibi' : p.ping === null ? '…' : `${p.ping} ms`,
      offline: !p.connected,
    })),
    hints,
    nameTags: true,
    emotes: emotes.active,
  };
}

/** 1-4 tuşları tepki gönderir. */
function emoteOf(code: string): number | null {
  const digit = /^(?:Digit|Numpad)([1-4])$/.exec(code)?.[1];
  return digit ? Number(digit) - 1 : null;
}

/** Kopan arkadaşlar için uyarı. */
function missingNotice(room: RoomState | null): string | null {
  const missing = (room?.players ?? []).filter((p) => !p.connected).map((p) => p.name);
  if (!room || missing.length === 0) return null;
  return `${missing.join(', ')} koptu. ${room.code} koduyla ya da davet linkiyle geri dönebilir.`;
}

const RETURN_NOTICE_MS = 5000;

export class HostSession implements OnlineSession {
  readonly isHost = true;
  readonly you = 0;
  readonly emotes = new EmoteBoard();
  private hiddenSince: number | null = null;
  private returnedAt = -Infinity;

  private constructor(
    readonly host: HostRoom,
    private readonly peer: HostPeer,
    private readonly controls: Controls,
  ) {
    host.onEmote = (player, emote) => this.emotes.show(player, emote);
  }

  /** Yeni oda açar; açamazsa `NetError` atar. */
  static async open(
    name: string,
    controls: Controls,
    conditions: Conditions,
  ): Promise<HostSession> {
    // Kod belli olmadan kimse bağlanamaz; geri çağrı çalıştığında oda hazırdır.
    let host: HostRoom | null = null;
    const peer = await openRoom((link) => host?.accept(shape(link, conditions)));
    host = new HostRoom(peer.code, name, now);
    return new HostSession(host, peer, controls);
  }

  get room(): RoomState {
    return this.host.state;
  }

  get game(): GameState | null {
    return this.host.game;
  }

  get hud(): Hud {
    const story = this.host.game?.mode === 'story';
    const keys = story ? 'R: baştan   N: sonraki   Esc: durdur' : 'R: baştan   Esc: durdur';
    const hints = [`Oda: ${this.host.code}`, keys] as const;
    return hudFor(this.room, 0, hints, this.emotes);
  }

  get notice(): string | null {
    if (now() - this.returnedAt < RETURN_NOTICE_MS) {
      return 'Sekmen arka plandayken oyun sürdü. Oyunu sen yürütüyorsun; bu sekmeyi açık tut.';
    }
    const missing = missingNotice(this.room);
    if (missing) return `${missing} Beklemek istemezsen Esc ile lobiye dön.`;
    if (!this.peer.reachable) {
      return 'Eşleştirme sunucusuna bağlantı koptu. Oyun sürüyor ama yeni katılım şu an olmaz.';
    }
    return null;
  }

  setName(name: string): void {
    this.host.setName(name);
  }

  setHidden(hidden: boolean): void {
    if (!hidden && this.hiddenSince !== null && this.host.phase === 'playing') {
      this.returnedAt = now();
    }
    this.hiddenSince = hidden ? now() : null;
    this.host.setHidden(hidden);
  }

  step(): void {
    this.host.step(this.controls.sampleSingle());
    this.host.update();
    this.emotes.step();
  }

  sendEmote(emote: number): void {
    this.host.emote(0, emote);
  }

  setPaused(paused: boolean): void {
    this.host.setPaused(paused);
  }

  onKey(code: string): void {
    const emote = emoteOf(code);
    if (emote !== null) this.sendEmote(emote);
    if (code === 'KeyR') this.host.restartLevel();
    if (code === 'KeyN') this.host.nextLevel();
  }

  selectLevel(levelIndex: number): void {
    this.host.selectLevel(levelIndex);
  }

  selectMode(mode: Mode): void {
    this.host.selectMode(mode);
  }

  close(): void {
    this.host.close();
    this.peer.close();
  }
}

/** Bu sekmenin kimliği. Sayfa yenilenince korunur, başka sekmeyle paylaşılmaz. */
function tabToken(): string {
  const key = 'omuz-omuza-sekme';
  let token = tabSaved.getItem(key);
  if (!token) tabSaved.setItem(key, (token = randomId()));
  return token;
}

const SLOW_PING_MS = 250;
/** Yavaşlık uyarısı bu kadar görünür; ping zaten hep şeritte yazar. */
const SLOW_NOTICE_MS = 8000;

export class GuestSession implements OnlineSession {
  readonly isHost = false;
  readonly client: ClientRoom;
  private slowSince: number | null = null;
  readonly emotes = new EmoteBoard();

  constructor(
    readonly code: string,
    name: string,
    private readonly controls: Controls,
    conditions: Conditions,
  ) {
    const dial = async (): Promise<Link> => shape(await joinRoom(code), conditions);
    this.client = new ClientRoom(dial, name, tabToken(), now);
    this.client.onEmote = (player, emote) => this.emotes.show(player, emote);
  }

  get room(): RoomState | null {
    return this.client.room;
  }

  get you(): number {
    return this.client.you;
  }

  get game(): GameState | null {
    return this.client.game;
  }

  get hud(): Hud {
    const { ping } = this.client;
    const state = this.client.status === 'connected' ? `Ping: ${ping ?? '…'} ms` : 'Bağlantı yok';
    const hints = [`Oda: ${this.code}   ${state}`, 'Baştan başlatma oda sahibinde   Esc: menü'] as const;
    return hudFor(this.room, this.you, hints, this.emotes);
  }

  get notice(): string | null {
    const { client, room } = this;
    if (client.status === 'reconnecting') {
      return 'Bağlantı koptu. Yeniden bağlanılıyor, yerin duruyor…';
    }
    if (client.stalled) {
      return room?.hostHidden
        ? 'Oda sahibinin sekmesi arka planda ve yanıt vermiyor. Sekmeye dönmesini iste.'
        : 'Oda sahibinden yanıt gelmiyor. Bekleniyor…';
    }
    if (room?.paused) return 'Oda sahibi oyunu duraklattı.';
    if (room?.hostHidden) return 'Oda sahibi başka bir sekmede. Oyun sürüyor.';
    const missing = missingNotice(room);
    if (missing) return missing;
    if ((client.ping ?? 0) <= SLOW_PING_MS) {
      this.slowSince = null;
      return null;
    }
    this.slowSince ??= now();
    if (now() - this.slowSince < SLOW_NOTICE_MS) {
      return `Bağlantın yavaş (${client.ping} ms). Diğer oyuncular geç tepki veriyor gibi görünebilir.`;
    }
    return null;
  }

  setName(name: string): void {
    this.client.setName(name);
  }

  step(): void {
    this.client.step(this.controls.sampleSingle());
    this.client.update();
    this.emotes.step();
  }

  sendEmote(emote: number): void {
    if (!this.emotes.ready(this.you)) return;
    this.emotes.show(this.you, emote);
    this.client.emote(emote);
  }

  /** Misafir oyunu durduramaz; menüsü açıkken oyun sürer. */
  setPaused(): void {}

  onKey(code: string): void {
    const emote = emoteOf(code);
    if (emote !== null) this.sendEmote(emote);
  }

  /** Misafir bölüm seçemez. */
  selectLevel(): void {}

  selectMode(): void {}

  close(): void {
    this.client.leave();
  }
}
