/** Eksenlere paralel kutu; (x, y) sol üst köşedir, y aşağı doğru artar. */
export interface Aabb {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Kayan nokta hatasının temas eden kutuları iç içe saymasını önleyen pay. */
export const EPS = 1e-6;

export function overlapsX(a: Aabb, b: Aabb): boolean {
  return a.x + a.w > b.x + EPS && b.x + b.w > a.x + EPS;
}

export function overlapsY(a: Aabb, b: Aabb): boolean {
  return a.y + a.h > b.y + EPS && b.y + b.h > a.y + EPS;
}

export function overlaps(a: Aabb, b: Aabb): boolean {
  return overlapsX(a, b) && overlapsY(a, b);
}

export interface SweepResult {
  /** Gerçekten gidilebilen işaretli mesafe. */
  moved: number;
  /** Çarpılan engelin dizideki sırası; çarpma yoksa -1. */
  hit: number;
}

/**
 * Kutunun tek eksende ne kadar ilerleyebileceğini bulur. Yolun tamamına baktığı için
 * hız ne olursa olsun engelin içinden geçilmez. Eşit uzaklıkta dizide önce gelen kazanır.
 */
export function sweep(
  box: Aabb,
  axis: 'x' | 'y',
  delta: number,
  obstacles: readonly Aabb[],
): SweepResult {
  if (delta === 0) return { moved: 0, hit: -1 };

  const size = axis === 'x' ? 'w' : 'h';
  const inPath = axis === 'x' ? overlapsY : overlapsX;
  let distance = Math.abs(delta);
  let hit = -1;

  obstacles.forEach((o, i) => {
    if (!inPath(box, o)) return;
    const gap = delta > 0 ? o[axis] - (box[axis] + box[size]) : box[axis] - (o[axis] + o[size]);
    if (gap < -EPS) return; // Arkamızda.
    if (hit === -1 ? gap <= distance + EPS : gap < distance - EPS) {
      distance = Math.max(gap, 0);
      hit = i;
    }
  });

  return { moved: delta > 0 ? distance : -distance, hit };
}

/** Değeri hedefe en fazla `maxStep` kadar yaklaştırır. */
export function approach(value: number, target: number, maxStep: number): number {
  return value < target ? Math.min(value + maxStep, target) : Math.max(value - maxStep, target);
}
