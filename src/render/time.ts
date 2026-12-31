import { TICK_RATE } from '../sim/constants';

/** Tick sayısını okunur süreye çevirir: `14,3 sn` ya da `1:04,2`. */
export function formatTime(ticks: number): string {
  const tenths = Math.floor((ticks * 10) / TICK_RATE);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  const rest = `${seconds},${tenths % 10}`;
  return minutes > 0 ? `${minutes}:${rest.padStart(4, '0')}` : `${rest} sn`;
}
