type Ctx = CanvasRenderingContext2D;

const INK = '#2b1b2e';
const FACE = '#ffd34d';

export interface Emote {
  /** Düğmede ve ekran okuyucuda görünen ad. */
  name: string;
  draw(ctx: Ctx): void;
}

function face(ctx: Ctx, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
}

/** Kendi çizimlerimiz: her cihazda aynı görünür. Merkez (0, 0), yarıçap 14. */
export const EMOTES: readonly Emote[] = [
  {
    name: 'Gülme',
    draw(ctx) {
      face(ctx, FACE);
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(side * 8.5, -6);
        ctx.lineTo(side * 4, -3.5);
        ctx.lineTo(side * 8.5, -1);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 2, 7, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#6fd0ef';
      ctx.beginPath();
      ctx.ellipse(-12, 3, 2.6, 4, 0.5, 0, Math.PI * 2);
      ctx.ellipse(12, 3, 2.6, 4, -0.5, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  {
    name: 'Kalp',
    draw(ctx) {
      ctx.fillStyle = '#ee4b6a';
      ctx.beginPath();
      ctx.moveTo(0, 13);
      ctx.bezierCurveTo(-20, -1, -13, -15, -5.5, -12.5);
      ctx.bezierCurveTo(-2, -11.5, 0, -8, 0, -6);
      ctx.bezierCurveTo(0, -8, 2, -11.5, 5.5, -12.5);
      ctx.bezierCurveTo(13, -15, 20, -1, 0, 13);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-6.5, -6, 2.4, 3.6, 0.6, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  {
    name: 'Şaşkınlık',
    draw(ctx) {
      face(ctx, '#9fd8f5');
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-5, -4, 4.4, 0, Math.PI * 2);
      ctx.arc(5, -4, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-5, -4, 1.6, 0, Math.PI * 2);
      ctx.arc(5, -4, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 6.5, 3.2, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  {
    name: 'Kızgınlık',
    draw(ctx) {
      face(ctx, '#f0704e');
      ctx.beginPath();
      ctx.moveTo(-9, -7);
      ctx.lineTo(-3, -4);
      ctx.moveTo(9, -7);
      ctx.lineTo(3, -4);
      ctx.moveTo(-5.5, 7.5);
      ctx.quadraticCurveTo(0, 2.5, 5.5, 7.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-5, -0.5, 1.9, 0, Math.PI * 2);
      ctx.arc(5, -0.5, 1.9, 0, Math.PI * 2);
      ctx.fill();
    },
  },
];

/** Tepkinin ekranda kaldığı süre. */
export const EMOTE_TICKS = 130;

/** Konuşma balonunun içinde, zıplayarak belirip sönen tepki. (x, y) karakterin tepesidir. */
export function drawEmote(ctx: Ctx, index: number, age: number, x: number, y: number): void {
  const emote = EMOTES[index];
  if (!emote || age < 0 || age >= EMOTE_TICKS) return;
  const t = Math.min(1, age / 12);
  const pop = t < 1 ? 1.25 * Math.sin(t * Math.PI * 0.62) : 1 + Math.sin(age / 7) * 0.04;
  const fade = Math.min(1, (EMOTE_TICKS - age) / 18);
  ctx.save();
  ctx.translate(x, y - 30);
  ctx.scale(pop, pop);
  ctx.globalAlpha = fade;
  ctx.fillStyle = '#fff4e0';
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.moveTo(7, 17);
  ctx.lineTo(0, 29);
  ctx.lineTo(-7, 17);
  ctx.fill();
  emote.draw(ctx);
  ctx.restore();
}

export function drawEmoteIcon(canvas: HTMLCanvasElement, index: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = canvas.width / 32;
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  EMOTES[index]?.draw(ctx);
}
