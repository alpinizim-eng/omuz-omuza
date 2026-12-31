/** Bölüm kimliği → oyuncu sayısı → en iyi süre (tick). */
export type Progress = Record<string, Record<string, number>>;

const KEY = 'omuz-omuza-ilerleme';

/** Kayıtlı ilerlemeyi okur; bozuk ya da eksik kayıt boş sayılır. */
export function loadProgress(storage: Pick<Storage, 'getItem'>): Progress {
  const progress: Progress = {};
  try {
    const saved: unknown = JSON.parse(storage.getItem(KEY) ?? '{}');
    for (const [id, times] of Object.entries(saved as object)) {
      for (const [count, ticks] of Object.entries((times ?? {}) as object)) {
        if (typeof ticks === 'number' && ticks > 0) (progress[id] ??= {})[count] = ticks;
      }
    }
  } catch {
    // Elle bozulmuş kayıt oyunu açılamaz hâle getirmesin.
  }
  return progress;
}

export function bestTime(progress: Progress, id: string, count: number): number | null {
  return progress[id]?.[count] ?? null;
}

export interface Result {
  /** Bu bitirişten önceki en iyi süre. */
  previous: number | null;
  isRecord: boolean;
}

/** Bitirilen bölümü kaydeder; süre yalnızca daha iyiyse değişir. */
export function recordFinish(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  id: string,
  count: number,
  ticks: number,
): Result {
  // Başka sekme de yazmış olabilir; her seferinde güncel kayıt üstüne eklenir.
  const progress = loadProgress(storage);
  const previous = bestTime(progress, id, count);
  const isRecord = previous === null || ticks < previous;
  if (isRecord) {
    (progress[id] ??= {})[count] = ticks;
    storage.setItem(KEY, JSON.stringify(progress));
  }
  return { previous, isRecord };
}
