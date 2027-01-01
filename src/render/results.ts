import type { WorldState } from '../sim/state';
import { RESULTS_MIN_TICKS, WINS_FOR_MATCH } from '../sim/constants';
import { VIEW_H, VIEW_W } from './camera';
import type { Results } from './captions';
import { CHARACTERS, drawCharacter } from './characters';
import type { Ctx } from './geom';
import { CREAM, FONT, GOLD, INK, MUTED, PANEL, inkText } from './ink';
import { drawWins } from './modes';
import { act, type Who } from './rig';

/** Uzun metni sığacak satırlara böler. */
function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  return [...lines, line];
}

/** Bölüm, koşu ya da tur sonu paneli. */
export function drawResults(
  ctx: Ctx,
  world: WorldState,
  results: Results,
  names: readonly string[],
): void {
  const t = world.statusTicks;
  const slide = 1 - Math.pow(1 - Math.min(1, t / 26), 3);
  const w = 1000;
  const h = 470;
  const x = (VIEW_W - w) / 2;
  const y = 140 + (1 - slide) * (VIEW_H - 100);

  ctx.fillStyle = `rgba(29, 16, 34, ${0.45 * slide})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Kalın çerçeveli, sert gölgeli pano.
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(x - 7, y - 7, w + 14, h + 24, 32);
  ctx.fill();
  ctx.fillStyle = '#ffa94d';
  ctx.beginPath();
  ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 27);
  ctx.fill();
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 6, w - 12, h - 12, 20);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 48px ${FONT}`;
  inkText(ctx, results.title, VIEW_W / 2, y + 50, GOLD, 12);
  ctx.fillStyle = CREAM;
  ctx.font = `600 21px ${FONT}`;
  ctx.fillText(results.subtitle, VIEW_W / 2, y + 96);

  const column = w / world.players.length;
  results.columns.forEach((entry, i) => {
    const cx = x + column * (i + 0.5);
    // Sahne ışığı: karakterin arkasında düz bir daire.
    ctx.fillStyle = entry.happy ? '#57c1bd' : '#6a4a72';
    ctx.beginPath();
    ctx.ellipse(cx, y + 196, 70, 66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(cx, y + 256);
    ctx.scale(2.1, 2.1);
    const rig = act(i as Who, { action: entry.happy ? 'dance' : 'shock', time: world.tick / 60 });
    rig.shadow = true;
    drawCharacter(ctx, rig);
    ctx.restore();

    ctx.fillStyle = CREAM;
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText(names[i] ?? CHARACTERS[i]!.name, cx, y + 288);
    if (entry.wins !== null) {
      drawWins(ctx, entry.wins, WINS_FOR_MATCH, cx - 31, y + 318, 13);
    } else {
      ctx.fillStyle = entry.good ? '#a9ec86' : '#ff9d86';
      ctx.font = `700 17px ${FONT}`;
      ctx.fillText(entry.line, cx, y + 314);
    }

    ctx.fillStyle = GOLD;
    ctx.font = `800 18px ${FONT}`;
    ctx.fillText(entry.wins !== null ? entry.line : entry.award, cx, y + 351);
    ctx.fillStyle = MUTED;
    ctx.font = `500 16px ${FONT}`;
    wrap(ctx, entry.detail, column - 36).forEach((line, k) => {
      ctx.fillText(line, cx, y + 375 + k * 20);
    });
  });

  if (t > RESULTS_MIN_TICKS) {
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t / 10);
    ctx.fillStyle = CREAM;
    ctx.font = `600 18px ${FONT}`;
    ctx.fillText(results.footer, VIEW_W / 2, y + h - 28);
    ctx.globalAlpha = 1;
  }
}
