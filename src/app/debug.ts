import type { NetworkConditions } from '../net/link';

/**
 * Yalnızca deneme için adres seçenekleri:
 * - `?gecikme=150&dalgalanma=30&kayip=10` gelen trafiği bozar (ms, ms, yüzde).
 * - `?hata-ayikla` oyun durumunu `window.omuzOmuza` ile okunur yapar.
 */
export function conditionsFromUrl(pageUrl: string): NetworkConditions | null {
  const params = new URL(pageUrl).searchParams;
  const read = (name: string): number => Math.max(0, Number(params.get(name)) || 0);
  const conditions = {
    delay: read('gecikme'),
    jitter: read('dalgalanma'),
    loss: Math.min(read('kayip') / 100, 0.95),
  };
  return Object.values(conditions).some((value) => value > 0) ? conditions : null;
}

export function debugRequested(pageUrl: string): boolean {
  return new URL(pageUrl).searchParams.has('hata-ayikla');
}
