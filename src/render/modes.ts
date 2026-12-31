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
import { FONT } from './props';

type Ctx = CanvasRenderingContext2D;

const INK = '#2b1b2e';
const CREAM = '#fff4e0';
const GOLD = '#ffd76a';

/** Etabın sonundaki varış takı. */
export function drawFinish(ctx: Ctx, finish: Aabb, floor: number): void {
  const { x } = finish;
  const width = 200;
  const top = floor - 170;
  ctx.fillStyle = '#5c4a3f';
  ctx.fillRect(x - 6, top, 12, floor - top);
  ctx.fillRect(x + width - 6, top, 12, floor - top);
  const size = 14;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < (width + 12) / size; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? CREAM : INK;
      ctx.fillRect(x - 6 + col * size, top - 8 + row * size, size, size);
    }
  }
  ctx.fillStyle = GOLD;
  ctx.font = `800 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VARIŞ', x + width / 2, top + 54);
}

/** Dev Rende: sebzelerin korkulu rüyası. `x` ağzının sağ kenarıdır. */
export function drawGrater(ctx: Ctx, x: number, height: number, tick: number, view: Aabb): void {
  if (x < view.x) return;
  const width = 170;
  const left = x - width;
  const shiver = Math.sin(tick * 0.9) * 2;

  // Geçtiği yer rendelenmiş kabuklarla dolu karanlıktır.
  const dark = ctx.createLinearGradient(left - 220, 0, left + 20, 0);
  dark.addColorStop(0, 'rgba(14, 8, 24, 0.96)');
  dark.addColorStop(1, 'rgba(14, 8, 24, 0.55)');
  ctx.fillStyle = dark;
  ctx.fillRect(view.x - 40, view.y - 40, Math.max(0, left + 20 - view.x + 40), view.h + 80);

  ctx.save();
  ctx.translate(shiver, 0);
  const top = view.y - 20;
  const steel = ctx.createLinearGradient(left, 0, x, 0);
  steel.addColorStop(0, '#7f8798');
  steel.addColorStop(0.45, '#d9dee8');
  steel.addColorStop(1, '#a3acbd');
  ctx.fillStyle = steel;
  ctx.fillRect(left, top, width, height - top);

  // Delikler aşağı kayar; dönüyormuş gibi görünür.
  const step = 46;
  const scroll = (tick * 3) % step;
  for (let row = -1; row * step < height - top; row++) {
    for (let col = 0; col < 3; col++) {
      const cx = left + 34 + col * 50 + (row % 2 === 0 ? 0 : 14);
      const cy = top + row * step + scroll;
      ctx.fillStyle = '#4c5364';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 13, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f4f7fc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy - 1, 12, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
  }
  // Sağ kenardaki dişler.
  ctx.fillStyle = '#eef2f9';
  ctx.beginPath();
  for (let y = top - step + scroll; y < height; y += 23) {
    ctx.moveTo(x - 2, y);
    ctx.lineTo(x + 13, y + 11);
    ctx.lineTo(x - 2, y + 22);
  }
  ctx.fill();

  // Yüzü, oyuncuların hizasında.
  const faceY = height - 190;
  ctx.fillStyle = '#cfd5e1';
  ctx.beginPath();
  ctx.roundRect(left + 16, faceY - 52, width - 32, 116, 20);
  ctx.fill();
  for (const side of [-1, 1]) {
    const ex = left + width / 2 + 8 + side * 28;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex, faceY - 8, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c4303a';
    ctx.beginPath();
    ctx.arc(ex + 6, faceY - 5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - side * -18, faceY - 34);
    ctx.lineTo(ex - side * 16, faceY - 22);
    ctx.stroke();
  }
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(left + 46, faceY + 24, width - 84, 24 + Math.sin(tick / 6) * 5, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) ctx.fillRect(left + 51 + i * 16, faceY + 24, 11, 9);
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
    ctx.fillStyle = cracking ? '#8a4b3a' : '#6d5136';
    ctx.beginPath();
    ctx.roundRect(x + 1, y, TILE - 2, box.h, 5);
    ctx.fill();
    ctx.fillStyle = cracking ? '#f0704e' : '#a9c763';
    ctx.beginPath();
    ctx.roundRect(x + 1, y, TILE - 2, 6, 4);
    ctx.fill();
    if (!cracking) return;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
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
    ctx.fillStyle = 'rgba(120, 210, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y + 2, 21 + Math.sin(world.tick / 8) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5cc3f2';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y - 15);
    ctx.bezierCurveTo(x + 4, y - 7, x + 12, y - 1, x + 12, y + 5);
    ctx.arc(x, y + 5, 12, 0, Math.PI);
    ctx.bezierCurveTo(x - 12, y - 1, x - 4, y - 7, x, y - 15);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e3f7ff';
    ctx.beginPath();
    ctx.ellipse(x - 5, y + 5, 2.4, 4.6, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Kapmacada anahtarı taşıyanın başındaki, doldukça kazandıran halka. */
export function drawHoldRing(ctx: Ctx, score: number, x: number, y: number): void {
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(24, 16, 38, 0.6)';
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.stroke();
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
  ctx.lineJoin = 'round';
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#1c1330';
  ctx.font = `800 110px ${FONT}`;
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = GOLD;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

export function drawHearts(ctx: Ctx, lives: number, most: number, x: number, y: number): void {
  for (let i = 0; i < most; i++) {
    ctx.save();
    ctx.translate(x + i * 24, y);
    ctx.scale(0.62, 0.62);
    ctx.fillStyle = i < lives ? '#ee4b6a' : 'rgba(255, 244, 224, 0.2)';
    ctx.beginPath();
    ctx.moveTo(0, 13);
    ctx.bezierCurveTo(-20, -1, -13, -15, -5.5, -12.5);
    ctx.bezierCurveTo(-2, -11.5, 0, -8, 0, -6);
    ctx.bezierCurveTo(0, -8, 2, -11.5, 5.5, -12.5);
    ctx.bezierCurveTo(13, -15, 20, -1, 0, 13);
    ctx.fill();
    ctx.restore();
  }
}

/** Kazanılan turlar: dolu ve boş yıldızlar. */
export function drawWins(ctx: Ctx, wins: number, most: number, x: number, y: number, r: number): void {
  for (let i = 0; i < most; i++) {
    ctx.fillStyle = i < wins ? GOLD : 'rgba(255, 244, 224, 0.22)';
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const radius = k % 2 === 0 ? r : r * 0.45;
      const angle = (k * Math.PI) / 5 - Math.PI / 2;
      ctx.lineTo(x + i * r * 2.4 + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    }
    ctx.fill();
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
  ctx.fillStyle = 'rgba(24, 16, 38, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x0 - 18, y - 13, width + 36, 26, 13);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 244, 224, 0.25)';
  ctx.fillRect(x0, y - 2, width, 4);
  ctx.fillStyle = '#c4303a';
  ctx.fillRect(x0, y - 2, at(world.chaser) - x0, 4);
  world.players.forEach((p, i) => {
    ctx.fillStyle = CHARACTERS[i]!.body;
    ctx.beginPath();
    ctx.arc(at(p.x), y, 6, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = '#d9dee8';
  ctx.beginPath();
  ctx.roundRect(at(world.chaser) - 5, y - 10, 10, 20, 3);
  ctx.fill();
}
