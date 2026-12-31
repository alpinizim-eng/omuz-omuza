import {
  arc,
  bentSpine,
  clamp,
  clipped,
  ellipse,
  fill,
  lerp,
  ribbon,
  shift,
  spline,
  trace,
  TUFT,
  type Ctx,
  type Pt,
} from './geom';
import { footAt, shadowOf, toStage, unflatten, type Rig } from './rig';

/**
 * B) Çizgi film. Fırçayla çekilmiş gibi incelip kalınlaşan mürekkep kontur, düz renk ve tek sert
 * gölge. Gövde yukarıda, uzun hortum bacakların üstündedir; yüz gövdenin yarısını kaplar.
 */
const INK = '#1d1022';

interface Tone {
  base: string;
  shade: string;
  light: string;
  shoe: string;
  shoeLight: string;
}
const TONES: readonly Tone[] = [
  { base: '#f2402f', shade: '#b81f38', light: '#ff8468', shoe: '#2f6b4f', shoeLight: '#57a578' },
  { base: '#ff8a1f', shade: '#d4560f', light: '#ffc06b', shoe: '#2b4a8f', shoeLight: '#6f96e6' },
  { base: '#8a4fd0', shade: '#5a2a9c', light: '#c193f5', shoe: '#f0a3b8', shoeLight: '#ffe1e8' },
  { base: '#ffd02e', shade: '#e8921a', light: '#fff0a0', shoe: '#e2344a', shoeLight: '#ffffff' },
];
const GREEN = { base: '#4fb345', shade: '#26793f', light: '#9be36b' };
const SILK = { base: '#d9793a', shade: '#a14d22', light: '#ffb878' };

/** Işığın karşısında kalınlaşan kontur. */
function ink(ctx: Ctx, poly: readonly Pt[], width: number): void {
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
  outer.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  inner.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = INK;
  ctx.fill('evenodd');
}

/** Düz renk, sağ altta tek parça gölge, kontur. */
function toon(ctx: Ctx, poly: readonly Pt[], tone: { base: string; shade: string }, width: number, cut: Pt): void {
  fill(ctx, poly, tone.shade);
  clipped(ctx, poly, () => fill(ctx, shift(poly, cut[0], cut[1]), tone.base));
  ink(ctx, poly, width);
}

/** Üst üste binen parçaları tek konturla birleştirir. */
function union(ctx: Ctx, parts: readonly (readonly Pt[])[], color: string, width: number): void {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = width * 2;
  for (const part of parts) {
    trace(ctx, part);
    ctx.stroke();
  }
  for (const part of parts) fill(ctx, part, color);
}

function hose(ctx: Ctx, spine: readonly Pt[], width: number, color: string): void {
  fill(ctx, ribbon(spine, () => width + 6.4), INK);
  fill(ctx, ribbon(spine, () => width), color);
}

function blade(ctx: Ctx, x: number, y: number, angle: number, length: number, width: number, bend: number, tone = GREEN, line = 2.7): void {
  const spine = bentSpine(x, y, angle, length, bend, 14);
  const poly = ribbon(spine, (t) => width * (t < 0.35 ? 0.55 + t * 1.28 : (1 - t) / 0.65) + 0.6);
  toon(ctx, poly, tone, line, [-width * 0.16, -width * 0.12]);
  ctx.strokeStyle = tone.shade;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  trace(ctx, spine.slice(2, -4), false);
  ctx.stroke();
}

const tomatoBody = spline([
  [-9, -89],
  [2, -86],
  [15, -91],
  [37, -81],
  [47, -59],
  [43, -38],
  [23, -26],
  [-20, -26],
  [-43, -37],
  [-48, -59],
  [-36, -80],
]);
const carrotSpine = spline(
  [
    [-3, -20],
    [5, -40],
    [5, -66],
    [-4, -104],
  ],
  false,
  12,
);
const carrotBody = ribbon(carrotSpine, (t) => lerp(9, 53, t ** 0.72) * Math.sqrt(1 - Math.max(0, (t - 0.8) / 0.2) ** 2.4 * 0.86));
const eggplantBody = spline([
  [-17, -103],
  [-1, -102],
  [9, -90],
  [14, -74],
  [29, -57],
  [42, -38],
  [36, -21],
  [12, -15],
  [-16, -16],
  [-36, -25],
  [-41, -42],
  [-34, -60],
  [-31, -77],
  [-28, -94],
]);
const cornBody = ((): Pt[] => {
  const side: Pt[] = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const y = lerp(-112, -25, t);
    const round = Math.sqrt(1 - Math.max(0, (0.34 - t) / 0.34) ** 2.2) * Math.sqrt(1 - Math.max(0, (t - 0.82) / 0.18) ** 2 * 0.72);
    // Kenarda tane tane çıkıntılar.
    side.push([(25.5 + 2.6 * Math.abs(Math.sin(t * Math.PI * 8.5))) * round, y]);
  }
  return [...side, ...[...side].reverse().map(([x, y]): Pt => [-x, y])];
})();
const BODIES = [tomatoBody, carrotBody, eggplantBody, cornBody];

interface Face {
  x: number;
  y: number;
  /** Sol ve sağ gözün yarıçapları; asla eşit değildir. */
  eyes: readonly [Pt, Pt];
  pupil: number;
  drop: number;
}
const FACES: readonly Face[] = [
  { x: 4, y: -59, eyes: [[11.5, 12.5], [12.5, 13.5]], pupil: 4.6, drop: 21 },
  { x: 2, y: -83, eyes: [[9.6, 11], [10.8, 12.6]], pupil: 4.6, drop: 20 },
  { x: 1, y: -53, eyes: [[11.2, 11.4], [12, 12]], pupil: 4.8, drop: 19 },
  { x: 2, y: -82, eyes: [[11.8, 14], [12.6, 15.4]], pupil: 3.6, drop: 23 },
];

function drawEyes(ctx: Ctx, rig: Rig, face: Face, tone: Tone): void {
  const sides = [-1, 1] as const;
  const place = (side: -1 | 1): { cx: number; rx: number; ry: number } => {
    const [rx, ry] = face.eyes[side === -1 ? 0 : 1];
    return { cx: side * (rx * 0.94), rx: rx * rig.wide ** 0.6, ry: ry * rig.wide };
  };
  if (rig.dizzy) {
    for (const side of sides) {
      const { cx, rx } = place(side);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      const r = rx * 0.6;
      ctx.beginPath();
      ctx.moveTo(cx - r, -r);
      ctx.lineTo(cx + r, r);
      ctx.moveTo(cx + r, -r);
      ctx.lineTo(cx - r, r);
      ctx.stroke();
    }
    return;
  }
  for (const side of sides) {
    const { cx, rx, ry } = place(side);
    const lid = rig.lids[side === -1 ? 0 : 1];
    const ball = ellipse(cx, 0, rx, ry);
    if (lid > 0.93) {
      // Kapalı göz: aşağı bakan kalın kaş gibi bir yay.
      const lash = arc([cx - rx * 0.95, 0], [cx + rx * 0.95, 0], 3.4);
      fill(ctx, ribbon(lash, (t) => 5 * Math.sin(Math.PI * (0.12 + 0.76 * t))), INK);
      continue;
    }
    fill(ctx, ball, '#fffdf5');
    clipped(ctx, ball, () => {
      const px = cx - side * 2.4 + rig.look[0] * 1.5;
      const py = 1.4 + rig.look[1] * 1.6;
      fill(ctx, ellipse(px, py, face.pupil, face.pupil * 1.35), INK);
      fill(ctx, ellipse(px - 1.5, py - 2.4, 1.6, 1.9), '#ffffff');
      if (lid > 0.02) {
        ctx.save();
        ctx.translate(cx, 0);
        ctx.rotate(rig.lidTilt * -side);
        const edge = lerp(-ry * 1.1, ry, lid);
        ctx.fillStyle = tone.base;
        ctx.fillRect(-rx * 2, -ry * 3, rx * 4, ry * 3 + edge);
        ctx.fillStyle = INK;
        ctx.fillRect(-rx * 2, edge - 1.6, rx * 4, 3.8);
        ctx.restore();
      }
    });
    ink(ctx, ball, 3.6);
    if (rig.who === 2) {
      // Göz altı torbası.
      ctx.strokeStyle = tone.shade;
      ctx.lineWidth = 2.4;
      trace(ctx, arc([cx - rx * 0.6, ry + 4], [cx + rx * 0.6, ry + 4], -2.4), false);
      ctx.stroke();
    }
  }
  for (const side of sides) {
    const { cx, rx, ry } = place(side);
    const brow = rig.brows[side === -1 ? 0 : 1];
    ctx.save();
    ctx.translate(cx * (rig.who === 2 ? 0.72 : 1), -ry - 4 - brow.lift);
    ctx.rotate(brow.angle * -side);
    const w = rx * [1.18, 0.96, 0.62, 0.96][rig.who]!;
    const heavy = [8.4, 6, 5, 5][rig.who]!;
    fill(ctx, ribbon(arc([side * -w, 0.5], [side * w, 0.5], side * (rig.who === 0 ? 0.8 : 3)), (t) => heavy * (1 - t * 0.62)), INK);
    ctx.restore();
  }
}

function drawMouth(ctx: Ctx, rig: Rig, face: Face): void {
  const { open, curve, skew, grit } = rig.mouth;
  ctx.save();
  ctx.translate(skew * 5, face.drop);
  ctx.rotate(-skew * 0.16);
  const line = (pts: Pt[], w: number): void => fill(ctx, ribbon(pts, (t) => w * (0.55 + 0.75 * Math.sin(Math.PI * t))), INK);
  if (open < 0.12) {
    if (rig.who === 0) {
      // Bükülmüş, titreyen alt dudak.
      line(spline([[-12, 4], [-5, -2.5], [5, -2.5], [12, 4]], false, 8), 4.2);
      line(arc([-4.5, 7.5], [4.5, 7.5], 1.6), 3);
    } else {
      const lift = curve * 7;
      line(spline([[-13 + skew * 5, -lift * 0.1], [-2, lift * 0.75], [9, lift * 0.2], [15, -lift * 1.05]], false, 8), 4.4);
      if (skew > 0.5) {
        line(arc([13, -lift * 1.5], [18, -lift * 0.7], -1.6), 3);
      }
    }
    ctx.restore();
    return;
  }
  const w = lerp(8, 19, open) * (rig.who === 2 ? 0.62 : 1);
  const h = lerp(6, 24, open);
  const shape =
    curve > 0.4
      ? spline([[-w, -4], [0, -1.5], [w, -4 - skew * 3], [w * 0.74, h * 0.5], [0, h * 0.82], [-w * 0.74, h * 0.5]], true, 8)
      : spline([[-w * 0.8, h * 0.05], [0, -h * 0.36], [w * 0.8, h * 0.05], [w, h * 0.55], [0, h * (0.68 - curve * 0.1)], [-w, h * 0.55]], true, 8);
  fill(ctx, shape, '#5b0f26');
  clipped(ctx, shape, () => {
    fill(ctx, ellipse(2, h * 0.86, w * 0.66, h * 0.42), '#ff6b7a');
    ctx.fillStyle = '#fffdf5';
    if (grit) {
      ctx.fillRect(-w * 1.2, -h, w * 2.4, h * 3);
      ctx.fillStyle = INK;
      for (let i = -3; i <= 3; i++) ctx.fillRect(i * w * 0.33 - 1, -h, 2, h * 3);
      ctx.fillRect(-w * 1.2, h * 0.24, w * 2.4, 2);
    } else if (curve > 0.4) {
      ctx.fillRect(-w, -h * 0.5, w * 2, h * 0.5 + 3.4);
      ctx.fillStyle = INK;
      ctx.fillRect(-0.9, -h * 0.5, 1.8, h * 0.5 + 3);
    }
  });
  ink(ctx, shape, 3.8);
  if (rig.who === 2) {
    // Ağzının kenarından sızan salya.
    const drip = 5 + 3 * Math.sin(rig.time * 1.6);
    const drop = spline([[w * 0.5, h * 0.5], [w * 0.5 + 2.6, h * 0.5 + drip], [w * 0.5, h * 0.5 + drip + 3.5], [w * 0.5 - 2.6, h * 0.5 + drip]], true, 6);
    fill(ctx, drop, '#bfe9ff');
    ink(ctx, drop, 1.8);
  }
  ctx.restore();
}

function drawFace(ctx: Ctx, rig: Rig): void {
  const face = FACES[rig.who]!;
  ctx.save();
  unflatten(ctx, rig, face.y, 30, 0.9);
  ctx.translate(face.x + rig.look[0] * 0.5, face.y);
  // Yanaklarda iki kısa çizgi.
  ctx.strokeStyle = rig.who === 3 ? '#f0672f' : 'rgba(255, 190, 170, 0.75)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  const reach = [27, 17.5, 26, 19][rig.who]!;
  for (const side of [-1, 1]) {
    for (const k of [0, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * reach + k * 5 - 2.5, 14);
      ctx.lineTo(side * reach + k * 5 - 5, 20);
      ctx.stroke();
    }
  }
  drawMouth(ctx, rig, face);
  drawEyes(ctx, rig, face, TONES[rig.who]!);
  ctx.restore();
}

function shoe(ctx: Ctx, rig: Rig, at: Pt, turn: number, tone: Tone): void {
  ctx.save();
  ctx.translate(at[0], at[1]);
  ctx.rotate(turn);
  const line = 3.2;
  if (rig.who === 0) {
    // Ağır bot.
    union(ctx, [spline([[-8, -15], [5, -15], [8, -9], [17, -7], [18, -1], [-9, -1]], true, 5)], tone.shoe, line);
    ctx.fillStyle = tone.shoeLight;
    ctx.fillRect(-8, -14.5, 14, 4);
    ctx.fillStyle = INK;
    ctx.fillRect(-10, -3.4, 28, 3.4);
  } else if (rig.who === 1) {
    // Sivri burunlu, parlak ayakkabı.
    const p = spline([[-8, -9], [3, -10], [12, -5], [23, -5.5], [21, -0.5], [-8, -0.5]], true, 5);
    union(ctx, [p], tone.shoe, line);
    fill(ctx, ellipse(8, -5.4, 4.6, 1.3, 14, 0.2), tone.shoeLight);
  } else if (rig.who === 2) {
    // Ponponlu ev terliği.
    union(ctx, [ellipse(3, -5.4, 14, 6)], tone.shoe, line);
    union(ctx, [ellipse(10, -10, 4.8, 4.6, 14)], tone.shoeLight, 2.2);
  } else {
    // Beyaz burunlu spor ayakkabı.
    const p = spline([[-8, -12], [4, -13], [10, -7], [18, -6], [18, -1], [-9, -1]], true, 5);
    union(ctx, [p], tone.shoe, line);
    clipped(ctx, p, () => {
      fill(ctx, ellipse(17, -3, 7, 6), '#ffffff');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-10, -3.6, 30, 3);
    });
  }
  ctx.restore();
}

function leg(ctx: Ctx, rig: Rig, index: 0 | 1, tone: Tone): void {
  const side = index === 0 ? -1 : 1;
  const hip = toStage(rig, [side * [13, 3.5, 13, 9][rig.who]!, [-31, -27, -23, -31][rig.who]!]);
  const { at, turn } = footAt(rig, index, [side * 9, 3]);
  const ankle: Pt = [at[0] + Math.sin(turn) * 9, at[1] - Math.cos(turn) * 9];
  // Bacak boyu sabittir; ayak yaklaşınca diz bükülür.
  const bend = clamp(30 - Math.hypot(hip[0] - ankle[0], hip[1] - ankle[1]), 0, 22) * 0.42;
  hose(ctx, arc(hip, ankle, -bend - 1), 5.4, tone.shade);
  shoe(ctx, rig, at, turn, tone);
}

function hand(ctx: Ctx, rig: Rig, index: 0 | 1, at: Pt, angle: number, tone: Tone): void {
  ctx.save();
  ctx.translate(at[0], at[1]);
  ctx.rotate(angle);
  const line = 3;
  const grip = rig.action === 'itme';
  if (rig.who === 3 && !grip) {
    // Parmakları açık, heyecanlı el.
    union(
      ctx,
      [
        ellipse(2, 0, 6.4, 6, 18),
        ...[-0.95, -0.3, 0.35].map((a) => ribbon(bentSpine(2, 0, a, 15, 0, 5), () => 5.4)),
        ribbon(bentSpine(1, 0, 1.35, 10, 0, 5), () => 5),
      ],
      tone.light,
      line,
    );
  } else if (rig.who === 2 && !grip) {
    // Sarkık, gevşek el.
    union(ctx, [ellipse(3, 0, 6, 5.4, 18), ribbon(bentSpine(3, 1, 0.25, 10, 0.3, 5), () => 5.6), ribbon(bentSpine(2, -1, -0.5, 7, 0, 5), () => 4.6)], tone.light, line);
  } else if (rig.who === 1 && index === 1 && !grip) {
    // Zarifçe kıvrılmış serçe parmak.
    union(ctx, [ellipse(2, 0, 6, 5.8, 18), ribbon(bentSpine(3, -2, -0.9, 11, -0.5, 6), () => 4.4), ribbon(bentSpine(3, 1, 0.1, 9, 0.3, 5), () => 5.2)], tone.light, line);
  } else {
    // Sıkılı yumruk.
    union(ctx, [ellipse(2, 0, 7.6, 7.2, 20)], tone.light, line);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    for (const y of [-2.6, 1.2]) {
      ctx.beginPath();
      ctx.moveTo(4.4, y);
      ctx.lineTo(8.4, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

const SHOULDERS: readonly (readonly [Pt, Pt])[] = [
  [[-42, -52], [42, -52]],
  [[-17, -62], [21, -57]],
  [[-29, -52], [25, -52]],
  [[-24, -62], [25, -62]],
];

function limb(ctx: Ctx, rig: Rig, index: 0 | 1, tone: Tone): void {
  const from = SHOULDERS[rig.who]![index]!;
  const to = rig.hands[index];
  const side = index === 0 ? -1 : 1;
  const length = 46;
  const slack = clamp(length - Math.hypot(to[0] - from[0], to[1] - from[1]), 3, 40);
  // Bele konan elde dirsek dışarı çıkar; diğerlerinde kol sarkar ve sallanır.
  const onHip = rig.who === 1 && index === 0 && to[1] > -50;
  const bulge = onHip ? 15 : side * -(slack * 0.4) * (rig.who === 2 ? 1.5 : 1) + rig.sway[1] * 9;
  const spine = arc(from, to, bulge, 14);
  if (rig.who < 2 || rig.action === 'itme') fill(ctx, ellipse(from[0], from[1], 5.8, 5.8, 18), INK);
  hose(ctx, spine, 5.2, tone.base);
  const [a, b] = [spine.at(-3)!, spine.at(-1)!];
  hand(ctx, rig, index, to, Math.atan2(b[1] - a[1], b[0] - a[0]), tone);
}

function greens(ctx: Ctx, rig: Rig, front: boolean): void {
  const [s0, s1, s2] = rig.sway;
  const f = rig.flare;
  const up = -Math.PI / 2;
  if (rig.who === 0 && front) {
    // Öfkeden kalkmış, uçları yukarı kıvrık beş yapraklı yıldız ve kısa sap.
    ctx.save();
    unflatten(ctx, rig, -86, 52, 0.9);
    ctx.translate(2, -86);
    hose(ctx, bentSpine(0, 0, up + 0.1 + s0 * 0.6, 27, 0.6 + s1), 6.4, GREEN.shade);
    for (const [a, len, w, curl] of [
      [-2.55, 34, 15, 0.45],
      [-0.6, 34, 15, 0.45],
      [2.9, 43, 17, 1.1],
      [0.24, 43, 17, 1.1],
      [1.5, 13, 14, 0],
    ] as const) {
      const side = Math.sign(Math.cos(a));
      blade(ctx, side * 3, 1, a + s0 * 0.5 - side * f * 0.45, len, w, -side * (curl - f * 0.8) + s1 * 0.9 + s2 * 0.3);
    }
    ctx.restore();
  }
  if (rig.who === 1 && !front) {
    // Jöleli, geriye savrulan kabarık perçem.
    for (const [a, len, w, k] of [
      [-1.15, 36, 15, 1],
      [0.75, 24, 13, 0.6],
      [-0.72, 48, 18, 1.1],
      [0.35, 36, 16, 0.8],
      [-0.2, 58, 21, 1.25],
    ] as const) {
      blade(ctx, -5 + a * 5, -98, up + a * 0.8 + s0 * 0.6 * k, len, w, -0.95 + s1 * 1.2 * k + s2 * 0.6 + f * 0.6);
    }
  }
  if (rig.who === 2 && front) {
    ctx.save();
    ctx.translate(-11, -94);
    for (const [a, len] of [
      [2.4, 28],
      [0.72, 30],
      [1.6, 24],
    ] as const) blade(ctx, Math.cos(a) * 5, -2, a + s0 * 0.3, len, 17, Math.sign(Math.cos(a)) * 0.25 + s1 * 0.5);
    toon(ctx, spline([[-19, 1], [-13, -10], [1, -14], [15, -10], [20, 1], [8, 6], [-8, 6]]), GREEN, 3.6, [-4, -3]);
    // Takke gibi yandan sarkan, ucu ponponlu sap.
    const stem = bentSpine(2, -10, up + 0.2 + s0 * 0.8, 42, 2.4 + s1 * 1.4 + s2 - f, 18);
    fill(ctx, ribbon(stem, (t) => lerp(16, 10, t)), INK);
    fill(ctx, ribbon(stem, (t) => lerp(9.6, 4.4, t)), GREEN.shade);
    const tip = stem.at(-1)!;
    union(ctx, [ellipse(tip[0], tip[1], 6.6, 6.4, 18)], GREEN.light, 3);
    ctx.restore();
  }
  if (rig.who === 3 && !front) {
    for (const side of [-1, 1]) {
      blade(ctx, side * 14, -28, up + side * 1.36 + s0 * 0.5, 50, 24, side * (-0.72 - f) + s1 * 0.8, GREEN, 3.8);
    }
  }
  if (rig.who === 3 && front) {
    // Dalga dalga devrilen, zıpladıkça savrulan kalın bukleler.
    for (const { x, angle, bend, length, loose } of TUFT) {
      const spine = bentSpine(x, -107, up + angle + s0 * loose * 0.9, length * 1.08, bend * (1 - f * 0.8) + s1 * 1.5 * loose + s2 * 0.8, 16);
      toon(ctx, ribbon(spine, (t) => 12 * Math.sin(Math.PI * (0.22 + t * 0.72)) ** 0.8), SILK, 2.7, [-2.4, -2]);
    }
    for (const side of [-1, 1]) {
      blade(ctx, side * 11, -23, up + side * 1.12 + s0 * 0.3, 36, 20, side * (-0.55 - f * 0.6) + s1 * 0.5, GREEN, 3.6);
    }
  }
}

function details(ctx: Ctx, rig: Rig, tone: Tone): void {
  const body = BODIES[rig.who]!;
  clipped(ctx, body, () => {
    ctx.lineCap = 'round';
    if (rig.who === 1) {
      ctx.strokeStyle = tone.shade;
      ctx.lineWidth = 3.2;
      for (const [x, y, w] of [[-20, -62, 14], [13, -52, 15], [-13, -42, 11], [1, -32, 12], [17, -104, 12]] as const) {
        trace(ctx, arc([x, y], [x + w, y + 1.5], -1.8), false);
        ctx.stroke();
      }
    }
    if (rig.who === 3) {
      // Taneler: yüzün çevresinde seyrek, kısa yaylar.
      const plain = rig.bare > 0.5;
      ctx.strokeStyle = plain ? '#c8a65e' : tone.shade;
      ctx.lineWidth = 2.6;
      for (let row = 0; row < 10; row++) {
        for (let col = -2; col <= 2; col++) {
          const x = (col + (row % 2) * 0.5) * 11.6;
          const y = -106 + row * 9;
          if (y > -99 && y < -44 && Math.abs(x - 2) < 24) continue;
          trace(ctx, arc([x - 4, y], [x + 4, y], -3.4), false);
          ctx.stroke();
        }
      }
    }
    if (rig.who === 0 || rig.who === 2) {
      // Tek fırça darbesi parlama.
      const [x, y, s] = rig.who === 0 ? [-33, -68, 1] : [-32, -46, 1.15];
      fill(ctx, ribbon(bentSpine(x, y, -1.05, 17 * s, 0.75), (t) => 6.4 * Math.sin(Math.PI * (0.1 + 0.8 * t))), tone.light);
      fill(ctx, ellipse(x - 3, y + 7, 2.6, 3.2, 14), tone.light);
    }
  });
}

export function drawCartoon(ctx: Ctx, rig: Rig): void {
  const tone = rig.bare > 0.5 ? { ...TONES[3]!, base: '#f7e8b8', shade: '#dcbf78' } : TONES[rig.who]!;
  const body = BODIES[rig.who]!;
  const { x, width, high } = shadowOf(rig);
  if (rig.shadow) fill(ctx, ellipse(2 + x, 0, (rig.who === 0 ? 42 : 34) * width, 5.4 * (1 - high * 0.4)), `rgba(20, 8, 26, ${0.42 - high * 0.2})`);

  const inBody = (draw: () => void): void => {
    ctx.save();
    ctx.translate(0, -rig.lift);
    ctx.rotate(rig.tilt);
    ctx.scale(rig.sx, rig.sy);
    draw();
    ctx.restore();
  };
  const pushing = rig.action === 'itme';
  inBody(() => {
    greens(ctx, rig, false);
    limb(ctx, rig, 0, tone);
  });
  leg(ctx, rig, 0, tone);
  leg(ctx, rig, 1, tone);
  inBody(() => {
    if (rig.who >= 2 && !pushing) limb(ctx, rig, 1, tone);
    const angry = rig.flush > 0.05 ? { base: mixHex(tone.base, '#c2122c', rig.flush * 0.5), shade: tone.shade } : tone;
    toon(ctx, body, angry, 5.2, [-7, -5.5]);
    details(ctx, rig, tone);
    drawFace(ctx, rig);
    greens(ctx, rig, true);
    if (rig.who < 2 || pushing) limb(ctx, rig, 1, tone);
  });

  for (const bit of rig.bits) {
    ctx.save();
    ctx.translate(bit.x, bit.y);
    ctx.rotate(bit.turn);
    const s = bit.size;
    if (rig.who === 3) {
      union(ctx, [[-4, 0], [4, 0.5], [0, -4.6], [0.5, 4]].map(([x, y]) => ellipse(x! * s, y! * s, 5 * s, 4.8 * s, 14)), '#fffbe9', 2.4);
    } else {
      const blob = spline([[0, -8 * s], [5 * s, 1], [0, 6 * s], [-5 * s, 1]], true, 6);
      fill(ctx, blob, tone.base);
      ink(ctx, blob, 2.8);
    }
    ctx.restore();
  }
}

function mixHex(a: string, b: string, t: number): string {
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)];
  const part = (s: number): number => Math.round(lerp((x >> s) & 255, (y >> s) & 255, t));
  return `rgb(${part(16)}, ${part(8)}, ${part(0)})`;
}
