type Ctx = CanvasRenderingContext2D;

export type Mood = 'normal' | 'blink' | 'strain' | 'shock' | 'joy' | 'dizzy';

/** Karakterin bir andaki duruşu. Animasyonların hepsi bu sayılara iner. */
export interface Pose {
  /** Ezilme ve esneme; 1 normal boy. */
  scaleX: number;
  scaleY: number;
  /** Ayak ucundan eğilme (radyan) ve yerden yükselme (px). */
  tilt: number;
  lift: number;
  /** Adım döngüsündeki yer (radyan); 0 ise ayaklar yan yana. */
  step: number;
  airborne: boolean;
  arms: 'idle' | 'push' | 'up';
  mood: Mood;
  /** Bakış yönü: -1 sol, 1 sağ. */
  facing: number;
  /** Gözbebeğinin dikey kayması, -1 yukarı, 1 aşağı. */
  look: number;
  /** Tepesinde biri var; yapraklar ezilir. */
  loaded: boolean;
}

export const REST: Readonly<Pose> = {
  scaleX: 1,
  scaleY: 1,
  tilt: 0,
  lift: 0,
  step: 0,
  airborne: false,
  arms: 'idle',
  mood: 'normal',
  facing: 1,
  look: 0,
  loaded: false,
};

/** Bostan takımı. Her biri rengi kadar siluetiyle de ayırt edilir. */
export interface Character {
  name: string;
  body: string;
  shade: string;
  light: string;
  /** Gözlerin yerden yüksekliği ve aralarının yarısı. */
  eyeY: number;
  eyeGap: number;
  /** Kolların gövdeye bağlandığı yer. */
  armX: number;
  armY: number;
  drawBody(ctx: Ctx, loaded: boolean): void;
}

const INK = '#2b1b2e';
const LEAF = '#4f9d4b';
const LEAF_DARK = '#37763d';

function fillPath(ctx: Ctx, color: string, draw: () => void): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  draw();
  ctx.fill();
}

function leaf(ctx: Ctx, x: number, y: number, angle: number, length: number, width: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length / 2, -width, length, 0);
  ctx.quadraticCurveTo(length / 2, width, 0, 0);
  ctx.fill();
  ctx.restore();
}

// Gövdeler ayakların ortası (0, 0) olacak şekilde yukarı doğru çizilir; çarpışma kutusu 28x36'dır.

const tomato: Character = {
  name: 'Domates',
  body: '#ea4b3f',
  shade: '#b92f35',
  light: '#ff8a72',
  eyeY: -19,
  eyeGap: 5.5,
  armX: 13,
  armY: -15,
  drawBody(ctx, loaded) {
    // Basık, tombul ve yuvarlak.
    fillPath(ctx, this.shade, () => ctx.ellipse(0, -17.5, 16.5, 14.5, 0, 0, Math.PI * 2));
    fillPath(ctx, this.body, () => ctx.ellipse(0, -19, 16, 13.5, 0, 0, Math.PI * 2));
    fillPath(ctx, this.light, () => ctx.ellipse(-8, -26, 4, 2.3, -0.6, 0, Math.PI * 2));
    ctx.fillStyle = LEAF;
    const top = -31.5;
    for (let i = 0; i < 5; i++) {
      const angle = Math.PI * (0.02 + i * 0.24) + Math.PI;
      leaf(ctx, 0, top, loaded ? (i < 2.5 ? Math.PI : 0) : angle, 11, 3.2);
    }
    leaf(ctx, 0, top, 0.35, 10, 3);
    leaf(ctx, 0, top, Math.PI - 0.35, 10, 3);
    if (!loaded) {
      fillPath(ctx, LEAF_DARK, () => ctx.roundRect(-1.6, top - 7, 3.2, 8, 1.5));
    }
  },
};

const carrot: Character = {
  name: 'Havuç',
  body: '#f58a2c',
  shade: '#c9621b',
  light: '#ffb565',
  eyeY: -23,
  eyeGap: 5,
  armX: 9.5,
  armY: -18,
  drawBody(ctx, loaded) {
    // Omuzları geniş, aşağı doğru sivrilen uzun üçgen.
    ctx.fillStyle = LEAF_DARK;
    const spread = loaded ? 1.25 : 0.42;
    leaf(ctx, 0, -33, -Math.PI / 2 - spread, loaded ? 11 : 15, 3.5);
    leaf(ctx, 0, -33, -Math.PI / 2 + spread, loaded ? 11 : 15, 3.5);
    if (!loaded) {
      ctx.fillStyle = LEAF;
      leaf(ctx, 0, -33, -Math.PI / 2, 18, 3.8);
    }
    const shape = (inset: number): void => {
      ctx.moveTo(-12 + inset, -30);
      ctx.quadraticCurveTo(-12 + inset, -35.5 + inset, -5, -35.5 + inset);
      ctx.lineTo(5, -35.5 + inset);
      ctx.quadraticCurveTo(12 - inset, -35.5 + inset, 12 - inset, -30);
      ctx.quadraticCurveTo(11 - inset, -14, 5 - inset / 2, -4);
      ctx.quadraticCurveTo(0, -1, -5 + inset / 2, -4);
      ctx.quadraticCurveTo(-11 + inset, -14, -12 + inset, -30);
    };
    fillPath(ctx, this.shade, () => shape(0));
    fillPath(ctx, this.body, () => shape(1.2));
    ctx.strokeStyle = this.shade;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [x, y, w] of [
      [-10, -29, 5],
      [5.5, -14.5, 3.5],
      [-7.5, -11, 4.5],
      [6.5, -30.5, 3],
    ] as const) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + 0.6);
    }
    ctx.stroke();
  },
};

const eggplant: Character = {
  name: 'Patlıcan',
  body: '#7d4cb8',
  shade: '#53308a',
  light: '#b48be6',
  eyeY: -20,
  eyeGap: 5,
  armX: 12,
  armY: -13,
  drawBody(ctx, loaded) {
    // Tepesi dar, altı şişman armut.
    const shape = (inset: number): void => {
      ctx.moveTo(-7 + inset, -31);
      ctx.bezierCurveTo(-8 + inset, -23, -15 + inset, -20, -15 + inset, -12.5);
      ctx.bezierCurveTo(-15 + inset, -5, -8, -3 - inset, 0, -3 - inset);
      ctx.bezierCurveTo(8, -3 - inset, 15 - inset, -5, 15 - inset, -12.5);
      ctx.bezierCurveTo(15 - inset, -20, 8 - inset, -23, 7 - inset, -31);
      ctx.quadraticCurveTo(0, -36, -7 + inset, -31);
    };
    fillPath(ctx, this.shade, () => shape(0));
    fillPath(ctx, this.body, () => shape(1.2));
    fillPath(ctx, this.light, () => ctx.ellipse(-10, -13, 1.9, 4.6, 0.25, 0, Math.PI * 2));
    ctx.fillStyle = LEAF;
    fillPath(ctx, LEAF, () => ctx.ellipse(0, -32.5, 8.5, 3.6, 0, 0, Math.PI * 2));
    leaf(ctx, -5, -32, 1.9, 8, 2.6);
    leaf(ctx, 5, -32, 1.24, 8, 2.6);
    if (!loaded) {
      ctx.strokeStyle = LEAF_DARK;
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -35);
      ctx.quadraticCurveTo(0, -41, 5.5, -42);
      ctx.stroke();
    }
  },
};

const corn: Character = {
  name: 'Mısır',
  body: '#f8d24a',
  shade: '#d99b25',
  light: '#fff0a6',
  eyeY: -23,
  eyeGap: 4.6,
  armX: 10,
  armY: -15,
  drawBody(ctx, loaded) {
    // Taneli, dik bir koçan; altında ceket gibi açılan yapraklar.
    if (!loaded) {
      ctx.strokeStyle = '#b5743a';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const x of [-5, -2, 1.5, 5]) {
        ctx.moveTo(x * 0.4, -34);
        ctx.quadraticCurveTo(x * 0.6, -39, x * 1.4, -41 + Math.abs(x) * 0.4);
      }
      ctx.stroke();
    }
    const cob = (inset: number): void =>
      ctx.roundRect(-10 + inset, -36 + inset, 20 - 2 * inset, 33 - inset, [10, 10, 7, 7]);
    fillPath(ctx, this.shade, () => cob(0));
    ctx.save();
    ctx.beginPath();
    cob(0.8);
    ctx.clip();
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 4; col++) {
        ctx.fillStyle = (row + col) % 3 === 0 ? this.light : this.body;
        ctx.beginPath();
        ctx.roundRect(-9.6 + col * 5, -35.4 + row * 4.8, 4.4, 4.2, 1.7);
        ctx.fill();
      }
    }
    // Yüzün oturduğu düz alan.
    fillPath(ctx, this.body, () => ctx.ellipse(0, -21.5, 9.4, 6.8, 0, 0, Math.PI * 2));
    ctx.restore();
    ctx.fillStyle = LEAF_DARK;
    leaf(ctx, -3, -2, Math.PI + 1.02, 19, 5);
    leaf(ctx, 3, -2, -1.02, 19, 5);
    ctx.fillStyle = LEAF;
    leaf(ctx, -5, -1.5, Math.PI + 0.62, 14, 4.2);
    leaf(ctx, 5, -1.5, -0.62, 14, 4.2);
  },
};

export const CHARACTERS: readonly Character[] = [tomato, carrot, eggplant, corn];

/** Karakteri ayaklarının ortası (0, 0) olacak şekilde çizer. */
export function drawCharacter(ctx: Ctx, character: Character, pose: Pose): void {
  ctx.save();
  ctx.translate(0, -pose.lift);
  ctx.rotate(pose.tilt);
  ctx.scale(pose.scaleX, pose.scaleY);

  drawFeet(ctx, character, pose);
  // Kollar gövdenin arkasında kalır; küçücük yüzün önünü kapatmazlar.
  for (const side of [-1, 1]) drawArm(ctx, character, pose, side);
  character.drawBody(ctx, pose.loaded);
  drawFace(ctx, character, pose);
  ctx.restore();
}

function drawFeet(ctx: Ctx, { shade }: Character, pose: Pose): void {
  for (const side of [-1, 1]) {
    const swing = pose.airborne ? side * 0.4 : Math.sin(pose.step + (side > 0 ? Math.PI : 0));
    const raise = pose.airborne ? 0 : Math.max(0, Math.cos(pose.step + (side > 0 ? Math.PI : 0)));
    const lifted = pose.step === 0 ? 0 : raise * 3.5;
    const x = side * 4.8 + (pose.step === 0 && !pose.airborne ? 0 : swing * 4.5);
    fillPath(ctx, shade, () => ctx.rect(x - 1.6, -6 - lifted, 3.2, 4));
    fillPath(ctx, INK, () => {
      ctx.ellipse(x + pose.facing * 1.3, -2.2 - lifted, 4.6, 2.4, 0, 0, Math.PI * 2);
    });
  }
}

function drawArm(ctx: Ctx, { armX, armY, shade }: Character, pose: Pose, side: number): void {
  const from = { x: side * armX * 0.7, y: armY };
  const hand = side * (armX + 5);
  let to: { x: number; y: number };
  if (pose.arms === 'up') {
    to = { x: hand + side, y: armY - 12 + Math.sin(pose.step * 2 + side) * 2 };
  } else if (pose.arms === 'push') {
    to = { x: pose.facing * (armX + 7), y: armY + (side === pose.facing ? 2 : -5) };
  } else if (pose.airborne) {
    to = { x: hand + side * 1.5, y: armY - 4 };
  } else {
    to = { x: hand - side + Math.sin(pose.step) * 2, y: armY + 6 };
  }
  ctx.strokeStyle = shade;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
}

function drawFace(ctx: Ctx, { eyeY, eyeGap }: Character, pose: Pose): void {
  const shift = pose.facing * 2.2;
  drawEyes(ctx, shift, eyeY, eyeGap, pose);

  // Yanaklar.
  ctx.fillStyle = 'rgba(255, 120, 130, 0.45)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(shift + side * (eyeGap + 3), eyeY + 6, 2.2, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const y = eyeY + 7.5;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  switch (pose.mood) {
    case 'strain':
      // Sıkılmış dişler.
      ctx.roundRect(shift - 4, y - 1.6, 8, 3.8, 1.2);
      ctx.fill();
      ctx.fillStyle = '#fffaf0';
      for (let i = 0; i < 3; i++) ctx.fillRect(shift - 3.2 + i * 2.3, y - 0.9, 1.8, 2.4);
      break;
    case 'shock':
    case 'dizzy':
      ctx.ellipse(shift, y + 0.8, 2, 2.7, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'joy':
      ctx.arc(shift, y - 1, 3.6, 0, Math.PI);
      ctx.fill();
      break;
    default:
      ctx.arc(shift, y - 1.8, 2.6, 0.25, Math.PI - 0.25);
      ctx.stroke();
  }
}

/** Yalnızca gözler; karanlıkta da kullanılır. */
export function drawEyes(ctx: Ctx, x: number, y: number, gap: number, pose: Pose): void {
  const { mood } = pose;
  for (const side of [-1, 1]) {
    const eyeX = x + side * gap;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    if (mood === 'blink' || mood === 'joy' || mood === 'strain') {
      ctx.beginPath();
      if (mood === 'blink') {
        ctx.moveTo(eyeX - 3, y);
        ctx.lineTo(eyeX + 3, y);
      } else if (mood === 'joy') {
        ctx.arc(eyeX, y + 1.5, 3, Math.PI + 0.2, -0.2);
      } else {
        ctx.moveTo(eyeX - side * -3, y - 2.6);
        ctx.lineTo(eyeX - side * 2.4, y);
        ctx.lineTo(eyeX - side * -3, y + 2.6);
      }
      ctx.stroke();
      continue;
    }
    if (mood === 'dizzy') {
      ctx.beginPath();
      ctx.moveTo(eyeX - 2.8, y - 2.8);
      ctx.lineTo(eyeX + 2.8, y + 2.8);
      ctx.moveTo(eyeX + 2.8, y - 2.8);
      ctx.lineTo(eyeX - 2.8, y + 2.8);
      ctx.stroke();
      continue;
    }
    const big = mood === 'shock' ? 1.25 : 1;
    fillPath(ctx, '#fffaf0', () => ctx.ellipse(eyeX, y, 3.9 * big, 4.7 * big, 0, 0, Math.PI * 2));
    const pupil = mood === 'shock' ? 1.4 : 2.2;
    const px = eyeX + (mood === 'shock' ? 0 : pose.facing * 1.3);
    fillPath(ctx, INK, () => ctx.arc(px, y + pose.look * 1.6, pupil, 0, Math.PI * 2));
    fillPath(ctx, '#ffffff', () => ctx.arc(px + 0.7, y + pose.look * 1.6 - 0.8, 0.7, 0, Math.PI * 2));
  }
}

/** Karakterin menüde görünen resmini, canvas'ı dolduracak boyda çizer. */
export function drawPortrait(canvas: HTMLCanvasElement, index: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scale = canvas.height / 56;
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height - 4 * scale);
  drawCharacter(ctx, CHARACTERS[index]!, REST);
}
