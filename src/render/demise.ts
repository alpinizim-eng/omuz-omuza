import { RESTART_TICKS } from '../sim/constants';
import { CHARACTERS, REST, drawCharacter, drawEyes, type Character, type Pose } from './characters';

type Ctx = CanvasRenderingContext2D;

/** Her sebzenin son sözü. */
export const LAST_WORDS = ['Ketçap oldum!', 'Julyen doğrandım!', 'Közlendim!', 'Patladım!'];

/**
 * Ölen karakterin komik sonu. Orijin ayak ortasıdır; `t` ölümden beri geçen tick'tir.
 * Boşluğa düşen, önce çizgi film gibi yukarı fırlar.
 */
export function drawDemise(ctx: Ctx, index: number, t: number, facing: number): void {
  const character = CHARACTERS[index]!;
  const dizzy: Pose = { ...REST, facing, mood: 'dizzy', airborne: true };
  switch (index) {
    case 0:
      drawKetchup(ctx, character, dizzy, t);
      break;
    case 1:
      drawSlices(ctx, character, dizzy, t);
      break;
    case 2: {
      // Kömür karası; yalnızca şaşkın gözler parlar.
      const charred = { ...character, body: '#3a3342', shade: '#241f2b', light: '#5b5266' };
      const shiver = Math.sin(t * 2.1) * 1.2;
      ctx.translate(shiver, 0);
      drawCharacter(ctx, t < 6 ? character : charred, { ...dizzy, mood: 'shock', arms: 'up' });
      break;
    }
    default: {
      // Titrer, patlar, taneleri dökülmüş soluk bir koçan kalır.
      const bare = { ...character, body: '#f7ecc9', light: '#fff8e4', shade: '#cbb98a' };
      const popped = t >= 5;
      const scale = popped ? 1 : 1 + t * 0.05;
      ctx.translate(popped ? 0 : Math.sin(t * 3) * 2, 0);
      drawCharacter(ctx, popped ? bare : character, { ...dizzy, scaleX: scale, scaleY: scale });
    }
  }
}

function drawKetchup(ctx: Ctx, character: Character, pose: Pose, t: number): void {
  if (t < 5) {
    drawCharacter(ctx, character, { ...pose, scaleX: 1 + t * 0.07, scaleY: 1 + t * 0.05 });
    return;
  }
  const spread = Math.min(1, (t - 5) / 8);
  ctx.fillStyle = character.shade;
  ctx.beginPath();
  ctx.ellipse(0, -2, 14 + 16 * spread, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = character.body;
  ctx.beginPath();
  ctx.ellipse(0, -4, 12 + 15 * spread, 4.5, 0, 0, Math.PI * 2);
  ctx.ellipse(-9, -6, 7, 4, 0, 0, Math.PI * 2);
  ctx.ellipse(8, -6, 6, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Gözler salçanın üstünde kalır.
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath();
  ctx.arc(-6, -10, 5, 0, Math.PI * 2);
  ctx.arc(6, -10, 5, 0, Math.PI * 2);
  ctx.fill();
  drawEyes(ctx, 0, -10, 6, pose);
}

function drawSlices(ctx: Ctx, character: Character, pose: Pose, t: number): void {
  const bands = 5;
  const height = 60;
  const apart = Math.min(1, Math.max(0, (t - 4) / 14));
  for (let i = 0; i < bands; i++) {
    const top = -height + 4 + (i * height) / bands;
    const middle = top + height / bands / 2;
    const side = i % 2 === 0 ? -1 : 1;
    ctx.save();
    // Dilimler sırayla yana kayıp dağılır.
    ctx.translate(side * apart * (6 + i * 1.5), middle - apart * (bands - i) * 3);
    ctx.rotate(side * apart * 0.45);
    ctx.translate(0, -middle);
    ctx.beginPath();
    ctx.rect(-40, top, 80, height / bands - 0.6);
    ctx.clip();
    drawCharacter(ctx, character, pose);
    ctx.restore();
  }
}

/** Boşluğa düşenin yukarı fırlayışı: ekranda görünen ayak yüksekliği. */
export function pitArc(t: number, levelHeight: number): number {
  return levelHeight + 40 - Math.sin((Math.min(t, RESTART_TICKS) / RESTART_TICKS) * Math.PI) * 190;
}
