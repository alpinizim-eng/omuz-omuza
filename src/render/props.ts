import { BUTTON_H } from '../sim/constants';
import type { BlockDef, ButtonDef, GateDef, Level, PlatformDef } from '../sim/level';
import type { Aabb } from '../sim/physics';
import { requiredPlayers, type WorldState } from '../sim/state';
import type { Ctx } from './geom';
import { CREAM, FONT, GOLD, INK, inkText, paint, slab, type Tone } from './ink';

/** Aynı kanaldaki düğme, kapı ve platformlar aynı rengi taşır. */
const CHANNELS: readonly Tone[] = [
  { base: '#4fd0ea', shade: '#2493b8' },
  { base: '#ff93bd', shade: '#d1588d' },
  { base: '#b3e655', shade: '#74ab2f' },
  { base: '#ffb03d', shade: '#d87620' },
  { base: '#c3a5ff', shade: '#8a67d6' },
];
const PLAIN: Tone = { base: CREAM, shade: '#d9c4a8' };
const WOOD: Tone = { base: '#d99a58', shade: '#a9662f' };
const DARK: Tone = { base: '#4d3059', shade: '#38203f' };

function channelTone(level: Level, channel: string): Tone {
  const channels = [...new Set(level.buttons.map((b) => b.channel))];
  return CHANNELS[channels.indexOf(channel) % CHANNELS.length] ?? PLAIN;
}

function label(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, line = 5): void {
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  inkText(ctx, text, x, y, color, line);
}

/** Konuşma balonu; (x, y) balonun ucudur. */
export function bubble(ctx: Ctx, x: number, y: number, text: string): void {
  ctx.font = `700 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const half = ctx.measureText(text).width / 2 + 12;
  const [top, base, r] = [y - 42, y - 13, 12];
  ctx.beginPath();
  ctx.moveTo(x - half + r, top);
  ctx.arcTo(x + half, top, x + half, base, r);
  ctx.arcTo(x + half, base, x, base, r);
  ctx.lineTo(x + 9, base);
  ctx.quadraticCurveTo(x + 5, y - 6, x - 2, y - 2);
  ctx.quadraticCurveTo(x - 3, y - 8, x - 7, base);
  ctx.arcTo(x - half, base, x - half, top, r);
  ctx.arcTo(x - half, top, x, top, r);
  ctx.closePath();
  paint(ctx, CREAM, 2.8);
  ctx.fillStyle = INK;
  ctx.fillText(text, x, y - 27);
}

/** Gereken kişi sayısı kadar nokta; hazır olanlar dolu. */
function drawPips(ctx: Ctx, x: number, y: number, needed: number, ready: number, spacing = 13): void {
  for (let i = 0; i < needed; i++) {
    ctx.beginPath();
    ctx.arc(x + (i - (needed - 1) / 2) * spacing, y, spacing / 3, 0, Math.PI * 2);
    paint(ctx, i < ready ? GOLD : '#7d5f86', 2);
  }
}

export function drawSpikes(ctx: Ctx, spike: Aabb): void {
  // Çarpışma kutusu karonun içinde 6 px dar; çizim karoyu doldurur.
  const x = spike.x - 6;
  const base = spike.y + spike.h;
  for (let i = 0; i < 3; i++) {
    const left = x + 1 + i * 13;
    ctx.beginPath();
    ctx.moveTo(left, base);
    ctx.quadraticCurveTo(left + 4, base - 10, left + 6, base - 25);
    ctx.quadraticCurveTo(left + 9, base - 10, left + 12, base);
    ctx.closePath();
    paint(ctx, '#fff6ea', 2.6);
    ctx.fillStyle = '#b9a3c9';
    ctx.beginPath();
    ctx.moveTo(left + 7, base - 18);
    ctx.quadraticCurveTo(left + 9, base - 9, left + 10.6, base - 1);
    ctx.lineTo(left + 6.5, base - 1);
    ctx.fill();
  }
}

export function drawBlock(
  ctx: Ctx,
  box: Aabb,
  { players, onlyRight }: BlockDef,
  pushers: number,
  world: WorldState,
): void {
  const { x, y, w, h } = box;
  const needed = requiredPlayers(players, world);
  const moving = pushers >= needed;
  const small = Math.min(w, h) < 60;
  // Tahta kasa: çerçeve, içinde damarlı tahtalar.
  slab(ctx, x + 1, y + 1, w - 2, h - 2, 5, WOOD, 5, 3);
  const edge = small ? 6 : 9;
  const inner: Tone = moving ? { base: '#ffcf7d', shade: '#e09c48' } : { base: '#bd7c42', shade: '#96582c' };
  slab(ctx, x + edge, y + edge, w - 2 * edge, h - 2 * edge, 3, inner, 3, 2.2);
  ctx.strokeStyle = inner.shade;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let plank = y + edge + 13; plank < y + h - edge - 6; plank += 14) {
    ctx.moveTo(x + edge + 4, plank);
    ctx.lineTo(x + w - edge - 6, plank);
  }
  ctx.stroke();
  // Köşe çivileri.
  ctx.fillStyle = INK;
  for (const cx of [x + 5.5, x + w - 5.5]) {
    for (const cy of [y + 5.5, y + h - 5.5]) ctx.fillRect(cx - 1, cy - 1, 2, 2);
  }
  label(ctx, String(needed), x + w / 2, y + h / 2 - (small ? 4 : 7), small ? 20 : 34, CREAM, small ? 5 : 7);
  drawPips(ctx, x + w / 2, y + h - (small ? 9 : 18), needed, pushers);
  if (onlyRight) {
    // Yalnızca bu yöne itilir.
    const ax = x + w - (small ? 9 : 12);
    ctx.beginPath();
    ctx.moveTo(ax - 7, y + h / 2 - 8);
    ctx.lineTo(ax + 3, y + h / 2);
    ctx.lineTo(ax - 7, y + h / 2 + 8);
    ctx.closePath();
    paint(ctx, CREAM, 2.4);
  }
}

export function drawButton(
  ctx: Ctx,
  level: Level,
  def: ButtonDef,
  { pressed, left }: { pressed: boolean; left: number },
): void {
  const { x, y, w } = def.box;
  const floor = y + BUTTON_H;
  const height = pressed ? 4 : BUTTON_H + 3;
  slab(ctx, x + 4, floor - height, w - 8, height, [7, 7, 0, 0], channelTone(level, def.channel), 3, 2.6);
  ctx.beginPath();
  ctx.roundRect(x - 1, floor - 3, w + 2, 5, 2);
  paint(ctx, DARK.base, 2);
  if (def.kind === 'timed') {
    // Süreli düğmenin üstünde kalan zamanı gösteren kadran var.
    const cx = x + w / 2;
    const cy = floor - height - 15;
    ctx.beginPath();
    ctx.arc(cx, cy, 10.5, 0, Math.PI * 2);
    paint(ctx, CREAM, 2.8);
    const share = pressed ? Math.max(left / def.ticks, 0) : 1;
    ctx.fillStyle = pressed ? '#f2402f' : '#a48bb3';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 7.5, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2);
    ctx.fill();
  }
  if (def.kind === 'latch') {
    // Kalıcı düğmenin üstünde kilit halkası var.
    for (const [color, width] of [[INK, 6.5], [CREAM, 2.6]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(x + w / 2, floor - height - 3, 5.5, Math.PI, 0);
      ctx.stroke();
    }
  }
}

export function drawGate(ctx: Ctx, level: Level, def: GateDef, gate: Aabb): void {
  const { box, channels } = def;
  if (gate.h >= 1) {
    // Renkli direkler, altta ağır bir ayak.
    slab(ctx, gate.x + 5, gate.y, gate.w - 10, gate.h, 3, DARK, 4, 2.8);
    const w = (gate.w - 20) / channels.length;
    channels.forEach((channel, i) => {
      if (gate.h < 14) return;
      const bar = Math.max(w - 3, 4);
      slab(ctx, gate.x + 10 + i * w + (w - bar) / 2, gate.y + 2, bar, gate.h - 9, 2, channelTone(level, channel), 2.5, 2);
    });
    const foot = Math.min(10, gate.h);
    slab(ctx, gate.x + 2, gate.y + gate.h - foot, gate.w - 4, foot, 3, PLAIN, 3, 2.6);
  }
  // Yuvası, kapı açıkken de rengini gösterir.
  const w = (box.w - 4) / channels.length;
  channels.forEach((channel, i) => {
    slab(ctx, box.x + 2 + i * w, box.y - 9, w, 11, 3, channelTone(level, channel), 3, 2.6);
  });
}

export function drawPlatform(
  ctx: Ctx,
  level: Level,
  def: PlatformDef,
  platform: Aabb,
  riders: number,
  world: WorldState,
): void {
  const { x, y, w, h } = platform;
  const { drive } = def;

  // Gidiş yolu.
  const from = { x: def.box.x + w / 2, y: def.box.y + h / 2 };
  ctx.strokeStyle = 'rgba(29, 16, 34, 0.4)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.setLineDash([3, 11]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  if (def.axis === 'x') ctx.lineTo(from.x + def.travel, from.y);
  else ctx.lineTo(from.x, from.y + def.travel);
  ctx.stroke();
  ctx.setLineDash([]);

  const accent: Tone =
    drive.type === 'channel'
      ? channelTone(level, drive.channels[0]!)
      : drive.type === 'riders'
        ? { base: GOLD, shade: '#dd9420' }
        : { base: '#8fe3cf', shade: '#43a893' };
  if (drive.type === 'riders') {
    const needed = requiredPlayers(drive.players, world);
    slab(ctx, x + w / 2 - 36, y + h - 8, 72, 27, 9, DARK, 4, 2.8);
    label(ctx, String(needed), x + w / 2 - 23, y + h + 6, 17, CREAM, 4);
    drawPips(ctx, x + w / 2 + 9, y + h + 6, needed, riders, 10);
  }
  slab(ctx, x + 1, y + 1, w - 2, h - 2, 6, DARK, 4, 3);
  slab(ctx, x + 1, y + 1, w - 2, 8, [6, 6, 2, 2], accent, 3, 2.6);
}

export function drawKey(ctx: Ctx, key: Aabb, tick: number): void {
  const x = key.x + key.w / 2;
  const y = key.y + key.h / 2 + Math.sin(tick / 14) * 3;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [color, width, shift] of [[INK, 10.5, 0], ['#e0901c', 5.5, 0], [GOLD, 3.2, -0.9]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(-7, shift, 5.5, 0, Math.PI * 2);
    ctx.moveTo(-1.5, shift);
    ctx.lineTo(13, shift);
    ctx.lineTo(13, 5 + shift);
    ctx.moveTo(7, shift);
    ctx.lineTo(7, 4 + shift);
    ctx.stroke();
  }
  ctx.restore();
}

/** Kemerli kapı: taş çerçeve ve içi. */
function arch(ctx: Ctx, x: number, y: number, w: number, h: number, inside: Tone): void {
  slab(ctx, x - 7, y - 7, w + 14, h + 7, [w / 2 + 7, w / 2 + 7, 0, 0], { base: '#a583ae', shade: '#775481' }, 5, 3);
  slab(ctx, x + 1, y + 1, w - 2, h - 1, [w / 2, w / 2, 0, 0], inside, 5, 2.6);
}

function planks(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const k of [0.35, 0.66]) {
    ctx.moveTo(x + w * k, y + 5);
    ctx.lineTo(x + w * k, y + h);
  }
  ctx.stroke();
}

/** Çıkışa çok benzeyen ama öyle olmayan kapı. */
export function drawFakeDoor(ctx: Ctx, area: Aabb, open: boolean): void {
  const h = 60;
  const y = area.y + area.h - h;
  arch(ctx, area.x, y, 40, h, open ? { base: '#2d1a35', shade: INK } : WOOD);
  if (!open) planks(ctx, area.x, y, 40, h);
  label(ctx, open ? 'KİLER' : 'ÇIKIŞ', area.x + 20, y - 20, 13, open ? GOLD : CREAM, 4);
}

/** Kaçan kapının bacakları. */
export function drawDoorLegs(ctx: Ctx, exit: Aabb, tick: number): void {
  ctx.lineCap = 'round';
  for (const [color, width] of [[INK, 9], ['#a583ae', 4]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (const side of [-1, 1]) {
      const foot = exit.x + exit.w / 2 + side * 10 + Math.sin(tick / 3 + side) * 10;
      ctx.beginPath();
      ctx.moveTo(exit.x + exit.w / 2 + side * 10, exit.y + exit.h - 12);
      ctx.lineTo(foot, exit.y + exit.h - 3);
      ctx.lineTo(foot + 5, exit.y + exit.h - 3);
      ctx.stroke();
    }
  }
}

export function drawExit(ctx: Ctx, exit: Aabb, world: WorldState): void {
  const { x, y, w, h } = exit;
  arch(ctx, x, y, w, h, world.exitOpen ? { base: '#fff3bf', shade: '#ffd566' } : WOOD);
  if (!world.exitOpen) {
    planks(ctx, x, y, w, h);
    // Asma kilit.
    const cx = x + w / 2;
    for (const [color, width] of [[INK, 7.5], ['#d8cbe0', 3]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(cx, y + 31, 5.5, Math.PI, 0);
      ctx.stroke();
    }
    slab(ctx, cx - 9.5, y + 31, 19, 16, 4, { base: GOLD, shade: '#dd9420' }, 4, 2.6);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx, y + 37.5, 2.3, 0, Math.PI * 2);
    ctx.rect(cx - 1, y + 38, 2, 5);
    ctx.fill();
    return;
  }
  const inside = world.players.filter((p) => p.inside).length;
  label(ctx, `${inside}/${world.players.length}`, x + w / 2, y + 32, 17, CREAM, 5);
  label(ctx, 'Zıpla: gir', x + w / 2, y - 24, 14, CREAM, 4.5);
}
