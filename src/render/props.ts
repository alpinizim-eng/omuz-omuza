import { BUTTON_H } from '../sim/constants';
import type { BlockDef, ButtonDef, GateDef, Level, PlatformDef } from '../sim/level';
import type { Aabb } from '../sim/physics';
import { requiredPlayers, type WorldState } from '../sim/state';

type Ctx = CanvasRenderingContext2D;

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const INK = '#2a1f33';
const CREAM = '#fff4e0';

/** Aynı kanaldaki düğme, kapı ve platformlar aynı rengi taşır. */
const CHANNEL_COLORS = ['#4fc3d9', '#ef8fb7', '#a5d65c', '#f2a13c', '#b79cf2'];

function channelColor(level: Level, channel: string): string {
  const channels = [...new Set(level.buttons.map((b) => b.channel))];
  return CHANNEL_COLORS[channels.indexOf(channel) % CHANNEL_COLORS.length] ?? CREAM;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | number[]): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function label(ctx: Ctx, text: string, x: number, y: number, size: number, color: string): void {
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Konuşma balonu; (x, y) balonun ucudur. */
export function bubble(ctx: Ctx, x: number, y: number, text: string): void {
  ctx.font = `700 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 22;
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 40, w, 28, 10);
  ctx.moveTo(x + 7, y - 14);
  ctx.lineTo(x, y - 4);
  ctx.lineTo(x - 7, y - 14);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillText(text, x, y - 25);
}

/** Gereken kişi sayısı kadar nokta; hazır olanlar dolu. */
function drawPips(ctx: Ctx, x: number, y: number, needed: number, ready: number, spacing = 13): void {
  for (let i = 0; i < needed; i++) {
    ctx.beginPath();
    ctx.arc(x + (i - (needed - 1) / 2) * spacing, y, spacing / 3, 0, Math.PI * 2);
    ctx.fillStyle = i < ready ? '#ffd76a' : 'rgba(140, 120, 170, 0.55)';
    ctx.fill();
  }
}

export function drawSpikes(ctx: Ctx, spike: Aabb): void {
  // Çarpışma kutusu karonun içinde 6 px dar; çizim karoyu doldurur.
  const x = spike.x - 6;
  const base = spike.y + spike.h;
  ctx.fillStyle = '#e8e2f2';
  ctx.strokeStyle = '#7f6f9c';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const left = x + 1 + i * 13;
    ctx.beginPath();
    ctx.moveTo(left, base);
    ctx.quadraticCurveTo(left + 6, base - 10, left + 6, base - 24);
    ctx.quadraticCurveTo(left + 7, base - 10, left + 12, base);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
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
  ctx.fillStyle = '#5c4a3f';
  roundRect(ctx, x, y, w, h, 7);
  ctx.fill();
  ctx.fillStyle = moving ? '#c99a63' : '#a27c58';
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 5);
  ctx.fill();
  const small = Math.min(w, h) < 60;
  label(ctx, String(needed), x + w / 2, y + h / 2 - (small ? 4 : 6), small ? 20 : 36, CREAM);
  drawPips(ctx, x + w / 2, y + h - (small ? 9 : 16), needed, pushers);
  if (onlyRight) {
    // Yalnızca bu yöne itilir.
    ctx.strokeStyle = 'rgba(255, 244, 224, 0.7)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x + w - 15, y + h / 2 - 7);
    ctx.lineTo(x + w - 9, y + h / 2);
    ctx.lineTo(x + w - 15, y + h / 2 + 7);
    ctx.stroke();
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
  const height = pressed ? 3 : BUTTON_H + 2;
  ctx.fillStyle = channelColor(level, def.channel);
  roundRect(ctx, x + 3, floor - height, w - 6, height, [5, 5, 0, 0]);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillRect(x - 1, floor - 2, w + 2, 3);
  if (def.kind === 'timed') {
    // Süreli düğmenin üstünde kalan zamanı gösteren kadran var.
    const cx = x + w / 2;
    const cy = floor - height - 14;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    const share = pressed ? Math.max(left / def.ticks, 0) : 1;
    ctx.fillStyle = pressed ? '#ffd76a' : '#8d7ca6';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 7.5, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2);
    ctx.fill();
  }
  if (def.kind === 'latch') {
    // Kalıcı düğmenin üstünde kilit halkası var.
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x + w / 2, floor - height - 4, 5, Math.PI, 0);
    ctx.stroke();
  }
}

export function drawGate(ctx: Ctx, level: Level, def: GateDef, gate: Aabb): void {
  const { box, channels } = def;
  // Yuvası, kapı açıkken de rengini gösterir.
  channels.forEach((channel, i) => {
    ctx.fillStyle = channelColor(level, channel);
    const w = (box.w - 8) / channels.length;
    ctx.fillRect(box.x + 4 + i * w, box.y - 8, w, 6);
  });
  if (gate.h < 1) return;
  ctx.fillStyle = '#4a3a66';
  ctx.fillRect(gate.x + 4, gate.y, gate.w - 8, gate.h);
  channels.forEach((channel, i) => {
    ctx.fillStyle = channelColor(level, channel);
    const w = (gate.w - 20) / channels.length;
    ctx.fillRect(gate.x + 10 + i * w, gate.y, Math.max(w - 4, 3), gate.h - 6);
  });
  ctx.fillStyle = CREAM;
  ctx.fillRect(gate.x + 2, gate.y + gate.h - 6, gate.w - 4, 6);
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
  ctx.strokeStyle = 'rgba(255, 244, 224, 0.22)';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 9]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  if (def.axis === 'x') ctx.lineTo(from.x + def.travel, from.y);
  else ctx.lineTo(from.x, from.y + def.travel);
  ctx.stroke();
  ctx.setLineDash([]);

  const accent =
    drive.type === 'channel'
      ? channelColor(level, drive.channels[0]!)
      : drive.type === 'riders'
        ? '#ffd76a'
        : '#7fd1c4';
  ctx.fillStyle = INK;
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = accent;
  roundRect(ctx, x, y, w, 6, 3);
  ctx.fill();

  if (drive.type === 'riders') {
    const needed = requiredPlayers(drive.players, world);
    ctx.fillStyle = INK;
    roundRect(ctx, x + w / 2 - 34, y + h - 6, 68, 24, 8);
    ctx.fill();
    label(ctx, String(needed), x + w / 2 - 22, y + h + 6, 17, CREAM);
    drawPips(ctx, x + w / 2 + 9, y + h + 6, needed, riders, 10);
  }
}

export function drawKey(ctx: Ctx, key: Aabb, tick: number): void {
  const x = key.x + key.w / 2;
  const y = key.y + key.h / 2 + Math.sin(tick / 14) * 3;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5);
  for (const [color, width] of [[INK, 8], ['#ffd34d', 4]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(-7, 0, 5, 0, Math.PI * 2);
    ctx.moveTo(-2, 0);
    ctx.lineTo(13, 0);
    ctx.lineTo(13, 5);
    ctx.moveTo(7, 0);
    ctx.lineTo(7, 4);
    ctx.stroke();
  }
  ctx.restore();
}

/** Çıkışa çok benzeyen ama öyle olmayan kapı. */
export function drawFakeDoor(ctx: Ctx, area: Aabb, open: boolean): void {
  const x = area.x;
  const h = 60;
  const y = area.y + area.h - h;
  ctx.fillStyle = '#3a2a3f';
  ctx.beginPath();
  ctx.roundRect(x - 5, y - 5, 50, h + 5, [25, 25, 0, 0]);
  ctx.fill();
  ctx.fillStyle = open ? '#1d1424' : '#8a5a3c';
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, 38, h - 1, [20, 20, 0, 0]);
  ctx.fill();
  if (!open) {
    ctx.fillStyle = '#6e452e';
    ctx.fillRect(x + 18.5, y + 8, 3, h - 8);
  }
  label(ctx, open ? 'KİLER' : 'ÇIKIŞ', x + 20, y - 16, 13, open ? '#ffd76a' : CREAM);
}

/** Kaçan kapının bacakları. */
export function drawDoorLegs(ctx: Ctx, exit: Aabb, tick: number): void {
  ctx.strokeStyle = '#3a2a3f';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const foot = exit.x + exit.w / 2 + side * 10 + Math.sin(tick / 3 + side) * 10;
    ctx.beginPath();
    ctx.moveTo(exit.x + exit.w / 2 + side * 10, exit.y + exit.h - 12);
    ctx.lineTo(foot, exit.y + exit.h);
    ctx.stroke();
  }
}

export function drawExit(ctx: Ctx, exit: Aabb, world: WorldState): void {
  const { x, y, w, h } = exit;
  const arch = (inset: number): void => {
    ctx.beginPath();
    ctx.roundRect(x + inset, y + inset, w - 2 * inset, h - inset, [w / 2, w / 2, 0, 0]);
    ctx.fill();
  };
  ctx.fillStyle = '#3a2a3f';
  arch(-5);
  ctx.fillStyle = world.exitOpen ? '#ffe7a3' : '#8a5a3c';
  arch(1);

  if (!world.exitOpen) {
    ctx.fillStyle = '#6e452e';
    ctx.fillRect(x + w / 2 - 1.5, y + 8, 3, h - 8);
    ctx.fillStyle = '#ffd34d';
    roundRect(ctx, x + w / 2 - 8, y + 32, 16, 13, 3);
    ctx.fill();
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 32, 5, Math.PI, 0);
    ctx.stroke();
    return;
  }
  const inside = world.players.filter((p) => p.inside).length;
  label(ctx, `${inside}/${world.players.length}`, x + w / 2, y + 32, 17, INK);
  label(ctx, 'Zıpla: gir', x + w / 2, y - 20, 14, CREAM);
}
