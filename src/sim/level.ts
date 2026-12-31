import { MAX_PLAYERS, PLAYER_H, PLAYER_W, TILE } from './constants';
import type { Aabb } from './physics';

export interface Point {
  x: number;
  y: number;
}

/** Bölümün oyun boyunca değişmeyen verisi. */
export interface Level {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly solids: readonly Aabb[];
  /** Oyuncu sırasına göre başlangıç konumları (kutunun sol üst köşesi). */
  readonly spawns: readonly Point[];
}

/**
 * Metin haritasını bölüme çevirir.
 * `#` katı karo, `.` boşluk, `1`-`4` oyuncuların başlangıç yerleri.
 */
export function parseLevel(name: string, rows: readonly string[]): Level {
  const cols = rows[0]?.length ?? 0;
  if (cols === 0) throw new Error(`${name}: harita boş`);

  const solids: Aabb[] = [];
  const spawns: Point[] = [];

  rows.forEach((row, r) => {
    if (row.length !== cols) {
      throw new Error(`${name}: ${r}. satır ${row.length} karo, ${cols} olmalı`);
    }
    let run: Aabb | null = null;
    [...row].forEach((ch, c) => {
      if (ch === '#') {
        // Yan yana karolar tek kutuda birleşir.
        if (run) run.w += TILE;
        else solids.push((run = { x: c * TILE, y: r * TILE, w: TILE, h: TILE }));
        return;
      }
      run = null;
      if (ch === '.') return;
      const player = '1234'.indexOf(ch);
      if (player === -1) throw new Error(`${name}: bilinmeyen karo "${ch}" (${r}, ${c})`);
      if (spawns[player]) throw new Error(`${name}: ${ch}. oyuncunun iki başlangıcı var`);
      spawns[player] = {
        x: c * TILE + (TILE - PLAYER_W) / 2,
        y: (r + 1) * TILE - PLAYER_H,
      };
    });
  });

  for (let i = 0; i < MAX_PLAYERS; i++) {
    if (!spawns[i]) throw new Error(`${name}: ${i + 1}. oyuncunun başlangıcı yok`);
  }

  return { name, width: cols * TILE, height: rows.length * TILE, solids, spawns };
}
