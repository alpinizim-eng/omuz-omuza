import {
  arc,
  bake,
  bentSpine,
  clipped,
  ellipse,
  fill,
  lerp,
  mirror,
  noise,
  ribbon,
  spline,
  trace,
  TUFT,
  type Ctx,
  type Pt,
} from './geom';
import { footAt, shadowOf, toStage, unflatten, type Rig } from './rig';

/**
 * C) Kağıt kesim. Her parça ayrı bir kağıttır: lifli dokusu, ışık alan kesik kenarı ve altındaki
 * katmana düşen gölgesi vardır. Kollar pirinç raptiyeyle tutturulmuş şeritlerdir.
 */
interface Stack {
  /** Dipten öne kağıt tonları. */
  tones: readonly [string, string, string, string];
}
const STACKS: readonly Stack[] = [
  { tones: ['#9c2734', '#cb3f36', '#df5a42', '#f08a68'] },
  { tones: ['#a0481a', '#cb671f', '#e58530', '#f4a850'] },
  { tones: ['#4a2c74', '#6b45a3', '#8a62c4', '#b79be0'] },
  { tones: ['#b07a1e', '#dba02f', '#efbd45', '#f8dc85'] },
];
const LEAVES = ['#33593f', '#507a48', '#7da35b'] as const;
const CREAM = '#fbf0dc';
const NIGHT = '#2a2030';
const BRASS = '#d8ab4f';

let grain: HTMLCanvasElement | null = null;

/** Kağıdın lifleri: açık ve koyu kısa çizikler. */
function grainTile(): HTMLCanvasElement {
  if (grain) return grain;
  grain = document.createElement('canvas');
  grain.width = grain.height = 160;
  const g = grain.getContext('2d')!;
  for (let i = 0; i < 1500; i++) {
    const [x, y] = [noise(i) * 160, noise(i + 5000) * 160];
    const a = noise(i + 9000) * Math.PI;
    const len = 1 + noise(i + 12000) * 5;
    g.strokeStyle = i % 2 ? `rgba(255,255,255,${0.1 + noise(i + 3) * 0.2})` : `rgba(40,20,30,${0.06 + noise(i + 7) * 0.13})`;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  return grain;
}

/** Makasla kesilmiş kenar: yumuşak eğri yerine kısa, hafif şaşan düz kesikler. */
function snip(points: readonly Pt[], steps = 4, wobble = 0.5): Pt[] {
  return spline(points, true, steps).map(([x, y], i): Pt => [
    x + (noise(i * 3 + points.length) - 0.5) * wobble,
    y + (noise(i * 5 + points.length) - 0.5) * wobble,
  ]);
}

interface SheetOptions {
  /** Altındaki kağıttan yüksekliği: gölgenin uzaklığı ve yumuşaklığı. */
  raise?: number;
  /** Doku çizilsin mi; küçük parçalarda gerekmez. */
  plain?: boolean;
}

function sheet(ctx: Ctx, poly: readonly Pt[], color: string, { raise = 1, plain = false }: SheetOptions = {}): void {
  const m = ctx.getTransform();
  const unit = Math.hypot(m.a, m.b);
  ctx.save();
  ctx.shadowColor = `rgba(28, 12, 30, ${0.42})`;
  ctx.shadowBlur = 3.4 * raise * unit;
  ctx.shadowOffsetX = 1.1 * raise * unit;
  ctx.shadowOffsetY = 2.3 * raise * unit;
  fill(ctx, poly, color);
  ctx.restore();
  clipped(ctx, poly, () => {
    if (!plain && unit > 0.8) {
      const pattern = ctx.createPattern(grainTile(), 'repeat')!;
      pattern.setTransform(new DOMMatrix([0.55, 0, 0, 0.55, 0, 0]));
      ctx.fillStyle = pattern;
      ctx.globalAlpha = 0.75;
      ctx.fillRect(-130, -190, 260, 260);
      ctx.globalAlpha = 1;
    }
    // Kesik kenar ışığı sol üstte yakalar.
    ctx.translate(0.9, 1.1);
    ctx.strokeStyle = 'rgba(255, 246, 225, 0.5)';
    ctx.lineWidth = 1.5;
    trace(ctx, poly);
    ctx.stroke();
  });
}

/** Ortasından katlanmış sivri yaprak: bir yarısı ışıkta, öbürü gölgede. */
function fold(ctx: Ctx, x: number, y: number, angle: number, length: number, width: number, bend: number, tone: 0 | 1 | 2, raise = 0.8): void {
  const spine = bentSpine(x, y, angle, length, bend, 9);
  const half = (t: number): number => width * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) ** 0.85;
  const whole = ribbon(spine, half);
  sheet(ctx, whole, LEAVES[tone], { raise });
  const shaded = [...spine, ...whole.slice(spine.length)];
  fill(ctx, shaded, 'rgba(20, 30, 30, 0.2)');
  ctx.strokeStyle = 'rgba(250, 255, 225, 0.35)';
  ctx.lineWidth = 0.9;
  trace(ctx, spine, false);
  ctx.stroke();
}

/** Havuç yaprağı: sapın iki yanında kesik kesik dişler, tek parça kağıt. */
function frond(ctx: Ctx, x: number, y: number, angle: number, length: number, width: number, bend: number, tone: 0 | 1 | 2): void {
  const spine = bentSpine(x, y, angle, length, bend, 22);
  const side = (sign: 1 | -1): Pt[] => {
    const out: Pt[] = [];
    // Az sayıda, geniş ve küt diş: küçükken de tek tek seçilir.
    for (let i = 5; i < 20; i += 5) {
      const [px, py] = spine[i]!;
      const [qx, qy] = spine[i + 2]!;
      const a = Math.atan2(qy - py, qx - px);
      const reach = (width / 2) * (1.18 - (i / 22) * 0.62);
      const at = (bx: number, by: number, turn: number, r: number): Pt => [bx + Math.cos(a + sign * turn) * r, by + Math.sin(a + sign * turn) * r];
      out.push(at(px, py, Math.PI / 2, 2.6), at(px, py, 1.25, reach), at(qx, qy, 0.95, reach * 1.05), at(qx, qy, 0.6, reach * 0.62));
    }
    return out;
  };
  sheet(ctx, [spine[0]!, ...side(1), spine[22]!, ...side(-1).reverse()], LEAVES[tone], { raise: 0.6 });
  ctx.strokeStyle = 'rgba(250, 255, 225, 0.35)';
  ctx.lineWidth = 0.9;
  trace(ctx, spine, false);
  ctx.stroke();
}

function brad(ctx: Ctx, x: number, y: number): void {
  fill(ctx, ellipse(x + 0.5, y + 0.9, 2.7, 2.7, 14), 'rgba(28, 12, 30, 0.45)');
  fill(ctx, ellipse(x, y, 2.5, 2.5, 14), BRASS);
  fill(ctx, ellipse(x - 0.7, y - 0.8, 0.95, 0.8, 10), '#fff2c4');
}

/** Dirseği olan iki parçalı kağıt kol. */
function limb(ctx: Ctx, from: Pt, to: Pt, bendSide: number, color: string, hand: string, length: number): void {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const far = Math.min(Math.hypot(dx, dy), length * 0.985) || 1;
  const a = Math.atan2(dy, dx);
  const elbow = Math.acos(Math.min(1, far / length));
  const joint: Pt = [
    from[0] + Math.cos(a + elbow * bendSide) * (length / 2),
    from[1] + Math.sin(a + elbow * bendSide) * (length / 2),
  ];
  const end: Pt = [from[0] + Math.cos(a) * far, from[1] + Math.sin(a) * far];
  const strip = (p: Pt, q: Pt, w: number): Pt[] => {
    const u = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const at = ([x, y]: Pt, turn: number, r: number): Pt => [x + Math.cos(u + turn) * r, y + Math.sin(u + turn) * r];
    const r = w / 2;
    return [at(p, Math.PI / 2, r), at(p, Math.PI * 0.8, r), at(p, -Math.PI * 0.8, r), at(p, -Math.PI / 2, r), at(q, -Math.PI / 2, r), at(q, -Math.PI * 0.2, r), at(q, Math.PI * 0.2, r), at(q, Math.PI / 2, r)];
  };
  const paw = ellipse(end[0] + Math.cos(a) * 1, end[1] + Math.sin(a) * 1, 6.6, 6.2, 9);
  sheet(ctx, paw, hand, { raise: 0.6, plain: true });
  sheet(ctx, strip(joint, end, 7.4), color, { raise: 0.6, plain: true });
  sheet(ctx, strip(from, joint, 8.4), color, { raise: 0.6, plain: true });
  brad(ctx, joint[0], joint[1]);
}

interface Face {
  x: number;
  y: number;
  gap: number;
  r: number;
  drop: number;
}
const FACES: readonly Face[] = [
  { x: 3, y: -52, gap: 13.5, r: 10, drop: 19 },
  { x: 2, y: -80, gap: 11, r: 8.6, drop: 17.5 },
  { x: 3, y: -47, gap: 13.5, r: 10.4, drop: 18.5 },
  { x: 2, y: -71, gap: 11.4, r: 9.8, drop: 16 },
];

function drawFace(ctx: Ctx, rig: Rig, tones: Stack['tones']): void {
  const face = FACES[rig.who]!;
  const lidTone = [tones[2], tones[3], tones[3], tones[3]][rig.who]!;
  ctx.save();
  unflatten(ctx, rig, face.y, 27, 0.9);
  ctx.translate(face.x + rig.look[0] * 0.5, face.y);

  // Yanaklar: iki küçük kağıt pul.
  const cheek = ['#f29a86', '#f9c489', '#c68fc4', '#ee8a4e'][rig.who]!;
  for (const side of [-1, 1]) {
    sheet(ctx, ellipse(side * (face.gap + 8.5), face.r + 2.5, 5, 4.2, 10), cheek, { raise: 0.3, plain: true });
  }

  for (const side of [-1, 1] as const) {
    const i = side === -1 ? 0 : 1;
    const lid = rig.lids[i];
    const r = face.r * (rig.who === 3 ? rig.wide : 1);
    ctx.save();
    ctx.translate(side * face.gap, 0);
    if (rig.dizzy) {
      sheet(ctx, ellipse(0, 0, r, r, 16), CREAM, { raise: 0.5, plain: true });
      const bar = ribbon([[-r * 0.55, 0], [r * 0.55, 0]], () => 3.2);
      for (const turn of [0.78, -0.78]) {
        ctx.save();
        ctx.rotate(turn);
        fill(ctx, bar, NIGHT);
        ctx.restore();
      }
      ctx.restore();
      continue;
    }
    const white = ellipse(0, 0, r, r, 18);
    sheet(ctx, white, CREAM, { raise: 0.5, plain: true });
    clipped(ctx, white, () => {
      const pr = r * [0.5, 0.52, 0.55, 0.42][rig.who]!;
      fill(ctx, ellipse(rig.look[0] * 1.3 - side * 0.8, rig.look[1] * 1.3 + 0.8, pr, pr, 14), NIGHT);
      fill(ctx, ellipse(rig.look[0] * 1.3 - side * 0.8 - pr * 0.36, rig.look[1] * 1.3 + 0.4 - pr * 0.4, pr * 0.3, pr * 0.3, 8), CREAM);
      if (lid > 0.02) {
        // Göz kapağı da ayrı bir kağıt; gözün üstüne gölgesi düşer.
        ctx.rotate(rig.lidTilt * -side);
        const edge = lerp(-r * 1.1, r * 1.04, lid);
        ctx.fillStyle = 'rgba(28, 12, 30, 0.32)';
        ctx.fillRect(-r * 2, -r * 3, r * 4, r * 3 + edge + 2.2);
        ctx.fillStyle = lidTone;
        ctx.fillRect(-r * 2, -r * 3, r * 4, r * 3 + edge);
        ctx.fillStyle = 'rgba(28, 12, 30, 0.75)';
        ctx.fillRect(-r * 2, edge - 1.2, r * 4, 1.8);
      }
    });
    if (lid > 0.9) {
      // Kapanınca alttaki ince hilal kirpik.
      fill(ctx, ribbon(arc([-r * 0.86, r * 0.34], [r * 0.86, r * 0.34], r * 0.2), (t) => 3.4 * Math.sin(Math.PI * (0.1 + 0.8 * t))), NIGHT);
    }
    ctx.restore();
  }

  for (const side of [-1, 1] as const) {
    if (rig.who === 2 && !rig.dizzy) break; // Uykulu yüzde kaş yok; kapaklar yeter.
    const brow = rig.brows[side === -1 ? 0 : 1];
    ctx.save();
    ctx.translate(side * face.gap, -face.r - 3.4 - brow.lift);
    ctx.rotate(brow.angle * -side);
    const w = face.r * [1.12, 0.9, 0.9, 0.82][rig.who]!;
    const thick = [6.6, 3.8, 3.6, 3.8][rig.who]!;
    // Düz kesilmiş ince bir şerit; içe doğru kalınlaşır.
    const poly: Pt[] = [
      [side * -w, -thick * 0.5],
      [side * w, -thick * 0.2],
      [side * w * 1.04, thick * 0.3],
      [side * -w * 0.96, thick * 0.62],
    ];
    sheet(ctx, poly, NIGHT, { raise: 0.45, plain: true });
    ctx.restore();
  }

  const { open, curve, skew, grit } = rig.mouth;
  ctx.translate(skew * 3.5, face.drop);
  ctx.rotate(-skew * 0.2);
  if (open < 0.12) {
    const w = rig.who === 0 ? 8 : 10;
    const mouth = ribbon(arc([-w, -curve * 2.6], [w, -curve * 2.6 - skew * 3.6], curve * 3.4), (t) => (rig.who === 0 ? 4.2 : lerp(2.4, 4.8, t)) * Math.sin(Math.PI * (0.14 + 0.74 * t)) ** 0.6);
    fill(ctx, mouth, NIGHT);
  } else {
    const w = lerp(5, 13.5, open);
    const h = lerp(6, 16, open);
    const smile = curve > 0.3;
    const shape = smile
      ? snip([[-w, -h * 0.3], [0, -h * 0.28], [w, -h * 0.3], [w * 0.7, h * 0.36], [0, h * 0.62], [-w * 0.7, h * 0.36]], 4, 0.2)
      : ellipse(0, h * 0.08, w * 0.78, h * 0.5, 14);
    fill(ctx, shape, NIGHT);
    clipped(ctx, shape, () => {
      if (grit) {
        ctx.fillStyle = CREAM;
        ctx.fillRect(-w, -h * 0.5, w * 2, h * 0.72);
        ctx.fillStyle = NIGHT;
        for (let i = -2; i <= 2; i++) ctx.fillRect(i * w * 0.38 - 0.55, -h, 1.1, h * 2);
      } else {
        fill(ctx, ellipse(1, h * 0.6, w * 0.6, h * 0.34, 12), '#e4705f');
      }
    });
  }
  ctx.restore();
}

function greens(ctx: Ctx, rig: Rig, front: boolean): void {
  const [s0, s1, s2] = rig.sway;
  const f = rig.flare;
  const up = -Math.PI / 2;
  if (rig.who === 0 && front) {
    // Origami yıldız.
    ctx.save();
    unflatten(ctx, rig, -83, 48, 0.9);
    ctx.translate(1, -83);
    sheet(ctx, ribbon(bentSpine(0, 2, up + 0.08 + s0 * 0.6, 25, 0.5 + s1 * 0.9, 6), (t) => lerp(6, 8, t)), LEAVES[0], { raise: 0.5 });
    const petals = [
      [-2.6, 34, 14, 1, 0.4],
      [-0.54, 34, 14, 1, 0.4],
      [2.9, 44, 16, 0, 1],
      [0.24, 44, 16, 0, 1],
      [1.64, 22, 15, 2, 0],
    ] as const;
    for (const [a, len, w, tone, curl] of petals) {
      const side = Math.sign(Math.cos(a));
      fold(ctx, 0, 2, a + s0 * 0.5 - side * f * 0.4, len, w, -side * (curl - f * 0.6) + s1 * 0.7, tone, 0.6);
    }
    ctx.restore();
  }
  if (rig.who === 1 && !front) {
    // Yelpaze gibi açılıp geriye yatan uzun yapraklar.
    for (const [a, len, w, tone, k] of [
      [-1.3, 42, 17, 0, 0.8],
      [0.55, 34, 16, 0, 0.6],
      [-0.72, 52, 19, 1, 1],
      [-0.08, 50, 19, 2, 1.1],
    ] as const) {
      frond(ctx, a * 4, -96, up + a * 0.82 + s0 * 0.6 * k, len * 1.06, w * 1.35, -0.5 + s1 * k + s2 * 0.5 + f * 0.4, tone);
    }
  }
  if (rig.who === 2 && front) {
    ctx.save();
    ctx.translate(-9, -90);
    // Sap: katlanmış kağıt şerit, yandan sarkar.
    const stem = bentSpine(3, -8, up + 0.3 + s0 * 0.8, 38, 2.3 + s1 * 1.3 + s2 * 0.9 - f, 9);
    sheet(ctx, ribbon(stem, (t) => lerp(10, 5.5, t)), LEAVES[0], { raise: 0.6 });
    const tip = stem.at(-1)!;
    sheet(ctx, ellipse(tip[0], tip[1], 5.6, 5.6, 10), '#e9c46a', { raise: 0.5, plain: true });
    // Zikzak kesilmiş takke.
    const sag = s0 * 6;
    const teeth: Pt[] = [
      [-20, -3], [-13, -13], [2, -17], [16, -12], [22, -2],
      [26 + sag, 15], [16, 5], [10 + sag, 19], [2, 6], [-7 + sag, 20], [-13, 5], [-25 + sag, 14],
    ];
    sheet(ctx, teeth.map(([x, y]): Pt => [x * 1.07, y * 1.1 + 2]), LEAVES[0], { raise: 0.8 });
    sheet(ctx, teeth.map(([x, y]): Pt => [x * 0.86, y * 0.82]), LEAVES[1], { raise: 0.6 });
    ctx.restore();
  }
  if (rig.who === 3 && !front) {
    for (const side of [-1, 1]) {
      fold(ctx, side * 12, -16, up + side * 1.08 + s0 * 0.4, 56, 23, side * (-0.34 - f * 0.6) + s1 * 0.6, 0);
      fold(ctx, side * 13, -16, up + side * 0.78 + s0 * 0.4, 50, 20, side * (-0.3 - f * 0.5) + s1 * 0.6, 1);
    }
  }
  if (rig.who === 3 && front) {
    // Makasla kıvrılmış ince şeritler; her tutam iki şerit.
    TUFT.forEach(({ x, angle, bend, length, loose }, i) => {
      for (const twin of [0, 1]) {
        const spine = bentSpine(x + twin * 2, -104, up + angle + twin * 0.16 + s0 * loose * 0.8, length * (1 - twin * 0.16), bend * (1 - f * 0.8) + s1 * loose * 1.4 + s2 * 0.7, 12);
        sheet(ctx, ribbon(spine, (t) => lerp(5.4, 3.6, t)), ['#b9612f', '#d98243', '#efa566'][(i + twin) % 3]!, { raise: 0.35, plain: true });
      }
    });
    for (const side of [-1, 1]) {
      fold(ctx, side * 9, -13, up + side * 1.05 + s0 * 0.25, 38, 19, side * (-0.4 - f * 0.4) + s1 * 0.4, 2);
    }
  }
}

const tomatoPoints: readonly Pt[] = [
  [0, -82], [17, -87], [36, -79], [47, -60], [45, -39], [30, -22], [9, -16],
  [-13, -16], [-33, -23], [-46, -40], [-47, -60], [-35, -79], [-16, -87],
];

const eggplantPoints: readonly Pt[] = [
  [-15, -99], [1, -98], [10, -86], [15, -71], [30, -54], [41, -36], [35, -19], [14, -14],
  [-12, -14], [-32, -21], [-39, -36], [-33, -55], [-30, -72], [-26, -88],
];
/** Merkeze doğru küçülen iç katman. */
const inset = (points: readonly Pt[], k: number, cx: number, cy: number): Pt[] =>
  points.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);

/** En alttaki krem karton: koyu zeminde de gövdenin kenarını belli eder. */
function backing(ctx: Ctx, poly: readonly Pt[]): void {
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  trace(ctx, poly);
  ctx.stroke();
}

function body(ctx: Ctx, rig: Rig, tones: Stack['tones']): void {
  if (rig.who === 0) {
    // Işığa doğru kayarak küçülen yuvarlak katmanlar ve kesilip yapıştırılmış bir parlama.
    const whole = snip(tomatoPoints, 4, 0.6);
    backing(ctx, whole);
    sheet(ctx, whole, tones[0], { raise: 1.2 });
    sheet(ctx, snip(inset(tomatoPoints, 0.89, -8, -57), 4, 0.6), tones[1], { raise: 0.7 });
    sheet(ctx, snip(inset(tomatoPoints, 0.74, -8, -56), 4, 0.6), tones[2], { raise: 0.7 });
    sheet(ctx, ribbon(arc([-34, -47], [-23, -70], -4, 8), (t) => 6.4 * Math.sin(Math.PI * (0.12 + 0.76 * t))), tones[3], { raise: 0.35, plain: true });
    return;
  }
  if (rig.who === 1) {
    // Tek bir havuç kalıbı; içinde alttan yukarı üst üste binen, ucu V kesilmiş şeritler.
    const whole = snip(mirror([[0, -102], [15, -101], [28, -93], [32, -78], [29, -58], [21.5, -37], [12, -20], [4, -12]]), 4, 0.5);
    backing(ctx, whole);
    sheet(ctx, whole, tones[0], { raise: 1.2 });
    clipped(ctx, whole, () => {
      [[-24, tones[1]], [-34, tones[0]], [-44, tones[1]], [-52, tones[2]]].forEach(([y, color]) => {
        const edge = Number(y);
        sheet(ctx, [[-42, -120], [42, -120], [42, edge - 9], [20, edge - 7], [7, edge - 1], [0, edge + 4], [-7, edge - 1], [-20, edge - 7], [-42, edge - 9]], String(color), { raise: 0.8 });
      });
      ctx.strokeStyle = 'rgba(255, 246, 225, 0.45)';
      ctx.lineWidth = 2;
      trace(ctx, whole);
      ctx.stroke();
    });
    return;
  }
  if (rig.who === 2) {
    const whole = snip(eggplantPoints, 4, 0.6);
    backing(ctx, whole);
    sheet(ctx, whole, tones[0], { raise: 1.2 });
    sheet(ctx, snip(inset(eggplantPoints, 0.86, 0, -40), 4, 0.6), tones[1], { raise: 0.7 });
    sheet(ctx, snip(inset(eggplantPoints, 0.7, 1, -37), 4, 0.6), tones[2], { raise: 0.7 });
    return;
  }
  const bare = rig.bare > 0.5;
  const column = snip(mirror([[0, -110], [9, -107], [18.5, -95], [25.5, -74], [27.5, -45], [25, -24], [14, -13]]), 4, 0.5);
  backing(ctx, column);
  sheet(ctx, column, bare ? '#cdb887' : tones[0], { raise: 1.2 });
  if (!bare) {
    clipped(ctx, column, () => {
      // Tane tane yapıştırılmış pullar; gölgeleri ucuza gelsin diye kaydırılmış kopya.
      for (let row = 0; row < 12; row++) {
        for (let col = -3; col <= 3; col++) {
          const x = col * 8.4;
          const y = -106 + row * 8.6 + (Math.abs(col) % 2) * 4.3;
          const tile: Pt[] = [[x - 3, y - 3.7], [x + 3, y - 3.7], [x + 3.8, y - 2.6], [x + 3.6, y + 2.8], [x + 2.4, y + 3.7], [x - 2.4, y + 3.7], [x - 3.6, y + 2.8], [x - 3.8, y - 2.6]];
          fill(ctx, tile.map(([u, v]): Pt => [u + 0.7, v + 1.5]), 'rgba(28, 12, 30, 0.32)');
          fill(ctx, tile, tones[1 + Math.floor(noise(row * 7 + col) * 2.99)]!);
        }
      }
    });
  }
  sheet(ctx, snip([[2, -91], [18, -85], [25, -69], [18, -53], [2, -47], [-15, -53], [-22, -69], [-15, -85]], 4, 0.4), bare ? '#efe0b4' : tones[2], { raise: 0.7 });
}

const SHOULDERS: readonly (readonly [Pt, Pt])[] = [
  [[-38, -50], [39, -50]],
  [[-22, -61], [23, -61]],
  [[-30, -46], [32, -46]],
  [[-23, -48], [24, -48]],
];
const HIPS = [15, 5, 13, 9];

export function drawPaper(ctx: Ctx, rig: Rig): void {
  const { tones } = STACKS[rig.who]!;
  const [back, near] = SHOULDERS[rig.who]!;
  const { x: shade, width, high } = shadowOf(rig);
  if (rig.shadow) fill(ctx, ellipse(4 + shade, 1, (rig.who === 0 ? 43 : 35) * width, 5 * (1 - high * 0.4), 22), `rgba(28, 12, 30, ${0.34 - high * 0.18})`);

  // Bacaklar: birer şerit, ucunda yarım daire ayak.
  for (const i of [0, 1] as const) {
    const side = i === 0 ? -1 : 1;
    const hip = toStage(rig, [side * HIPS[rig.who]!, -26]);
    const { at, turn } = footAt(rig, i, [side * (HIPS[rig.who]! + 2), 2]);
    const ankle: Pt = [at[0] + Math.sin(turn) * 4, at[1] - Math.cos(turn) * 4];
    sheet(ctx, ribbon([hip, ankle], () => 7.6), tones[0], { raise: 0.5, plain: true });
    ctx.save();
    ctx.translate(at[0] + 2.5, at[1]);
    ctx.rotate(turn);
    sheet(ctx, [[-9.5, 0], [-8.4, -4.6], [-4.6, -7.8], [0.6, -8.8], [5.8, -7.4], [9.8, -4], [11, 0]], NIGHT, { raise: 0.5, plain: true });
    ctx.restore();
  }

  ctx.save();
  ctx.translate(0, -rig.lift);
  ctx.rotate(rig.tilt);
  ctx.scale(rig.sx, rig.sy);
  greens(ctx, rig, false);
  const length = 50;
  limb(ctx, back, rig.hands[0], rig.who === 3 ? -1 : 1, tones[0], tones[3], length);
  const nearFirst = rig.who === 3 && rig.action !== 'itme';
  if (nearFirst) limb(ctx, near, rig.hands[1], 1, tones[0], tones[3], length);
  bake(ctx, `c${rig.who}${rig.bare > 0.5}`, (c) => body(c, rig, tones));
  if (rig.flush > 0.05) {
    ctx.globalAlpha = rig.flush * 0.8;
    const f = FACES[rig.who]!;
    for (const side of [-1, 1]) fill(ctx, ellipse(f.x + side * (f.gap + 9), f.y + f.r + 3, 7.5, 6, 12), '#e2443f');
    ctx.globalAlpha = 1;
  }
  drawFace(ctx, rig, tones);
  greens(ctx, rig, true);
  if (!nearFirst) limb(ctx, near, rig.hands[1], rig.who === 1 ? 1 : -1, tones[1], tones[3], length);
  ctx.restore();

  for (const bit of rig.bits) {
    ctx.save();
    ctx.translate(bit.x, bit.y);
    ctx.rotate(bit.turn);
    // Uçuşan kağıt kırpıkları dönerken incelir.
    ctx.scale(1, Math.abs(Math.cos(bit.turn * 1.3)) * 0.85 + 0.15);
    const s = 6.4 * bit.size;
    const color = rig.who === 3 ? (bit.index % 3 ? CREAM : '#f8dc85') : tones[(1 + (bit.index % 3)) as 1 | 2 | 3];
    sheet(ctx, bit.index % 2 ? [[-s, -s * 0.6], [s, -s * 0.5], [s * 0.8, s * 0.6], [-s * 0.9, s * 0.5]] : [[0, -s], [s, s * 0.6], [-s, s * 0.7]], color, { raise: 0.5, plain: true });
    ctx.restore();
  }
}
