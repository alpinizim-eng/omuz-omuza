import { clipped, fill, ribbon, shift, trace, type Ctx, type Pt } from './geom';

/**
 * Oyunun çizgi dili: fırça gibi incelip kalınlaşan mürekkep kontur, düz renk, sağ altta tek sert
 * gölge. Karakterler, zemin, eşyalar ve yazılar aynı araçlarla çizilir.
 */
export const INK = '#1d1022';
export const CREAM = '#fff4e0';
export const GOLD = '#ffd23f';
export const MUTED = '#d3bfd8';
export const PANEL = '#33203f';
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export interface Tone {
  base: string;
  shade: string;
}

/** Küçük çizimde fırça inceliği görünmez; düz çizgi aynı sonucu çok daha ucuza verir. */
let brush = true;

export function setBrush(pixelsPerUnit: number): void {
  brush = pixelsPerUnit > 0.95;
}

/** Elipslerin köşe sayısı; küçükken azı da yuvarlak görünür. */
export const facets = (): number => (brush ? 36 : 18);

/** Işığın karşısında kalınlaşan kontur. */
export function ink(ctx: Ctx, poly: readonly Pt[], width: number): void {
  if (!brush) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    trace(ctx, poly);
    ctx.stroke();
    return;
  }
  const n = poly.length;
  let area = 0;
  poly.forEach(([x, y], i) => {
    const [nx, ny] = poly[(i + 1) % n]!;
    area += x * ny - nx * y;
  });
  const flip = area > 0 ? 1 : -1;
  const outer: Pt[] = [];
  const inner: Pt[] = [];
  poly.forEach(([x, y], i) => {
    const a = poly[(i + n - 1) % n]!;
    const b = poly[(i + 1) % n]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = ((b[1] - a[1]) / len) * flip;
    const ny = (-(b[0] - a[0]) / len) * flip;
    const w = width * (0.62 + 0.72 * Math.max(0, nx * 0.55 + ny * 0.84));
    outer.push([x + nx * w * 0.8, y + ny * w * 0.8]);
    inner.push([x - nx * w * 0.2, y - ny * w * 0.2]);
  });
  ctx.beginPath();
  for (const ring of [outer, inner]) {
    ring.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
  }
  ctx.fillStyle = INK;
  ctx.fill('evenodd');
}

/** Düz renk, sağ altta tek parça gölge, kontur. */
export function toon(ctx: Ctx, poly: readonly Pt[], tone: Tone, width: number, cut: Pt): void {
  fill(ctx, poly, tone.shade);
  const lit = (k: number): void => fill(ctx, shift(poly, cut[0] * k, cut[1] * k), tone.base);
  // Küçükken kırpmaya gerek yok: yarım kaydırmanın taşan kısmı konturun altında kalır.
  if (brush) clipped(ctx, poly, () => lit(1));
  else lit(0.5);
  ink(ctx, poly, width);
}

/** Üst üste binen parçaları tek konturla birleştirir. */
export function union(ctx: Ctx, parts: readonly (readonly Pt[])[], color: string, width: number): void {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = width * 2;
  for (const part of parts) {
    trace(ctx, part);
    ctx.stroke();
  }
  for (const part of parts) fill(ctx, part, color);
}

/** Hortum gibi kol ve bacak. */
export function hose(ctx: Ctx, spine: readonly Pt[], width: number, color: string): void {
  fill(ctx, ribbon(spine, () => width + 6.4), INK);
  fill(ctx, ribbon(spine, () => width), color);
}

/** Köşesi yuvarlak, sağı ve altı gölgeli, konturlu levha: kapı, blok, platform, düğme, panel. */
export function slab(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | number[],
  { base, shade }: Tone,
  cut = 4,
  line = 2.6,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = shade;
  ctx.fill();
  if (w > cut && h > cut) {
    ctx.beginPath();
    ctx.roundRect(x, y, w - cut, h - cut, r);
    ctx.fillStyle = base;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  ctx.stroke();
}

/** O an kurulu yolu doldurup konturlar. */
export function paint(ctx: Ctx, color: string, line = 2.4): void {
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Mürekkep konturlu yazı. Hizalama ve yazı tipi önceden ayarlanır. */
export function inkText(ctx: Ctx, text: string, x: number, y: number, color: string, line: number): void {
  ctx.lineJoin = 'round';
  ctx.lineWidth = line;
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

const baked = new Map<string, { scale: number; layer: HTMLCanvasElement }>();

/**
 * Hiç değişmeyen çizimi bir kez çizip saklar. Çözünürlük ekrandaki boyuta göre basamaklı seçilir;
 * kamera yakınlaşırken ya da gövde ezilirken yeniden çizilmez. `exact`, ekranı kaplayan katmanlar
 * içindir: pikseli pikseline kopyalanır ve boyut değişince yenisi eskisinin yerine geçer.
 */
export function bake(ctx: Ctx, key: string, area: Area, draw: (ctx: Ctx) => void, exact = false): void {
  const m = ctx.getTransform();
  const unit = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));
  const scale = exact ? unit : Math.max(0.25, Math.ceil(unit * 1.1 * 4) / 4);
  const id = exact ? key : `${key}@${scale}`;
  let found = baked.get(id);
  if (found?.scale !== scale) {
    const layer = document.createElement('canvas');
    layer.width = Math.ceil(area.w * scale);
    layer.height = Math.ceil(area.h * scale);
    const inner = layer.getContext('2d')!;
    inner.setTransform(scale, 0, 0, scale, -area.x * scale, -area.y * scale);
    draw(inner);
    found = { scale, layer };
    baked.set(id, found);
  }
  const { layer } = found!;
  ctx.drawImage(layer, area.x, area.y, layer.width / scale, layer.height / scale);
}
