import { SNEEZE_EVERY_TICKS } from '../sim/constants';
import type { Level } from '../sim/level';
import type { Aabb } from '../sim/physics';
import type { WorldState } from '../sim/state';
import { VIEW_H, VIEW_W } from './camera';
import { CHARACTERS, drawEyes } from './characters';
import { FONT, drawFakeDoor, drawSpikes } from './props';

type Ctx = CanvasRenderingContext2D;

const INK = '#2a1f33';
const CREAM = '#fff4e0';

/** Bölümlerin şakaları. Hepsi yalnızca `world.surprise` sayacından türer; durum tutmaz. */

/** Şaka başlayalı `from`-`to` tick arası mı. */
function during(t: number, from: number, to: number): boolean {
  return t >= from && t < to;
}

function bubble(ctx: Ctx, x: number, y: number, text: string): void {
  ctx.font = `700 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 22;
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 40, w, 28, 10);
  ctx.moveTo(x - 6, y - 13);
  ctx.lineTo(x, y - 4);
  ctx.lineTo(x + 6, y - 13);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillText(text, x, y - 25);
}

// --- Gökyüzü (ekran koordinatları) ---

/** Ayın ekrandaki yeri. "Düşen ay"da ufka çarpıp seker, sonra utanarak yerine döner. */
export function moonPosition(level: Level, world: WorldState): { x: number; y: number } {
  const home = { x: VIEW_W * 0.42, y: VIEW_H * 0.3 };
  const t = world.surprise;
  if (level.surprise?.kind !== 'dusen-ay' || t < 0 || t > 460) return home;
  const ground = VIEW_H * 0.8;
  const drop = ground - home.y;
  const x = home.x + Math.min(t, 200) * 0.7;
  if (t < 40) return { x, y: home.y + drop * (t / 40) ** 2 };
  if (t < 100) return { x, y: ground - 190 * Math.sin(((t - 40) / 60) * Math.PI) };
  if (t < 140) return { x, y: ground - 70 * Math.sin(((t - 100) / 40) * Math.PI) };
  if (t < 300) return { x, y: ground };
  const back = (t - 300) / 160;
  return { x: x + (home.x - x) * back, y: ground + (home.y - ground) * back };
}

export function drawMoonTalk(ctx: Ctx, level: Level, world: WorldState): void {
  if (level.surprise?.kind !== 'dusen-ay' || !during(world.surprise, 150, 380)) return;
  const { x, y } = moonPosition(level, world);
  bubble(ctx, x, y - 62, 'Pardon, elim kaydı.');
}

// --- Dünya, oyuncuların arkasında ---

export function drawSurpriseBehind(ctx: Ctx, level: Level, world: WorldState): void {
  if (!level.surprise) return;
  const { kind, area } = level.surprise;
  const t = world.surprise;
  if (kind === 'kiler-kapisi') {
    drawFakeDoor(ctx, area, t >= 0);
    if (during(t, 0, 420)) drawChicken(ctx, area.x + 20 + t * 1.6, area.y + area.h, t);
    if (during(t, 10, 240)) bubble(ctx, area.x + 20, area.y, 'Burası kiler! Tavuğu kaçırdınız!');
  }
  if (kind === 'cicek-diken') {
    for (let x = area.x; x < area.x + area.w; x += 40) {
      if (t < 12) drawSpikes(ctx, { x: x + 6, y: area.y + 20, w: 28, h: 20 });
      else drawFlowers(ctx, x, area.y + area.h, Math.min(1, (t - 12) / 25), x / 40);
    }
    if (during(t, 25, 260)) bubble(ctx, area.x + area.w / 2, area.y - 4, 'Şaka! Biz çiçeğiz.');
  }
}

function drawChicken(ctx: Ctx, x: number, floor: number, t: number): void {
  const hop = Math.abs(Math.sin(t / 4)) * 5;
  ctx.save();
  ctx.translate(x, floor - hop);
  ctx.strokeStyle = '#f0a03c';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 3, -7);
    ctx.lineTo(side * 3 + Math.sin(t / 3) * 4 * side, 0);
  }
  ctx.stroke();
  ctx.fillStyle = '#fdfaf2';
  ctx.beginPath();
  ctx.ellipse(-1, -14, 12, 9, -0.2, 0, Math.PI * 2);
  ctx.ellipse(9, -24, 6, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0475b';
  ctx.beginPath();
  ctx.arc(8, -31, 3, 0, Math.PI * 2);
  ctx.arc(12, -30, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f0a03c';
  ctx.beginPath();
  ctx.moveTo(14, -26);
  ctx.lineTo(20, -23);
  ctx.lineTo(14, -21);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillRect(10, -26, 2.5, 2.5);
  ctx.restore();
}

function drawFlowers(ctx: Ctx, x: number, floor: number, growth: number, seed: number): void {
  const colors = ['#ef8fb7', '#ffd76a', '#b79cf2'];
  for (let i = 0; i < 3; i++) {
    const cx = x + 7 + i * 13;
    const top = floor - (16 + ((seed + i) % 3) * 5) * growth;
    ctx.strokeStyle = '#5fa35a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, floor);
    ctx.lineTo(cx, top);
    ctx.stroke();
    ctx.fillStyle = colors[(seed + i) % 3]!;
    ctx.beginPath();
    for (let petal = 0; petal < 5; petal++) {
      const angle = (petal / 5) * Math.PI * 2;
      const r = 5 * growth;
      ctx.moveTo(cx, top);
      ctx.arc(cx + Math.cos(angle) * r, top + Math.sin(angle) * r, 3.6 * growth, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.arc(cx, top, 2.8 * growth, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- Oyuncular ---

/** Şakanın oyuncuya uyguladığı çizim dönüşümü; ayaklar yerinde kalır. */
export function characterPose(
  level: Level,
  world: WorldState,
  index: number,
): { scale: number; lift: number; tilt: number } {
  const t = world.surprise;
  const kind = level.surprise?.kind;
  if (kind === 'disko' && during(t, 0, DISCO_TICKS)) {
    const beat = t / 7 + index;
    return { scale: 1, lift: Math.abs(Math.sin(beat)) * 5, tilt: Math.sin(beat) * 0.16 };
  }
  if (kind === 'balon-kafa' && during(t, 0, BALLOON_TICKS)) {
    const grow = Math.min(1, t / 60);
    const left = BALLOON_TICKS - t;
    const deflate = left < 40 ? left / 40 : 1;
    const wobble = left < 40 ? Math.sin(t * 1.7 + index) * 0.4 : Math.sin(t / 9 + index) * 0.05;
    return { scale: 1 + 0.75 * grow * deflate, lift: 0, tilt: wobble };
  }
  return { scale: 1, lift: 0, tilt: 0 };
}

const DISCO_TICKS = 540;
const BALLOON_TICKS = 480;

// --- Dünya, oyuncuların önünde ---

export function drawSurpriseFront(
  ctx: Ctx,
  level: Level,
  world: WorldState,
  exit: Aabb | null,
): void {
  if (!level.surprise) return;
  const t = world.surprise;
  const above = (box: Aabb | undefined | null, text: string): void => {
    if (box) bubble(ctx, box.x + box.w / 2, box.y - 4, text);
  };

  switch (level.surprise.kind) {
    case 'kacan-kapi':
      if (during(t, 0, 100)) above(exit, 'Önce yakala!');
      if (during(t, 110, 330)) above(exit, 'Pes… nefesim kesildi.');
      break;
    case 'uykucu-blok': {
      const [block] = world.blocks;
      if (t < 0) above(block, 'Z' + 'z'.repeat(1 + (Math.floor(world.tick / 25) % 3)));
      else if (t < 220) above(block, 'Beş dakika daha…');
      else if ((block?.pushers ?? 0) > 0) above(block, 'Tamam, kalktım! Gıdıklama!');
      break;
    }
    case 'hapsiran-anahtar': {
      const { key } = world;
      if (!key || key.used || key.holder === -1 || t < 0) break;
      const phase = t % SNEEZE_EVERY_TICKS;
      if (phase > SNEEZE_EVERY_TICKS - 70) above(key, 'Ha… haa…');
      else if (t >= SNEEZE_EVERY_TICKS && phase < 50) above(key, 'HAPŞUU!');
      break;
    }
    case 'soylenen-asansor': {
      const lift = world.platforms[0];
      if (!lift || lift.riders === 0 || t < 0 || t % 150 > 115) break;
      const lines = ['Of, belim!', 'Kim iki börek yedi?', 'Aynı anda nefes almayın.', 'Zam istiyorum.'];
      bubble(ctx, lift.x + lift.w / 2, lift.y + 84, lines[Math.floor(t / 150) % lines.length]!);
      break;
    }
    case 'kaplumbaga':
      if (during(t, 20, 240)) {
        const turtle = world.platforms[0]!;
        bubble(ctx, turtle.x + turtle.w + 12, turtle.y - 34, 'Hoop! Ben taş değilim.');
      }
      break;
    case 'balon-kafa':
      if (during(t, 0, 50)) above(world.players.find((p) => !p.inside), 'Kafam bir hoş…');
      if (during(t, BALLOON_TICKS - 40, BALLOON_TICKS + 50)) {
        for (const p of world.players) if (!p.inside) above(p, 'Pffft!');
      }
      break;
  }
}

/** Kaplumbağa platformun kafası ve ayakları; uyanana dek içeride saklanır. */
export function drawTurtle(ctx: Ctx, platform: Aabb, t: number): void {
  const { x, y, w, h } = platform;
  const out = t < 0 ? 0 : Math.min(1, t / 25);
  ctx.fillStyle = '#8fbf6a';
  ctx.beginPath();
  ctx.roundRect(x + 14, y + h - 4, 16, 4 + 9 * out, 5);
  ctx.roundRect(x + w - 30, y + h - 4, 16, 4 + 9 * out, 5);
  ctx.ellipse(x + w + 12 * out - 4, y + 6, 13, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  if (out > 0) {
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.arc(x + w + 12 * out, y + 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x + w + 12 * out + 1.5, y + 2, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#4f7f4a';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 7);
  ctx.fill();
  ctx.fillStyle = '#7fb069';
  for (let i = 0; i < 4; i++) ctx.fillRect(x + 8 + i * ((w - 10) / 4), y + 5, (w - 10) / 4 - 6, h - 10);
}

// --- Bütün ekran ---

/** Dünya koordinatlarında, her şeyin üstüne: ışıklar söner, yalnızca gözler görünür. */
export function drawDarkness(ctx: Ctx, level: Level, world: WorldState, view: Aabb): void {
  const t = world.surprise;
  if (level.surprise?.kind !== 'karanlik' || !during(t, 0, 420)) return;
  const flicker = (t < 40 || t > 380) && Math.floor(t / 5) % 2 === 0;
  ctx.fillStyle = `rgba(6, 4, 12, ${flicker ? 0.35 : 0.93})`;
  ctx.fillRect(view.x, view.y, view.w, view.h);
  world.players.forEach((p, i) => {
    if (!p.inside && CHARACTERS[i]) drawEyes(ctx, p, p.x, p.y);
  });
  const speaker = world.players.find((p) => !p.inside);
  if (!speaker) return;
  const x = speaker.x + speaker.w / 2;
  if (during(t, 40, 200)) bubble(ctx, x, speaker.y - 6, 'Ampul mü patladı?');
  if (during(t, 230, 360)) bubble(ctx, x, speaker.y - 6, 'Kim bastı ayağıma?');
}

/** Ekran koordinatlarında: disko ışıkları ve sahte son. */
export function drawSurpriseOverlay(ctx: Ctx, level: Level, world: WorldState): void {
  const t = world.surprise;
  const kind = level.surprise?.kind;
  if (kind === 'disko' && during(t, 0, DISCO_TICKS)) {
    const colors = ['#ef5f9b', '#4fc3d9', '#ffd76a', '#8fdc9a'];
    ctx.save();
    ctx.globalAlpha = 0.17;
    colors.forEach((color, i) => {
      const swing = Math.sin(t / 40 + i * 1.7) * 380;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(VIEW_W / 2, 90);
      ctx.lineTo(VIEW_W / 2 + swing - 130, VIEW_H);
      ctx.lineTo(VIEW_W / 2 + swing + 130, VIEW_H);
      ctx.fill();
    });
    ctx.restore();
    ctx.fillStyle = '#d8d3ea';
    ctx.fillRect(VIEW_W / 2 - 1, 56, 2, 20);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        const dx = (col - 2) * 9;
        const dy = (row - 2) * 9;
        if (Math.hypot(dx, dy) > 22) continue;
        ctx.fillStyle = colors[(row * 3 + col + Math.floor(t / 8)) % colors.length]!;
        ctx.fillRect(VIEW_W / 2 + dx - 4, 96 + dy - 4, 8, 8);
      }
    }
  }
  if (kind === 'sahte-son' && during(t, 0, 330)) {
    const joke = t >= 190;
    ctx.fillStyle = 'rgba(12, 8, 20, 0.7)';
    ctx.fillRect(0, 150, VIEW_W, 150);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = CREAM;
    ctx.font = `800 54px ${FONT}`;
    ctx.fillText(joke ? 'Şaka şaka.' : 'SON', VIEW_W / 2, 205);
    ctx.font = `500 21px ${FONT}`;
    ctx.fillText(
      joke ? 'Kapı daha ileride. Koşmaya devam!' : 'Oynadığınız için teşekkürler. Yapım: bir limon.',
      VIEW_W / 2,
      260,
    );
  }
}
