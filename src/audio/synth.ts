/** Tek bir nota ya da ses parçası. Süreler saniye, frekanslar Hz'dir. */
export interface Tone {
  type: OscillatorType;
  from: number;
  /** Verilirse ses bu frekansa kayar. */
  to?: number;
  at?: number;
  duration: number;
  gain: number;
  /** Verilirse yüksek frekanslar kısılır. */
  lowpass?: number;
}

export interface Noise {
  filter: BiquadFilterType;
  from: number;
  to?: number;
  at?: number;
  duration: number;
  gain: number;
  q?: number;
}

const ATTACK = 0.006;

/** Tık sesi çıkmadan açılıp yumuşakça sönen ses zarfı. */
function envelope(ctx: BaseAudioContext, start: number, duration: number, peak: number): GainNode {
  const node = ctx.createGain();
  node.gain.setValueAtTime(0.0001, start);
  node.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), start + ATTACK);
  node.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  return node;
}

export function playTone(ctx: BaseAudioContext, out: AudioNode, when: number, tone: Tone): void {
  const start = when + (tone.at ?? 0);
  const osc = ctx.createOscillator();
  osc.type = tone.type;
  osc.frequency.setValueAtTime(tone.from, start);
  if (tone.to) osc.frequency.exponentialRampToValueAtTime(tone.to, start + tone.duration);
  const gain = envelope(ctx, start, tone.duration, tone.gain);
  if (tone.lowpass) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = tone.lowpass;
    osc.connect(filter).connect(gain).connect(out);
  } else {
    osc.connect(gain).connect(out);
  }
  osc.start(start);
  osc.stop(start + tone.duration + 0.02);
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

export function playNoise(ctx: BaseAudioContext, out: AudioNode, when: number, noise: Noise): void {
  const start = when + (noise.at ?? 0);
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = noise.filter;
  filter.Q.value = noise.q ?? 0.8;
  filter.frequency.setValueAtTime(noise.from, start);
  if (noise.to) filter.frequency.exponentialRampToValueAtTime(noise.to, start + noise.duration);
  source
    .connect(filter)
    .connect(envelope(ctx, start, noise.duration, noise.gain))
    .connect(out);
  source.start(start, Math.random() * 0.5);
  source.stop(start + noise.duration + 0.02);
}
