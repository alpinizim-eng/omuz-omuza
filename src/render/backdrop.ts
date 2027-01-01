import { VIEW_H, VIEW_W } from './camera';
import { ellipse, fill, noise, type Ctx } from './geom';
import { INK, bake } from './ink';

/**
 * Bostanın arkası: turkuaz bir akşam, ayın çevresinde düz halkalar, şeftali rengi ufuk bulutları ve
 * tepeler. Karakterlerin dört rengi de bu zeminde seçilsin diye arkada kırmızı, turuncu, mor ve sarı
 * kullanılmaz; arkadakilerin konturu da öndekilerden ince ve soluktur.
 */
export const MOON_HOME = { x: VIEW_W * 0.42, y: VIEW_H * 0.3 };

const SCREEN = { x: 0, y: 0, w: VIEW_W, h: VIEW_H };

/** Omuz omuza dizilmiş dairelerden tek parça bulut ya da tepe sırası. */
function humps(ctx: Ctx, from: number, to: number, y: number, gap: number, radius: number, vary: number): void {
  ctx.beginPath();
  ctx.moveTo(from, VIEW_H + 20);
  for (let i = 0, x = from; x <= to; i++, x += gap) {
    const r = radius + (noise(i + radius) - 0.5) * vary;
    ctx.ellipse(x + gap / 2, y, gap * 0.62, r, 0, Math.PI, Math.PI * 2);
  }
  ctx.lineTo(to + gap, VIEW_H + 20);
  ctx.closePath();
}

function cloud(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  const puffs = [
    [-46, 0, 26],
    [-14, -14, 34],
    [26, -6, 28],
    [56, 4, 18],
  ] as const;
  for (const [color, lower] of [['#8ecfc4', 0], ['#c9eadb', -6]] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [px, py, r] of puffs) {
      ctx.moveTo(px + r, py + lower);
      ctx.arc(px, py + lower, lower ? r - 3 : r, 0, Math.PI * 2);
    }
    ctx.rect(-58, lower, 118, 18);
    ctx.fill();
  }
  ctx.restore();
}

function drawSky(ctx: Ctx): void {
  ctx.fillStyle = '#2c8494';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const { x, y } = MOON_HOME;
  for (const [radius, color] of [
    [620, '#3593a0'],
    [450, '#43a4ab'],
    [295, '#56b5b4'],
    [165, '#74c8bd'],
  ] as const) {
    fill(ctx, ellipse(x, y, radius, radius * 0.94, 90), color);
  }
  ctx.fillStyle = '#d8f2e2';
  for (let i = 0; i < 26; i++) {
    const [sx, sy] = [noise(i) * VIEW_W, 70 + noise(i + 50) * 290];
    if (Math.hypot(sx - x, sy - y) < 180) continue;
    const r = 2 + noise(i + 90) * 3.4;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const reach = k % 2 ? r * 0.36 : r;
      ctx.lineTo(sx + Math.cos((k * Math.PI) / 4) * reach, sy + Math.sin((k * Math.PI) / 4) * reach);
    }
    ctx.fill();
  }
  cloud(ctx, 190, 205, 1.1);
  cloud(ctx, 985, 165, 1.35);
  cloud(ctx, 1180, 330, 0.8);
  cloud(ctx, 365, 380, 0.7);
  for (const [base, gap, r, color] of [
    [560, 150, 74, '#8fd0b9'],
    [600, 120, 62, '#f6d9a2'],
    [640, 170, 58, '#f3b985'],
  ] as const) {
    humps(ctx, -60, VIEW_W, base, gap, r, 30);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

/** Bir tepe sırası: düz renk, sol üstte ışık hilali, ince kontur ve ekin sıraları. */
function drawHills(ctx: Ctx, base: number, r: number, gap: number, tone: readonly [string, string, string]): void {
  const [color, light, line] = tone;
  for (let x = -gap; x < VIEW_W + 3 * gap; x += gap) {
    fill(ctx, ellipse(x, base, r, r, 72), light);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, base, r, 0, Math.PI * 2);
    ctx.clip();
    fill(ctx, ellipse(x + r * 0.07, base + r * 0.08, r, r, 72), color);
    ctx.strokeStyle = light;
    ctx.lineWidth = 2.5;
    for (const k of [-0.55, -0.2, 0.15, 0.5]) {
      ctx.beginPath();
      ctx.moveTo(x + r * k * 0.5, base - r);
      ctx.quadraticCurveTo(x + r * k * 1.5, base - r * 0.55, x + r * k * 1.9, base);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = line;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, base, r, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
}

const RANGES = [
  { base: VIEW_H + 30, r: 190, depth: 0.1, tone: ['#3f9a86', '#58b295', '#22606a'] },
  { base: VIEW_H + 10, r: 140, depth: 0.25, tone: ['#2c7772', '#3b8f82', '#184a57'] },
] as const;

/** `cameraX` ile uzaktaki tepeler daha yavaş kayar. */
export function drawBackdrop(ctx: Ctx, moon: { x: number; y: number }, cameraX: number): void {
  bake(ctx, 'gok', SCREEN, drawSky, true);
  drawMoon(ctx, moon.x, moon.y);
  RANGES.forEach(({ base, r, depth, tone }, i) => {
    const gap = r * 1.5;
    const shift = (((cameraX * depth) % gap) + gap) % gap;
    const top = base - r - 4;
    ctx.save();
    ctx.translate(-shift, 0);
    const area = { x: 0, y: top, w: VIEW_W + gap, h: VIEW_H - top };
    bake(ctx, `tepe-${i}`, area, (c) => drawHills(c, base, r, gap, tone), true);
    ctx.restore();
  });
}

/** Uykulu dolunay. */
function drawMoon(ctx: Ctx, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.fillStyle = '#eec987';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-5, -5, 51, 51, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#fff0c4';
  ctx.fill();
  ctx.fillStyle = '#f3d79b';
  for (const [cx, cy, r] of [[-30, -26, 9], [27, -30, 6], [-36, 14, 5]] as const) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 16 + 9, 0);
    ctx.arc(side * 16, 0, 9, 0.15, Math.PI - 0.15);
  }
  ctx.moveTo(7, 19);
  ctx.arc(0, 18, 7, 0.1, Math.PI - 0.1);
  ctx.stroke();
  ctx.restore();
}

/** Boşlukların dibi kararır ki zemin sanılmasın. */
export function drawAbyss(ctx: Ctx, width: number, height: number): void {
  for (const [depth, alpha] of [[74, 0.4], [54, 0.55], [34, 0.95]] as const) {
    ctx.fillStyle = `rgba(29, 16, 34, ${alpha})`;
    ctx.fillRect(0, height - depth, width, depth);
  }
}

