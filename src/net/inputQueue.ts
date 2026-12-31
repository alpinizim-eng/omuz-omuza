import { NO_INPUT, type PlayerInput } from '../sim/world';

/** Kuyruk bundan uzarsa (uzun bir takılmadan sonra) eskiler atılır. */
const MAX_LENGTH = 12;
/** Kuyruğun bu pencere boyunca hiç boşalmayan kısmı gereksiz gecikmedir. */
const WINDOW_TICKS = 60;
/** Girdi bu kadar tick gelmezse oyuncunun tuşları bırakılmış sayılır. */
const RELEASE_TICKS = 30;

/**
 * Oda sahibinin, uzaktaki bir oyuncudan gelen girdileri her tick'e bir tane düşecek şekilde
 * sıraya koyduğu yer. Paketler kaybolsa ya da düzensiz gelse de akış sürer: girdi yoksa sonuncusu
 * tekrarlanır, sonradan biriken fazlalık yavaşça eritilir.
 */
export class InputQueue {
  /** İşlenen (ya da atılan) son girdinin sırası. */
  ack = 0;
  private waiting: { seq: number; input: PlayerInput }[] = [];
  private newest = 0;
  private last: PlayerInput = NO_INPUT;
  private starved = 0;
  private windowTicks = 0;
  private windowMin = Infinity;

  /** Aynı girdi birçok pakette yinelenir; yalnızca yeni olanlar alınır. */
  receive(firstSeq: number, inputs: readonly PlayerInput[]): void {
    inputs.forEach((input, i) => {
      const seq = firstSeq + i;
      if (seq <= this.newest) return;
      this.newest = seq;
      this.waiting.push({ seq, input });
    });
    while (this.waiting.length > MAX_LENGTH) this.dropOldest();
  }

  /** Bu tick'te kullanılacak girdi. */
  next(): PlayerInput {
    const item = this.waiting.shift();
    if (item) {
      this.ack = item.seq;
      this.last = item.input;
      this.starved = 0;
    } else if (++this.starved > RELEASE_TICKS) {
      this.last = NO_INPUT;
    }

    this.windowMin = Math.min(this.windowMin, this.waiting.length);
    if (++this.windowTicks >= WINDOW_TICKS) {
      // Bir girdilik pay, ufak dalgalanmaları karşılamak için bırakılır.
      if (this.windowMin > 1) this.dropOldest();
      this.windowTicks = 0;
      this.windowMin = Infinity;
    }
    return this.last;
  }

  private dropOldest(): void {
    const dropped = this.waiting.shift();
    const next = this.waiting[0];
    if (!dropped) return;
    this.ack = dropped.seq;
    // Atılan girdideki zıplama kaybolmasın.
    if (next && dropped.input.jump) next.input = { ...next.input, jump: true };
  }
}
