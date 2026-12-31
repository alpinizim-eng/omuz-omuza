import { ellipse, fill, trace, type Ctx, type Pt } from './geom';
import type { Rig } from './rig';

export type StyleId = 'a' | 'b' | 'c';

const Z: readonly Pt[] = [[-5, -6], [5, -6], [5, -3], [-0.6, 3.2], [5.4, 3.2], [5.4, 6.4], [-5.4, 6.4], [-5.4, 3.4], [0.4, -2.8], [-5, -2.8]];

/** Karakterin çevresinde yüzen işaretler: uyku harfleri, öfke buharı, pırıltı. */
export function drawMarks(ctx: Ctx, rig: Rig, style: StyleId): void {
  if (!rig.mark) return;
  const top: Pt = [Math.sin(rig.tilt) * 100, -rig.lift - Math.cos(rig.tilt) * 100 * rig.sy];
  const stamp = (poly: readonly Pt[], color: string): void => {
    if (style === 'c') fill(ctx, poly.map(([x, y]): Pt => [x + 0.8, y + 1.8]), 'rgba(28, 12, 30, 0.35)');
    if (style === 'b') {
      ctx.strokeStyle = '#1d1022';
      ctx.lineWidth = 4.4;
      ctx.lineJoin = 'round';
      trace(ctx, poly);
      ctx.stroke();
    }
    fill(ctx, poly, color);
  };
  if (rig.mark === 'zzz') {
    for (let i = 0; i < 3; i++) {
      const p = (rig.time * 0.45 + i / 3) % 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, p * 5, (1 - p) * 3);
      ctx.translate(top[0] + 24 + p * 24 + Math.sin(p * 9) * 4, top[1] + 8 - p * 46);
      ctx.rotate(-0.2 + Math.sin(p * 7) * 0.16);
      ctx.scale(0.55 + p * 0.85, 0.55 + p * 0.85);
      stamp(Z, style === 'c' ? '#fbf0dc' : style === 'b' ? '#ffffff' : '#e9dcff');
      ctx.restore();
    }
  }
  if (rig.mark === 'buhar') {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const p = (rig.time * 1.5 + i / 2) % 1;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - p) * 1.7) * (style === 'a' ? 0.85 : 1);
        ctx.translate(side * (47 + p * 26), -rig.lift - 72 * rig.sy - p * 13);
        const s = 0.5 + p * 0.8;
        ctx.scale(s, s);
        const puff = [ellipse(0, 0, 8, 7, 18), ellipse(side * 7, -3, 6, 5.6, 16), ellipse(side * -6, 1, 5.4, 5, 16)];
        if (style === 'b') for (const part of puff) stamp(part, '#ffffff');
        for (const part of puff) fill(ctx, part, style === 'c' ? '#fbf0dc' : '#ffffff');
        ctx.restore();
      }
    }
  }
  if (rig.mark === 'pirilti') {
    for (let i = 0; i < 3; i++) {
      const p = (rig.time * 1.1 + i * 0.37) % 1;
      const s = Math.sin(p * Math.PI);
      if (s < 0.05) continue;
      ctx.save();
      const [x, y] = rig.who === 3 ? [[-46, -112], [44, -122], [58, -62]][i]! : [[36, -106], [48, -92], [30, -122]][i]!;
      ctx.translate(x!, y! - rig.lift);
      ctx.rotate(p * 0.6);
      ctx.scale(s, s);
      const star = Array.from({ length: 8 }, (_, k): Pt => {
        const r = k % 2 ? 2.4 : 8.5;
        return [Math.cos((k * Math.PI) / 4) * r, Math.sin((k * Math.PI) / 4) * r];
      });
      stamp(star, style === 'c' ? '#f6d98a' : '#fff3b0');
      ctx.restore();
    }
  }
}
