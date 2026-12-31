import type { Noise, Tone } from './synth';

/** "Bostan Yürüyüşü": 8 ölçülük, zıp zıp bir döngü. Bu oyun için yazıldı. */
export const BEATS_PER_MINUTE = 108;
export const LOOP_BEATS = 32;
export const LOOP_SECONDS = (LOOP_BEATS * 60) / BEATS_PER_MINUTE;

const SEMITONES: Readonly<Record<string, number>> = {
  C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
};

/** `C4`, `F#3` gibi nota adını frekansa çevirir. */
export function frequency(note: string): number {
  const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(note)!;
  const midi = 12 * (Number(octave) + 1) + SEMITONES[letter!]! + (sharp ? 1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Her satır bir ölçü, her sütun yarım vuruş; `.` susma. */
const LEAD = [
  'E5 .  G5 .  A5 G5 E5 . ',
  'D5 .  B4 D5 .  G4 .  . ',
  'C5 .  E5 .  A5 .  G5 E5',
  'F5 E5 C5 .  A4 .  .  . ',
  'E5 .  G5 .  C6 B5 A5 G5',
  'F5 .  A5 .  D5 .  F5 . ',
  'G5 F5 D5 B4 D5 .  G5 . ',
  'C5 .  G4 C5 .  .  .  . ',
];
const BASS = [
  'C3 .  G2 .  C3 .  E3 . ',
  'G2 .  D3 .  G2 .  B2 . ',
  'A2 .  E3 .  A2 .  C3 . ',
  'F2 .  C3 .  F2 .  A2 . ',
  'C3 .  G2 .  C3 .  E3 . ',
  'D3 .  A2 .  D3 .  F3 . ',
  'G2 .  D3 .  G2 .  B2 . ',
  'C3 .  G2 .  C3 .  .  . ',
];
const CHORDS = ['E4 G4', 'D4 G4', 'C4 E4', 'C4 F4', 'E4 G4', 'D4 F4', 'D4 F4', 'E4 G4'];

export interface MusicNote {
  /** Döngü başından saniye. */
  time: number;
  tone?: Tone;
  noise?: Noise;
}

/** İkinci yarım vuruşlar biraz geç gelir; yürüyüşe salınım verir. */
const SWING = 0.12;

function compose(): MusicNote[] {
  const beat = 60 / BEATS_PER_MINUTE;
  const at = (bar: number, half: number): number =>
    (bar * 4 + half / 2 + (half % 2 === 1 ? SWING / 2 : 0)) * beat;
  const notes: MusicNote[] = [];
  const add = (time: number, tone: Tone): void => void notes.push({ time, tone });

  for (let bar = 0; bar < LOOP_BEATS / 4; bar++) {
    LEAD[bar]!.trim().split(/\s+/).forEach((note, half) => {
      if (note === '.') return;
      const from = frequency(note);
      // Marimba: yumuşak temel ses ve çabuk sönen tiz vuruş.
      add(at(bar, half), { type: 'sine', from, duration: 0.42, gain: 0.3 });
      add(at(bar, half), { type: 'sine', from: from * 4, duration: 0.07, gain: 0.07 });
    });
    BASS[bar]!.trim().split(/\s+/).forEach((note, half) => {
      if (note === '.') return;
      add(at(bar, half), { type: 'triangle', from: frequency(note), duration: 0.3, gain: 0.34 });
    });
    for (const half of [2, 6]) {
      for (const note of CHORDS[bar]!.split(' ')) {
        add(at(bar, half), {
          type: 'square',
          from: frequency(note),
          duration: 0.1,
          gain: 0.05,
          lowpass: 1600,
        });
      }
    }
    for (let half = 0; half < 8; half++) {
      const accent = half % 4 === 2;
      notes.push({
        time: at(bar, half),
        noise: {
          filter: 'highpass',
          from: 6500,
          duration: accent ? 0.07 : 0.03,
          gain: accent ? 0.07 : 0.03,
        },
      });
    }
  }
  return notes.sort((a, b) => a.time - b.time);
}

export const MUSIC: readonly MusicNote[] = compose();
