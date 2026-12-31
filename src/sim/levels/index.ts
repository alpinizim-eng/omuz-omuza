import { buildLevel, type Level, type LevelData } from '../level';
import l01 from './data/01-omuz-ver.json';
import l02 from './data/02-agir-abi.json';
import l03 from './data/03-basili-tut.json';
import l04 from './data/04-kapi-stoperi.json';
import l05 from './data/05-borek-tartisi.json';
import l06 from './data/06-kopruculer.json';
import l07 from './data/07-duvarin-ardi.json';
import l08 from './data/08-dikenlere-yorgan.json';
import l09 from './data/09-nefes-nefese.json';
import l10 from './data/10-uzaktan-kumanda.json';
import l11 from './data/11-karanlik-kat.json';
import l12 from './data/12-omuz-omuza.json';

/**
 * Oynanış sırasıyla bölümler. Yeni bölüm eklemek için `data/` içine dosyasını koy ve listeye ekle.
 * JSON'un tipi derleyicide genişlediğinden burada daraltılır; içeriği `parseLevel` denetler.
 */
export const LEVELS = [
  l01,
  l02,
  l03,
  l04,
  l05,
  l06,
  l07,
  l08,
  l09,
  l10,
  l11,
  l12,
] as unknown as readonly LevelData[];

const built = new Map<string, Level>();

/** Bölümün verilen oyuncu sayısına göre kurulmuş hâli. Değişmez olduğu için bir kez kurulur. */
export function levelFor(index: number, playerCount: number): Level {
  const key = `${index}/${playerCount}`;
  let level = built.get(key);
  if (!level) {
    const data = LEVELS[index];
    if (!data) throw new Error(`Bölüm yok: ${index}`);
    built.set(key, (level = buildLevel(data, playerCount)));
  }
  return level;
}
