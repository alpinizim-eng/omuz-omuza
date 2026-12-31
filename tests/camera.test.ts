import { describe, expect, it } from 'vitest';
import { PLAYER_H, PLAYER_W } from '../src/sim/constants';
import { createGame, currentLevel, stepGame } from '../src/sim/game';
import { HUD_H, VIEW_H, VIEW_W, stepCamera, type CameraView } from '../src/render/camera';
import { randomInputs, seededRandom } from './helpers';

const LEVEL = { width: 4000, height: 720 };
const at = (x: number, y = 600) => ({ x, y, w: PLAYER_W, h: PLAYER_H });

/** Kutu kadrajın içinde ve üstteki bilgi şeridinin altında olmalı. */
function expectInside(view: CameraView, box: ReturnType<typeof at>): void {
  const slack = 1e-6;
  expect(box.x).toBeGreaterThanOrEqual(view.x - slack);
  expect(box.y).toBeGreaterThanOrEqual(view.y + (view.h * HUD_H) / VIEW_H - slack);
  expect(box.x + box.w).toBeLessThanOrEqual(view.x + view.w + slack);
  expect(box.y + box.h).toBeLessThanOrEqual(view.y + view.h + slack);
}

describe('kamera', () => {
  it('oyuncular yakınken yakınlaşır ve bölümün dışını göstermez', () => {
    expect(stepCamera(null, [at(10), at(50)], LEVEL)).toEqual({ x: 0, y: 0, w: VIEW_W, h: VIEW_H });
    const end = stepCamera(null, [at(3950)], LEVEL);
    expect(end.x + end.w).toBe(LEVEL.width);
  });

  it('oyuncular ayrılınca hepsini alacak kadar uzaklaşır, oranı korur', () => {
    const players = [at(100), at(3500)];
    const view = stepCamera(null, players, LEVEL);
    players.forEach((p) => expectInside(view, p));
    expect(view.w / view.h).toBeCloseTo(16 / 9);
    expect(view.y + view.h).toBeCloseTo(LEVEL.height);
  });

  it('hedefe sıçramadan yaklaşır ve orada durur', () => {
    const players = [at(1500), at(1900)];
    const settled = stepCamera(null, players, LEVEL);
    let view = stepCamera(null, [at(1200), at(1600)], LEVEL);
    const first = stepCamera(view, players, LEVEL);
    expect(first.x).toBeGreaterThan(view.x);
    expect(first.x).toBeLessThan(settled.x);
    for (let i = 0; i < 200; i++) view = stepCamera(view, players, LEVEL);
    expect(view.x).toBeCloseTo(settled.x, 3);
  });

  it('ani sıçramada bile kimseyi kadraj dışında bırakmaz', () => {
    const view = stepCamera(null, [at(100), at(200)], LEVEL);
    const players = [at(100), at(3900, -300)];
    const next = stepCamera(view, players, LEVEL);
    players.forEach((p) => expectInside(next, p));
  });

  it('bölümün üstüne zıplayanı da gösterir, boşluğa düşenin peşinden inmez', () => {
    expectInside(stepCamera(null, [at(500, -120), at(600)], LEVEL), at(500, -120));
    const falling = stepCamera(null, [at(500, 1500), at(600)], LEVEL);
    expect(falling.y + falling.h).toBeLessThanOrEqual(LEVEL.height);
  });

  it('gerçek oyunda rastgele girdiyle her tick herkes kadrajdadır', () => {
    const random = seededRandom(7);
    const game = createGame(4, 1);
    let view: CameraView | null = null;
    let inputs = randomInputs(random, 4);
    for (let t = 0; t < 3000; t++) {
      if (t % 20 === 0) inputs = randomInputs(random, 4).map((i) => ({ ...i, right: random() < 0.6 }));
      stepGame(game, inputs);
      const level = currentLevel(game);
      const visible = game.world.players.filter((p) => !p.inside && p.y + p.h <= level.height);
      view = stepCamera(view, game.world.players, level);
      for (const p of visible) expectInside(view, p);
    }
  });
});
