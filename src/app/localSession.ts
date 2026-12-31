import { CHARACTERS } from '../render/characters';
import type { Hud } from '../render/renderer';
import { createGame, goToLevel, stepGame, type GameState } from '../sim/game';
import type { Controls } from './controls';
import type { Session } from './session';

const KEYS = ['A / D / W', '← / → / ↑', 'J / L / I', 'Gamepad'];

/** Aynı ekranda, tek bilgisayarda 2-4 oyuncu. */
export class LocalSession implements Session {
  game: GameState;
  private paused = false;

  constructor(
    private readonly controls: Controls,
    playerCount: number,
    levelIndex: number,
  ) {
    this.game = createGame(playerCount, levelIndex);
  }

  get hud(): Hud {
    return {
      players: this.game.world.players.map((_, i) => ({
        name: CHARACTERS[i]!.name,
        detail: i === 3 && !this.controls.gamepadConnected ? 'Bir tuşa bas' : KEYS[i]!,
      })),
      hints: ['2 · 3 · 4: oyuncu sayısı', 'R: baştan   N: sonraki   Esc: menü'],
      nameTags: false,
    };
  }

  step(): void {
    // Kimse bakmıyorken oyun beklesin.
    if (!document.hidden && !this.paused) stepGame(this.game, this.controls.sampleAll());
  }

  onKey(code: string): void {
    const { levelIndex } = this.game;
    if (code === 'KeyR') goToLevel(this.game, levelIndex);
    if (code === 'KeyN') goToLevel(this.game, levelIndex + 1);
    const count = /^(?:Digit|Numpad)([234])$/.exec(code)?.[1];
    if (count) this.game = createGame(Number(count), levelIndex);
  }

  selectLevel(levelIndex: number): void {
    goToLevel(this.game, levelIndex);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  close(): void {}
}
