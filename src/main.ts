import { App } from './app/app';
import { debugRequested } from './app/debug';
import { startLoop } from './engine/loop';
import { Renderer } from './render/renderer';
import { GameView } from './render/view';
import { TICK_RATE } from './sim/constants';
import { LEVELS } from './sim/levels';

const find = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const app = new App(find('ui'), find('notice'));
const view = new GameView();
const renderer = new Renderer(find<HTMLCanvasElement>('game'));

startLoop(
  TICK_RATE,
  () => {
    app.step();
    view.push(app.game);
  },
  (alpha) => {
    const { previous, current, levelIndex } = view;
    if (!previous || !current) return;
    renderer.draw({
      level: LEVELS[levelIndex]!,
      levelNumber: levelIndex + 1,
      levelCount: LEVELS.length,
      previous,
      current,
      alpha,
      hud: app.hud,
    });
  },
);

if (debugRequested(location.href)) Object.assign(window, { omuzOmuza: app });
