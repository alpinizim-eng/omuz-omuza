import { startLoop } from './engine/loop';
import { readGamepad } from './input/gamepad';
import { Keyboard } from './input/keyboard';
import { Renderer } from './render/renderer';
import { MIN_PLAYERS, TICK_RATE } from './sim/constants';
import { TEST_ROOM } from './sim/levels/testRoom';
import { cloneWorld, createWorld, stepWorld, type PlayerInput } from './sim/world';

const level = TEST_ROOM;
let world = createWorld(level, MIN_PLAYERS);
let previous = cloneWorld(world);

function restart(playerCount: number): void {
  world = createWorld(level, playerCount);
  previous = cloneWorld(world);
}

const keyboard = new Keyboard(window, (code) => {
  if (code === 'KeyR') restart(world.players.length);
  const count = /^(?:Digit|Numpad)([234])$/.exec(code)?.[1];
  if (count) restart(Number(count));
});

const pollGamepad = (): PlayerInput | null => readGamepad(navigator.getGamepads());

const renderer = new Renderer(document.querySelector<HTMLCanvasElement>('#game')!);

startLoop(
  TICK_RATE,
  () => {
    previous = cloneWorld(world);
    stepWorld(level, world, [...keyboard.sample(), pollGamepad() ?? undefined]);
  },
  (alpha) => {
    renderer.draw({
      level,
      previous,
      current: world,
      alpha,
      gamepadConnected: pollGamepad() !== null,
    });
  },
);
