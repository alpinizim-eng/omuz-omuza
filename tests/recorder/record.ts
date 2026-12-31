import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LEVELS } from '../../src/sim/levels';
import { encodeRecording } from '../recording';
import { play } from './plans';

/**
 * Bölüm çözümlerini yeniden üretir: `npm run record`. Yalnızca bazıları için
 * `BOLUM=3,7 npm run record`. Bölüm ya da fizik değişince çalıştırılıp çıktısı commit'lenir.
 */
if (process.env.PARCA) it.skip('yalnızca parçalar', () => {});
const wanted = process.env.PARCA ? [] : process.env.BOLUM?.split(',').map(Number);

LEVELS.forEach((level, index) => {
  if (wanted && !wanted.includes(index + 1)) return;
  it(`${index + 1}. ${level.name}`, { timeout: 300_000 }, () => {
    const solutions: Record<string, string> = {};
    const problems: string[] = [];
    for (const count of [2, 3, 4]) {
      const start = performance.now();
      try {
        const team = play(index, count);
        solutions[count] = encodeRecording(team.log);
        const seconds = (team.world.time / 60).toFixed(1);
        console.log(`${level.id} ${count}: ${seconds} sn, arama ${Math.round(performance.now() - start)} ms, sürpriz ${team.world.surprise}`);
      } catch (error) {
        problems.push(`${level.id} ${count} oyuncu: ${(error as Error).message}`);
      }
    }
    const file = new URL(`../recordings/${level.id}.json`, import.meta.url);
    writeFileSync(file, `${JSON.stringify(solutions, null, 2)}\n`);
    expect(problems).toEqual([]);
  });
});
