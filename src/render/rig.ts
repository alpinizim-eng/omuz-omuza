import { clamp, lerp, ramp, type Ctx, type Pt } from './geom';

/** 0 domates, 1 havuç, 2 patlıcan, 3 mısır. */
export type Who = 0 | 1 | 2 | 3;

/** Karakterin o an ne yaptığı. */
export type Action = 'idle' | 'run' | 'air' | 'push' | 'dance' | 'shock' | 'dead';

/** Oyunculuğun girdisi: hareket ve onun neresinde olunduğu. */
export interface Acting {
  action: Action;
  /** Bu harekete başlayalı geçen süre (sn). */
  time: number;
  /** Adım döngüsündeki yer (radyan). */
  step?: number;
  /** Havadayken dikey hız: -1 hızla yükseliyor, 1 hızla düşüyor. */
  fall?: number;
}

/**
 * Bir andaki duruş; çizim yalnızca bunu okur. Birim: gövde yüksekliği yaklaşık 100, ayaklar
 * y=0'da, yukarısı eksi. Karakter hep sağa bakıyormuş gibi düşünülür; sola dönüşü `turn` verir.
 */
export interface Rig {
  who: Who;
  action: Action;
  /** Saniye; salya, buhar gibi kendi kendine akan ayrıntılar için. */
  time: number;
  /** Yerdeki gölge çizilsin mi. */
  shadow: boolean;
  /** -1 sola, 1 sağa dönük; dönerken arası. */
  turn: number;
  x: number;
  lift: number;
  sx: number;
  sy: number;
  tilt: number;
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
  /** Tepesinde biri var (0-1): yapraklar yana yatar, eller üsttekinin ayaklarını tutar. */
  load: number;
  dizzy: boolean;
  /** Yere devrilmiş (0-1): ayaklar yerden kopup gövdeyle gider. */
  lying: number;
  /** Yere yayılmış (0-1): yüz birikintinin üstünden bakar. */
  flat: number;
  /** Mısırın dökülen taneleri; 1 olunca koçan çıplak kalır. */
  bare: number;
  /** Öfkeden ya da zorlanmadan kızarma, 0-1. */
  flush: number;
  /** Uyku harfleri, buhar gibi yüzen işaretler. */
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
      [-41, -19],
      [42, -19],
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

const mixPt = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Kapağın bir an kapanıp açılması; `at` anında en kapalı. */
const blinkAt = (t: number, at: number, half: number): number => Math.max(0, 1 - Math.abs(t - at) / half);

/** Verilen andaki duruş. Sallanma ve yaylanma gibi geçmişe bağlı şeyleri `Animator` ekler. */
export function act(who: Who, acting: Acting): Rig {
  const n = NATURES[who]!;
  const { time } = acting;
  const breath = Math.sin(time * n.tempo * TAU * 0.42);
  const rig: Rig = {
    who,
    action: acting.action,
    time,
    shadow: false,
    turn: 1,
    x: 0,
    lift: 0,
    sx: 1 - breath * 0.012,
    sy: 1 + breath * 0.022,
    tilt: n.tilt,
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
    load: 0,
    dizzy: false,
    lying: 0,
    flat: 0,
    bare: 0,
    flush: 0,
    mark: null,
  };
  const { step = 0, fall = 0 } = acting;
  switch (acting.action) {
    case 'idle':
      fidget(rig, n);
      break;
    case 'run':
      run(rig, step);
      break;
    case 'air':
      air(rig, n, fall);
      break;
    case 'push':
      push(rig, n, step);
      break;
    case 'dance':
      dance(rig, n);
      break;
    case 'shock':
      shock(rig);
      break;
    case 'dead':
      die(rig, n);
  }
  if (acting.action !== 'dead' && acting.action !== 'shock') {
    // Herkes kendi temposunda göz kırpar.
    const period = [2.7, 3.6, 2.2, 1.9][who]!;
    const blink = blinkAt((time + who * 0.7) % period, period - 0.4, who === 2 ? 0.3 : 0.09);
    rig.lids = [Math.max(rig.lids[0], blink), Math.max(rig.lids[1], blink)];
  }
  return rig;
}

/** Dururken yaptıkları: ayak vurma, saç savurma, içi geçme, yerinde duramama. */
function fidget(rig: Rig, n: Nature): void {
  const { who, time } = rig;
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
    rig.mark = q > 2.5 && q < 4 ? 'pirilti' : null;
  }
}

/** Koşu; her birinin yürüyüşü başka. `p` gidilen yolla ilerler, ayaklar yerde kaymaz. */
function run(rig: Rig, p: number): void {
  const { who } = rig;
  const stride = [15, 17, 11, 14][who]!;
  const height = [11, 9, 5, 13][who]!;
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
      [-38 + swing * 5, -19],
      [34 + swing * 6, -18],
    ];
  } else {
    // Sekerek, kollarını çırparak.
    rig.tilt = 0.06 + Math.sin(p) * 0.03;
    rig.hands = [
      [-44, -74 - swing * 16],
      [46, -74 + swing * 16],
    ];
  }
}

/** Havada: çıkarken uzar, düşerken toparlanır. */
function air(rig: Rig, n: Nature, fall: number): void {
  const { who } = rig;
  const tuck = 1 - Math.abs(fall);
  rig.feet = [
    { x: -n.stance - 3, y: tuck * 9 - 4, turn: 0.45 },
    { x: n.stance + 1, y: tuck * 13 - 4, turn: 0.2 },
  ];
  if (who === 0) {
    rig.hands = [
      [-44, -76],
      [44, -76],
    ];
    rig.mouth = { open: 0.6, curve: -0.8, skew: 0, grit: false };
  } else if (who === 1) {
    // Kahraman pozu: bir kolu ileri, öbürü belinde.
    rig.hands = [
      [-31, -40],
      [38, -102],
    ];
    rig.tilt = 0.12;
    rig.lids = [n.lid * 0.6, n.lid];
  } else if (who === 2) {
    // Kolları geriden gelir: çıkarken sarkar, düşerken havada kalır.
    const y = lerp(-10, -70, clamp(fall, 0, 1));
    rig.hands = [
      [-44, y],
      [44, y],
    ];
    rig.lids = [0.12, 0.2];
    rig.mouth.open = 0.6;
  } else {
    rig.hands = [
      [-50, -98],
      [50, -98],
    ];
    rig.feet[0].x -= 9;
    rig.feet[1].x += 9;
    rig.wide = n.wide + 0.08;
  }
  rig.look = [2, fall * 2.5];
}

function push(rig: Rig, n: Nature, p: number): void {
  const { who, time } = rig;
  const heave = Math.sin(time * 4.2);
  rig.feet = [
    { x: -20 + Math.cos(p) * 9, y: Math.max(0, Math.sin(p)) * 5, turn: 0.15 },
    { x: 2 + Math.cos(p + Math.PI) * 9, y: Math.max(0, Math.sin(p + Math.PI)) * 5, turn: 0.15 },
  ];
  // Geriden yaslanır: eller kutunun kenarında kalır, yüz itilen şeyin içine girmez.
  rig.x = -11;
  rig.tilt = [0.17, 0.15, 0.19, 0.16][who]! + heave * 0.02 + Math.sin(time * 47) * 0.006;
  rig.sy += -0.04 + heave * 0.02;
  rig.sx += 0.02 - heave * 0.02;
  rig.hands = [
    [39, -60 + heave],
    [43, -38 - heave],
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

/** Sevinç dansı: bölüm sonu, disko. */
function dance(rig: Rig, n: Nature): void {
  const { who, time } = rig;
  const beat = time * 7.5 + who * 0.9;
  const hop = Math.abs(Math.sin(beat));
  const swing = Math.sin(beat);
  rig.lift = hop * [16, 13, 8, 26][who]!;
  rig.sy += (hop - 0.45) * 0.17;
  rig.sx -= (hop - 0.45) * 0.13;
  rig.tilt = swing * [0.12, 0.13, 0.2, 0.1][who]!;
  rig.feet = [
    { x: -n.stance - hop * 3, y: Math.max(0, swing) * 9, turn: 0 },
    { x: n.stance + hop * 3, y: Math.max(0, -swing) * 9, turn: 0 },
  ];
  rig.hands = [
    [-46, -84 - swing * 12],
    [46, -84 + swing * 12],
  ];
  rig.look = [swing * 2, -1];
  if (who === 0) {
    // Kaşları hâlâ çatık ama kendini tutamayıp güler.
    rig.mouth = { open: 0.55, curve: 0.9, skew: 0, grit: false };
  } else if (who === 1) {
    rig.hands[0] = [-31, -40];
    rig.mouth = { open: 0.3, curve: 0.9, skew: 0.7, grit: false };
  } else if (who === 2) {
    // Gözü kapalı, rüyasında oynar.
    rig.lids = [1, 1];
    rig.mouth = { open: 0.35, curve: 0.8, skew: 0, grit: false };
  } else {
    rig.mouth.open = 1;
  }
}

/** Donakalma: biri öldü, ışıklar söndü ya da tur kaybedildi. */
function shock(rig: Rig): void {
  const shiver = Math.sin(rig.time * 55) * 0.8;
  rig.tilt = 0;
  rig.x = shiver;
  rig.lids = [0, 0];
  rig.wide = 1.22;
  rig.look = [0, 0];
  rig.brows = [
    { lift: 7, angle: -0.35 },
    { lift: 7, angle: -0.35 },
  ];
  rig.mouth = { open: 0.5, curve: -0.3, skew: 0, grit: false };
  const reach = [44, 30, 35, 32][rig.who]!;
  rig.hands = [
    [-reach, -64],
    [reach, -64],
  ];
}

/** Ölümün, yeniden başlamaya sığan kısa komedisi. `time` ölümden beri geçen süredir. */
function die(rig: Rig, n: Nature): void {
  const { who } = rig;
  const t = rig.time * 60;
  rig.sx = 1;
  rig.sy = 1;
  if (who === 0) {
    // Öfkeden şişer, patlar, yere yayılır; yine de kızgın bakar.
    const swell = ramp(0, 4, t) * (1 - ramp(4, 5, t));
    const flat = ramp(4, 8, t);
    rig.sx = 1 + swell * 0.25 + flat * 0.42;
    rig.sy = 1 + swell * 0.25 - flat * 0.72;
    rig.flush = swell;
    rig.flat = flat;
    rig.mouth = { open: 0, curve: -1, skew: 0, grit: swell > 0.3 };
    rig.hands = [
      [-50, -30],
      [50, -30],
    ];
  } else if (who === 1) {
    // Tiyatro: elini alnına götürür, geriye devrilir, tek gözünü açıp bakan var mı diye bakar.
    const faint = ramp(0, 9, t);
    const fall = ramp(9, 19, t);
    const bounce = Math.abs(Math.sin(clamp((t - 19) / 9, 0, 1) * Math.PI)) * 7;
    rig.tilt = n.tilt - faint * 0.14 - fall * 1.32;
    rig.lift = fall * 27 + bounce;
    rig.x = fall * 50;
    rig.lying = fall;
    // Yerde boştaki kolunu başının üstüne uzatır: tam bir trajedi.
    rig.hands = [mixPt(mixPt(n.hands[0], [-46, -58], faint), [-21, -108], fall), mixPt(n.hands[1], [21, -84], faint)];
    const peek = ramp(30, 33, t);
    rig.lids = [lerp(n.lid, 1, faint), lerp(n.lid, 1, faint) - peek * 0.75];
    rig.look = [3, 0];
    rig.mouth = { open: faint * 0.4 * (1 - fall), curve: lerp(0.6, fall > 0.9 ? 0.5 : -0.4, faint), skew: 1, grit: false };
  } else if (who === 2) {
    // Esner ve olduğu yere devrilip uyur.
    const yawn = ramp(0, 6, t) * (1 - ramp(12, 15, t));
    const fall = ramp(11, 23, t);
    rig.tilt = n.tilt - yawn * 0.14 + fall * 1.38;
    rig.lift = fall * 33;
    rig.x = -fall * 48;
    rig.lying = fall;
    rig.sy += yawn * 0.07;
    rig.mouth = { open: 0.16 + yawn * 0.84, curve: 0, skew: 0, grit: false };
    const lid = lerp(n.lid, 1, Math.max(yawn, fall));
    rig.lids = [lid, lid];
    rig.hands = [
      mixPt(mixPt(n.hands[0], [-44, -70], yawn), [-30, -12], fall),
      mixPt(mixPt(n.hands[1], [24, -52], yawn), [27, -94], fall),
    ];
    rig.mark = fall > 0.95 ? 'zzz' : null;
  } else {
    // Heyecandan titrer, taneleri patlar, çırılçıplak ve sersem kalır.
    const popped = t >= 4;
    rig.sx = popped ? 0.9 : 1 + t * 0.05;
    rig.sy = popped ? 0.96 : 1 + t * 0.04;
    rig.bare = popped ? 1 : 0;
    rig.dizzy = popped;
    rig.tilt = popped ? Math.sin(t / 7) * 0.12 : Math.sin(t * 3) * 0.05;
    if (popped) {
      rig.mouth = { open: 0.2, curve: -0.2, skew: 0.5, grit: false };
      rig.hands = [
        [-40, -14],
        [40, -14],
      ];
    }
  }
}

/** İki duruş arası: sayılar karışır, gerisi (yüz ifadesinin türü gibi) hedeften alınır. */
export function blend<T>(from: T, to: T, t: number): T {
  if (typeof from === 'number' && typeof to === 'number') return lerp(from, to, t) as T;
  if (Array.isArray(from) && Array.isArray(to)) return to.map((v, i) => blend(from[i], v, t)) as T;
  if (from && to && typeof from === 'object' && typeof to === 'object') {
    const out = { ...to };
    for (const key in to) out[key] = blend(from[key], to[key], t);
    return out;
  }
  return to;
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
export function unflatten(ctx: Ctx, rig: Rig, from: number, height: number, size: number): void {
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
