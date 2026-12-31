import { describe, expect, it } from 'vitest';
import type { Level } from '../src/sim/level';
import { LEVELS, levelFor } from '../src/sim/levels';
import { exploreAlone } from './explorer';

/**
 * Süreli düğmeler çoğaldıkça durum sayısı katlanır. Aynı kanala düğme eklemek bölümü ancak
 * zorlaştırır; bu yüzden 2 kişilik düğmelerle, yani daha kolay hâliyle tarananın geçilememesi
 * aslının da geçilemediğini gösterir.
 */
function withoutExtraTimers(index: number, count: number): Level {
  const level = levelFor(index, count);
  const basic = levelFor(index, 2).buttons.map((b) => b.box.x + b.box.y * 1000);
  return {
    ...level,
    buttons: level.buttons.filter(
      (b) => b.kind !== 'timed' || basic.includes(b.box.x + b.box.y * 1000),
    ),
  };
}

/**
 * Her bölümde, bir kişi oynayıp diğerleri dururken ulaşılabilen bütün durumlar taranır; hiçbirinde
 * çıkış kapısı açılamamalı. Yan yana koşsunlar diye her oyuncu sayısı ayrı dosyadadır.
 */
export function describeSolo(count: number): void {
  describe(`${count} kişilik oyunda tek başına geçilemez`, () => {
    it.each(LEVELS.map(({ name }, index) => [name, index] as const))(
      '%s',
      { timeout: 60_000 },
      (_, index) => {
        const result = exploreAlone(withoutExtraTimers(index, count), count, count - 1);
        expect(result).toMatchObject({ opened: false, exhausted: true });
        expect(result.states).toBeGreaterThan(500); // Gerçekten gezdi.
      },
    );
  });
}
