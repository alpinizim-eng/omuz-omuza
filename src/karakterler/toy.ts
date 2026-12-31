import {
  arc,
  bake,
  bentSpine,
  bounds,
  clipped,
  ellipse,
  fill,
  lerp,
  mirror,
  ribbon,
  spline,
  trace,
  type Ctx,
  TUFT,
  type Pt,
} from './geom';
import { footAt, shadowOf, unflatten, type Rig } from './rig';

/**
 * A) Yumuşak ve tombul. Kontur yok; biçimi ışık, gölge ve parlama kurar: ışık sol üstten gelir,
 * altta zeminden seken sıcak bir ışık, kenarlarda yumuşak kararma vardır.
 */
interface Tone {
  hi: string;
  base: string;
  low: string;
  deep: string;
  /** Alttan seken ışık. */
  bounce: string;
}

const TONES: readonly Tone[] = [
  { hi: '#ff9477', base: '#f4513f', low: '#d02c3a', deep: '#8e1631', bounce: '#ff8a62' },
  { hi: '#ffc27a', base: '#fb8b2b', low: '#e0601a', deep: '#a03a12', bounce: '#ffb35c' },
  { hi: '#b48cf0', base: '#7d4cc9', low: '#55299b', deep: '#30135f', bounce: '#b276e6' },
  { hi: '#fff2a8', base: '#ffd442', low: '#f0a51f', deep: '#ab6510', bounce: '#ffdf7a' },
];
const LEAF: Tone = { hi: '#a4e07a', base: '#5fb64e', low: '#358644', deep: '#1b5535', bounce: '#9ade6c' };
const SILK: Tone = { hi: '#ffd9a0', base: '#e59a55', low: '#b9652f', deep: '#7a3a1c', bounce: '#ffc98a' };

const alpha = (hex: string, a: number): string => {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${v >> 16}, ${(v >> 8) & 255}, ${v & 255}, ${a})`;
};

/** Hacimli gövde: tek şekli birkaç yumuşak geçişle toplar. */
function mould(ctx: Ctx, poly: readonly Pt[], tone: Tone, gloss = 1, rim = 1): void {
  const b = bounds(poly);
  const size = Math.max(b.w, b.h);
  const light = ctx.createRadialGradient(
    b.x + b.w * 0.33,
    b.y + b.h * 0.24,
    size * 0.02,
    b.x + b.w * 0.42,
    b.y + b.h * 0.4,
    size * 0.78,
  );
  light.addColorStop(0, tone.hi);
  light.addColorStop(0.36, tone.base);
  light.addColorStop(0.78, tone.low);
  light.addColorStop(1, tone.deep);
  fill(ctx, poly, light);
  clipped(ctx, poly, () => {
    // Kenarlarda yumuşak kararma.
    ctx.strokeStyle = alpha(tone.deep, 0.14);
    ctx.lineJoin = 'round';
    // Ekranda birkaç piksel kalan parçalarda tek geçiş yeter.
    const m = ctx.getTransform();
    const passes = size * Math.hypot(m.a, m.b) < 16 ? 1 : 3;
    for (let i = 1; i <= passes; i++) {
      ctx.lineWidth = size * 0.052 * i * rim;
      trace(ctx, poly);
      ctx.stroke();
    }
    // Zeminden seken ışık.
    const back = ctx.createRadialGradient(
      b.x + b.w * 0.66,
      b.y + b.h * 1.04,
      0,
      b.x + b.w * 0.66,
      b.y + b.h * 1.04,
      size * 0.42,
    );
    back.addColorStop(0, alpha(tone.bounce, 0.75));
    back.addColorStop(1, alpha(tone.bounce, 0));
    ctx.fillStyle = back;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    if (gloss > 0) {
      glow(ctx, b.x + b.w * 0.3, b.y + b.h * 0.2, b.w * 0.24, b.h * 0.13, -0.5, 0.62 * gloss);
      glow(ctx, b.x + b.w * 0.25, b.y + b.h * 0.18, b.w * 0.1, b.h * 0.05, -0.5, 0.75 * gloss);
    }
  });
}

/** Yumuşak kenarlı parlama. */
function glow(ctx: Ctx, x: number, y: number, rx: number, ry: number, turn: number, power: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(255, 255, 255, ${power})`);
  g.addColorStop(0.55, `rgba(255, 255, 255, ${power * 0.55})`);
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

/** Tombul yaprak: dipten uca bükülür. */
function plump(ctx: Ctx, x: number, y: number, angle: number, length: number, width: number, bend: number, tone = LEAF): void {
  const spine = bentSpine(x, y, angle, length, bend, 14);
  mould(ctx, ribbon(spine, (t) => width * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.62), tone, 0, 0.7);
  ctx.strokeStyle = 'rgba(235, 255, 200, 0.4)';
  ctx.lineWidth = Math.max(1.3, width * 0.09);
  ctx.lineCap = 'round';
  trace(ctx, spine.slice(2, -3), false);
  ctx.stroke();
}

interface Face {
  y: number;
  gap: number;
  rx: number;
  ry: number;
  /** Ağzın göz hizasından aşağıda oluşu. */
  drop: number;
  /** Gözün dibindeki renkli ışık. */
  iris: string;
}

const FACES: readonly Face[] = [
  { y: -42, gap: 16, rx: 10.2, ry: 12.2, drop: 18, iris: '#d9583a' },
  { y: -66, gap: 13.4, rx: 9.4, ry: 11.6, drop: 17.5, iris: '#d9873a' },
  { y: -44, gap: 14, rx: 10, ry: 11.4, drop: 17.5, iris: '#9c78ee' },
  { y: -65, gap: 12.6, rx: 9.6, ry: 11.6, drop: 20.5, iris: '#d59a2c' },
];

function drawEye(ctx: Ctx, rig: Rig, face: Face, tone: Tone, side: -1 | 1, x: number): void {
  const lid = rig.lids[side === -1 ? 0 : 1];
  const rx = face.rx * rig.wide;
  const ry = face.ry * rig.wide;
  ctx.save();
  ctx.translate(x, face.y);
  if (rig.dizzy) {
    ctx.strokeStyle = tone.deep;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 4.4 + rig.time * 5 * side;
      const r = 1 + (i / 40) * rx * 0.86;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (lid > 0.92) {
    // Kapalı göz: yumuşak bir kirpik çizgisi.
    ctx.strokeStyle = tone.deep;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -ry * 0.42, rx * 0.95, 0.35, Math.PI - 0.35);
    ctx.stroke();
    ctx.restore();
    return;
  }
  // Göz yuvasının yumuşak gölgesi; kapağın altında kalan yarıda görünür, yoksa gözlük gibi durur.
  ctx.save();
  ctx.rotate(rig.lidTilt * -side);
  ctx.beginPath();
  ctx.rect(-rx * 2, lerp(-ry * 1.15, ry * 0.95, lid), rx * 4, ry * 3);
  ctx.clip();
  ctx.rotate(rig.lidTilt * side);
  fill(ctx, ellipse(0.4, 1, rx + 1.5, ry + 1.5), alpha(tone.deep, 0.22));
  ctx.restore();
  const ball = ellipse(0, 0, rx, ry);
  const dark = ctx.createLinearGradient(0, -ry, 0, ry);
  dark.addColorStop(0, '#1a0c1a');
  dark.addColorStop(1, '#34182c');
  fill(ctx, ball, dark);
  clipped(ctx, ball, () => {
    const [lx, ly] = rig.look;
    // Gözün dibinde, renkli ışığın toplandığı hilal.
    ctx.save();
    trace(ctx, ellipse(lx * 0.5, 0, rx * 0.8, ry * 0.82, 24));
    ctx.clip();
    const pool = ctx.createLinearGradient(0, ry * 0.05, 0, ry * 0.85);
    pool.addColorStop(0, alpha(face.iris, 0));
    pool.addColorStop(1, face.iris);
    ctx.fillStyle = pool;
    ctx.fillRect(-rx, 0, rx * 2, ry);
    ctx.restore();
    fill(ctx, ellipse(-rx * 0.27 + lx * 0.9, -ry * 0.36 + ly * 0.8, rx * 0.4, ry * 0.36), '#ffffff');
    fill(ctx, ellipse(rx * 0.4 + lx * 0.7, ry * 0.36 + ly * 0.6, rx * 0.17, ry * 0.15), 'rgba(255,255,255,0.9)');
    // Kapak: gövde renginde, eğimi kişiliği verir.
    if (lid > 0.01) {
      ctx.save();
      ctx.rotate(rig.lidTilt * -side);
      const edge = lerp(-ry * 1.15, ry * 0.95, lid);
      const skin = ctx.createLinearGradient(0, -ry * 1.4, 0, edge);
      skin.addColorStop(0, tone.base);
      skin.addColorStop(1, tone.low);
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.moveTo(-rx * 2, -ry * 3);
      ctx.lineTo(rx * 2, -ry * 3);
      ctx.lineTo(rx * 2, edge - 1.5);
      ctx.quadraticCurveTo(0, edge + 3, -rx * 2, edge - 1.5);
      ctx.fill();
      ctx.strokeStyle = tone.deep;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(rx * 2, edge - 1.5);
      ctx.quadraticCurveTo(0, edge + 3, -rx * 2, edge - 1.5);
      ctx.stroke();
      ctx.restore();
    }
  });
  ctx.restore();
}

function drawBrow(ctx: Ctx, rig: Rig, face: Face, tone: Tone, side: -1 | 1, x: number): void {
  const brow = rig.brows[side === -1 ? 0 : 1];
  ctx.save();
  ctx.translate(x, face.y - face.ry - 4.5 - brow.lift);
  ctx.rotate(brow.angle * -side);
  const w = face.rx * 0.98;
  fill(ctx, ribbon(arc([-w, 1], [w, 1], 1.6), (t) => 4.8 * Math.sin(Math.PI * (0.16 + t * 0.68))), tone.deep);
  ctx.restore();
}

function drawMouth(ctx: Ctx, rig: Rig, face: Face, tone: Tone, x: number): void {
  const { open, curve, skew, grit } = rig.mouth;
  const y = face.y + face.drop;
  const w = lerp(7, 11.5, Math.max(open, Math.abs(curve) * 0.55));
  ctx.save();
  ctx.translate(x + skew * 3.5, y);
  ctx.rotate(-skew * 0.2);
  if (open < 0.12) {
    ctx.strokeStyle = tone.deep;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    if (skew > 0.5) {
      // Tek yana çekilen sırıtış: ucu kalkık, yanağa gömülü.
      ctx.restore();
      ctx.save();
      ctx.translate(x + 2, y - 1);
      const smirk = spline([[-8, 1.5], [0, 4.6], [8, 2.2], [13.5, -5]], false, 8);
      fill(ctx, ribbon(smirk, (t) => 1.8 + 3.4 * Math.sin(Math.PI * (0.12 + 0.7 * t))), tone.deep);
      fill(ctx, ribbon(arc([10.6, -7.4], [16, -3.6], -1.2), (t) => 3 * Math.sin(Math.PI * (0.15 + 0.7 * t))), tone.deep);
    } else {
      ctx.beginPath();
      ctx.moveTo(-w, -curve * 3);
      ctx.quadraticCurveTo(0, curve * 6.4, w, -curve * 3);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  const h = lerp(4, 15, open);
  const top = -h * 0.36;
  const shape = spline(
    [
      [-w, top - curve * 2],
      [0, top + curve * 1.6],
      [w, top - curve * 2],
      [w * 0.72, top + h * 0.72],
      [0, top + h],
      [-w * 0.72, top + h * 0.72],
    ],
    true,
    8,
  );
  fill(ctx, shape, '#5a1226');
  clipped(ctx, shape, () => {
    fill(ctx, ellipse(1, top + h * 0.98, w * 0.68, h * 0.44), '#ff7d86');
    ctx.fillStyle = '#fffdf6';
    if (grit) {
      ctx.fillRect(-w, top - 4, w * 2, h * 0.62 + 4);
      ctx.fillStyle = 'rgba(90, 18, 38, 0.55)';
      for (let i = -2; i <= 2; i++) ctx.fillRect(i * w * 0.36 - 0.6, top - 4, 1.2, h * 0.62 + 4);
    } else if (open > 0.5 && rig.who === 3) {
      ctx.beginPath();
      ctx.roundRect(-w * 0.6, top - 5, w * 1.2, h * 0.24 + 5, 3);
      ctx.fill();
    }
  });
  ctx.strokeStyle = tone.deep;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  trace(ctx, shape);
  ctx.stroke();
  ctx.restore();
}

function drawFace(ctx: Ctx, rig: Rig): void {
  const face = FACES[rig.who]!;
  const tone = TONES[rig.who]!;
  const x = 3.5 + rig.look[0] * 0.6;
  ctx.save();
  unflatten(ctx, rig, face.y, 26, 0.92);
  for (const side of [-1, 1]) {
    const blush = ctx.createRadialGradient(x + side * (face.gap + 9), face.y + 12, 0, x + side * (face.gap + 9), face.y + 12, 10);
    blush.addColorStop(0, `rgba(255, 74, 96, ${0.5 + rig.flush * 0.3})`);
    blush.addColorStop(1, 'rgba(255, 74, 96, 0)');
    ctx.fillStyle = blush;
    ctx.fillRect(x + side * (face.gap + 9) - 11, face.y + 1, 22, 22);
  }
  for (const side of [-1, 1] as const) drawEye(ctx, rig, face, tone, side, x + side * face.gap);
  if (!rig.dizzy) for (const side of [-1, 1] as const) drawBrow(ctx, rig, face, tone, side, x + side * face.gap);
  drawMouth(ctx, rig, face, tone, x);
  ctx.restore();
}

const tomatoBody = Array.from({ length: 72 }, (_, i): Pt => {
  // Beş dilimli, basık ve tombul.
  const a = (i / 72) * Math.PI * 2;
  const lobe = 1 + 0.028 * Math.cos(a * 5 + Math.PI / 2);
  const dent = 1 - 0.13 * Math.exp(-((a - Math.PI * 1.5) ** 2) / 0.09);
  return [Math.cos(a) * 45 * lobe, -41 + Math.sin(a) * 36 * lobe * dent];
});
const carrotBody = spline(
  mirror([
    [0, -96],
    [18, -95],
    [33, -86],
    [36, -70],
    [31.5, -49],
    [23.5, -27],
    [14.5, -11],
    [6, -6],
  ]),
);
const eggplantBody = spline([
  [-13, -97],
  [2, -97],
  [11, -87],
  [14, -72],
  [26, -56],
  [38, -37],
  [36, -17],
  [18, -6],
  [-10, -6],
  [-31, -14],
  [-37, -33],
  [-31, -53],
  [-28, -70],
  [-25, -86],
]);
const cornBody = spline(
  mirror([
    [0, -110],
    [10, -107],
    [20.5, -95],
    [27.5, -75],
    [30, -48],
    [27, -20],
    [17, -7],
  ]),
);

function kernels(ctx: Ctx, bare: number): void {
  const tone = TONES[3]!;
  clipped(ctx, cornBody, () => {
    for (let row = 0; row < 12; row++) {
      for (let col = -3; col <= 3; col++) {
        // Dik sütunlar; silindirin yanlarına doğru daralır, komşu sütun yarım tane kayar.
        const turn = col / 3.5;
        const y = -106 + row * 9.6 + (Math.abs(col) % 2) * 4.8;
        const x = Math.sin(turn * 1.4) * 31;
        const w = 5.8 * Math.cos(turn * 1.22);
        const g = ctx.createRadialGradient(x - w * 0.35, y - 2, 0.4, x, y, 6.4);
        const shade = Math.abs(turn) * 0.5 + (turn > 0 ? 0.12 : 0);
        g.addColorStop(0, bare > 0.5 ? '#fffbe6' : tone.hi);
        g.addColorStop(0.55, bare > 0.5 ? '#efe2b4' : shade > 0.42 ? '#f7b92d' : tone.base);
        g.addColorStop(1, bare > 0.5 ? '#c9b27c' : tone.low);
        ctx.beginPath();
        ctx.roundRect(x - w, y - 4.4, w * 2, 8.8, 3.6);
        ctx.fillStyle = g;
        ctx.fill();
      }
    }
  });
}

function foot(ctx: Ctx, rig: Rig, index: 0 | 1, tone: Tone): void {
  const { at, turn } = footAt(rig, index, [index === 0 ? -13 : 13, 2]);
  ctx.save();
  ctx.translate(at[0] + 1.5, at[1] + (1 - rig.lying) * rig.lift * 0.1);
  ctx.rotate(turn);
  mould(ctx, ellipse(1.5, -6, 12, 7.4), { ...tone, hi: tone.base, base: tone.low, low: tone.deep }, 0.4, 0.8);
  ctx.restore();
}

function arm(ctx: Ctx, rig: Rig, index: 0 | 1, from: Pt, tone: Tone): void {
  const to = rig.hands[index];
  // Oyuncak kol kısadır: hedefe uzanır ama tam varmaz.
  const reach = 0.78;
  const end: Pt = [lerp(from[0], to[0], reach), lerp(from[1], to[1], reach)];
  const spine = arc(from, end, index === 0 ? 2.5 : -2.5);
  const poly = ribbon(spine, (t) => lerp(10, 12.5, t));
  mould(ctx, poly, tone, 0, 0.8);
  mould(ctx, ellipse(end[0], end[1], 8, 7.6), tone, 0.8, 0.8);
}

/** Yapraklar, saplar ve püsküller; `front` gövdenin önünde kalanlardır. */
function greens(ctx: Ctx, rig: Rig, front: boolean): void {
  const [s0, s1, s2] = rig.sway;
  const f = rig.flare;
  const up = -Math.PI / 2;
  if (rig.who === 0 && front) {
    ctx.save();
    unflatten(ctx, rig, -72, 46, 0.9);
    ctx.translate(1, -72);
    // Uçları yukarı kıvrılan yıldız: siluette gövdenin dışına taşar.
    for (const [a, len, w, curl, k] of [
      [-2.62, 33, 12, 0.5, 1],
      [-0.52, 33, 12, 0.5, 1],
      [2.86, 39, 13.5, 1.05, 0.9],
      [0.28, 39, 13.5, 1.05, 0.9],
      [1.7, 20, 11.5, 0.2, 0.5],
    ] as const) {
      const side = Math.sign(Math.cos(a));
      plump(ctx, side * 2, 0, a + s0 * k * 0.5 - side * f * 0.5, len, w, s1 * k * 1.3 + s2 * 0.4 - side * (curl - f));
    }
    const stem = bentSpine(0, 1, up + 0.12 + s0 * 0.6, 24, 0.55 + s1 * 0.9);
    mould(ctx, ribbon(stem, (t) => lerp(7, 9, t ** 3)), { ...LEAF, base: LEAF.low, low: LEAF.deep }, 0, 0.7);
    ctx.restore();
  }
  if (rig.who === 1 && !front) {
    // Arkaya taranmış, kabarık saç gibi yapraklar.
    for (const [a, len, w, k, x] of [
      [-0.62, 28, 13, 0.7, 7],
      [-2.42, 30, 14, 1, -8],
      [-0.12, 36, 14, 0.8, 4],
      [-1.3, 40, 16, 1.1, -4],
      [-0.72, 45, 18, 1.25, 0],
    ] as const) {
      plump(ctx, x, -92, up + a * 0.72 + 0.3 + s0 * k * 0.6, len, w, -0.95 + s1 * k * 1.2 + s2 * 0.4 + f * 0.4);
    }
  }
  if (rig.who === 2 && front) {
    ctx.save();
    ctx.translate(-8, -89);
    for (const [a, len] of [
      [2.5, 25],
      [1.72, 21],
      [0.62, 27],
      [1.15, 17],
    ] as const) plump(ctx, 0, -2, a + s0 * 0.25, len, 13, -Math.sign(Math.cos(a)) * -0.3 + s1 * 0.5);
    mould(ctx, spline([[-17, -1], [-9, -10], [3, -13], [15, -9], [20, 0], [9, 5], [-7, 5]]), LEAF, 0.4, 0.8);
    // Uyku takkesi gibi yana sarkan sap.
    const stem = bentSpine(3, -9, up + 0.25 + s0 * 0.7, 30, 1.9 + s1 * 1.3 + s2 * 0.8 - f * 0.9, 16);
    mould(ctx, ribbon(stem, (t) => lerp(10, 7, t)), { ...LEAF, hi: LEAF.base, base: LEAF.low, low: LEAF.deep }, 0, 0.7);
    const tip = stem.at(-1)!;
    mould(ctx, ellipse(tip[0], tip[1], 5.4, 5), LEAF, 0.5, 0.7);
    ctx.restore();
  }
  if (rig.who === 3 && !front) {
    for (const side of [-1, 1]) {
      plump(ctx, side * 15, -9, up + side * 1.05 + s0 * 0.5, 52, 23, side * (-0.55 - f * 0.6) + s1 * 0.6);
    }
  }
  if (rig.who === 3 && front) {
    for (const { x, angle, bend, length, loose } of TUFT) {
      const spine = bentSpine(x, -104, up + angle + s0 * loose * 0.8, length, bend * (1 - f * 0.8) + s1 * loose * 1.4 + s2 * 0.7, 14);
      mould(ctx, ribbon(spine, (t) => 9 * Math.sin(Math.PI * (0.26 + t * 0.66)) ** 0.7), SILK, 0, 0.5);
    }
    for (const side of [-1, 1]) {
      plump(ctx, side * 8, -4, up + side * 1.08 + s0 * 0.25, 36, 19, side * (-0.62 - f * 0.4) + s1 * 0.35);
    }
  }
}

const SHOULDERS: readonly (readonly [Pt, Pt])[] = [
  [[-38, -37], [39, -37]],
  [[-24, -56], [25, -56]],
  [[-31, -40], [32, -40]],
  [[-26, -46], [27, -46]],
];

/** Yerdeki yumuşak gölge; zıpladıkça küçülüp solar. */
function ground(ctx: Ctx, rig: Rig): void {
  const { x, width, high: h } = shadowOf(rig);
  const w = (rig.who === 0 ? 44 : 36) * width;
  ctx.save();
  ctx.translate(x, 0);
  ctx.scale(w, 8.5 * (1 - h * 0.4));
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(30, 10, 34, ${0.46 * (1 - h * 0.65)})`);
  g.addColorStop(1, 'rgba(30, 10, 34, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function drawToy(ctx: Ctx, rig: Rig): void {
  const tone = TONES[rig.who]!;
  const body = [tomatoBody, carrotBody, eggplantBody, cornBody][rig.who]!;
  const [back, near] = SHOULDERS[rig.who]!;
  if (rig.shadow) ground(ctx, rig);
  foot(ctx, rig, 0, tone);
  foot(ctx, rig, 1, tone);

  ctx.save();
  ctx.translate(0, -rig.lift);
  ctx.rotate(rig.tilt);
  ctx.scale(rig.sx, rig.sy);
  greens(ctx, rig, false);
  arm(ctx, rig, 0, back, tone);
  if (rig.who !== 1 && rig.who !== 0) arm(ctx, rig, 1, near, tone);
  bake(ctx, `a${rig.who}`, (c) => mould(c, body, tone, rig.who === 3 ? 0 : 1));
  if (rig.who === 1) {
    // Havucun boğum çizgileri.
    clipped(ctx, body, () => {
      for (const [x, y, w] of [[-29, -48, 15], [17, -38, 14], [-18, -27, 13], [7, -19, 12], [22, -80, 12]] as const) {
        ctx.strokeStyle = alpha(tone.deep, 0.34);
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        trace(ctx, arc([x, y], [x + w, y + 1], -1.6), false);
        ctx.stroke();
      }
    });
  }
  if (rig.who === 3) {
    bake(ctx, `taneler${rig.bare > 0.5}`, (c) => kernels(c, rig.bare));
    // Yüzün oturduğu pürüzsüz tombul maske.
    const mask = ellipse(2.5, -59, 27, 24);
    mould(ctx, mask, rig.bare > 0.5 ? { hi: '#fffbe9', base: '#f3e6bd', low: '#dcc690', deep: '#a98d55', bounce: '#fff3cf' } : tone, 0.35, 0.45);
  }
  if (rig.flush > 0.05) {
    clipped(ctx, body, () => {
      const b = bounds(body);
      ctx.fillStyle = `rgba(214, 20, 44, ${rig.flush * 0.3})`;
      ctx.fillRect(b.x, b.y, b.w, b.h);
    });
  }
  drawFace(ctx, rig);
  greens(ctx, rig, true);
  if (rig.who === 1 || rig.who === 0) arm(ctx, rig, 1, near, tone);
  ctx.restore();

  for (const bit of rig.bits) {
    ctx.save();
    ctx.translate(bit.x, bit.y);
    ctx.rotate(bit.turn);
    if (rig.who === 3) {
      const pop: Tone = { hi: '#ffffff', base: '#fff3d2', low: '#f1d28c', deep: '#c79a4e', bounce: '#ffffff' };
      for (const [x, y] of [[-3.5, 0], [3.5, 0.5], [0, -4], [0.5, 3.5]] as const) mould(ctx, ellipse(x * bit.size, y * bit.size, 4.6 * bit.size, 4.4 * bit.size, 16), pop, 0, 0.5);
    } else {
      mould(ctx, ellipse(0, 0, 5.6 * bit.size, 4.6 * bit.size, 20), tone, 1, 0.6);
    }
    ctx.restore();
  }
}
