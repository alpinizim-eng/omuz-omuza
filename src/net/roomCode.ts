export const CODE_LENGTH = 4;

/** Birbirine karışan ve Türkçe klavyede sorun çıkaran harfler (I, İ, O, Q, W, X) yok. */
const LETTERS = 'ABCDEFGHJKLMNPRSTUVYZ';

export function createRoomCode(random: () => number = Math.random): string {
  return Array.from(
    { length: CODE_LENGTH },
    () => LETTERS[Math.floor(random() * LETTERS.length)]!,
  ).join('');
}

/** Elle yazılan kodu düzeltir: büyütür, geçersiz karakterleri atar. */
export function normalizeRoomCode(text: string): string {
  return [...text.toUpperCase()]
    .filter((ch) => LETTERS.includes(ch))
    .slice(0, CODE_LENGTH)
    .join('');
}

export function isRoomCode(text: string): boolean {
  return text.length === CODE_LENGTH && normalizeRoomCode(text) === text;
}

/** Davet linki: sayfanın kendi adresi ve oda kodu. */
export function inviteLink(pageUrl: string, code: string): string {
  const url = new URL(pageUrl);
  url.search = '';
  url.hash = '';
  url.searchParams.set('oda', code);
  return url.toString();
}

/** Adresteki oda kodu; yoksa ya da geçersizse `null`. */
export function codeFromUrl(pageUrl: string): string | null {
  const code = normalizeRoomCode(new URL(pageUrl).searchParams.get('oda') ?? '');
  return isRoomCode(code) ? code : null;
}
