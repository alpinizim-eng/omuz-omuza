import { describe, expect, it } from 'vitest';
import { bestTime, loadProgress, recordFinish } from '../src/app/progress';
import { safeStorage } from '../src/app/storage';
import { formatTime } from '../src/render/time';

function memoryStorage(initial?: string) {
  let value = initial ?? null;
  return {
    getItem: () => value,
    setItem: (_: string, next: string) => {
      value = next;
    },
  };
}

describe('güvenli depolama', () => {
  it('depolama engelliyse çökmez, sekme açık kaldıkça hatırlar', () => {
    const blocked = safeStorage(() => {
      throw new Error('SecurityError');
    });
    expect(blocked.getItem('a')).toBeNull();
    blocked.setItem('a', '1');
    expect(blocked.getItem('a')).toBe('1');
    expect(recordFinish(blocked, 'b', 2, 60).isRecord).toBe(true);
    expect(bestTime(loadProgress(blocked), 'b', 2)).toBe(60);
  });
});

describe('ilerleme kaydı', () => {
  it('en iyi süreyi oyuncu sayısına göre ayrı tutar', () => {
    const storage = memoryStorage();
    expect(recordFinish(storage, 'a', 2, 600)).toEqual({ previous: null, isRecord: true });
    expect(recordFinish(storage, 'a', 2, 700)).toEqual({ previous: 600, isRecord: false });
    expect(recordFinish(storage, 'a', 2, 500)).toEqual({ previous: 600, isRecord: true });
    recordFinish(storage, 'a', 3, 900);
    const progress = loadProgress(storage);
    expect(bestTime(progress, 'a', 2)).toBe(500);
    expect(bestTime(progress, 'a', 3)).toBe(900);
    expect(bestTime(progress, 'b', 2)).toBeNull();
  });

  it.each(['{', 'null', '[]', '{"a":null}', '{"a":{"2":"x"}}', '{"a":{"2":-5}}'])(
    'bozuk kayıt (%s) boş sayılır',
    (text) => {
      const storage = memoryStorage(text);
      expect(loadProgress(storage)).toEqual({});
      expect(recordFinish(storage, 'a', 2, 60).isRecord).toBe(true);
    },
  );

  it('süreyi okunur yazar', () => {
    expect(formatTime(0)).toBe('0,0 sn');
    expect(formatTime(858)).toBe('14,3 sn');
    expect(formatTime(60 * 64 + 12)).toBe('1:04,2');
  });
});
