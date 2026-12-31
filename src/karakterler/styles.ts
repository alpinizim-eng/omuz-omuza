import { drawCartoon } from './cartoon';
import type { Ctx } from './geom';
import { drawMarks, type StyleId } from './marks';
import { drawPaper } from './paper';
import type { Action, Rig } from './rig';
import { drawToy } from './toy';

export interface Style {
  id: StyleId;
  letter: string;
  name: string;
  lead: string;
  draw(ctx: Ctx, rig: Rig): void;
  /** Saniyedeki kare; kağıt bebekler kare kare oynatılmış gibi görünsün diye düşüktür. */
  fps: number;
}

export const STYLES: readonly Style[] = [
  {
    id: 'a',
    letter: 'A',
    name: 'Yumuşak ve tombul',
    lead: 'Oyuncak gibi hacimli. Kontur yok; biçimi ışık, gölge ve parlama kuruyor.',
    draw: drawToy,
    fps: 60,
  },
  {
    id: 'b',
    letter: 'B',
    name: 'Çizgi film',
    lead: 'Fırça gibi incelip kalınlaşan kontur, hortum gibi esnek kollar, kocaman yüzler.',
    draw: drawCartoon,
    fps: 60,
  },
  {
    id: 'c',
    letter: 'C',
    name: 'Kağıt kesim',
    lead: 'Üst üste kağıt katmanları, raptiyeli kollar. Saniyede 12 kare: elle oynatılmış gibi.',
    draw: drawPaper,
    fps: 12,
  },
];

export const CAST = [
  { name: 'Domates', nature: 'sinirli ama tatlı' },
  { name: 'Havuç', nature: 'kendini beğenmiş' },
  { name: 'Patlıcan', nature: 'uykulu' },
  { name: 'Mısır', nature: 'fazla heyecanlı' },
] as const;

export const ACTION_NAMES: Readonly<Record<Action, string>> = {
  nefes: 'Nefes',
  kirpma: 'Göz kırpma',
  yurume: 'Yürüme',
  ziplama: 'Zıplama',
  itme: 'İtme',
  olme: 'Ölme',
};

/** Karakteri ve çevresindeki işaretleri çizer. Orijin ayakların ortasıdır. */
export function drawActor(ctx: Ctx, style: Style, rig: Rig): void {
  ctx.save();
  ctx.translate(rig.x, 0);
  style.draw(ctx, rig);
  drawMarks(ctx, rig, style.id);
  ctx.restore();
}
