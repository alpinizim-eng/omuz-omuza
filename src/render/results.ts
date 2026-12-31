import type { WorldState } from '../sim/state';
import { RESULTS_MIN_TICKS } from '../sim/constants';
import { dancePose } from './animator';
import { giveAwards } from './awards';
import { VIEW_H, VIEW_W } from './camera';
import { CHARACTERS, drawCharacter } from './characters';
import { FONT } from './props';

type Ctx = CanvasRenderingContext2D;

const CREAM = '#fff4e0';
const MUTED = '#c3b3d6';
const GOLD = '#ffd76a';

export interface ResultsInfo {
  /** Son bölüm mü bitti. */
  last: boolean;
  /** Süre ve rekor bilgisi. */
  time: string;
  names: readonly string[];
}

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

/** Bölüm sonu: süre, kimin kaç kez öldüğü ve herkese komik bir unvan. */
export function drawResults(ctx: Ctx, world: WorldState, info: ResultsInfo): void {
  const t = world.statusTicks;
  const slide = 1 - Math.pow(1 - Math.min(1, t / 26), 3);
  const w = 1000;
  const h = 470;
  const x = (VIEW_W - w) / 2;
  const y = 140 + (1 - slide) * (VIEW_H - 100);

  ctx.fillStyle = `rgba(14, 9, 24, ${0.5 * slide})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(33, 23, 52, 0.97)';
  ctx.strokeStyle = '#57447a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 24);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = `800 46px ${FONT}`;
  ctx.fillText(info.last ? 'Bütün bostan kurtuldu!' : 'Bölüm tamam!', VIEW_W / 2, y + 52);
  ctx.fillStyle = CREAM;
  ctx.font = `600 21px ${FONT}`;
  ctx.fillText(info.time, VIEW_W / 2, y + 96);

  const awards = giveAwards(world.players.map((p) => p.stats));
  const column = w / world.players.length;
  world.players.forEach((p, i) => {
    const cx = x + column * (i + 0.5);
    ctx.fillStyle = 'rgba(14, 9, 24, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, y + 256, 42, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(cx, y + 254);
    ctx.scale(2.3, 2.3);
    drawCharacter(ctx, CHARACTERS[i]!, dancePose(world.tick, i));
    ctx.restore();

    ctx.fillStyle = CREAM;
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText(info.names[i] ?? CHARACTERS[i]!.name, cx, y + 288);
    const { deaths } = p.stats;
    ctx.fillStyle = deaths === 0 ? '#8fdc9a' : '#ff9d86';
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText(deaths === 0 ? 'Hiç ölmedi' : `${deaths} kez öldü`, cx, y + 314);

    ctx.fillStyle = GOLD;
    ctx.font = `800 18px ${FONT}`;
    ctx.fillText(awards[i]!.title, cx, y + 351);
    ctx.fillStyle = MUTED;
    ctx.font = `500 16px ${FONT}`;
    wrap(ctx, awards[i]!.detail, column - 36).forEach((line, k) => {
      ctx.fillText(line, cx, y + 375 + k * 20);
    });
  });

  if (t > RESULTS_MIN_TICKS) {
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t / 10);
    ctx.fillStyle = CREAM;
    ctx.font = `600 18px ${FONT}`;
    ctx.fillText('Zıpla: sıradaki bölüm', VIEW_W / 2, y + h - 28);
    ctx.globalAlpha = 1;
  }
}
