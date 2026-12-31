import { cloneGame, stepGame, type GameState } from '../sim/game';
import type { Aabb } from '../sim/physics';
import type { PlayerInput, WorldState } from '../sim/world';
import type { SnapshotPacket } from './codec';

/** Görsel hatanın her tick kalan oranı: kendi karakterin çabuk, diğerleri yumuşak düzelir. */
const OWN_DECAY = 0.75;
const OTHER_DECAY = 0.9;
/** Bundan büyük fark düzeltme değil ışınlanmadır; kaydırılarak kapatılmaz. */
const TELEPORT = 200;
/** Onay bekleyen en çok girdi; bir pakete sığan üst sınırdır. */
export const MAX_PENDING = 90;

interface Offset {
  x: number;
  y: number;
}

/**
 * Misafirin ekranında gösterilen dünya. Oda sahibinden gelen son durumun üstüne henüz
 * onaylanmamış kendi girdilerini yeniden oynatır; böylece kendi karakteri tuşa anında uyar ve
 * herkes aynı zaman diliminde durur (omuzdaki arkadaş havada görünmez). Diğerlerinin son bilinen
 * tuşları sürüyor varsayılır; tahmin tutmazsa fark birkaç kareye yayılarak kapatılır.
 */
export class Predictor {
  private game: GameState | null = null;
  private pending: { seq: number; input: PlayerInput }[] = [];
  private seq = 0;
  private inputs: PlayerInput[] = [];
  private offsets: Offset[] = [];
  private newestTick = -1;

  constructor(private readonly me: number) {}

  /** Oda sahibinden gelen durumu işler. Eskimiş paketleri yok sayar. */
  receive(packet: SnapshotPacket): boolean {
    if (packet.game.world.tick <= this.newestTick) return false;
    this.newestTick = packet.game.world.tick;
    const before = this.view();

    this.inputs = packet.inputs;
    this.game = packet.game;
    this.pending = this.pending.filter(({ seq }) => seq > packet.ack);
    for (const { input } of this.pending) this.advance(input);

    this.absorb(before);
    return true;
  }

  /** Kendi girdisiyle bir tick ilerler. */
  tick(input: PlayerInput): void {
    this.pending.push({ seq: ++this.seq, input });
    if (this.pending.length > MAX_PENDING) this.pending.shift();
    this.advance(input);
    this.offsets.forEach((o, i) => {
      const decay = i === this.me ? OWN_DECAY : OTHER_DECAY;
      o.x = Math.abs(o.x) < 0.05 ? 0 : o.x * decay;
      o.y = Math.abs(o.y) < 0.05 ? 0 : o.y * decay;
    });
  }

  /** Oda sahibine gönderilecek, henüz onaylanmamış girdiler. */
  unacknowledged(): { firstSeq: number; inputs: PlayerInput[] } | null {
    const first = this.pending[0];
    return first ? { firstSeq: first.seq, inputs: this.pending.map((p) => p.input) } : null;
  }

  /** Yumuşatılmış, ekranda gösterilecek durum. */
  view(): GameState | null {
    if (!this.game) return null;
    const view = cloneGame(this.game);
    const { world } = view;
    movingParts(world).forEach((part, i) => {
      const offset = this.offsets[i];
      if (!offset) return;
      part.x += offset.x;
      part.y += offset.y;
    });
    return view;
  }

  private advance(input: PlayerInput): void {
    if (!this.game) return;
    const inputs = this.inputs.map((known, i) => (i === this.me ? input : known));
    stepGame(this.game, inputs);
  }

  /** Ekrandaki görüntü sıçramasın diye eski görüntüyle yeni tahminin farkını saklar. */
  private absorb(before: GameState | null): void {
    const game = this.game!;
    const sameAttempt =
      before !== null &&
      before.mode === game.mode &&
      before.levelIndex === game.levelIndex &&
      before.run?.seed === game.run?.seed &&
      before.match?.seed === game.match?.seed &&
      before.world.attempt === game.world.attempt &&
      before.world.players.length === game.world.players.length;
    const shown = sameAttempt ? movingParts(before.world) : [];
    this.offsets = movingParts(game.world).map((part, i) => {
      const old = shown[i];
      if (!old) return { x: 0, y: 0 };
      const offset = { x: old.x - part.x, y: old.y - part.y };
      return Math.hypot(offset.x, offset.y) > TELEPORT ? { x: 0, y: 0 } : offset;
    });
  }
}

/** Yumuşatılan her şey; sıra hep aynıdır ve oyuncularla başlar. */
function movingParts(world: WorldState): Aabb[] {
  return [
    ...world.players,
    ...world.blocks,
    ...world.platforms,
    ...(world.key ? [world.key] : []),
  ];
}
