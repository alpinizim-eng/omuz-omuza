import { EMOTE_TICKS } from '../render/emotes';
import { EMOTE_GAP_MS } from '../net/protocol';
import { TICK_RATE } from '../sim/constants';

const GAP_TICKS = Math.ceil((EMOTE_GAP_MS / 1000) * TICK_RATE);

/** Oyuncuların başında o an görünen tepkiler; her oyuncunun yalnızca sonuncusu durur. */
export class EmoteBoard {
  private readonly shown = new Map<number, { emote: number; age: number }>();
  /** Yeni bir tepki belirince çağrılır (ses için). */
  onShow: (emote: number) => void = () => {};

  show(player: number, emote: number): void {
    this.shown.set(player, { emote, age: 0 });
    this.onShow(emote);
  }

  /** Oyuncu yeniden tepki gönderebilir mi. */
  ready(player: number): boolean {
    return (this.shown.get(player)?.age ?? Infinity) > GAP_TICKS;
  }

  step(): void {
    for (const [player, item] of this.shown) {
      if (++item.age >= EMOTE_TICKS) this.shown.delete(player);
    }
  }

  get active(): { player: number; emote: number; age: number }[] {
    return [...this.shown].map(([player, item]) => ({ player, ...item }));
  }
}
