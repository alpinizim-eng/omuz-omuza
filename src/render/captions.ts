import { DROP_GOAL, KEY_HOLD_GOAL, ROUND_LIMIT_TICKS, TICK_RATE } from '../sim/constants';
import { currentLevel, type GameState, type Mode } from '../sim/game';
import { LEVELS } from '../sim/levels';
import { ARENAS, matchWinner } from '../sim/modes/battle';
import { chaseSpeed } from '../sim/modes/endless';
import { giveAwards } from './awards';
import { formatTime } from './time';

/** Ekrandaki yazılar. Oyunun durumundan türetilir; çizim bilmez, testlerde denetlenir. */

export interface Heading {
  /** Büyük yazının üstündeki küçük satır. */
  kicker: string;
  title: string;
}

/** Yeni bölüm, etap ya da tur açılırken görünen başlık. */
export function headingOf(game: GameState): Heading {
  const number = game.levelIndex + 1;
  const { name } = currentLevel(game);
  if (game.run) {
    const speed = (chaseSpeed(game.levelIndex) / chaseSpeed(0)).toFixed(1).replace('.', ',');
    return { kicker: 'Sonsuz Mod', title: number === 1 ? 'Kaçın!' : `Etap ${number} · Hız ×${speed}` };
  }
  if (game.match) return { kicker: `${number}. tur`, title: name };
  return { kicker: `${number}. bölüm`, title: name };
}

/** Bilgi şeridinin sol iki satırı. */
export function statusLines(game: GameState): [string, string] {
  const { world, levelIndex, run, match } = game;
  if (run) return [`Sonsuz Mod · Etap ${levelIndex + 1}`, `${run.distance} m`];
  if (match) {
    const left = Math.max(0, Math.ceil((ROUND_LIMIT_TICKS - world.time) / TICK_RATE));
    const survival = currentLevel(game).versus === 'zemin';
    return [
      currentLevel(game).name,
      `${levelIndex + 1}. tur · ${survival ? 'Son kalan kazanır' : `${left} sn`}`,
    ];
  }
  return [
    `${levelIndex + 1}/${LEVELS.length}  ${currentLevel(game).name}`,
    `${world.attempt}. deneme · ${formatTime(world.time)}`,
  ];
}

/** Mini oyunda oyuncunun puanı: `4/8`, `6/10 sn` ya da ayakta olup olmadığı. */
export function scoreText(game: GameState, player: number): string {
  const { world } = game;
  const score = world.versus?.scores[player] ?? 0;
  switch (currentLevel(game).versus) {
    case 'kapmaca':
      return `${Math.floor(score / TICK_RATE)}/${KEY_HOLD_GOAL / TICK_RATE} sn`;
    case 'damla':
      return `${score}/${DROP_GOAL} damla`;
    case 'zemin':
      return world.players[player]?.out ? 'Düştü' : 'Ayakta';
    default:
      return '';
  }
}

export interface ResultColumn {
  /** İsmin altındaki satır ve iyi mi kötü mü olduğu. */
  line: string;
  good: boolean;
  /** Savaş Modu'nda kazanılan tur sayısı; diğerlerinde `null`. */
  wins: number | null;
  award: string;
  detail: string;
  /** Kazananlar dans eder, kaybedenler şaşırır. */
  happy: boolean;
}

export interface Results {
  title: string;
  subtitle: string;
  footer: string;
  columns: ResultColumn[];
}

const LOSER_LINES = ['Rövanş istiyor.', 'Hakeme itiraz etti.', 'Tuşlar bozuktu diyor.', 'Isınıyordu.'];

/** Sonuç paneli; gösterilecek sonuç yoksa (oyun sürüyor, etap arası) `null`. */
export function resultsOf(
  game: GameState,
  names: readonly string[],
  record: string | undefined,
): Results | null {
  const { world, run, match, levelIndex } = game;
  if (world.status !== 'complete' || (run && !run.over)) return null;

  if (match) {
    const champion = matchWinner(match);
    const roundWinner = world.versus?.winner ?? -1;
    const name = (i: number): string => names[i] ?? `${i + 1}. oyuncu`;
    return {
      title:
        champion !== -1
          ? `Şampiyon: ${name(champion)}!`
          : roundWinner !== -1
            ? `Turu ${name(roundWinner)} aldı!`
            : 'Berabere!',
      subtitle:
        champion !== -1
          ? 'Bostanın yeni kralı belli oldu.'
          : roundWinner !== -1
            ? '3 tur kazanan maçı alır.'
            : 'Bu tur kimseye yazılmadı.',
      footer: champion !== -1 ? 'Zıpla: rövanş' : 'Zıpla: sıradaki tur',
      columns: world.players.map((_, i) => {
        const won = i === (champion !== -1 ? champion : roundWinner);
        return {
          line: scoreText(game, i),
          good: won,
          wins: match.wins[i] ?? 0,
          award: won ? 'Kazandı' : '',
          detail: won ? 'Sebzelerin gururu.' : LOSER_LINES[(i + levelIndex) % LOSER_LINES.length]!,
          happy: won,
        };
      }),
    };
  }

  const awards = giveAwards(world.players.map((p) => p.stats));
  const last = !run && levelIndex === LEVELS.length - 1;
  return {
    title: run ? 'Rende yetişti!' : last ? 'Bütün bostan kurtuldu!' : 'Bölüm tamam!',
    subtitle: record ?? (run ? `Mesafe: ${run.distance} m` : `Süre: ${formatTime(world.time)}`),
    footer: run ? 'Zıpla: yeniden kaç' : 'Zıpla: sıradaki bölüm',
    columns: world.players.map(({ stats: { deaths } }, i) => ({
      line: deaths === 0 ? 'Hiç ölmedi' : `${deaths} kez öldü`,
      good: deaths === 0,
      wins: null,
      award: awards[i]!.title,
      detail: awards[i]!.detail,
      happy: true,
    })),
  };
}

/** Menülerde modların adı ve açıklaması. */
export const MODE_TEXTS: Readonly<Record<Mode, { name: string; lead: string }>> = {
  story: { name: 'Bölümler', lead: '12 bölüm, her birinde bir sürpriz.' },
  endless: {
    name: 'Sonsuz Mod',
    lead: 'Dev Rende peşinizde ve gittikçe hızlanıyor. Takım hâlinde ne kadar kaçabilirsiniz?',
  },
  battle: {
    name: 'Savaş Modu',
    lead: `Dostluk buraya kadar: ${ARENAS.map((arena) => arena.name).join(', ')}. 3 tur kazanan maçı alır.`,
  },
};
