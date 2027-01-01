import {
  COUNTDOWN_TICKS,
  CRUMBLE_TICKS,
  DROP_SIZE,
  KEY_HOLD_GOAL,
  TILE,
} from '../sim/constants';
import type { Level } from '../sim/level';
import type { Aabb } from '../sim/physics';
import type { WorldState } from '../sim/state';
import { HUD_H, VIEW_H, VIEW_W } from './camera';
import { CHARACTERS } from './characters';
import type { Ctx } from './geom';
import { CREAM, FONT, GOLD, INK, PANEL, bake, inkText, paint, slab, type Tone } from './ink';

/** Etabın sonundaki varış takı. */
export function drawFinish(ctx: Ctx, finish: Aabb, floor: number): void {
  const { x } = finish;
  const width = 200;
  const top = floor - 170;
  const post: Tone = { base: '#d99a58', shade: '#a9662f' };
  slab(ctx, x - 7, top, 14, floor - top, 3, post, 5, 3);
  slab(ctx, x + width - 7, top, 14, floor - top, 3, post, 5, 3);
  const size = 14;
  const cols = Math.ceil((width + 18) / size);
  const left = x + width / 2 - (cols * size) / 2;
  ctx.beginPath();
  ctx.rect(left, top - 10, cols * size, 3 * size);
  paint(ctx, CREAM, 5);
  ctx.fillStyle = INK;
  for (let row = 0; row < 3; row++) {
    for (let col = row % 2; col < cols; col += 2) ctx.fillRect(left + col * size, top - 10 + row * size, size, size);
  }
  ctx.font = `800 24px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  inkText(ctx, 'VARIŞ', x + width / 2, top + 54, GOLD, 7);
}

/** Dev Rende: sebzelerin korkulu rüyası. `x` ağzının sağ kenarıdır. */
export function drawGrater(ctx: Ctx, x: number, height: number, tick: number, view: Aabb): void {
  if (x < view.x) return;
  const width = 170;
  const left = x - width;

  // Geçtiği yer karanlıktır.
  ctx.fillStyle = 'rgba(29, 16, 34, 0.94)';
  ctx.fillRect(view.x - 40, view.y - 40, Math.max(0, left + 20 - view.x + 40), view.h + 80);

  ctx.save();
  ctx.translate(Math.sin(tick * 0.9) * 2, 0);
  const top = view.y - 20;
  // Sağ kenardaki dişler gövdenin altından çıkar.
  const step = 46;
  const scroll = (tick * 3) % step;
  ctx.beginPath();
  for (let y = top - step + scroll; y < height; y += 23) {
    ctx.moveTo(x - 4, y);
    ctx.lineTo(x + 14, y + 11);
    ctx.lineTo(x - 4, y + 22);
  }
  paint(ctx, '#ffffff', 3);
  // Çelik: düz renk, solda ışık, sağda gölge.
  ctx.fillStyle = '#b9c6d6';
  ctx.fillRect(left, top, width, height - top);
  ctx.fillStyle = '#e4edf5';
  ctx.fillRect(left + 12, top, 22, height - top);
  ctx.fillStyle = '#8d9bb0';
  ctx.fillRect(x - 26, top, 26, height - top);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, height);
  ctx.moveTo(x, top);
  ctx.lineTo(x, height);
  ctx.stroke();

  // Delikler aşağı kayar; dönüyormuş gibi görünür.
  for (let row = -1; row * step < height - top; row++) {
    for (let col = 0; col < 3; col++) {
      const cx = left + 34 + col * 50 + (row % 2 === 0 ? 0 : 14);
      const cy = top + row * step + scroll;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 13, 9, 0, 0, Math.PI * 2);
      paint(ctx, '#3a2b47', 2.6);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0.25, Math.PI - 0.25);
      ctx.arc(cx, cy - 5, 13.4, Math.PI - 0.5, 0.5, true);
      ctx.fill();
    }
  }

  // Yüzü, oyuncuların hizasında.
  const faceY = height - 190;
  slab(ctx, left + 14, faceY - 56, width - 28, 124, 26, { base: '#d6e0ec', shade: '#9fb0c4' }, 8, 4);
  const middle = left + width / 2;
  for (const side of [-1, 1]) {
    const ex = middle + side * 27;
    ctx.beginPath();
    ctx.ellipse(ex, faceY - 8, 20, 22, 0, 0, Math.PI * 2);
    paint(ctx, '#fffdf5', 4);
    ctx.fillStyle = '#d3222f';
    ctx.beginPath();
    ctx.ellipse(ex + 7, faceY - 4, 7.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(ex + 8, faceY - 4, 3.6, 0, Math.PI * 2);
    // Dışı kalın, içe doğru incelen çatık kaş.
    ctx.moveTo(ex + side * 24, faceY - 42);
    ctx.lineTo(ex - side * 20, faceY - 19);
    ctx.lineTo(ex - side * 18, faceY - 14);
    ctx.lineTo(ex + side * 25, faceY - 28);
    ctx.fill();
  }
  const jaw = 27 + Math.sin(tick / 6) * 6;
  ctx.beginPath();
  ctx.roundRect(left + 34, faceY + 22, width - 68, jaw, 9);
  paint(ctx, '#5b0f26', 4);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const tx = left + 38 + i * 16;
    ctx.moveTo(tx, faceY + 24);
    ctx.lineTo(tx + 14, faceY + 24);
    ctx.lineTo(tx + 7, faceY + 37);
    ctx.closePath();
  }
  paint(ctx, '#fffdf5', 1.8);
  ctx.restore();
}

/** Basılınca çatlayıp düşen zemin. */
export function drawCrumbles(ctx: Ctx, level: Level, world: WorldState): void {
  level.crumbles.forEach((box, i) => {
    const left = world.crumbles[i]!;
    if (left === 0) return;
    const cracking = left > 0;
    const worn = cracking ? 1 - left / CRUMBLE_TICKS : 0;
    const x = box.x + (cracking ? Math.sin(world.tick * 1.7 + i) * 1.6 : 0);
    const y = box.y + worn * 5;
    ctx.save();
    ctx.translate(x, y);
    bake(ctx, `curuk-${cracking}-${box.h}`, { x: -2, y: -2, w: TILE + 4, h: box.h + 4 }, (c) => {
      const body: Tone = cracking ? { base: '#9a4a3a', shade: '#6d2c2c' } : { base: '#8a5f3d', shade: '#624026' };
      const top: Tone = cracking ? { base: '#ff7a52', shade: '#d1442f' } : { base: '#b3e655', shade: '#74ab2f' };
      slab(c, 1, 1, TILE - 2, box.h - 1, 6, body, 4, 2.8);
      slab(c, 1, 1, TILE - 2, 8, [6, 6, 3, 3], top, 3, 2.6);
    });
    ctx.restore();
    if (!cracking) return;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 1);
    ctx.lineTo(x + 16, y + 9);
    ctx.lineTo(x + 12, y + box.h);
    ctx.moveTo(x + 28, y + 1);
    ctx.lineTo(x + 24, y + 12);
    ctx.stroke();
  });
}

export function drawDrops(ctx: Ctx, level: Level, world: WorldState): void {
  for (const spot of world.versus?.items ?? []) {
    const place = level.drops[spot]!;
    const x = place.x + DROP_SIZE / 2;
    const y = place.y + DROP_SIZE / 2 + Math.sin(world.tick / 11 + spot) * 3;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y + 2, 21 + Math.sin(world.tick / 8) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, y - 15);
    ctx.bezierCurveTo(x + 4, y - 7, x + 12, y - 1, x + 12, y + 5);
    ctx.arc(x, y + 5, 12, 0, Math.PI);
    ctx.bezierCurveTo(x - 12, y - 1, x - 4, y - 7, x, y - 15);
    ctx.closePath();
    paint(ctx, '#3fb4f5', 3);
    ctx.fillStyle = '#e3f7ff';
    ctx.beginPath();
    ctx.ellipse(x - 5, y + 5, 2.4, 4.6, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Kapmacada anahtarı taşıyanın başındaki, doldukça kazandıran halka. */
export function drawHoldRing(ctx: Ctx, score: number, x: number, y: number): void {
  ctx.lineCap = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.strokeStyle = GOLD;
  ctx.beginPath();
  ctx.arc(x, y, 13, -Math.PI / 2, -Math.PI / 2 + (score / KEY_HOLD_GOAL) * Math.PI * 2);
  ctx.stroke();
}

/** Geri sayımın her rakamı bu kadar tick durur. */
export const COUNT_STEP = 40;

/** Geri sayımda görünen yazı; yoksa `null`. */
export function countdownText(time: number): string | null {
  const left = COUNTDOWN_TICKS - time;
  if (left > 3 * COUNT_STEP || left <= -COUNT_STEP) return null;
  return left > 0 ? String(Math.ceil(left / COUNT_STEP)) : 'BAŞLA!';
}

export function drawCountdown(ctx: Ctx, time: number): void {
  const text = countdownText(time);
  if (!text) return;
  const phase = ((time % COUNT_STEP) + COUNT_STEP) % COUNT_STEP;
  // Rakamların başladığı an, sayımın COUNT_STEP katına denk gelmeyebilir.
  const age = (phase - (COUNTDOWN_TICKS % COUNT_STEP) + COUNT_STEP) % COUNT_STEP;
  const pop = 1 + Math.max(0, 1 - age / 9) * 0.7;
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2 - 60);
  ctx.scale(pop, pop);
  ctx.globalAlpha = Math.min(1, (COUNT_STEP - age) / 8);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 110px ${FONT}`;
  inkText(ctx, text, 0, 0, GOLD, 20);
  ctx.restore();
}

export function drawHearts(ctx: Ctx, lives: number, most: number, x: number, y: number): void {
  for (let i = 0; i < most; i++) {
    ctx.save();
    ctx.translate(x + i * 24, y);
    ctx.scale(0.62, 0.62);
    ctx.beginPath();
    ctx.moveTo(0, 13);
    ctx.bezierCurveTo(-20, -1, -13, -15, -5.5, -12.5);
    ctx.bezierCurveTo(-2, -11.5, 0, -8, 0, -6);
    ctx.bezierCurveTo(0, -8, 2, -11.5, 5.5, -12.5);
    ctx.bezierCurveTo(13, -15, 20, -1, 0, 13);
    ctx.closePath();
    paint(ctx, i < lives ? '#ff4f6d' : '#6a4a72', 4);
    ctx.restore();
  }
}

/** Kazanılan turlar: dolu ve boş yıldızlar. */
export function drawWins(ctx: Ctx, wins: number, most: number, x: number, y: number, r: number): void {
  for (let i = 0; i < most; i++) {
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const radius = k % 2 === 0 ? r : r * 0.45;
      const angle = (k * Math.PI) / 5 - Math.PI / 2;
      ctx.lineTo(x + i * r * 2.4 + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    }
    ctx.closePath();
    paint(ctx, i < wins ? GOLD : '#6a4a72', r * 0.24 + 0.8);
  }
}

/** Kovalamacada takımın rendeye uzaklığını gösteren şerit. */
export function drawChaseBar(ctx: Ctx, level: Level, world: WorldState): void {
  if (level.chaseSpeed === 0 || !level.finish || world.status === 'complete') return;
  const width = 460;
  const x0 = (VIEW_W - width) / 2;
  const y = HUD_H + 22;
  const at = (x: number): number =>
    x0 + Math.max(0, Math.min(1, x / level.finish!.x)) * width;
  ctx.beginPath();
  ctx.roundRect(x0 - 18, y - 14, width + 36, 28, 14);
  paint(ctx, PANEL, 3);
  ctx.fillStyle = '#7d5f86';
  ctx.fillRect(x0, y - 2.5, width, 5);
  ctx.fillStyle = '#f2402f';
  ctx.fillRect(x0, y - 2.5, at(world.chaser) - x0, 5);
  world.players.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(at(p.x), y, 6.5, 0, Math.PI * 2);
    paint(ctx, CHARACTERS[i]!.color, 2.4);
  });
  ctx.beginPath();
  ctx.roundRect(at(world.chaser) - 6, y - 11, 12, 22, 3);
  paint(ctx, '#d6e0ec', 2.6);
}
