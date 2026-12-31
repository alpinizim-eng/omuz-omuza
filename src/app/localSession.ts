import { CHARACTERS } from '../render/characters';
import type { Hud } from '../render/renderer';
import {
  createModeGame,
  goToLevel,
  restartGame,
  stepGame,
  switchGame,
  type GameState,
  type Mode,
} from '../sim/game';
import type { Controls } from './controls';
import type { Session } from './session';

const KEYS = ['A / D / W', '← / → / ↑', 'J / L / I', 'Gamepad'];

const newSeed = (): number => Math.floor(Math.random() * 2 ** 32);

/** Aynı ekranda, tek bilgisayarda 2-4 oyuncu. */
export class LocalSession implements Session {
  game: GameState;
  private paused = false;

  constructor(
    private readonly controls: Controls,
    playerCount: number,
    mode: Mode,
    levelIndex = 0,
  ) {
    this.game = createModeGame(mode, playerCount, levelIndex, newSeed());
  }

  get hud(): Hud {
    return {
      players: this.game.world.players.map((_, i) => ({
        name: CHARACTERS[i]!.name,
        detail: i === 3 && !this.controls.gamepadConnected ? 'Bir tuşa bas' : KEYS[i]!,
      })),
      hints: [
        '2 · 3 · 4: oyuncu sayısı',
        this.game.mode === 'story' ? 'R: baştan   N: sonraki   Esc: menü' : 'R: baştan   Esc: menü',
      ],
      nameTags: false,
    };
  }

  step(): void {
    // Kimse bakmıyorken oyun beklesin.
    if (!document.hidden && !this.paused) stepGame(this.game, this.controls.sampleAll());
  }

  onKey(code: string): void {
    const { levelIndex, mode } = this.game;
    if (code === 'KeyR') restartGame(this.game);
    if (code === 'KeyN' && mode === 'story') goToLevel(this.game, levelIndex + 1);
    const count = /^(?:Digit|Numpad)([234])$/.exec(code)?.[1];
    if (count) this.game = createModeGame(mode, Number(count), levelIndex, newSeed());
  }

  selectLevel(levelIndex: number): void {
    goToLevel(this.game, levelIndex);
  }

  selectMode(mode: Mode): void {
    const count = this.game.world.players.length;
    switchGame(this.game, createModeGame(mode, count, 0, newSeed()));
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  close(): void {}
}
