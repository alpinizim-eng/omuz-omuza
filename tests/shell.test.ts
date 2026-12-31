import { describe, expect, it, vi } from 'vitest';
import { FixedStepper } from '../src/engine/loop';
import { readGamepad } from '../src/input/gamepad';
import { Keyboard } from '../src/input/keyboard';
import { fitViewport } from '../src/render/viewport';

describe('FixedStepper', () => {
  /** Bir saniyeyi verilen kare hızıyla oynatıp adımları sayar. */
  function stepsInOneSecond(fps: number): number {
    const stepper = new FixedStepper(1000 / 60);
    const step = vi.fn();
    for (let i = 0; i < fps; i++) stepper.advance(1000 / fps, step);
    return step.mock.calls.length;
  }

  it.each([30, 60, 75, 144, 240])('%i fps ekranda saniyede 60 adım atar', (fps) => {
    expect(stepsInOneSecond(fps)).toBe(60);
  });

  it('uzun duraklamadan sonra en fazla 5 adım yetiştirir', () => {
    const step = vi.fn();
    new FixedStepper(10).advance(60_000, step);
    expect(step).toHaveBeenCalledTimes(5);
  });

  it('sonraki adıma kalan oranı döndürür', () => {
    expect(new FixedStepper(10).advance(14, () => {})).toBeCloseTo(0.4);
  });
});

describe('Keyboard', () => {
  function setup(onPress?: (code: string) => void) {
    const target = new EventTarget();
    const send = (type: string, props: object = {}): Event => {
      const event = Object.assign(new Event(type, { cancelable: true }), props);
      target.dispatchEvent(event);
      return event;
    };
    return { keyboard: new Keyboard(target, onPress), send };
  }

  it.each([
    [0, 'KeyA', 'KeyD', 'KeyW'],
    [1, 'ArrowLeft', 'ArrowRight', 'ArrowUp'],
    [2, 'KeyJ', 'KeyL', 'KeyI'],
  ])('oyuncu %i yalnızca kendi tuşlarıyla yönetilir', (player, left, right, jump) => {
    const { keyboard, send } = setup();
    for (const [code, action] of [[left, 'left'], [right, 'right'], [jump, 'jump']] as const) {
      send('keydown', { code });
      keyboard.sample().forEach((input, i) => {
        for (const key of ['left', 'right', 'jump'] as const) {
          expect(input[key]).toBe(i === player && key === action);
        }
      });
      send('keyup', { code });
      expect(keyboard.sample()[player]![action]).toBe(false);
    }
  });

  it('iki tick arasında basılıp bırakılan tuşu kaçırmaz', () => {
    const { keyboard, send } = setup();
    send('keydown', { code: 'KeyW' });
    send('keyup', { code: 'KeyW' });
    expect(keyboard.sample()[0]!.jump).toBe(true);
    expect(keyboard.sample()[0]!.jump).toBe(false);
  });

  it('pencere odağı kaybolunca tuşları bırakır', () => {
    const { keyboard, send } = setup();
    send('keydown', { code: 'KeyD' });
    send('blur');
    expect(keyboard.sample()[0]!.right).toBe(false);
  });

  it('okların sayfayı kaydırmasını önler, tarayıcı kısayollarına karışmaz', () => {
    const onPress = vi.fn();
    const { send } = setup(onPress);
    expect(send('keydown', { code: 'ArrowUp' }).defaultPrevented).toBe(true);
    expect(send('keydown', { code: 'KeyR', ctrlKey: true }).defaultPrevented).toBe(false);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('readGamepad', () => {
  const pad = (axis: number, pressed: number[] = [], connected = true) => ({
    connected,
    axes: [axis, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })),
  });

  it('bağlı gamepad yoksa null döndürür', () => {
    expect(readGamepad([])).toBeNull();
    expect(readGamepad([null, pad(1, [], false)])).toBeNull();
  });

  it('çubuğu, yön tuşlarını ve zıplamayı okur', () => {
    const idle = { left: false, right: false, jump: false };
    expect(readGamepad([null, pad(0.1)])).toEqual(idle);
    expect(readGamepad([pad(-0.9)])).toEqual({ ...idle, left: true });
    expect(readGamepad([pad(0.9, [0])])).toEqual({ left: false, right: true, jump: true });
    expect(readGamepad([pad(0, [14])])).toEqual({ ...idle, left: true });
    expect(readGamepad([pad(0, [15])])).toEqual({ ...idle, right: true });
  });
});

describe('fitViewport', () => {
  it('geniş ekranda yanlara, dar ekranda üst-alta boşluk bırakır', () => {
    expect(fitViewport(2000, 720, 1, 1280, 720)).toMatchObject({
      scale: 1,
      offsetX: 360,
      offsetY: 0,
    });
    expect(fitViewport(640, 1000, 1, 1280, 720)).toMatchObject({
      scale: 0.5,
      offsetX: 0,
      offsetY: 320,
    });
  });

  it('yüksek yoğunluklu ekranda gerçek piksel kullanır', () => {
    expect(fitViewport(1280, 720, 2, 1280, 720)).toMatchObject({ pixelWidth: 2560, scale: 2 });
  });
});
