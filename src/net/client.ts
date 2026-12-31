import type { GameState } from '../sim/game';
import type { PlayerInput } from '../sim/world';
import { decodeFast, encodeInputs, encodePing } from './codec';
import { NetError, type NetErrorCode } from './errors';
import { WOKE_UP_MS, smoothPing } from './host';
import type { Link } from './link';
import { Predictor } from './prediction';
import {
  PROTOCOL_VERSION,
  cleanName,
  parseMessage,
  type ClientMessage,
  type HostMessage,
  type RoomState,
} from './protocol';

const PING_EVERY_MS = 500;
/** Oda sahibinden bu kadar süre haber gelmezse oyun dondurulur ve uyarı çıkar. */
export const STALL_MS = 1200;
/** Bu kadar sessizlikten sonra bağlantı ölmüş sayılıp yeniden kurulur. */
const DEAD_MS = 6000;
/** Yeniden bağlanma denemeleri toplam bu kadar sürer. */
export const RECONNECT_LIMIT_MS = 40_000;
const RETRY_DELAY_MS = 1500;

export type ClientStatus =
  /** İlk bağlantı kuruluyor. */
  | 'connecting'
  | 'connected'
  /** Bağlantı koptu, aynı yere dönülmeye çalışılıyor. */
  | 'reconnecting'
  | 'closed';

/** Odaya katılan oyuncu: girdisini yollar, gelen durumu kendi tahminiyle birleştirir. */
export class ClientRoom {
  status: ClientStatus = 'connecting';
  room: RoomState | null = null;
  /** Oyuncu sırası. */
  you = -1;
  ping: number | null = null;
  error: NetErrorCode | null = null;
  onChange: () => void = () => {};
  /** Başka bir oyuncu tepki gönderince çağrılır. */
  onEmote: (player: number, emote: number) => void = () => {};

  private link: Link | null = null;
  private predictor: Predictor | null = null;
  /** Bağlantı koptuğunda ekranda kalan son görüntü; yenisi gelene dek gösterilir. */
  private frozen: GameState | null = null;
  private lastHeard = 0;
  private lastSnapshot = 0;
  private lastPing = -Infinity;
  private lastUpdate = -Infinity;
  private lostAt = 0;

  /**
   * @param dial Oda sahibine yeni bir bağlantı kurar; kuramazsa `NetError` ile reddeder.
   * @param token Bu sekmeyi tanıtan rastgele metin; kopunca aynı yere dönmeyi sağlar.
   */
  constructor(
    private readonly dial: () => Promise<Link>,
    private name: string,
    private readonly token: string,
    private readonly now: () => number,
  ) {
    void this.connect();
  }

  /** Ekranda gösterilecek dünya; oyun başlamadıysa ya da ilk durum gelmediyse `null`. */
  get game(): GameState | null {
    return this.predictor?.view() ?? this.frozen;
  }

  /**
   * Bağlantı açık görünüyor ama oyun ilerlemiyor. Ping'e yanıt gelmesi yetmez: kısıtlanmış bir
   * sekme mesajları yanıtlayıp dünyayı hesaplayamıyor olabilir.
   */
  get stalled(): boolean {
    const latest = this.predictor ? this.lastSnapshot : this.lastHeard;
    return this.status === 'connected' && this.now() - latest > STALL_MS;
  }

  setName(name: string): void {
    this.name = cleanName(name);
    this.send({ type: 'name', name: this.name });
  }

  setReady(ready: boolean): void {
    this.send({ type: 'ready', ready });
  }

  emote(emote: number): void {
    this.send({ type: 'emote', emote });
  }

  /** Oyunu bir tick ilerletir ve girdiyi yollar. */
  step(input: PlayerInput): void {
    // Haber gelmezken tahmin yürütmek yalnızca yanlış bir dünya gösterir; donup bekleriz.
    if (!this.predictor || !this.room || this.status !== 'connected' || this.stalled) return;
    if (this.room.paused) return;
    this.predictor.tick(input);
    const pending = this.predictor.unacknowledged();
    if (!pending) return;
    // Onaylanmayan her girdi her pakette yinelenir; tek tük kayıp fark edilmez.
    this.link?.sendFast(encodeInputs(this.room.epoch, pending.firstSeq, pending.inputs));
  }

  /** Ping ve kopma denetimi; oyun başlamadan da düzenli çağrılmalı. */
  update(): void {
    const now = this.now();
    if (now - this.lastUpdate > WOKE_UP_MS) this.lastHeard = this.lastSnapshot = now;
    this.lastUpdate = now;
    if (this.status !== 'connected') return;
    if (now - this.lastHeard > DEAD_MS) {
      this.link?.close();
      this.lose();
      return;
    }
    if (now - this.lastPing >= PING_EVERY_MS) {
      this.lastPing = now;
      this.link?.sendFast(encodePing('ping', now));
    }
  }

  leave(): void {
    this.send({ type: 'bye' });
    this.close(null);
  }

  private async connect(): Promise<void> {
    try {
      const link = await this.dial();
      if (this.status === 'closed') {
        link.close();
        return;
      }
      this.attach(link);
    } catch (error) {
      this.dialFailed(error instanceof NetError ? error.code : 'blocked');
    }
  }

  private dialFailed(code: NetErrorCode): void {
    if (this.status === 'closed') return;
    if (this.status === 'connecting') {
      this.close(code);
    } else if (this.now() - this.lostAt > RECONNECT_LIMIT_MS) {
      this.close('host-lost');
    } else {
      setTimeout(() => {
        if (this.status === 'reconnecting') void this.connect();
      }, RETRY_DELAY_MS);
    }
  }

  private attach(link: Link): void {
    this.link = link;
    this.lastHeard = this.now();
    link.onMessage = (text) => {
      if (this.link !== link) return;
      this.lastHeard = this.now();
      const message = parseMessage<HostMessage>(text);
      if (message) this.receive(message);
    };
    link.onFast = (data) => {
      if (this.link === link) this.receiveFast(link, data);
    };
    link.onClose = () => {
      if (this.link === link) this.lose();
    };
    this.status = 'connected';
    this.send({
      type: 'hello',
      version: PROTOCOL_VERSION,
      token: this.token,
      name: this.name,
    });
    this.onChange();
  }

  private receive(message: HostMessage): void {
    switch (message.type) {
      case 'room': {
        const { room, you } = message;
        const newGame = room.epoch !== this.room?.epoch || you !== this.you;
        this.room = room;
        this.you = you;
        if (room.phase === 'lobby') this.predictor = this.frozen = null;
        else if (!this.predictor || newGame) {
          this.predictor = new Predictor(you);
          this.lastSnapshot = this.now();
        }
        this.onChange();
        break;
      }
      case 'emote':
        if (message.player !== this.you) this.onEmote(message.player, message.emote);
        break;
      case 'reject':
        this.close(message.reason);
        break;
      case 'bye':
        this.close('host-left');
        break;
    }
  }

  private receiveFast(link: Link, data: ArrayBuffer): void {
    const packet = decodeFast(data);
    if (!packet) return;
    this.lastHeard = this.now();
    switch (packet.kind) {
      case 'snapshot':
        // Yeni oyunun ilk paketleri, onu duyuran oda mesajından önce gelebilir; yok sayılır.
        if (
          packet.epoch === this.room?.epoch &&
          packet.game.world.players.length === this.room.players.length
        ) {
          this.predictor?.receive(packet);
          this.lastSnapshot = this.lastHeard;
          this.frozen = null;
        }
        break;
      case 'ping':
        link.sendFast(encodePing('pong', packet.time));
        break;
      case 'pong':
        this.ping = smoothPing(this.ping, this.now() - packet.time);
        break;
    }
  }

  /** Bağlantı haber verilmeden koptu. */
  private lose(): void {
    if (this.status !== 'connected') return;
    this.link = null;
    this.ping = null;
    if (!this.room) {
      // Daha odaya alınmadan koptu.
      this.close('blocked');
      return;
    }
    this.status = 'reconnecting';
    this.frozen = this.game;
    this.lostAt = this.now();
    // Sıra numaraları yeni bağlantıda baştan başlar.
    this.predictor = this.predictor && new Predictor(this.you);
    this.onChange();
    void this.connect();
  }

  private close(error: NetErrorCode | null): void {
    if (this.status === 'closed') return;
    this.status = 'closed';
    this.error = error;
    this.link?.close();
    this.link = null;
    this.onChange();
  }

  private send(message: ClientMessage): void {
    this.link?.send(JSON.stringify(message));
  }
}
