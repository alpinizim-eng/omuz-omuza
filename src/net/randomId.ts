/** Tahmin edilemeyen kimlik. `randomUUID`nin aksine güvenli olmayan (http) adreslerde de çalışır. */
export function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}
