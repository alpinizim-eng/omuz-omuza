import { describe, expect, it } from 'vitest';
import { ACTIONS, Performer, cycleOf, type Rig, type Who } from '../src/karakterler/rig';

const WHO: readonly Who[] = [0, 1, 2, 3];
const DT = 1 / 60;

/** Bir hareketi baştan oynatıp her karedeki duruşu verir. */
function film(who: Who, action: (typeof ACTIONS)[number], seconds: number): Rig[] {
  const performer = new Performer(who, action);
  return Array.from({ length: Math.ceil(seconds / DT) }, () => performer.update(DT));
}

/** İç içe bütün sayılar. */
function numbers(value: unknown): number[] {
  if (typeof value === 'number') return [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(numbers) : [];
}

const biggest = (rigs: readonly Rig[], of: (rig: Rig) => number): number => Math.max(...rigs.map(of));

describe('karakter oyunculuğu', () => {
  it('her karakterin her hareketinde bütün değerler geçerlidir ve gövde sahnede kalır', () => {
    for (const who of WHO) {
      for (const action of ACTIONS) {
        const rigs = film(who, action, cycleOf(action) * 2 + 1);
        for (const rig of rigs) {
          expect(numbers(rig).every(Number.isFinite)).toBe(true);
          expect(rig.lift).toBeGreaterThanOrEqual(-0.01);
          expect(Math.min(rig.sx, rig.sy)).toBeGreaterThan(0.1);
          for (const lid of rig.lids) expect(lid).toBeLessThanOrEqual(1.001);
        }
      }
    }
  });

  it('duruş kişiliği verir: patlıcanın kapakları en ağır, mısırın ağzı en açık, domatesin yüzü asık', () => {
    const calm = WHO.map((who) => film(who, 'nefes', 1).at(-1)!);
    const [tomato, carrot, eggplant, corn] = calm as [Rig, Rig, Rig, Rig];
    for (const other of [tomato, carrot, corn]) expect(eggplant.lids[0]).toBeGreaterThan(other.lids[0]);
    for (const other of [tomato, carrot, eggplant]) expect(corn.mouth.open).toBeGreaterThan(other.mouth.open);
    expect(tomato.mouth.curve).toBeLessThan(0);
    expect(carrot.mouth.skew).toBeGreaterThan(0.5);
  });

  it('nefes alırken gövde inip kalkar, göz kırparken kapaklar tam kapanıp açılır', () => {
    for (const who of WHO) {
      const breath = film(who, 'nefes', cycleOf('nefes'));
      expect(biggest(breath, (r) => r.sy) - Math.min(...breath.map((r) => r.sy))).toBeGreaterThan(0.01);
      const blink = film(who, 'kirpma', cycleOf('kirpma'));
      expect(biggest(blink, (r) => r.lids[0])).toBeGreaterThan(0.95);
      expect(Math.min(...blink.map((r) => r.lids[0]))).toBeLessThan(0.8);
    }
  });

  it('yürürken iki ayak sırayla kalkar, zıplarken gövde yerden kesilir', () => {
    for (const who of WHO) {
      const walk = film(who, 'yurume', 3);
      expect(biggest(walk, (r) => r.feet[0].y)).toBeGreaterThan(1);
      expect(walk.every((r) => Math.min(r.feet[0].y, r.feet[1].y) < 0.5)).toBe(true);
      expect(biggest(film(who, 'ziplama', cycleOf('ziplama')), (r) => r.lift)).toBeGreaterThan(20);
    }
  });

  it('yaprak, sap ve püskül gövdeyi gecikmeyle izler ve gövde durunca sallanmayı sürdürür', () => {
    for (const who of WHO) {
      const performer = new Performer(who, 'nefes');
      for (let i = 0; i < 30; i++) performer.update(DT);
      performer.restart('itme');
      let body = 0;
      let leaf = 0;
      let after = 0;
      for (let i = 0; i < 60; i++) {
        const rig = performer.update(DT);
        // Gövde yeni duruşa ilk karede geçer; yaprağın en uç noktası daha sonra gelir.
        if (Math.abs(rig.sway[1]) > leaf) {
          leaf = Math.abs(rig.sway[1]);
          body = i;
        }
        if (i > body + 5) after = Math.max(after, Math.abs(rig.sway[2]));
      }
      expect(leaf).toBeGreaterThan(0.02);
      expect(body).toBeGreaterThan(0);
      expect(after).toBeGreaterThan(0.005);
    }
  });

  it('her karakterin ölümü kendine özgüdür', () => {
    const [tomato, carrot, eggplant, corn] = WHO.map((who) => film(who, 'olme', cycleOf('olme')));
    expect(biggest(tomato!, (r) => r.flat)).toBe(1);
    expect(Math.min(...carrot!.map((r) => r.tilt))).toBeLessThan(-1.2);
    expect(biggest(eggplant!, (r) => r.tilt)).toBeGreaterThan(1.2);
    expect(eggplant!.some((r) => r.mark === 'zzz')).toBe(true);
    expect(biggest(corn!, (r) => r.bare)).toBe(1);
  });
});
