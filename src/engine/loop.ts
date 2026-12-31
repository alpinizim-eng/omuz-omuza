/** Bir karede en fazla bu kadar tick yetiştirilir; fazlası atılır. */
const MAX_STEPS_PER_FRAME = 5;

/** Düzensiz kare sürelerini sabit uzunlukta adımlara çevirir. */
export class FixedStepper {
  private accumulator = 0;

  constructor(private readonly stepMs: number) {}

  /** Geçen süre için `step`i gereken sayıda çağırır, sonraki adıma kalan oranı (0-1) döndürür. */
  advance(elapsedMs: number, step: () => void): number {
    // Sekme arka plandan dönünce oluşan dev boşluk simülasyonu kilitlemesin.
    this.accumulator = Math.min(
      this.accumulator + Math.max(elapsedMs, 0),
      this.stepMs * MAX_STEPS_PER_FRAME,
    );
    // Küçük pay: 60 adet 16,667 ms, yuvarlama yüzünden 59 adım etmesin.
    while (this.accumulator >= this.stepMs - 1e-6) {
      this.accumulator = Math.max(this.accumulator - this.stepMs, 0);
      step();
    }
    return this.accumulator / this.stepMs;
  }
}

/** Ekran bu süredir çizilmediyse sekme arka plandadır; zamanı worker yürütür. */
const FRAME_GAP_MS = 100;

/**
 * Döngüyü başlatır. `render`, iki tick arasında nerede olunduğunu (0-1) alır.
 * Sekme arka plana geçince çizim durur ama `step` çağrılmaya devam eder.
 */
export function startLoop(tickRate: number, step: () => void, render: (alpha: number) => void) {
  const stepper = new FixedStepper(1000 / tickRate);
  let last = performance.now();
  let lastFrame = last;
  let alpha = 0;
  const pump = (now: number): void => {
    if (now <= last) return;
    alpha = stepper.advance(now - last, step);
    last = now;
  };

  const frame = (now: number): void => {
    lastFrame = now;
    pump(now);
    render(alpha);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const ticker = new Worker(new URL('./ticker.worker.ts', import.meta.url), { type: 'module' });
  ticker.onmessage = () => {
    const now = performance.now();
    if (now - lastFrame > FRAME_GAP_MS) pump(now);
  };
}
