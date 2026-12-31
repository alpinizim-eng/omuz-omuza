import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { encodeRecording } from '../recording';
import { solveStage } from './pieces';
import { STAGE_CASES } from './stages';

/** Sonsuz Mod parçalarının çözümleri: `npm run record`. Bazıları için `PARCA=kapi,omuz`. */
const wanted = process.env.PARCA?.split(',');

STAGE_CASES.forEach(({ id, pieces, speed }) => {
  if (process.env.BOLUM && !wanted) return;
  if (wanted && !wanted.includes(id)) return;
  it(id, { timeout: 300_000 }, () => {
    const solutions: Record<string, string> = {};
    const problems: string[] = [];
    for (const count of [2, 3, 4]) {
      const start = performance.now();
      try {
        const team = solveStage(pieces, count, speed);
        solutions[count] = encodeRecording(team.log);
        const seconds = (team.world.time / 60).toFixed(1);
        console.log(`${id} ${count}: ${seconds} sn, arama ${Math.round(performance.now() - start)} ms`);
      } catch (error) {
        problems.push(`${id} ${count} oyuncu: ${(error as Error).message}`);
      }
    }
    const folder = new URL('../recordings/stages/', import.meta.url);
    mkdirSync(folder, { recursive: true });
    writeFileSync(new URL(`${id}.json`, folder), `${JSON.stringify(solutions, null, 2)}\n`);
    expect(problems).toEqual([]);
  });
});
