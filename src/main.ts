import { App } from './app/app';
import { debugRequested } from './app/debug';
import { GameAudio } from './audio/audio';
import { startLoop } from './engine/loop';
import { Renderer } from './render/renderer';
import { GameView } from './render/view';
import { TICK_RATE } from './sim/constants';
import { LEVELS } from './sim/levels';

const find = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const audio = new GameAudio();
const app = new App(find('ui'), find('notice'), find('footer'), audio);
const view = new GameView();
const renderer = new Renderer(find<HTMLCanvasElement>('game'), LEVELS.length);

startLoop(
  TICK_RATE,
  () => {
    app.step();
    view.shakeEnabled = app.settings.shake;
    const events = view.push(app.game, app.sceneId);
    // Menünün arkasındaki gezinti sessizdir.
    if (app.hud) for (const event of events) audio.react(event);
  },
  (alpha) => renderer.draw(view, alpha, app.hud),
);

if (debugRequested(location.href)) Object.assign(window, { omuzOmuza: app });
