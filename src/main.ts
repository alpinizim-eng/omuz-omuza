import { startLoop } from './engine/loop';
import { readGamepad } from './input/gamepad';
import { Keyboard } from './input/keyboard';
import { stepCamera } from './render/camera';
import { Renderer, type Snapshot } from './render/renderer';
import { MIN_PLAYERS, TICK_RATE } from './sim/constants';
import { createGame, currentLevel, stepGame } from './sim/game';
import { LEVELS } from './sim/levels';
import { cloneWorld, type PlayerInput } from './sim/world';

let game = createGame(MIN_PLAYERS);
let current = freshSnapshot();
let previous = current;

/** Kamerayı doğrudan yerine oturtan görüntü; bölüm başında ve yeniden denemede kullanılır. */
function freshSnapshot(): Snapshot {
  const world = cloneWorld(game.world);
  return { world, camera: stepCamera(null, world.players, currentLevel(game)) };
}

function restart(playerCount: number, levelIndex: number): void {
  game = createGame(playerCount, levelIndex);
  current = previous = freshSnapshot();
}

function step(): void {
  const { levelIndex, world } = game;
  const { attempt } = world;
  stepGame(game, [...keyboard.sample(), pollGamepad() ?? undefined]);

  if (game.levelIndex !== levelIndex || game.world.attempt !== attempt) {
    // Eski konumlardan yenilerine kayarak geçilmesin.
    current = previous = freshSnapshot();
    return;
  }
  previous = current;
  const next = cloneWorld(game.world);
  // Kapıdan girenler kadrajı tutmaz; herkes girdiyse kamera olduğu yerde kalır.
  const visible = next.players.filter((p) => !p.inside);
  current = { world: next, camera: stepCamera(previous.camera, visible, currentLevel(game)) };
}

const keyboard = new Keyboard(window, (code) => {
  const playerCount = game.world.players.length;
  if (code === 'KeyR') restart(playerCount, game.levelIndex);
  if (code === 'KeyN') restart(playerCount, game.levelIndex + 1);
  const count = /^(?:Digit|Numpad)([234])$/.exec(code)?.[1];
  if (count) restart(Number(count), game.levelIndex);
});

const pollGamepad = (): PlayerInput | null => readGamepad(navigator.getGamepads());

const renderer = new Renderer(document.querySelector<HTMLCanvasElement>('#game')!);

startLoop(TICK_RATE, step, (alpha) => {
  renderer.draw({
    level: currentLevel(game),
    levelNumber: game.levelIndex + 1,
    levelCount: LEVELS.length,
    previous,
    current,
    alpha,
    gamepadConnected: pollGamepad() !== null,
  });
});
