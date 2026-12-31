import { clamp, lerp, noise, ramp, type Pt } from './geom';

/** 0 domates, 1 havuç, 2 patlıcan, 3 mısır. */
export type Who = 0 | 1 | 2 | 3;

export const ACTIONS = ['nefes', 'kirpma', 'yurume', 'ziplama', 'itme', 'olme'] as const;
export type Action = (typeof ACTIONS)[number];

/**
 * Bir andaki duruş. Üç çizim stili de yalnızca bunu okur; oyunculuk ortak, çizgi farklıdır.
 * Birim: gövde yüksekliği yaklaşık 100, ayaklar y=0'da, yukarısı eksi.
 */
export interface Rig {
  who: Who;
  action: Action;
  /** Saniye. */
  time: number;
  /** Yerdeki gölge çizilsin mi; siluette istenmez. */
  shadow: boolean;
  /** Devrilince sahnede kalmak için yana kayma. */
  x: number;
  lift: number;
  sx: number;
  sy: number;
  tilt: number;
  /** Nefes, -1 ile 1. */
  breath: number;
  /** Ayakların gövde altındaki yeri; y yukarı doğru artı. */
  feet: [Foot, Foot];
  /** Ellerin gövde uzayındaki hedefi: arkadaki (sol) ve öndeki (sağ). */
  hands: [Pt, Pt];
  /** Göz kapağı: 0 açık, 1 kapalı. */
  lids: [number, number];
  /** Kapağın eğimi: artı içe doğru (kızgın), eksi dışa doğru (mahmur). */
  lidTilt: number;
  /** Gözün büyüklük çarpanı. */
  wide: number;
  brows: [Brow, Brow];
  look: Pt;
  mouth: Mouth;
  /** Yaprak, sap ve püskülün gecikmeli sallanması: dipten uca üç halka (radyan). */
  sway: [number, number, number];
  /** Dikey gecikme: artı, yapraklar havaya kalkar. */
  flare: number;
  dizzy: boolean;
  /** Yere devrilmiş (0-1): ayaklar yerden kopup gövdeyle gider. */
  lying: number;
  /** Yere yayılmış (0-1): yüz birikintinin üstünden bakar. */
  flat: number;
  /** Ölürken saçılan parçalar. */
  bits: Bit[];
  /** Mısırın dökülen taneleri; 1 olunca koçan çıplak kalır. */
  bare: number;
  /** Öfkeden ya da zorlanmadan kızarma, 0-1. */
  flush: number;
  /** Uyku harfleri, buhar gibi yüzen işaretler görünsün mü. */
  mark: 'zzz' | 'buhar' | 'pirilti' | null;
}

export interface Foot {
  x: number;
  y: number;
  turn: number;
}
export interface Brow {
  lift: number;
  /** Artı: iç ucu aşağıda (kızgın). */
  angle: number;
}
export interface Mouth {
  open: number;
  /** -1 somurtuk, 1 gülen. */
  curve: number;
  /** Bir yana çekilme; kendini beğenmiş sırıtış. */
  skew: number;
  /** Dişlerini sıkıyor. */
  grit: boolean;
}
export interface Bit {
  x: number;
  y: number;
  turn: number;
  size: number;
  index: number;
}

const TAU = Math.PI * 2;

interface Nature {
  tempo: number;
  tilt: number;
  lid: number;
  lidTilt: number;
  wide: number;
  brows: [Brow, Brow];
  mouth: Mouth;
  hands: [Pt, Pt];
  stance: number;
}

/** Kişilikler: hiçbir şey yapmazken bile duruş ve yüz bunu anlatır. */
const NATURES: readonly Nature[] = [
  // Domates: sinirli ama tatlı. Öne eğik, yumrukları sıkılı, dudağı bükük.
  {
    tempo: 1.1,
    tilt: 0.05,
    lid: 0.2,
    lidTilt: 0.42,
    wide: 1,
    brows: [
      { lift: -1, angle: 0.5 },
      { lift: -1, angle: 0.5 },
    ],
    mouth: { open: 0, curve: -0.75, skew: 0, grit: false },
    hands: [
      [-47, -25],
      [47, -25],
    ],
    stance: 17,
  },
  // Havuç: kendini beğenmiş. Geriye yaslanmış, bir eli belinde, tek kaşı havada.
  {
    tempo: 0.85,
    tilt: -0.085,
    lid: 0.42,
    lidTilt: 0.04,
    wide: 1,
    brows: [
      { lift: 1, angle: 0.12 },
      { lift: 8, angle: -0.3 },
    ],
    mouth: { open: 0, curve: 0.6, skew: 1, grit: false },
    hands: [
      [-31, -40],
      [40, -34],
    ],
    stance: 10,
  },
  // Patlıcan: uykulu. Yana yığılmış, kolları sarkık, kapakları düşük.
  {
    tempo: 0.55,
    tilt: 0.09,
    lid: 0.64,
    lidTilt: -0.24,
    wide: 1,
    brows: [
      { lift: 3, angle: -0.35 },
      { lift: 5, angle: -0.35 },
    ],
    mouth: { open: 0.16, curve: -0.1, skew: 0.2, grit: false },
    hands: [
      [-41, -12],
      [44, -10],
    ],
    stance: 14,
  },
  // Mısır: fazla heyecanlı. Parmak ucunda zıplar, kolları hep havada.
  {
    tempo: 1.7,
    tilt: 0,
    lid: 0,
    lidTilt: 0,
    wide: 1.12,
    brows: [
      { lift: 8, angle: -0.12 },
      { lift: 8, angle: -0.12 },
    ],
    mouth: { open: 0.85, curve: 1, skew: 0, grit: false },
    hands: [
      [-45, -84],
      [45, -84],
    ],
    stance: 11,
  },
];

/** Bir hareketin tek turunun süresi (sn). */
export function cycleOf(action: Action): number {
  return action === 'olme' ? 3.4 : action === 'ziplama' ? 1.7 : 6;
}

const mixPt = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Kapağın bir an kapanıp açılması; `at` anında en kapalı. */
const blinkAt = (t: number, at: number, half = 0.09): number => Math.max(0, 1 - Math.abs(t - at) / half);

/** Verilen andaki duruş, sallanma hariç. */
function act(who: Who, action: Action, time: number): Rig {
  const n = NATURES[who]!;
  const beat = time * n.tempo;
  const breath = Math.sin(beat * TAU * 0.42);
  const rig: Rig = {
    who,
    action,
    time,
    shadow: true,
    x: 0,
    lift: 0,
    sx: 1 - breath * 0.012,
    sy: 1 + breath * 0.022,
    tilt: n.tilt,
    breath,
    feet: [
      { x: -n.stance, y: 0, turn: 0 },
      { x: n.stance, y: 0, turn: 0 },
    ],
    hands: [...n.hands],
    lids: [n.lid, n.lid],
    lidTilt: n.lidTilt,
    wide: n.wide,
    brows: [{ ...n.brows[0] }, { ...n.brows[1] }],
    look: [1.5, 0],
    mouth: { ...n.mouth },
    sway: [0, 0, 0],
    flare: 0,
    dizzy: false,
    lying: 0,
    flat: 0,
    bits: [],
    bare: 0,
    flush: 0,
    mark: null,
  };
  // Herkes kendi temposunda göz kırpar.
  const period = [2.7, 3.6, 2.2, 1.9][who]!;
  const slow = who === 2 ? 0.3 : 0.09;
  let blink = blinkAt((time + who * 0.7) % period, period - 0.4, slow);
  if (action === 'kirpma') {
    const q = time % 1.5;
    blink = Math.max(blinkAt(q, 0.5, slow), blinkAt(q, 0.78, slow));
  }

  fidget(rig, n);
  if (action === 'yurume') walk(rig, n);
  if (action === 'ziplama') jump(rig, n);
  if (action === 'itme') push(rig, n);
  if (action === 'olme') die(rig, n);
  else rig.lids = [Math.max(rig.lids[0], blink), Math.max(rig.lids[1], blink)];
  return rig;
}

/** Dururken yaptıkları: ayak vurma, saç savurma, içi geçme, yerinde duramama. */
function fidget(rig: Rig, n: Nature): void {
  const { who, time } = rig;
  const still = rig.action === 'nefes' || rig.action === 'kirpma';
  if (!still) return;
  const q = time % 6;
  if (who === 0) {
    // Sabırsızca ayağını vurur; arada yanaklarını şişirip buhar çıkarır.
    const tap = Math.max(0, Math.sin(time * 9)) * ramp(0.4, 0.8, q) * (1 - ramp(2.6, 3, q));
    rig.feet[1].turn = -tap * 0.35;
    const huff = ramp(3.4, 4.2, q) * (1 - ramp(4.5, 4.8, q));
    rig.sx += huff * 0.05;
    rig.flush = huff;
    rig.mouth.curve = lerp(rig.mouth.curve, -1, huff);
    rig.mark = q > 4.3 && q < 5.4 ? 'buhar' : null;
    rig.hands = [
      [n.hands[0][0], n.hands[0][1] - huff * 6],
      [n.hands[1][0], n.hands[1][1] - huff * 6],
    ];
  } else if (who === 1) {
    // Öndeki eliyle yapraklarını düzeltir, sonra göz ucuyla bakar.
    const flick = ramp(2.2, 2.9, q) * (1 - ramp(3.7, 4.2, q));
    rig.hands[1] = mixPt(n.hands[1], [33, -92], flick);
    rig.tilt -= flick * 0.05;
    rig.look = [lerp(2.5, -1.5, flick), lerp(0.5, -1.5, flick)];
    rig.mouth.curve = lerp(0.6, 0.95, flick);
    rig.mark = q > 3.7 && q < 4.7 ? 'pirilti' : null;
  } else if (who === 2) {
    // Yavaş yavaş öne düşer, irkilip doğrulur.
    const nod = ramp(1, 3.9, q) * (1 - ramp(4, 4.2, q));
    const jolt = ramp(4, 4.12, q) * (1 - ramp(4.2, 5.2, q));
    rig.tilt += nod * 0.16 - jolt * 0.1;
    rig.sy -= nod * 0.05;
    const lid = clamp(lerp(n.lid, 1, nod) - jolt * 0.75, 0, 1);
    rig.lids = [lid, clamp(lid + 0.06, 0, 1)];
    rig.mouth.open = 0.16 + nod * 0.35;
    rig.look = [0, 2];
    rig.mark = nod > 0.5 ? 'zzz' : null;
  } else {
    // Yerinde zıplar, kollarını sallar.
    const hop = Math.abs(Math.sin(time * 7.2));
    rig.lift = hop * 7;
    rig.sy += (hop - 0.4) * 0.09;
    rig.sx -= (hop - 0.4) * 0.07;
    const wave = Math.sin(time * 14.4) * 6;
    rig.hands = [
      [n.hands[0][0] - wave * 0.6, n.hands[0][1] - Math.abs(wave)],
      [n.hands[1][0] - wave * 0.6, n.hands[1][1] + Math.abs(wave) * 0.6],
    ];
    rig.look = [Math.sin(time * 3.1) * 2, -1];
    rig.mark = 'pirilti';
  }
}

function walk(rig: Rig, n: Nature): void {
  const { who } = rig;
  const p = rig.time * [9.2, 6.2, 4.6, 12.5][who]!;
  const stride = [15, 17, 9, 14][who]!;
  const height = [11, 7, 2.5, 13][who]!;
  const foot = (phase: number): Foot => {
    const up = Math.max(0, Math.sin(phase));
    return { x: Math.cos(phase) * stride * 1.05, y: up * height, turn: -up * 0.5 + (up > 0 ? 0.2 : 0) };
  };
  rig.feet = [foot(p), foot(p + Math.PI)];
  const bob = Math.abs(Math.sin(p));
  rig.lift = bob * [4, 4.5, 1.5, 10][who]!;
  rig.sy += (bob - 0.5) * [0.09, 0.04, 0.05, 0.1][who]!;
  rig.sx -= (bob - 0.5) * [0.07, 0.03, 0.03, 0.08][who]!;
  const swing = Math.cos(p);
  rig.look = [3, 0];
  if (who === 0) {
    // Ayaklarını yere vura vura.
    rig.tilt = 0.12 + Math.sin(p) * 0.045;
    rig.hands = [
      [-36 + swing * 16, -28],
      [38 - swing * 16, -28],
    ];
  } else if (who === 1) {
    // Kasıla kasıla, kalçasını savurarak.
    rig.tilt = -0.1 + Math.sin(p) * 0.075;
    rig.hands = [
      [-31, -40],
      [35 - swing * 13, -32],
    ];
  } else if (who === 2) {
    // Ayaklarını sürüyerek, kolları arkada kalarak.
    rig.tilt = 0.15 + Math.sin(p) * 0.06;
    rig.hands = [
      [-38 + swing * 5, -11],
      [34 + swing * 6, -9],
    ];
  } else {
    // Sekerek, kollarını çırparak.
    rig.tilt = 0.06 + Math.sin(p) * 0.03;
    rig.hands = [
      [-44, -74 - swing * 16],
      [46, -74 + swing * 16],
    ];
  }
  rig.lidTilt = n.lidTilt;
}

function jump(rig: Rig, n: Nature): void {
  const { who } = rig;
  const q = rig.time % cycleOf('ziplama');
  const crouch = ramp(0.1, 0.34, q) * (1 - ramp(0.36, 0.44, q));
  const air = clamp((q - 0.4) / 0.72, 0, 1);
  const flying = air > 0 && air < 1;
  const height = [44, 48, 30, 54][who]!;
  rig.lift = 4 * air * (1 - air) * height;
  const speed = flying ? 1 - 2 * air : 0;
  const land = ramp(1.1, 1.17, q) * (1 - ramp(1.2, 1.5, q));
  rig.sy += -crouch * 0.24 + Math.abs(speed) * 0.13 * Number(flying) - land * 0.27;
  rig.sx += crouch * 0.17 - Math.abs(speed) * 0.09 * Number(flying) + land * 0.2;
  const effort = Math.max(crouch, land);
  if (flying) {
    const tuck = 1 - Math.abs(speed);
    rig.feet = [
      { x: -n.stance - 3, y: tuck * 9 - 5, turn: 0.45 },
      { x: n.stance + 1, y: tuck * 13 - 5, turn: 0.2 },
    ];
  }
  const up = flying ? 1 : 0;
  if (who === 0) {
    rig.hands = [mixPt([-42, -20], [-44, -76], up), mixPt([42, -20], [44, -76], up)];
    rig.mouth = { open: up * 0.6, curve: -0.8, skew: 0, grit: effort > 0.4 };
  } else if (who === 1) {
    // Kahraman pozu: bir kolu ileri, öbürü belinde.
    rig.hands = [[-31, -40], mixPt([38, -28], [38, -102], up)];
    rig.tilt = lerp(n.tilt, 0.12, up);
    rig.lids = [n.lid * (1 - up * 0.4), n.lid];
  } else if (who === 2) {
    // Kolları geriden gelir: çıkarken sarkar, düşerken havada kalır.
    const drag = flying ? -speed : 0;
    rig.hands = [
      [-44, lerp(-10, -70, clamp(drag, 0, 1))],
      [44, lerp(-10, -70, clamp(drag, 0, 1))],
    ];
    rig.lids = [lerp(n.lid, 0.12, up), lerp(n.lid, 0.2, up)];
    rig.mouth.open = lerp(0.16, 0.6, up);
  } else {
    rig.hands = [mixPt([-42, -34], [-50, -98], up), mixPt([42, -34], [50, -98], up)];
    rig.feet[0].x -= up * 9;
    rig.feet[1].x += up * 9;
    rig.wide = n.wide + up * 0.08;
  }
  rig.look = [2, speed > 0 ? -2.5 : 2.5];
}

function push(rig: Rig, n: Nature): void {
  const { who, time } = rig;
  const p = time * [7, 5, 3.4, 13][who]!;
  const heave = Math.sin(time * 4.2);
  rig.feet = [
    { x: -20 + Math.cos(p) * 9, y: Math.max(0, Math.sin(p)) * 5, turn: 0.15 },
    { x: 2 + Math.cos(p + Math.PI) * 9, y: Math.max(0, Math.sin(p + Math.PI)) * 5, turn: 0.15 },
  ];
  rig.tilt = [0.27, 0.2, 0.3, 0.25][who]! + heave * 0.025 + Math.sin(time * 47) * 0.006;
  rig.sy += -0.05 + heave * 0.025;
  rig.sx += 0.03 - heave * 0.02;
  rig.hands = [
    [40, -58 + heave],
    [44, -34 - heave],
  ];
  rig.look = [3, 0];
  rig.flush = 0.75 + heave * 0.25;
  if (who === 0) {
    rig.lids = [0.38, 0.38];
    rig.lidTilt = 0.55;
    rig.mouth = { open: 0.35, curve: -0.6, skew: 0, grit: true };
  } else if (who === 1) {
    // Zorlandığını belli etmemeye çalışır.
    rig.lids = [0.72, 0.4];
    rig.brows = [
      { lift: -2, angle: 0.35 },
      { lift: 6, angle: -0.1 },
    ];
    rig.mouth = { open: 0.3, curve: 0.25, skew: 1, grit: true };
  } else if (who === 2) {
    // Uyuyarak iter.
    rig.lids = [1, 0.94];
    rig.mouth = { open: 0.35, curve: -0.2, skew: 0.4, grit: false };
    rig.mark = 'zzz';
  } else {
    rig.lids = [0.05, 0.05];
    rig.mouth = { open: 0.7, curve: 0.85, skew: 0, grit: true };
    rig.tilt += Math.sin(time * 31) * 0.012;
  }
  rig.wide = n.wide;
}

function scatter(p: number, count: number, reach: number): Bit[] {
  if (p <= 0 || p >= 1) return [];
  return Array.from({ length: count }, (_, i) => {
    const a = -Math.PI * (0.06 + 0.88 * noise(i));
    const speed = reach * (0.55 + noise(i + 40) * 0.6);
    // Gövdenin yüzeyinden fırlar, düşünce yerde kalır.
    const x = Math.cos(a) * (30 + speed * p * 1.35);
    const y = Math.min(-3 - noise(i + 20) * 4, -46 + Math.sin(a) * (22 + speed * p * 2.1) + 260 * p * p);
    return { x, y, turn: noise(i + 9) * 6 + p * 9 * (i % 2 ? 1 : -1), size: 0.7 + noise(i + 77) * 0.7, index: i };
  });
}

function die(rig: Rig, n: Nature): void {
  const { who, time } = rig;
  const p = (time % cycleOf('olme')) / cycleOf('olme');
  const back = ramp(0.93, 1, p);
  if (who === 0) {
    // Öfkeden şişer, pörtler, yere yayılır; yine de kızgın bakar.
    const swell = ramp(0.06, 0.34, p) * (1 - ramp(0.345, 0.36, p));
    const flat = ramp(0.345, 0.385, p) * (1 - back);
    rig.sx = 1 + swell * 0.3 + flat * 0.42 + Math.sin(time * 60) * 0.012 * swell;
    rig.sy = 1 + swell * 0.3 - flat * 0.72;
    rig.flush = swell;
    rig.flat = flat;
    rig.lids = [0.25 + swell * 0.2, 0.25 + swell * 0.2];
    rig.mouth = { open: 0, curve: -1, skew: 0, grit: swell > 0.3 };
    rig.bits = scatter((p - 0.35) / 0.4, 16, 62);
    rig.hands = [
      [-50, -30 - swell * 14],
      [50, -30 - swell * 14],
    ];
    rig.mark = swell > 0.4 ? 'buhar' : null;
  } else if (who === 1) {
    // Tiyatro: elini alnına götürür, geriye devrilir, tek gözünü açıp bakan var mı diye bakar.
    const faint = ramp(0.03, 0.2, p) * (1 - back);
    const fall = ramp(0.27, 0.44, p) * (1 - back);
    const bounce = Math.abs(Math.sin(clamp((p - 0.44) / 0.14, 0, 1) * Math.PI)) * (1 - back) * 7;
    rig.tilt = n.tilt - faint * 0.14 - fall * 1.32;
    rig.lift = fall * 27 + bounce;
    rig.x = fall * 50;
    rig.lying = fall;
    // Yerde boştaki kolunu başının üstüne uzatır: tam bir trajedi.
    rig.hands = [mixPt(mixPt(n.hands[0], [-46, -58], faint), [-21, -108], fall), mixPt(n.hands[1], [21, -84], faint)];
    const peek = ramp(0.7, 0.73, p) * (1 - ramp(0.84, 0.87, p));
    rig.lids = [lerp(n.lid, 1, faint), lerp(n.lid, 1, faint) - peek * 0.75];
    rig.look = [3, 0];
    rig.mouth = { open: faint * 0.4 * (1 - fall), curve: lerp(0.6, fall > 0.9 ? 0.5 : -0.4, faint), skew: 1, grit: false };
  } else if (who === 2) {
    // Esner ve olduğu yere devrilip uyur.
    const yawn = ramp(0.03, 0.12, p) * (1 - ramp(0.24, 0.3, p));
    const fall = ramp(0.3, 0.55, p) * (1 - back);
    rig.tilt = n.tilt - yawn * 0.14 + fall * 1.38;
    rig.lift = fall * 33;
    rig.x = -fall * 48;
    rig.lying = fall;
    rig.sy += yawn * 0.07;
    rig.mouth = { open: 0.16 + yawn * 0.84, curve: 0, skew: 0, grit: false };
    rig.lids = [lerp(n.lid, 1, Math.max(yawn, fall)), lerp(n.lid, 1, Math.max(yawn, fall))];
    rig.hands = [
      mixPt(mixPt(n.hands[0], [-44, -70], yawn), [-30, -12], fall),
      mixPt(mixPt(n.hands[1], [24, -52], yawn), [27, -94], fall),
    ];
    rig.mark = fall > 0.95 ? 'zzz' : null;
  } else {
    // Heyecandan titrer, taneleri patlar, çırılçıplak ve sersem kalır.
    const shake = ramp(0.02, 0.32, p) * (1 - ramp(0.33, 0.35, p));
    const popped = ramp(0.33, 0.35, p) * (1 - back);
    rig.sx = 1 + shake * 0.1 + Math.sin(time * 70) * 0.035 * shake - popped * 0.1;
    rig.sy = 1 + shake * 0.06 + Math.cos(time * 63) * 0.03 * shake - popped * 0.04;
    rig.lift = shake * Math.abs(Math.sin(time * 40)) * 5;
    rig.bare = popped;
    rig.bits = scatter((p - 0.34) / 0.45, 20, 84);
    rig.dizzy = popped > 0.5;
    rig.tilt = popped * Math.sin(time * 5) * 0.12;
    rig.mouth = popped > 0.5 ? { open: 0.2, curve: -0.2, skew: 0.5, grit: false } : { open: 1, curve: 1, skew: 0, grit: false };
    rig.hands = [mixPt(n.hands[0], [-40, -14], popped), mixPt(n.hands[1], [40, -14], popped)];
    rig.brows = popped > 0.5 ? [{ lift: 5, angle: -0.5 }, { lift: 5, angle: -0.5 }] : rig.brows;
  }
}

/** Bir yay: hedefini gecikmeyle izler. */
class Spring {
  value = 0;
  private speed = 0;

  constructor(
    private readonly stiffness: number,
    private readonly damping: number,
  ) {}

  follow(target: number, dt: number): number {
    this.speed += ((target - this.value) * this.stiffness - this.speed * this.damping) * dt;
    this.value += this.speed * dt;
    return this.value;
  }
}

const STEP = 1 / 120;

/** Hareketli bir karakter: duruşa, gövdeyi geriden izleyen yaprakların sallanmasını ekler. */
export class Performer {
  private clock = 0;
  private readonly chain = [new Spring(170, 9), new Spring(120, 7), new Spring(85, 5.5)];
  private readonly drop = new Spring(150, 8);
  private started = false;

  constructor(
    readonly who: Who,
    public action: Action,
    /** Aynı hareketi yapanlar aynı anda kıpırdamasın diye başlangıç kayması. */
    private readonly offset = 0,
  ) {}

  get time(): number {
    return this.clock + this.offset;
  }

  restart(action: Action): void {
    this.action = action;
    this.clock = -this.offset;
  }

  /** Zamanı ilerletip o anki duruşu verir. */
  update(dt: number): Rig {
    let rig = act(this.who, this.action, this.time);
    if (!this.started) this.settle(rig);
    for (let left = Math.min(dt, 0.1); left > 0; left -= STEP) {
      this.clock += Math.min(left, STEP);
      rig = act(this.who, this.action, this.time);
      this.trail(rig);
    }
    const [x] = topOf(rig);
    // Uçtaki halka bir öncekinden de geç kalır.
    const lag = this.chain.map((s, i) => (s.value - (i === 0 ? x : this.chain[i - 1]!.value)) * 0.021);
    const wind = this.action === 'yurume' ? -0.16 : 0;
    rig.sway = [
      clamp(lag[0]! + wind, -0.9, 0.9),
      clamp(lag[1]! + wind, -0.9, 0.9),
      clamp(lag[2]! + wind, -1, 1),
    ];
    rig.flare = clamp((this.drop.value - topOf(rig)[1]) * 0.03, -1, 1);
    return rig;
  }

  private trail(rig: Rig): void {
    const [x, y] = topOf(rig);
    let target = x;
    for (const spring of this.chain) target = spring.follow(target, STEP);
    this.drop.follow(y, STEP);
  }

  private settle(rig: Rig): void {
    this.started = true;
    const [x, y] = topOf(rig);
    for (const spring of this.chain) spring.value = x;
    this.drop.value = y;
  }
}

/** Gövde uzayındaki noktayı sahneye taşır (yana kayma hariç; onu çizen uygular). */
export function toStage(rig: Rig, [x, y]: Pt): Pt {
  const [sx, sy] = [x * rig.sx, y * rig.sy];
  const [c, s] = [Math.cos(rig.tilt), Math.sin(rig.tilt)];
  return [sx * c - sy * s, sx * s + sy * c - rig.lift];
}

/** Ayağın sahnedeki yeri. Devrilen karakterde ayak, gövdenin altındaki `resting` noktasına gider. */
export function footAt(rig: Rig, index: 0 | 1, resting: Pt): { at: Pt; turn: number } {
  const { x, y, turn } = rig.feet[index];
  const [rx, ry] = toStage(rig, resting);
  const t = rig.lying;
  return { at: [lerp(x, rx, t), lerp(-y - rig.lift, ry, t)], turn: lerp(turn, rig.tilt, t) };
}

/** Yassılan gövdede yüzü ve yaprakları ezilmeden, birikintinin üstünde tutar. */
export function unflatten(ctx: CanvasRenderingContext2D, rig: Rig, from: number, height: number, size: number): void {
  if (rig.flat < 0.01) return;
  const t = rig.flat;
  ctx.translate(0, lerp(from, -height / rig.sy, t));
  ctx.scale(lerp(1, size / rig.sx, t), lerp(1, size / rig.sy, t));
  ctx.translate(0, -from);
}

/** Yerdeki gölgenin ortası ve genişlik çarpanı. */
export function shadowOf(rig: Rig): { x: number; width: number; high: number } {
  const high = Math.min(1, Math.max(0, rig.lift - rig.lying * 33) / 70);
  return { x: Math.sin(rig.tilt) * 46 * rig.lying, width: (1 - high * 0.4) * (0.6 + rig.sx * 0.4) * (1 + rig.lying * 0.35), high };
}

/** Gövdenin tepesinin yeri: yapraklar buraya bağlıdır. */
function topOf(rig: Rig): Pt {
  return [Math.sin(rig.tilt) * 100 * rig.sy, -rig.lift - Math.cos(rig.tilt) * 100 * rig.sy];
}
