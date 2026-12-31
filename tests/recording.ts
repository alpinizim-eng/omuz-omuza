import type { PlayerInput } from '../src/sim/world';

/**
 * Kayıt biçimi: `"süre:tuşlar"` parçaları boşlukla ayrılır. Tuşlar her oyuncu için bir rakamdır:
 * 1 sol, 2 sağ, 4 zıpla (toplanır). Örneğin `"30:20 5:60"`, ilk oyuncunun 30 tick sağa gidip
 * 5 tick zıplayarak sürdürmesidir.
 */
export type Recording = string;

export function encodeRecording(ticks: readonly (readonly number[])[]): Recording {
  const runs: { keys: string; length: number }[] = [];
  for (const tick of ticks) {
    const keys = tick.join('');
    const last = runs.at(-1);
    if (last?.keys === keys) last.length++;
    else runs.push({ keys, length: 1 });
  }
  return runs.map(({ keys, length }) => `${length}:${keys}`).join(' ');
}

/** Tick başına, oyuncu sırasıyla girdiler. */
export function decodeRecording(recording: Recording): PlayerInput[][] {
  return recording.split(' ').flatMap((run) => {
    const [length, keys] = run.split(':');
    const inputs = [...keys!].map((digit) => {
      const bits = Number(digit);
      return { left: (bits & 1) !== 0, right: (bits & 2) !== 0, jump: (bits & 4) !== 0 };
    });
    return Array.from({ length: Number(length) }, () => inputs);
  });
}
