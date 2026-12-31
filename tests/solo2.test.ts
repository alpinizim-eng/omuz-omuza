import { describe, expect, it } from 'vitest';
import { parseLevel } from '../src/sim/level';
import { exploreAlone } from './explorer';
import { describeSolo } from './solo';

describeSolo(2);

describe('tarayıcının kendisi', () => {
  it('tek başına geçilebilen bir bölümün geçilebildiğini bulur', () => {
    const level = parseLevel(
      'denetim',
      [
        '..............................',
        '................K.............',
        '...............####...........',
        '..............................',
        '..........####............E...',
        '..............................',
        '1234.^^.######....####..######',
        '######..######....####..######',
      ],
      {},
    );
    expect(exploreAlone(level, 2, 1).opened).toBe(true);
  });
});
