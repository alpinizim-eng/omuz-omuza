import { MAX_PLAYERS, MIN_PLAYERS } from '../sim/constants';
import {
  createModeGame,
  goToLevel,
  restartGame,
  stepGame,
  switchGame,
  type GameState,
  type Mode,
} from '../sim/game';
import { NO_INPUT, type PlayerInput } from '../sim/world';
import { decodeFast, encodePing, encodeSnapshot } from './codec';
import { InputQueue } from './inputQueue';
import type { Link } from './link';
import {
  EMOTE_COUNT,
  EMOTE_GAP_MS,
  PROTOCOL_VERSION,
  cleanName,
  parseMessage,
  type ClientMessage,
  type HostMessage,
  type Phase,
  type RejectReason,
  type RoomState,
} from './protocol';

/** Dünya durumu her 2 tick'te bir (saniyede 30) gönderilir. */
const SNAPSHOT_EVERY = 2;
const PAUSED_SNAPSHOT_EVERY = 15;
const PING_EVERY_MS = 500;
const ROOM_EVERY_MS = 1000;
/** Bu süre hiç ses çıkmayan oyuncu kopmuş sayılır. */
export const SILENCE_LIMIT_MS = 8000;
/** İki `update` arası bundan uzunsa bilgisayar ya da sekme uyumuştur. */
export const WOKE_UP_MS = 2000;

interface Slot {
  name: string;
  /** Aynı sekmenin geri döndüğünü tanımak için; diğer oyunculara gönderilmez. */
  token: string;
  ready: boolean;
  ping: number | null;
  /** `null`: kopmuş, yeri bekletiliyor. Oda sahibinin de bağlantısı yoktur (sıra 0). */
  link: Link | null;
  lastHeard: number;
  lastEmote: number;
  queue: InputQueue;
}

/**
 * Odanın sahibi: lobiyi yönetir ve oyunu hesaplayan tek yerdir. Bağlantıların nasıl kurulduğunu
 * ve ekranı bilmez.
 */
export class HostRoom {
  phase: Phase = 'lobby';
  game: GameState | null = null;
  /** Lobi ya da oyuncu bilgisi değişince çağrılır. */
  onChange: () => void = () => {};
  /** Bir oyuncu tepki gönderince (oda sahibi dahil) çağrılır. */
  onEmote: (player: number, emote: number) => void = () => {};

  private epoch = 0;
  private levelIndex = 0;
  private mode: Mode = 'story';
  private hidden = false;
  private paused = false;
  private pausedSteps = 0;
  private lastInputs: PlayerInput[] = [];
  private readonly slots: Slot[];
  private lastPing = -Infinity;
  private lastBroadcast = -Infinity;
  private lastUpdate = -Infinity;
  private closed = false;

  constructor(
    readonly code: string,
    name: string,
    private readonly now: () => number,
    /** Parkur ve mini oyunlar için yeni tohum. */
    private readonly newSeed: () => number = () => Math.floor(Math.random() * 2 ** 32),
  ) {
    this.slots = [this.createSlot(name, '', null)];
    this.slots[0]!.ready = true;
  }

  get state(): RoomState {
    return {
      code: this.code,
      phase: this.phase,
      epoch: this.epoch,
      hostHidden: this.hidden,
      paused: this.paused,
      levelIndex: this.storyLevel,
      mode: this.mode,
      players: this.slots.map((s, i) => ({
        name: s.name,
        ready: s.ready,
        connected: i === 0 || s.link !== null,
        ping: i === 0 ? 0 : s.link && s.ping,
      })),
    };
  }

  get canStart(): boolean {
    return (
      this.phase === 'lobby' &&
      this.slots.length >= MIN_PLAYERS &&
      this.slots.every((s) => s.ready)
    );
  }

  /** Yeni kurulan bağlantıyı devralır; oyuncu kendini tanıtınca odaya alınır. */
  accept(link: Link): void {
    let slot: Slot | null = null;
    link.onMessage = (text) => {
      const message = parseMessage<ClientMessage>(text);
      if (!message || this.closed) return;
      if (message.type === 'hello') {
        if (!slot) slot = this.admit(link, message);
        return;
      }
      if (slot?.link !== link) return;
      slot.lastHeard = this.now();
      switch (message.type) {
        case 'name':
          slot.name = cleanName(message.name);
          break;
        case 'ready':
          if (this.phase === 'lobby') slot.ready = message.ready === true;
          break;
        case 'emote':
          this.emote(this.slots.indexOf(slot), message.emote);
          return;
        case 'bye':
          link.close();
          this.disconnect(slot);
          return;
      }
      this.changed();
    };
    link.onFast = (data) => {
      if (slot?.link === link) this.receiveFast(slot, link, data);
    };
    link.onClose = () => {
      if (slot?.link === link) this.disconnect(slot);
    };
  }

  setName(name: string): void {
    this.slots[0]!.name = cleanName(name);
    this.changed();
  }

  /** Oda sahibinin sekmesi arka plana geçti ya da geri geldi. */
  setHidden(hidden: boolean): void {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    this.changed();
  }

  /** Oyunu herkes için durdurur ya da sürdürür. */
  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.changed();
  }

  /** Tepkiyi herkese iletir; çok sık gelenleri ve tanınmayanları yok sayar. */
  emote(player: number, emote: number): void {
    const slot = this.slots[player];
    if (!slot || this.phase !== 'playing') return;
    if (!Number.isInteger(emote) || emote < 0 || emote >= EMOTE_COUNT) return;
    if (this.now() - slot.lastEmote < EMOTE_GAP_MS) return;
    slot.lastEmote = this.now();
    for (const { link } of this.slots) {
      if (link) send(link, { type: 'emote', player, emote });
    }
    this.onEmote(player, emote);
  }

  start(): void {
    if (!this.canStart) return;
    this.paused = false;
    this.phase = 'playing';
    this.epoch = (this.epoch + 1) % 256;
    this.game = this.createSelected();
    for (const slot of this.slots) slot.queue = new InputQueue();
    this.changed();
  }

  /** Herkesi lobiye döndürür; kopuk oyuncuların yeri boşalır. */
  returnToLobby(): void {
    if (this.phase !== 'playing') return;
    this.levelIndex = this.storyLevel;
    this.phase = 'lobby';
    this.paused = false;
    this.game = null;
    const present = this.slots.filter((s, i) => i === 0 || s.link);
    this.slots.splice(0, this.slots.length, ...present);
    this.slots.forEach((s, i) => (s.ready = i === 0));
    this.changed();
  }

  /** Bölümü seçer: lobideyse başlatılınca açılır, oyun sürüyorsa hemen ona geçilir. */
  selectLevel(levelIndex: number): void {
    this.levelIndex = levelIndex;
    this.mode = 'story';
    if (this.game) goToLevel(this.game, levelIndex);
    this.changed();
  }

  /** Modu seçer: lobideyse başlatılınca, oyun sürüyorsa hemen geçerli olur. */
  selectMode(mode: Mode): void {
    this.levelIndex = this.storyLevel;
    this.mode = mode;
    if (this.game) switchGame(this.game, this.createSelected());
    this.changed();
  }

  /** Oynanan ya da seçili bölüm; başka moddayken en son seçilen. */
  private get storyLevel(): number {
    return this.game?.mode === 'story' ? this.game.levelIndex : this.levelIndex;
  }

  private createSelected(): GameState {
    return createModeGame(this.mode, this.slots.length, this.levelIndex, this.newSeed());
  }

  restartLevel(): void {
    if (this.game) restartGame(this.game);
  }

  nextLevel(): void {
    if (this.game?.mode === 'story') goToLevel(this.game, this.game.levelIndex + 1);
  }

  /** Oyunu bir tick ilerletir ve sırası gelince durumu herkese yollar. */
  step(ownInput: PlayerInput): void {
    if (!this.game || this.closed) return;
    if (this.paused) {
      // Misafirler bağlantıyı kopmuş sanmasın diye aynı durum seyrek de olsa gönderilir.
      if (++this.pausedSteps % PAUSED_SNAPSHOT_EVERY === 0) this.sendSnapshots(this.lastInputs);
      return;
    }
    const inputs = this.slots.map((slot, i) => {
      if (i === 0) return ownInput;
      return slot.link ? slot.queue.next() : NO_INPUT;
    });
    stepGame(this.game, inputs);
    this.lastInputs = inputs;
    if (this.game.world.tick % SNAPSHOT_EVERY === 0) this.sendSnapshots(inputs);
  }

  private sendSnapshots(inputs: readonly PlayerInput[]): void {
    if (!this.game) return;
    for (const { link, queue } of this.slots) {
      link?.sendFast(encodeSnapshot(this.epoch, queue.ack, inputs, this.game));
    }
  }

  /** Ping, sessiz oyuncu denetimi ve oda bilgisi; oyun başlamadan da düzenli çağrılmalı. */
  update(): void {
    if (this.closed) return;
    const now = this.now();
    if (now - this.lastUpdate > WOKE_UP_MS) {
      // Uykuda olan bizdik; bekleyen mesajlar okunmadan kimseyi kopmuş sayma.
      for (const slot of this.slots) slot.lastHeard = now;
    }
    this.lastUpdate = now;
    for (const slot of [...this.slots]) {
      if (slot.link && now - slot.lastHeard > SILENCE_LIMIT_MS) {
        slot.link.close();
        this.disconnect(slot);
      }
    }
    if (now - this.lastPing >= PING_EVERY_MS) {
      this.lastPing = now;
      for (const { link } of this.slots) link?.sendFast(encodePing('ping', now));
    }
    if (now - this.lastBroadcast >= ROOM_EVERY_MS) this.changed();
  }

  /** Odayı kapatır ve herkese haber verir. */
  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const { link } of this.slots) {
      if (!link) continue;
      send(link, { type: 'bye' });
      link.close();
    }
  }

  private createSlot(name: string, token: string, link: Link | null): Slot {
    return {
      name: cleanName(name),
      token,
      ready: false,
      ping: null,
      link,
      lastHeard: this.now(),
      lastEmote: -Infinity,
      queue: new InputQueue(),
    };
  }

  private admit(link: Link, hello: Extract<ClientMessage, { type: 'hello' }>): Slot | null {
    const reject = (reason: RejectReason): null => {
      send(link, { type: 'reject', reason });
      return null;
    };
    if (hello.version !== PROTOCOL_VERSION) return reject('version');

    const slot = this.findReturning(hello.token, cleanName(hello.name));
    if (slot) {
      if (slot.link) {
        // Aynı oyuncu yeni bağlantıyla geldi; eskisi ölmüş ya da başka sekmede kalmış.
        send(slot.link, { type: 'reject', reason: 'replaced' });
        slot.link.close();
      }
      slot.link = link;
      slot.token = hello.token;
      slot.name = cleanName(hello.name);
      slot.lastHeard = this.now();
      slot.ping = null;
      slot.queue = new InputQueue();
      this.changed();
      return slot;
    }

    if (this.phase === 'playing') return reject('started');
    if (this.slots.length >= MAX_PLAYERS) return reject('full');
    const added = this.createSlot(hello.name, hello.token, link);
    this.slots.push(added);
    this.changed();
    return added;
  }

  /**
   * Geri dönen oyuncunun yeri. Önce aynı sekmeye, sonra aynı ada, en son oyunda boş kalan
   * herhangi bir yere bakılır: kodu bilen, kopan arkadaşının yerine de geçebilir.
   */
  private findReturning(token: string, name: string): Slot | undefined {
    const guests = this.slots.slice(1);
    return (
      guests.find((s) => s.token === token) ??
      guests.find((s) => !s.link && s.name === name) ??
      guests.find((s) => !s.link)
    );
  }

  private disconnect(slot: Slot): void {
    slot.link = null;
    slot.ping = null;
    if (this.phase === 'lobby') this.slots.splice(this.slots.indexOf(slot), 1);
    this.changed();
  }

  private receiveFast(slot: Slot, link: Link, data: ArrayBuffer): void {
    const packet = decodeFast(data);
    if (!packet) return;
    slot.lastHeard = this.now();
    switch (packet.kind) {
      case 'inputs':
        if (packet.epoch === this.epoch) slot.queue.receive(packet.firstSeq, packet.inputs);
        break;
      case 'ping':
        link.sendFast(encodePing('pong', packet.time));
        break;
      case 'pong':
        slot.ping = smoothPing(slot.ping, this.now() - packet.time);
        break;
    }
  }

  private changed(): void {
    this.lastBroadcast = this.now();
    const room = this.state;
    this.slots.forEach(({ link }, you) => {
      if (link) send(link, { type: 'room', you, room });
    });
    this.onChange();
  }
}

function send(link: Link, message: HostMessage): void {
  link.send(JSON.stringify(message));
}

/** Tek bir gecikmiş paket göstergeyi zıplatmasın. */
export function smoothPing(previous: number | null, sample: number): number {
  return Math.round(previous === null ? sample : previous + (sample - previous) * 0.3);
}
