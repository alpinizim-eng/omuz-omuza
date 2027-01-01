import type { Noise, Tone } from './synth';

export interface Sound {
  tones?: readonly Tone[];
  noises?: readonly Noise[];
}

/** Her sebzenin sesi kendi tonundadır: domates tok, havuç ince, patlıcan kalın, mısır cıvıl. */
const VOICES = [1, 1.26, 0.75, 1.5];

export type SoundName =
  | 'jump'
  | 'land'
  | 'step'
  | 'strain'
  | 'death'
  | 'enter'
  | 'leave'
  | 'press'
  | 'release'
  | 'gateOpen'
  | 'gateClose'
  | 'key'
  | 'pass'
  | 'exit'
  | 'slide'
  | 'thud'
  | 'surprise'
  | 'complete'
  | 'pickup'
  | 'crumble'
  | 'grind'
  | 'count'
  | 'go'
  | 'stage'
  | 'defeat'
  | 'emote'
  | 'click';

/** Ölen sebzenin kendine has sesi, ıslık gibi düşüşün üstüne eklenir. */
const DEATHS: readonly Sound[] = [
  // Domates: şlap.
  {
    noises: [{ filter: 'lowpass', from: 2400, to: 200, at: 0.12, duration: 0.28, gain: 0.5 }],
    tones: [{ type: 'sine', from: 190, to: 60, at: 0.12, duration: 0.22, gain: 0.4 }],
  },
  // Havuç: tiyatro gibi bir "aaah", ardından yere güm.
  {
    tones: [
      { type: 'triangle', from: 880, to: 420, at: 0.06, duration: 0.3, gain: 0.34 },
      { type: 'sine', from: 150, to: 55, at: 0.36, duration: 0.18, gain: 0.5 },
    ],
    noises: [{ filter: 'lowpass', from: 700, to: 180, at: 0.36, duration: 0.12, gain: 0.4 }],
  },
  // Patlıcan: esneme ve horultu.
  {
    tones: [
      { type: 'sine', from: 260, to: 470, at: 0.04, duration: 0.2, gain: 0.3 },
      { type: 'sine', from: 470, to: 170, at: 0.22, duration: 0.3, gain: 0.3 },
    ],
    noises: [{ filter: 'bandpass', from: 170, to: 320, at: 0.55, duration: 0.3, gain: 0.5, q: 3 }],
  },
  // Mısır: pat pat patır.
  {
    noises: [0.08, 0.15, 0.19, 0.26, 0.3, 0.33, 0.42, 0.5].map((at, i) => ({
      filter: 'bandpass',
      from: 900 + (i % 3) * 500,
      at,
      duration: 0.045,
      gain: 0.6,
      q: 0.9,
    })),
  },
];

const EMOTES: readonly Sound[] = [
  // Gülme: ha-ha-ha.
  {
    tones: [0, 0.11, 0.22].map((at, i) => ({
      type: 'triangle',
      from: 520 - i * 40,
      to: 390 - i * 40,
      at,
      duration: 0.09,
      gain: 0.3,
    })),
  },
  // Kalp: iki sıcak nota.
  {
    tones: [
      { type: 'sine', from: 523, duration: 0.16, gain: 0.3 },
      { type: 'sine', from: 784, at: 0.1, duration: 0.26, gain: 0.3 },
    ],
  },
  // Şaşkınlık: yukarı kayan "ooo".
  { tones: [{ type: 'sine', from: 330, to: 880, duration: 0.24, gain: 0.32 }] },
  // Kızgınlık: homurtu.
  { tones: [{ type: 'sawtooth', from: 150, to: 105, duration: 0.26, gain: 0.22, lowpass: 900 }] },
];

function chord(notes: readonly number[], gap: number, duration: number, gain: number): Tone[] {
  return notes.map((from, i) => ({ type: 'triangle', from, at: i * gap, duration, gain }));
}

/**
 * Bütün efektler. `variant` ses adına göre oyuncu ya da tepki sırasıdır, `power` 0-1 arası şiddettir.
 */
export function describeSound(name: SoundName, variant = 0, power = 1): Sound {
  const voice = VOICES[variant % VOICES.length]!;
  switch (name) {
    case 'jump':
      return {
        tones: [{ type: 'triangle', from: 250 * voice, to: 540 * voice, duration: 0.13, gain: 0.28 }],
      };
    case 'land':
      return {
        tones: [{ type: 'sine', from: 150 * voice, to: 62, duration: 0.1, gain: 0.14 + 0.3 * power }],
        noises: [{ filter: 'lowpass', from: 700, duration: 0.06, gain: 0.05 + 0.14 * power }],
      };
    case 'step':
      return { noises: [{ filter: 'bandpass', from: 1300 * voice, duration: 0.035, gain: 0.2, q: 1 }] };
    case 'strain':
      return {
        tones: [
          { type: 'sawtooth', from: 140 * voice, to: 175 * voice, duration: 0.22, gain: 0.1, lowpass: 700 },
        ],
      };
    case 'death': {
      const own = DEATHS[variant % DEATHS.length]!;
      return {
        tones: [
          { type: 'square', from: 700 * voice, to: 130 * voice, duration: 0.34, gain: 0.1, lowpass: 1800 },
          ...(own.tones ?? []),
        ],
        noises: own.noises ?? [],
      };
    }
    case 'enter':
      return { tones: chord([523 * voice, 784 * voice], 0.06, 0.14, 0.24) };
    case 'leave':
      return { tones: chord([784 * voice, 523 * voice], 0.06, 0.14, 0.24) };
    case 'press':
      return {
        tones: [
          { type: 'square', from: 420, to: 300, duration: 0.05, gain: 0.14, lowpass: 2200 },
          { type: 'sine', from: 660, at: 0.05, duration: 0.12, gain: 0.22 },
        ],
      };
    case 'release':
      return { tones: [{ type: 'square', from: 300, to: 380, duration: 0.05, gain: 0.1, lowpass: 2000 }] };
    case 'gateOpen':
      return {
        tones: [{ type: 'sawtooth', from: 85, to: 170, duration: 0.38, gain: 0.12, lowpass: 600 }],
        noises: [{ filter: 'bandpass', from: 400, to: 900, duration: 0.38, gain: 0.12 }],
      };
    case 'gateClose':
      return {
        tones: [{ type: 'sawtooth', from: 170, to: 80, duration: 0.34, gain: 0.12, lowpass: 600 }],
        noises: [{ filter: 'lowpass', from: 500, at: 0.3, duration: 0.12, gain: 0.3 }],
      };
    case 'key':
      return { tones: chord([1047, 1319, 1568, 2093], 0.065, 0.22, 0.17) };
    case 'pass':
      return { tones: chord([1319, 1760], 0.05, 0.12, 0.14) };
    case 'exit':
      return { tones: chord([392, 523, 659, 784, 1047], 0.05, 0.5, 0.16) };
    case 'slide':
      return { noises: [{ filter: 'lowpass', from: 420, duration: 0.16, gain: 0.5 }] };
    case 'thud':
      return {
        tones: [{ type: 'sine', from: 110, to: 38, duration: 0.3, gain: 0.6 }],
        noises: [{ filter: 'lowpass', from: 400, duration: 0.16, gain: 0.35 }],
      };
    case 'surprise':
      // Yay gibi titreyen "boing".
      return {
        tones: [0, 0.07, 0.14, 0.21, 0.28].map((at, i) => ({
          type: 'triangle',
          from: i % 2 === 0 ? 300 : 460,
          to: i % 2 === 0 ? 460 : 300,
          at,
          duration: 0.09,
          gain: 0.26 - i * 0.04,
        })),
      };
    case 'complete':
      return {
        tones: [
          ...chord([523, 659, 784], 0.11, 0.18, 0.24),
          ...[1047, 784, 659].map(
            (from): Tone => ({ type: 'triangle', from, at: 0.36, duration: 0.7, gain: 0.18 }),
          ),
          { type: 'sine', from: 131, at: 0.36, duration: 0.7, gain: 0.35 },
        ],
      };
    case 'pickup':
      return { tones: [{ type: 'sine', from: 700, to: 1500, duration: 0.11, gain: 0.26 }] };
    case 'crumble':
      return { noises: [{ filter: 'bandpass', from: 900, to: 300, duration: 0.12, gain: 0.3, q: 1 }] };
    case 'grind':
      // Metalin sebzeye sürtüşü.
      return {
        noises: [{ filter: 'bandpass', from: 500, to: 1400, duration: 0.24, gain: 0.2, q: 2 }],
        tones: [{ type: 'sawtooth', from: 62, to: 78, duration: 0.24, gain: 0.14, lowpass: 420 }],
      };
    case 'count':
      return { tones: [{ type: 'triangle', from: 440, duration: 0.14, gain: 0.3 }] };
    case 'go':
      return { tones: chord([880, 1109, 1319], 0, 0.36, 0.15) };
    case 'stage':
      return { tones: chord([523, 659, 784, 1047], 0.07, 0.2, 0.2) };
    case 'defeat':
      return {
        tones: [392, 370, 349, 262].map((from, i) => ({
          type: 'triangle',
          from,
          to: from * 0.94,
          at: i * 0.2,
          duration: i === 3 ? 0.55 : 0.2,
          gain: 0.26,
        })),
      };
    case 'emote':
      return EMOTES[variant % EMOTES.length]!;
    case 'click':
      return { tones: [{ type: 'sine', from: 620, to: 780, duration: 0.05, gain: 0.16 }] };
  }
}
