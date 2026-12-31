import type { PlayerInput } from '../sim/world';

type Bindings = Record<keyof PlayerInput, string>;

/** Klavyedeki oyuncular. Kodlar harfi değil tuşun fiziksel yerini gösterir. */
export const KEY_BINDINGS: readonly Bindings[] = [
  { left: 'KeyA', right: 'KeyD', jump: 'KeyW' },
  { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp' },
  { left: 'KeyJ', right: 'KeyL', jump: 'KeyI' },
];

const GAME_KEYS = new Set([...KEY_BINDINGS.flatMap((b) => Object.values(b)), 'ArrowDown']);

export class Keyboard {
  private readonly held = new Set<string>();
  /** Son okumadan beri basılanlar: iki tick arasında basılıp bırakılan tuş kaybolmasın. */
  private readonly tapped = new Set<string>();

  constructor(target: EventTarget, onPress?: (code: string) => void) {
    target.addEventListener('keydown', (event) => {
      const e = event as KeyboardEvent;
      if (e.ctrlKey || e.metaKey || e.altKey) return; // Tarayıcı kısayolları.
      if (GAME_KEYS.has(e.code)) e.preventDefault(); // Oklar sayfayı kaydırmasın.
      if (e.repeat) return;
      this.held.add(e.code);
      this.tapped.add(e.code);
      onPress?.(e.code);
    });
    target.addEventListener('keyup', (event) => {
      this.held.delete((event as KeyboardEvent).code);
    });
    // Pencere odağı kaybolunca keyup gelmez; tuşlar basılı kalmasın.
    target.addEventListener('blur', () => {
      this.held.clear();
      this.tapped.clear();
    });
  }

  /** Klavyedeki oyuncuların girdilerini okur. Her tick'te bir kez çağrılmalı. */
  sample(): PlayerInput[] {
    const down = (code: string): boolean => this.held.has(code) || this.tapped.has(code);
    const inputs = KEY_BINDINGS.map((b) => ({
      left: down(b.left),
      right: down(b.right),
      jump: down(b.jump),
    }));
    this.tapped.clear();
    return inputs;
  }
}
