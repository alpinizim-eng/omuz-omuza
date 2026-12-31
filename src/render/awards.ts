import { TICK_RATE } from '../sim/constants';
import type { PlayerStats } from '../sim/state';

export interface Award {
  title: string;
  detail: string;
}

interface Rule {
  /** Unvanın hak edilmesi için gereken değer; en yükseği alan kazanır. */
  value(stats: PlayerStats): number;
  minimum: number;
  title: string;
  detail(stats: PlayerStats): string;
}

const seconds = (ticks: number): string => `${Math.round(ticks / TICK_RATE)} saniye`;

/** Önemliden önemsize; her unvan bir kişiye, her kişiye bir unvan verilir. */
const RULES: readonly Rule[] = [
  {
    value: (s) => s.deaths,
    minimum: 3,
    title: 'Salata Malzemesi',
    detail: (s) => `${s.deaths} kez doğrandı, yılmadı.`,
  },
  {
    value: (s) => s.riding,
    minimum: 5 * TICK_RATE,
    title: 'Bedava Yolcu',
    detail: (s) => `${seconds(s.riding)} omuzda gezdi.`,
  },
  {
    value: (s) => s.pushing,
    minimum: 3 * TICK_RATE,
    title: 'Pazar Hamalı',
    detail: (s) => `${seconds(s.pushing)} yük itti. Beli ağrıyor.`,
  },
  {
    value: (s) => s.jumps,
    minimum: 8,
    title: 'Yaylı Tohum',
    detail: (s) => `${s.jumps} kez zıpladı. Çoğu gereksizdi.`,
  },
  {
    value: (s) => s.deaths,
    minimum: 1,
    title: 'Dikenlerin Kankası',
    detail: () => 'Bir bakayım dedi, baktı.',
  },
];

/** Ölmüş olana da olmayana da uymalı. */
const LEFTOVERS: readonly Award[] = [
  { title: 'Sessiz Kahraman', detail: 'Ne yaptı bilinmez ama oradaydı.' },
  { title: 'Taze Kalan', detail: 'Bütün kargaşaya rağmen mis gibi kokuyor.' },
  { title: 'Buzdolabı Rafı', detail: 'Soğukkanlılığını hiç bozmadı.' },
  { title: 'Manav Onaylı', detail: 'Az ezik, çok lezzetli.' },
];

/** Her oyuncuya istatistiklerine uyan komik bir unvan verir. */
export function giveAwards(players: readonly PlayerStats[]): Award[] {
  const awards: (Award | undefined)[] = players.map(() => undefined);
  for (const rule of RULES) {
    let winner = -1;
    players.forEach((stats, i) => {
      if (awards[i] || rule.value(stats) < rule.minimum) return;
      if (winner === -1 || rule.value(stats) > rule.value(players[winner]!)) winner = i;
    });
    if (winner !== -1) {
      const stats = players[winner]!;
      awards[winner] = { title: rule.title, detail: rule.detail(stats) };
    }
  }
  return awards.map((award, i) => award ?? LEFTOVERS[i % LEFTOVERS.length]!);
}
