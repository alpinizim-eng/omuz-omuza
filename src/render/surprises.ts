import { SNEEZE_EVERY_TICKS } from '../sim/constants';
import type { Level } from '../sim/level';
import type { Aabb } from '../sim/physics';
import type { WorldState } from '../sim/state';
import { VIEW_H, VIEW_W } from './camera';
import { MOON_HOME } from './backdrop';
import { drawEyesOnly } from './characters';
import type { Ctx } from './geom';
import { CREAM, FONT, INK, inkText, paint, slab } from './ink';
import { bubble, drawFakeDoor, drawSpikes } from './props';
import { act, type Rig, type Who } from './rig';

/** Bölümlerin şakaları. Hepsi yalnızca `world.surprise` sayacından türer; durum tutmaz. */

/** Şaka başlayalı `from`-`to` tick arası mı. */
function during(t: number, from: number, to: number): boolean {
  return t >= from && t < to;
}

// --- Gökyüzü (ekran koordinatları) ---

/** Ayın ekrandaki yeri. "Düşen ay"da ufka çarpıp seker, sonra utanarak yerine döner. */
export function moonPosition(level: Level, world: WorldState): { x: number; y: number } {
  const home = MOON_HOME;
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
    if (during(t, 10, 240)) bubble(ctx, area.x + 20, area.y - 28, 'Burası kiler! Tavuğu kaçırdınız!');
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
  ctx.lineCap = 'round';
  for (const [color, width] of [[INK, 6], ['#ffa94d', 2.6]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(side * 3, -7);
      ctx.lineTo(side * 3 + Math.sin(t / 3) * 4 * side, 0);
    }
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(8, -31, 3, 0, Math.PI * 2);
  ctx.arc(12, -30, 2.5, 0, Math.PI * 2);
  paint(ctx, '#f2402f', 3);
  // İki parçanın konturu altta kalır, gövde tek parça görünür.
  ctx.beginPath();
  ctx.ellipse(-1, -14, 12, 9, -0.2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.moveTo(15, -24);
  ctx.ellipse(9, -24, 6, 6, 0, 0, Math.PI * 2);
  ctx.closePath();
  paint(ctx, '#fffdf5', 5);
  ctx.fillStyle = '#fffdf5';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(14, -26);
  ctx.lineTo(21, -23);
  ctx.lineTo(14, -20);
  ctx.closePath();
  paint(ctx, '#ffa94d', 2);
  ctx.fillStyle = INK;
  ctx.fillRect(10, -26, 2.5, 2.5);
  ctx.restore();
}

function drawFlowers(ctx: Ctx, x: number, floor: number, growth: number, seed: number): void {
  const colors = ['#ef8fb7', '#ffd76a', '#b79cf2'];
  for (let i = 0; i < 3; i++) {
    const cx = x + 7 + i * 13;
    const top = floor - (16 + ((seed + i) % 3) * 5) * growth;
    for (const [color, width] of [[INK, 6], ['#4fb345', 2.6]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(cx, floor);
      ctx.lineTo(cx, top);
      ctx.stroke();
    }
    ctx.beginPath();
    for (let petal = 0; petal < 5; petal++) {
      const angle = (petal / 5) * Math.PI * 2;
      const r = 5 * growth;
      const [px, py] = [cx + Math.cos(angle) * r, top + Math.sin(angle) * r];
      ctx.moveTo(px + 3.6 * growth, py);
      ctx.arc(px, py, 3.6 * growth, 0, Math.PI * 2);
    }
    paint(ctx, colors[(seed + i) % 3]!, 4);
    ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.arc(cx, top, 3 * growth, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- Oyuncular ---

/** Şakanın oyuncunun duruşuna eklediği; ayaklar yerinde kalır. */
export function surpriseRig(rig: Rig, level: Level, world: WorldState, index: number): Rig {
  const t = world.surprise;
  const kind = level.surprise?.kind;
  const { turn, sway, flare, load, shadow } = rig;
  const kept = { turn, sway, flare, load, shadow };
  if (kind === 'disko' && during(t, 0, DISCO_TICKS) && rig.action !== 'air' && rig.action !== 'push' && load < 0.1) {
    return { ...act(index as Who, { action: 'dance', time: t / 60 }), ...kept };
  }
  if (kind === 'balon-kafa' && during(t, 0, BALLOON_TICKS)) {
    const grow = Math.min(1, t / 60);
    const left = BALLOON_TICKS - t;
    const deflate = left < 40 ? left / 40 : 1;
    const wobble = left < 40 ? Math.sin(t * 1.7 + index) * 0.4 : Math.sin(t / 9 + index) * 0.05;
    // Omzunda biri olan şişemez, yoksa üsttekini yutar.
    const scale = 1 + 0.75 * grow * deflate * (1 - load);
    const { wide, brows, mouth, lids } = act(index as Who, { action: 'shock', time: 0 });
    return { ...rig, wide, brows, mouth, lids, sx: rig.sx * scale, sy: rig.sy * scale, tilt: rig.tilt + wobble };
  }
  return rig;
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
  for (const side of [x + 12, x + w - 32]) {
    slab(ctx, side, y + h - 6, 20, 8 + 9 * out, 6, { base: '#b3e655', shade: '#74ab2f' }, 3, 2.6);
  }
  const head = x + w + 12 * out;
  ctx.beginPath();
  ctx.ellipse(head - 4, y + 6, 14, 11, 0, 0, Math.PI * 2);
  paint(ctx, '#b3e655', 2.8);
  if (out > 0) {
    ctx.beginPath();
    ctx.arc(head, y + 2, 5, 0, Math.PI * 2);
    paint(ctx, '#fffdf5', 2);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(head + 1.5, y + 2, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  slab(ctx, x + 1, y + 1, w - 2, h - 1, 8, { base: '#4fa060', shade: '#2c6d47' }, 4, 3);
  const plate = (w - 14) / 4;
  for (let i = 0; i < 4; i++) {
    slab(ctx, x + 9 + i * plate, y + 5, plate - 5, h - 11, 3, { base: '#8fd07a', shade: '#5fa860' }, 2, 1.8);
  }
}

// --- Bütün ekran ---

/** Dünya koordinatlarında, her şeyin üstüne: ışıklar söner, yalnızca gözler görünür. */
export function drawDarkness(ctx: Ctx, level: Level, world: WorldState, view: Aabb): void {
  const t = world.surprise;
  if (level.surprise?.kind !== 'karanlik' || !during(t, 0, 420)) return;
  const flicker = (t < 40 || t > 380) && Math.floor(t / 5) % 2 === 0;
  ctx.fillStyle = `rgba(14, 7, 18, ${flicker ? 0.35 : 0.93})`;
  ctx.fillRect(view.x, view.y, view.w, view.h);
  world.players.forEach((p, i) => {
    if (p.inside || p.out) return;
    ctx.save();
    ctx.translate(p.x + p.w / 2, p.y + p.h);
    drawEyesOnly(ctx, { ...act(i as Who, { action: 'shock', time: 0 }), turn: p.facing });
    ctx.restore();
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
    ctx.fillStyle = INK;
    ctx.fillRect(VIEW_W / 2 - 2, 56, 4, 20);
    ctx.beginPath();
    ctx.arc(VIEW_W / 2, 96, 27, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.fillStyle = 'rgba(29, 16, 34, 0.82)';
    ctx.fillRect(0, 150, VIEW_W, 150);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 54px ${FONT}`;
    inkText(ctx, joke ? 'Şaka şaka.' : 'SON', VIEW_W / 2, 205, CREAM, 10);
    ctx.font = `500 21px ${FONT}`;
    ctx.fillText(
      joke ? 'Kapı daha ileride. Koşmaya devam!' : 'Oynadığınız için teşekkürler. Yapım: bir domates.',
      VIEW_W / 2,
      260,
    );
  }
}
