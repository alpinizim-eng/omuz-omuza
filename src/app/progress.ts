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
  /** Bundan önceki en iyi derece. */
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

const ENDLESS_KEY = 'omuz-omuza-sonsuz';

/** Sonsuz Mod rekorları: oyuncu sayısı → metre. */
export function loadEndlessRecord(storage: Pick<Storage, 'getItem'>, count: number): number | null {
  const record = loadEndlessRecords(storage)[count];
  return record ?? null;
}

function loadEndlessRecords(storage: Pick<Storage, 'getItem'>): Record<string, number> {
  const records: Record<string, number> = {};
  try {
    const saved: unknown = JSON.parse(storage.getItem(ENDLESS_KEY) ?? '{}');
    for (const [count, metres] of Object.entries((saved ?? {}) as object)) {
      if (typeof metres === 'number' && metres > 0) records[count] = metres;
    }
  } catch {
    // Bozuk kayıt yok sayılır.
  }
  return records;
}

/** Koşunun mesafesini kaydeder; yalnızca daha uzaksa değişir. */
export function recordDistance(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  count: number,
  metres: number,
): Result {
  const records = loadEndlessRecords(storage);
  const previous = records[count] ?? null;
  const isRecord = metres > (previous ?? 0);
  if (isRecord) storage.setItem(ENDLESS_KEY, JSON.stringify({ ...records, [count]: metres }));
  return { previous, isRecord };
}
