export type Pt = readonly [number, number];
export type Ctx = CanvasRenderingContext2D;

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
/** `a`-`b` arasını 0-1'e yumuşakça eşler. */
export function ramp(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Noktalardan geçen yumuşak eğri (Catmull-Rom), çokgen olarak. */
export function spline(points: readonly Pt[], closed = true, steps = 10): Pt[] {
  const n = points.length;
  const at = (i: number): Pt => (closed ? points[(i + n) % n]! : points[clamp(i, 0, n - 1)]!);
  const out: Pt[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const f = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  if (!closed) out.push(points[n - 1]!);
  return out;
}

export function trace(ctx: Ctx, poly: readonly Pt[], closed = true): void {
  ctx.beginPath();
  poly.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  if (closed) ctx.closePath();
}

export function fill(ctx: Ctx, poly: readonly Pt[], color: string | CanvasGradient): void {
  trace(ctx, poly);
  ctx.fillStyle = color;
  ctx.fill();
}

export function clipped(ctx: Ctx, poly: readonly Pt[], draw: () => void): void {
  ctx.save();
  trace(ctx, poly);
  ctx.clip();
  draw();
  ctx.restore();
}

/** Bir omurga boyunca, genişliği değişen şerit. */
export function ribbon(spine: readonly Pt[], width: (t: number) => number): Pt[] {
  const left: Pt[] = [];
  const right: Pt[] = [];
  spine.forEach(([x, y], i) => {
    const a = spine[Math.max(0, i - 1)]!;
    const b = spine[Math.min(spine.length - 1, i + 1)]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = width(i / (spine.length - 1)) / 2;
    const nx = (-(b[1] - a[1]) / len) * w;
    const ny = ((b[0] - a[0]) / len) * w;
    left.push([x + nx, y + ny]);
    right.push([x - nx, y - ny]);
  });
  return [...left, ...right.reverse()];
}

/** Dipten uca giderek bükülen omurga: açı `angle`dan başlar, uçta `bend` kadar daha döner. */
export function bentSpine(x: number, y: number, angle: number, length: number, bend: number, n = 12): Pt[] {
  const out: Pt[] = [[x, y]];
  let [px, py] = [x, y];
  for (let i = 1; i <= n; i++) {
    const a = angle + bend * (i / n) ** 1.3;
    px += (Math.cos(a) * length) / n;
    py += (Math.sin(a) * length) / n;
    out.push([px, py]);
  }
  return out;
}

/** İki nokta arasında, `bulge` kadar yana sarkan eğri. */
export function arc(from: Pt, to: Pt, bulge: number, n = 12): Pt[] {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const len = Math.hypot(dx, dy) || 1;
  const mid: Pt = [(from[0] + to[0]) / 2 - (dy / len) * bulge * 2, (from[1] + to[1]) / 2 + (dx / len) * bulge * 2];
  return Array.from({ length: n + 1 }, (_, i): Pt => {
    const t = i / n;
    const q = (a: number, b: number, c: number): number => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c;
    return [q(from[0], mid[0], to[0]), q(from[1], mid[1], to[1])];
  });
}

export function ellipse(cx: number, cy: number, rx: number, ry: number, n = 36, turn = 0): Pt[] {
  return Array.from({ length: n }, (_, i): Pt => {
    const a = (i / n) * Math.PI * 2;
    const [x, y] = [Math.cos(a) * rx, Math.sin(a) * ry];
    return [cx + x * Math.cos(turn) - y * Math.sin(turn), cy + x * Math.sin(turn) + y * Math.cos(turn)];
  });
}

export const shift = (poly: readonly Pt[], dx: number, dy: number): Pt[] => poly.map(([x, y]) => [x + dx, y + dy]);

/** Tekrarlanabilir sözde rastgele sayı, 0-1. */
export function noise(i: number): number {
  const s = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
}
