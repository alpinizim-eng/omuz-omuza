import type { Hud } from '../render/renderer';
import type { GameState, Mode } from '../sim/game';

/** Çalan oyun: aynı ekranda, oda sahibi ya da misafir olarak. Ana döngü farkını bilmez. */
export interface Session {
  /** Ekranda gösterilecek oyun; lobideyken `null`. */
  readonly game: GameState | null;
  readonly hud: Hud;
  /** Saniyede 60 kez, sekme arka plandayken de çağrılır. */
  step(): void;
  /** Oyun sırasında basılan tuş (`KeyboardEvent.code`). */
  onKey(code: string): void;
  /** Bölüm seçer; yalnızca oyunu yöneten seçebilir (aynı ekran ya da oda sahibi). */
  selectLevel(levelIndex: number): void;
  /** Modu değiştirir; yalnızca oyunu yöneten yapabilir. */
  selectMode(mode: Mode): void;
  /** Menü açılınca oyunu durdurur. Misafir oyunu durduramaz. */
  setPaused(paused: boolean): void;
  close(): void;
}
