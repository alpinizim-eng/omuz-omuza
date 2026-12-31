import { currentLevel, type GameState } from '../sim/game';
import type { Level } from '../sim/level';
import { cloneWorld } from '../sim/world';
import { stepCamera } from './camera';
import type { Snapshot } from './renderer';

/** Oyunun ekrana giden son iki anını ve kamerayı tutar; simülasyona dokunmaz. */
export class GameView {
  previous: Snapshot | null = null;
  current: Snapshot | null = null;
  /** `current`in ait olduğu bölüm. */
  level: Level | null = null;
  levelIndex = 0;
  private scene = '';

  /** Her tick'ten sonra çağrılır. */
  push(game: GameState): void {
    const level = currentLevel(game);
    const world = cloneWorld(game.world);
    // Bölüm başında ya da yeniden denemede eski konumlardan kayarak geçilmez, doğrudan oturulur.
    const scene = `${game.levelIndex}/${world.attempt}/${world.players.length}`;
    const continuing = scene === this.scene ? this.current : null;
    this.scene = scene;
    this.level = level;
    this.levelIndex = game.levelIndex;
    // Kapıdan girenler kadrajı tutmaz; herkes girdiyse kamera olduğu yerde kalır.
    const visible = world.players.filter((p) => !p.inside);
    const boxes = continuing ? visible : world.players;
    this.current = { world, camera: stepCamera(continuing?.camera ?? null, boxes, level) };
    this.previous = continuing ?? this.current;
  }
}
