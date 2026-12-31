import { describe, expect, it } from 'vitest';
import { approach, overlaps, sweep } from '../src/sim/physics';

const box = { x: 0, y: 0, w: 10, h: 10 };

describe('overlaps', () => {
  it('yalnızca iç içe geçen kutuları sayar, değenleri saymaz', () => {
    expect(overlaps(box, { x: 5, y: 5, w: 10, h: 10 })).toBe(true);
    expect(overlaps(box, { x: 10, y: 0, w: 10, h: 10 })).toBe(false);
    expect(overlaps(box, { x: 0, y: 10, w: 10, h: 10 })).toBe(false);
  });
});

describe('sweep', () => {
  const wall = { x: 50, y: -100, w: 1, h: 200 };

  it('engel yoksa tüm mesafeyi gider', () => {
    expect(sweep(box, 'x', 30, [wall])).toEqual({ moved: 30, hit: -1 });
  });

  it('çok hızlı harekette bile ince duvarın içinden geçmez', () => {
    expect(sweep(box, 'x', 5000, [wall])).toEqual({ moved: 40, hit: 0 });
  });

  it('negatif yönde ve dikey eksende de çalışır', () => {
    expect(sweep(box, 'x', -50, [{ x: -30, y: 0, w: 10, h: 10 }])).toEqual({ moved: -20, hit: 0 });
    expect(sweep(box, 'y', 50, [{ x: 0, y: 25, w: 10, h: 10 }])).toEqual({ moved: 15, hit: 0 });
  });

  it('en yakın engeli seçer', () => {
    const near = { x: 20, y: 0, w: 5, h: 10 };
    expect(sweep(box, 'x', 100, [wall, near])).toEqual({ moved: 10, hit: 1 });
  });

  it('üzerinde durulan zemin yatay hareketi engellemez', () => {
    const floor = { x: -100, y: 10, w: 500, h: 10 };
    expect(sweep(box, 'x', 30, [floor])).toEqual({ moved: 30, hit: -1 });
  });
});

describe('approach', () => {
  it('hedefi aşmaz', () => {
    expect(approach(0, 10, 4)).toBe(4);
    expect(approach(8, 10, 4)).toBe(10);
    expect(approach(-8, -10, 4)).toBe(-10);
  });
});
