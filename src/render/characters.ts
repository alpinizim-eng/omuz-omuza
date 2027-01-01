import { arc, bentSpine, clamp, clipped, ellipse, fill, lerp, ribbon, spline, trace, type Ctx, type Pt } from './geom';
import { INK, bake, facets, hose, ink, setBrush, toon, union, type Area } from './ink';
import { act, footAt, shadowOf, toStage, unflatten, type Rig, type Who } from './rig';

/**
 * Bostan takımı. Gövde yukarıda, uzun hortum bacakların üstündedir; yüz gövdenin yarısını kaplar.
 * Her biri rengi kadar siluetiyle, duruşuyla ve ayakkabısıyla da ayırt edilir.
 */
export interface Character {
  name: string;
  /** Küçük göstergelerdeki rengi. */
  color: string;
  /** Ölürken söylediği. */
  lastWords: string;
  /** Bir çizim biriminin dünyadaki boyu (px); gövde 28x36'lık çarpışma kutusuna böyle oturur. */
  size: number;
  /** Yapraklar yatınca tepenin yerden yüksekliği (birim): omza basan buraya basar. */
  crown: number;
}

export const CHARACTERS: readonly Character[] = [
  { name: 'Domates', color: '#f2402f', lastWords: 'Ketçap oldum!', size: 0.345, crown: 97 },
  { name: 'Havuç', color: '#ff8a1f', lastWords: 'Ah… bayılıyorum!', size: 0.345, crown: 106 },
  { name: 'Patlıcan', color: '#8a4fd0', lastWords: 'Beş dakikacık…', size: 0.35, crown: 109 },
  { name: 'Mısır', color: '#ffd02e', lastWords: 'Patladım!', size: 0.335, crown: 113 },
];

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
    const ball = ellipse(cx, 0, rx, ry, facets());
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
      fill(ctx, ellipse(px, py, face.pupil, face.pupil * 1.35, facets()), INK);
      fill(ctx, ellipse(px - 1.5, py - 2.4, 1.6, 1.9, 10), '#ffffff');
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
    fill(ctx, ellipse(2, h * 0.86, w * 0.66, h * 0.42, 14), '#ff6b7a');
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

const SHOE: Area = { x: -14, y: -22, w: 44, h: 28 };

function shoe(ctx: Ctx, { who }: Rig, at: Pt, turn: number, tone: Tone): void {
  ctx.save();
  ctx.translate(at[0], at[1]);
  ctx.rotate(turn);
  bake(ctx, `ayakkabi-${who}`, SHOE, (c) => drawShoe(c, who, tone));
  ctx.restore();
}

function drawShoe(ctx: Ctx, who: Who, tone: Tone): void {
  const line = 3.2;
  if (who === 0) {
    // Ağır bot.
    union(ctx, [spline([[-8, -15], [5, -15], [8, -9], [17, -7], [18, -1], [-9, -1]], true, 5)], tone.shoe, line);
    ctx.fillStyle = tone.shoeLight;
    ctx.fillRect(-8, -14.5, 14, 4);
    ctx.fillStyle = INK;
    ctx.fillRect(-10, -3.4, 28, 3.4);
  } else if (who === 1) {
    // Sivri burunlu, parlak ayakkabı.
    const p = spline([[-8, -9], [3, -10], [12, -5], [23, -5.5], [21, -0.5], [-8, -0.5]], true, 5);
    union(ctx, [p], tone.shoe, line);
    fill(ctx, ellipse(8, -5.4, 4.6, 1.3, 14, 0.2), tone.shoeLight);
  } else if (who === 2) {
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

const HAND: Area = { x: -12, y: -20, w: 36, h: 40 };

function hand(ctx: Ctx, rig: Rig, index: 0 | 1, at: Pt, angle: number, tone: Tone): void {
  const open = rig.action !== 'push' && (rig.who !== 1 || index === 1);
  ctx.save();
  ctx.translate(at[0], at[1]);
  ctx.rotate(angle);
  bake(ctx, `el-${rig.who}-${open}-${rig.bare > 0.5}`, HAND, (c) => drawHand(c, rig.who, open, tone));
  ctx.restore();
}

function drawHand(ctx: Ctx, who: Who, open: boolean, tone: Tone): void {
  const line = 3;
  if (who === 3 && open) {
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
  } else if (who === 2 && open) {
    // Sarkık, gevşek el.
    union(ctx, [ellipse(3, 0, 6, 5.4, 18), ribbon(bentSpine(3, 1, 0.25, 10, 0.3, 5), () => 5.6), ribbon(bentSpine(2, -1, -0.5, 7, 0, 5), () => 4.6)], tone.light, line);
  } else if (who === 1 && open) {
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
}

/** Mısır püskülü: çoğu bir yana devrilir, birkaç tel öbür yana kaçar; siluette dağınık bir tutamdır. */
const TUFT: readonly { x: number; angle: number; bend: number; length: number; loose: number }[] = [
  { x: -3, angle: -0.6, bend: -1.5, length: 23, loose: 1.1 },
  { x: -2, angle: -0.22, bend: -1.5, length: 19, loose: 1.3 },
  { x: 3, angle: 0.75, bend: 1.75, length: 35, loose: 0.8 },
  { x: 2, angle: 0.5, bend: 2.15, length: 42, loose: 1 },
  { x: 1, angle: 0.24, bend: 2.3, length: 42, loose: 1.15 },
  { x: 0, angle: -0.02, bend: 2.2, length: 37, loose: 1.3 },
];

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
  if (rig.who < 2 || rig.action === 'push') fill(ctx, ellipse(from[0], from[1], 5.8, 5.8, 18), INK);
  hose(ctx, spine, 5.2, tone.base);
  const [a, b] = [spine.at(-3)!, spine.at(-1)!];
  hand(ctx, rig, index, to, Math.atan2(b[1] - a[1], b[0] - a[0]), tone);
}

/** Yaprak, sap ve püskül. Omzunda biri varken (`load`) yana yatarlar ki ayakların altı düz kalsın. */
function greens(ctx: Ctx, rig: Rig, front: boolean): void {
  const { load } = rig;
  const [s0, s1, s2] = rig.sway;
  const f = rig.flare * (1 - load);
  const up = -Math.PI / 2;
  if (rig.who === 0 && front) {
    // Öfkeden kalkmış, uçları yukarı kıvrık beş yapraklı yıldız ve kısa sap.
    ctx.save();
    unflatten(ctx, rig, -86, 52, 0.9);
    ctx.translate(2, -86);
    if (load < 0.5) hose(ctx, bentSpine(0, 0, up + 0.1 + s0 * 0.6, 27 * (1 - load), 0.6 + s1), 6.4, GREEN.shade);
    for (const [a, len, w, curl] of [
      [lerp(-2.55, -3.05, load), 34, 15, lerp(0.45, 0, load)],
      [lerp(-0.6, -0.1, load), 34, 15, lerp(0.45, 0, load)],
      [2.9, 43, 17, lerp(1.1, 0.1, load)],
      [0.24, 43, 17, lerp(1.1, 0.1, load)],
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
      const side = a > 0.2 ? 1 : -1;
      const lie = side * (1.5 + Math.abs(a) * 0.25);
      blade(ctx, -5 + a * 5 + side * load * 16, -98, up + lerp(a * 0.8, lie, load) + s0 * 0.6 * k, len * (1 - load * 0.25), w, lerp(-0.95, side * 0.5, load) + s1 * 1.2 * k + s2 * 0.6 + f * 0.6);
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
    const stem = bentSpine(2 + load * 12, -10 + load * 5, up + lerp(0.2, 1.45, load) + s0 * 0.8, 42 - load * 10, lerp(2.4, 0.9, load) + s1 * 1.4 + s2 - f, 18);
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
      const spine = bentSpine(x + Math.sign(bend) * load * 12, -107 + load * 4, up + lerp(angle, Math.sign(bend) * 1.5, load) + s0 * loose * 0.9, length * 1.08 * (1 - load * 0.3), bend * (1 - f * 0.8) * (1 - load * 0.6) + s1 * 1.5 * loose + s2 * 0.8, 16);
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

const TORSO: Area = { x: -62, y: -122, w: 124, h: 114 };

/** Gövde kontur ve desenleriyle hiç değişmez; bir kez çizilip saklanır. Kızarma üç basamaktır. */
function torso(ctx: Ctx, rig: Rig, tone: Tone): void {
  const { who } = rig;
  const red = Math.round(clamp(rig.flush, 0, 1) * 3);
  bake(ctx, `govde-${who}-${rig.bare > 0.5}-${red}`, TORSO, (c) => {
    const base = red > 0 ? mixHex(tone.base, '#c2122c', red / 6) : tone.base;
    toon(c, BODIES[who]!, { base, shade: tone.shade }, 5.2, [-7, -5.5]);
    details(c, rig, tone);
  });
}

/** Karakterin kendi uzayına geçer: orijin ayak ortası, birim gövdenin yüzde biri. */
function enter(ctx: Ctx, rig: Rig): void {
  const { size } = CHARACTERS[rig.who]!;
  // Dönerken incelip öbür yana açılır.
  const width = (rig.turn < 0 ? -1 : 1) * Math.max(0.35, Math.abs(rig.turn));
  ctx.scale(size * width, size);
  ctx.translate(rig.x, 0);
  const m = ctx.getTransform();
  setBrush(Math.hypot(m.c, m.d));
}

/** Karakteri ayaklarının ortası (0, 0) olacak şekilde çizer. */
export function drawCharacter(ctx: Ctx, rig: Rig): void {
  const tone = rig.bare > 0.5 ? { ...TONES[3]!, base: '#f7e8b8', shade: '#dcbf78' } : TONES[rig.who]!;
  ctx.save();
  enter(ctx, rig);
  if (rig.shadow) {
    const { x, width, high } = shadowOf(rig);
    fill(ctx, ellipse(2 + x, 0, (rig.who === 0 ? 42 : 34) * width, 5.4 * (1 - high * 0.4), 20), 'rgba(20, 8, 26, 0.35)');
  }

  const inBody = (draw: () => void): void => {
    ctx.save();
    ctx.translate(0, -rig.lift);
    ctx.rotate(rig.tilt);
    ctx.scale(rig.sx, rig.sy);
    draw();
    ctx.restore();
  };
  // Domates ve havucun ön kolu gövdenin önünde, diğerlerinin arkasındadır; iterken hep önde.
  const inFront = rig.who < 2 || rig.action === 'push';
  inBody(() => {
    greens(ctx, rig, false);
    limb(ctx, rig, 0, tone);
  });
  leg(ctx, rig, 0, tone);
  leg(ctx, rig, 1, tone);
  inBody(() => {
    if (!inFront) limb(ctx, rig, 1, tone);
    torso(ctx, rig, tone);
    drawFace(ctx, rig);
    greens(ctx, rig, true);
    if (inFront) limb(ctx, rig, 1, tone);
  });
  if (rig.mark) drawMarks(ctx, rig);
  ctx.restore();
}

/** Karanlıkta yalnızca gözler. */
export function drawEyesOnly(ctx: Ctx, rig: Rig): void {
  const face = FACES[rig.who]!;
  ctx.save();
  enter(ctx, rig);
  ctx.translate(face.x, face.y);
  drawEyes(ctx, rig, face, TONES[rig.who]!);
  ctx.restore();
}

const LETTER_Z: readonly Pt[] = [[-5, -6], [5, -6], [5, -3], [-0.6, 3.2], [5.4, 3.2], [5.4, 6.4], [-5.4, 6.4], [-5.4, 3.4], [0.4, -2.8], [-5, -2.8]];
const SPARK: readonly Pt[] = Array.from({ length: 8 }, (_, k): Pt => {
  const r = k % 2 ? 2.4 : 8.5;
  return [Math.cos((k * Math.PI) / 4) * r, Math.sin((k * Math.PI) / 4) * r];
});
const SPARK_PLACES: readonly (readonly Pt[])[] = [
  [[36, -106], [48, -92], [30, -122]],
  [[-46, -112], [44, -122], [58, -62]],
];

/** Karakterin çevresinde yüzen işaretler: uyku harfleri, öfke buharı, pırıltı. */
function drawMarks(ctx: Ctx, rig: Rig): void {
  const float = (x: number, y: number, size: number, turn: number, alpha: number, parts: readonly (readonly Pt[])[], color: string): void => {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    // Sola dönükken harfler ters okunmasın.
    ctx.scale(size * Math.sign(rig.turn || 1), size);
    ctx.rotate(turn);
    union(ctx, parts, color, 2.2);
    ctx.restore();
  };
  if (rig.mark === 'zzz') {
    const top: Pt = [Math.sin(rig.tilt) * 100, -rig.lift - Math.cos(rig.tilt) * 100 * rig.sy];
    for (let i = 0; i < 3; i++) {
      const p = (rig.time * 0.45 + i / 3) % 1;
      const alpha = Math.min(1, p * 5, (1 - p) * 3);
      float(top[0] + 24 + p * 24 + Math.sin(p * 9) * 4, top[1] + 8 - p * 46, 0.7 + p, -0.2 + Math.sin(p * 7) * 0.16, alpha, [LETTER_Z], '#ffffff');
    }
  } else if (rig.mark === 'buhar') {
    for (const side of [-1, 1]) {
      const p = (rig.time * 1.5 + (side + 1) / 4) % 1;
      const puff = [ellipse(0, 0, 8, 7, 14), ellipse(side * 7, -3, 6, 5.6, 12), ellipse(side * -6, 1, 5.4, 5, 12)];
      float(side * (47 + p * 26), -rig.lift - 72 * rig.sy - p * 13, 0.6 + p * 0.8, 0, Math.min(1, (1 - p) * 1.7), puff, '#ffffff');
    }
  } else {
    SPARK_PLACES[rig.who === 3 ? 1 : 0]!.forEach(([x, y], i) => {
      const p = (rig.time * 1.1 + i * 0.37) % 1;
      const size = Math.sin(p * Math.PI);
      if (size > 0.15) float(x, y - rig.lift, size, p * 0.6, 1, [SPARK], '#fff3b0');
    });
  }
}

/** Karakteri, canvas'ı dolduracak boyda çizer (menü ve lobi). */
export function drawPortrait(canvas: HTMLCanvasElement, rig: Rig): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scale = canvas.height / 62;
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height - 3 * scale);
  drawCharacter(ctx, rig);
}

/** Dururkenki ilk hâli; kıpırdamayan küçük resimler için. */
export const posed = (who: number): Rig => act(who as Who, { action: 'idle', time: 0 });

function mixHex(a: string, b: string, t: number): string {
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)];
  const part = (s: number): number => Math.round(lerp((x >> s) & 255, (y >> s) & 255, t));
  return `rgb(${part(16)}, ${part(8)}, ${part(0)})`;
}
