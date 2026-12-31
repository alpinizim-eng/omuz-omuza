import type { GameEvent } from '../render/events';
import { LOOP_SECONDS, MUSIC } from './music';
import { describeSound, type SoundName } from './sounds';
import { playNoise, playTone } from './synth';

/** Müzik bu kadar önceden sıraya konur; sekme kısa süre takılsa da kesilmez. */
const LOOKAHEAD = 0.4;
const SCHEDULE_EVERY_MS = 100;
/** Aynı ses bu süreden sık çalmaz (online'da düzeltmeler olayı yineleyebilir). */
const REPEAT_GAP = 0.07;

/**
 * Oyunun bütün sesi. Tarayıcılar sesi ancak bir tuşa ya da düğmeye basılınca açar; o ana dek
 * sessizce bekler.
 */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private music: GainNode | null = null;
  private sfx: GainNode | null = null;
  private volumes = { music: 0.5, sfx: 0.8 };
  private readonly lastPlayed = new Map<string, number>();
  private nextNote = 0;
  private loopStart = 0;

  constructor() {
    const unlock = (): void => this.start();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.ctx?.suspend();
      else void this.ctx?.resume();
    });
  }

  /** 0-1 arası ses düzeyleri. */
  setVolumes(music: number, sfx: number): void {
    this.volumes = { music, sfx };
    if (!this.ctx) return;
    // Kulak sesi logaritmik duyar; kare almak kaydırıcıyı doğal hissettirir.
    this.music?.gain.setTargetAtTime(music ** 2, this.ctx.currentTime, 0.05);
    this.sfx?.gain.setTargetAtTime(sfx ** 2, this.ctx.currentTime, 0.02);
  }

  play(name: SoundName, variant = 0, power = 1): void {
    const { ctx, sfx } = this;
    if (!ctx || !sfx || ctx.state !== 'running' || this.volumes.sfx === 0) return;
    const now = ctx.currentTime;
    const id = `${name}/${variant}`;
    if (now - (this.lastPlayed.get(id) ?? -1) < REPEAT_GAP) return;
    this.lastPlayed.set(id, now);
    const sound = describeSound(name, variant, power);
    for (const tone of sound.tones ?? []) playTone(ctx, sfx, now, tone);
    for (const noise of sound.noises ?? []) playNoise(ctx, sfx, now, noise);
  }

  react(event: GameEvent): void {
    switch (event.type) {
      case 'land':
        this.play('land', event.player, event.power);
        break;
      case 'button':
        this.play(event.pressed ? 'press' : 'release');
        break;
      case 'gate':
        this.play(event.opening ? 'gateOpen' : 'gateClose');
        break;
      case 'key':
        this.play(event.first ? 'key' : 'pass');
        break;
      case 'count':
        this.play(event.go ? 'go' : 'count');
        break;
      case 'pickup':
      case 'crumble':
      case 'grind':
      case 'stage':
      case 'defeat':
      case 'exit':
      case 'slide':
      case 'thud':
      case 'surprise':
      case 'complete':
        this.play(event.type);
        break;
      default:
        this.play(event.type, event.player);
    }
  }

  private start(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    // Üst üste binen sesler patlamasın.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.connect(ctx.destination);
    this.music = ctx.createGain();
    this.sfx = ctx.createGain();
    this.music.gain.value = 0;
    this.sfx.gain.value = 0;
    this.music.connect(limiter);
    this.sfx.connect(limiter);
    this.setVolumes(this.volumes.music, this.volumes.sfx);
    void ctx.resume();

    this.loopStart = ctx.currentTime + 0.2;
    setInterval(() => this.scheduleMusic(), SCHEDULE_EVERY_MS);
  }

  private scheduleMusic(): void {
    const { ctx, music } = this;
    if (!ctx || !music || ctx.state !== 'running') return;
    for (;;) {
      const note = MUSIC[this.nextNote]!;
      const when = this.loopStart + note.time;
      if (when > ctx.currentTime + LOOKAHEAD) return;
      // Uzun bir duraklamada kaçan notalar üst üste çalınmaz, atlanır.
      if (when > ctx.currentTime - 0.05) {
        const at = Math.max(when, ctx.currentTime);
        if (note.tone) playTone(ctx, music, at, note.tone);
        if (note.noise) playNoise(ctx, music, at, note.noise);
      }
      this.nextNote++;
      if (this.nextNote === MUSIC.length) {
        this.nextNote = 0;
        this.loopStart += LOOP_SECONDS;
      }
    }
  }
}
