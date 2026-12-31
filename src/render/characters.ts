import { PLAYER_H, PLAYER_W } from '../sim/constants';
import type { PlayerState } from '../sim/world';

/** Bahçe ahalisi. Her biri renginin yanında tepesindeki süsle de ayırt edilir. */
export interface Character {
  name: string;
  body: string;
  shade: string;
  drawTop(ctx: CanvasRenderingContext2D): void;
}

const LEAF = '#5fa35a';

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, len: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len / 2, -len / 2, len, 0);
  ctx.quadraticCurveTo(len / 2, len / 2, 0, 0);
  ctx.fill();
  ctx.restore();
}

// Süsler, gövdenin üst kenarının ortası (0, 0) olacak şekilde çizilir.
export const CHARACTERS: readonly Character[] = [
  {
    name: 'Nar',
    body: '#e0475b',
    shade: '#a92c46',
    drawTop(ctx) {
      // Narın taç yaprağı.
      ctx.fillStyle = this.shade;
      ctx.beginPath();
      ctx.moveTo(-5, 1);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-3, -4);
      ctx.lineTo(0, -9);
      ctx.lineTo(3, -4);
      ctx.lineTo(8, -8);
      ctx.lineTo(5, 1);
      ctx.fill();
    },
  },
  {
    name: 'Limon',
    body: '#f5cb45',
    shade: '#c9942a',
    drawTop(ctx) {
      ctx.fillStyle = LEAF;
      leaf(ctx, 0, 1, -0.45, 15);
    },
  },
  {
    name: 'Nane',
    body: '#58c9a3',
    shade: '#2f8f77',
    drawTop(ctx) {
      ctx.fillStyle = LEAF;
      leaf(ctx, 0, 1, -0.7, 12);
      leaf(ctx, 0, 1, -Math.PI + 0.7, 12);
    },
  },
  {
    name: 'Erik',
    body: '#9a7be8',
    shade: '#6748b5',
    drawTop(ctx) {
      ctx.strokeStyle = '#8a5a3c';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.quadraticCurveTo(0, -6, 5, -9);
      ctx.stroke();
    },
  },
];

/** Oyuncuyu (x, y) sol üst köşesinde çizer; çizim çarpışma kutusuna oturur. */
export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  character: Character,
  p: PlayerState,
  x: number,
  y: number,
): void {
  const { w, h } = p;
  const running = p.grounded && Math.abs(p.vx) > 20;
  // Adım, kat edilen yola bağlı olduğundan ayaklar yerde kaymaz.
  const stride = running ? Math.sin(x / 9) * 4 : 0;
  const legs = 6;

  ctx.save();
  ctx.translate(x + w / 2, y);

  ctx.fillStyle = character.shade;
  for (const side of [-1, 1]) {
    const lifted = running ? Math.max(0, side * stride) : 0;
    ctx.beginPath();
    ctx.roundRect(side * 6 - 4 + side * stride * 0.5, h - legs - 3 - lifted, 8, legs + 3, 3);
    ctx.fill();
  }

  character.drawTop(ctx);

  ctx.fillStyle = character.body;
  ctx.beginPath();
  ctx.roundRect(-w / 2, 0, w, h - legs, [8, 8, 11, 11]);
  ctx.fill();

  // Omuz vatkaları: arkadaşlar buraya basar.
  ctx.fillStyle = character.shade;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(side === -1 ? -w / 2 : w / 2 - 7, 0, 7, 5, 2.5);
    ctx.fill();
  }

  if (p.dead) {
    ctx.strokeStyle = '#2a1f33';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    for (const eyeX of [-6, 6]) {
      ctx.beginPath();
      ctx.moveTo(eyeX - 3, 10);
      ctx.lineTo(eyeX + 3, 16);
      ctx.moveTo(eyeX + 3, 10);
      ctx.lineTo(eyeX - 3, 16);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  ctx.restore();
  drawEyes(ctx, p, x, y);
}

/** Gözler gidilen yöne, zıplarken yukarı, düşerken aşağı bakar. */
export function drawEyes(
  ctx: CanvasRenderingContext2D,
  p: PlayerState,
  x: number,
  y: number,
): void {
  ctx.save();
  ctx.translate(x + p.w / 2, y);
  const lookX = p.facing * 2;
  const lookY = p.grounded ? 0 : Math.sign(p.vy) * 1.5;
  for (const side of [-1, 1]) {
    const eyeX = side * 5.5 + p.facing * 2;
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.ellipse(eyeX, 13, 4, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1f33';
    ctx.beginPath();
    ctx.arc(eyeX + lookX * 0.8, 13 + lookY, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Karakterin lobide görünen resmini çizer. */
export function drawPortrait(canvas: HTMLCanvasElement, index: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const still: PlayerState = {
    x: 0,
    y: 0,
    w: PLAYER_W,
    h: PLAYER_H,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: true,
    standingOn: -1,
    coyote: 0,
    jumpBuffer: 0,
    jumpHeld: false,
    inside: false,
    dead: false,
  };
  const scale = canvas.width / 44;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawCharacter(ctx, CHARACTERS[index]!, still, (44 - PLAYER_W) / 2, 13);
}
