import type { Hud } from '../render/renderer';
import type { GameState } from '../sim/game';

/** Çalan oyun: aynı ekranda, oda sahibi ya da misafir olarak. Ana döngü farkını bilmez. */
export interface Session {
  /** Ekranda gösterilecek oyun; lobideyken `null`. */
  readonly game: GameState | null;
  readonly hud: Hud;
  /** Saniyede 60 kez, sekme arka plandayken de çağrılır. */
  step(): void;
  /** Oyun sırasında basılan tuş (`KeyboardEvent.code`). */
  onKey(code: string): void;
  close(): void;
}
