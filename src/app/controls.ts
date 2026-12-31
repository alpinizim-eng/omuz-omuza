import { readGamepad } from '../input/gamepad';
import { Keyboard, mergeInputs } from '../input/keyboard';
import type { PlayerInput } from '../sim/world';

/** Bu bilgisayara bağlı klavye ve gamepad. */
export class Controls {
  private readonly keyboard: Keyboard;

  constructor(onPress: (code: string) => void) {
    this.keyboard = new Keyboard(window, onPress);
  }

  get gamepadConnected(): boolean {
    return this.gamepad() !== null;
  }

  /** Aynı ekranda: her tuş takımı ayrı bir oyuncu. */
  sampleAll(): (PlayerInput | undefined)[] {
    return [...this.keyboard.sample(), this.gamepad() ?? undefined];
  }

  /** Online: A/D/W, ok tuşları ve gamepad aynı oyuncuyu yönetir. */
  sampleSingle(): PlayerInput {
    const [letters, arrows] = this.keyboard.sample();
    return mergeInputs(letters, arrows, this.gamepad());
  }

  private gamepad(): PlayerInput | null {
    return readGamepad(navigator.getGamepads());
  }
}
