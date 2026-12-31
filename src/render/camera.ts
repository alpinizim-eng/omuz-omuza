import type { Aabb } from '../sim/physics';

/** Ekranın sabit iç çözünürlüğü; kamera yakınken 1 dünya px'i = 1 ekran px'i. */
export const VIEW_W = 1280;
export const VIEW_H = 720;
const ASPECT = VIEW_W / VIEW_H;
/** Üstteki bilgi şeridinin ekran px'i olarak yüksekliği; oyuncular arkasında kalmamalı. */
export const HUD_H = 56;
const HUD_SHARE = HUD_H / VIEW_H;

/** Oyuncularla kadraj kenarı arasında bırakılmaya çalışılan boşluk. */
const MARGIN = 160;
/** Her tick'te hedefe kalan mesafenin bu kadarı alınır. */
const SMOOTHING = 0.1;

/** Dünyanın kadraja giren bölümü. En-boy oranı hep 16:9'dur. */
export type CameraView = Aabb;

interface Size {
  readonly width: number;
  readonly height: number;
}

function boundsOf(boxes: readonly Aabb[], level: Size): Aabb {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.w));
  // Boşluğa düşen, kamerayı bölümün altına çekmesin.
  const bottom = Math.min(Math.max(...boxes.map((b) => b.y + b.h)), level.height);
  return { x, y, w: right - x, h: Math.max(bottom - y, 0) };
}

/** Herkesi pay bırakarak içeren, mümkünse bölüm sınırında kalan kadraj. */
function idealView(bounds: Aabb, level: Size): CameraView {
  const w = Math.max(VIEW_W, bounds.w + 2 * MARGIN, (bounds.h + 2 * MARGIN) * ASPECT);
  const h = w / ASPECT;
  const clamp = (value: number, max: number): number => Math.max(0, Math.min(value, max));
  return {
    x:
      w >= level.width
        ? (level.width - w) / 2
        : clamp(bounds.x + bounds.w / 2 - w / 2, level.width - w),
    // Bölüm kadrajdan alçaksa zemin altta kalır, üstte gökyüzü görünür.
    y: h >= level.height ? level.height - h : clamp(bounds.y + bounds.h / 2 - h / 2, level.height - h),
    w,
    h,
  };
}

/** Kadrajı, sınırların tamamı bilgi şeridinin altında görünecek kadar büyütür ve kaydırır. */
function contain(view: CameraView, bounds: Aabb): CameraView {
  const w = Math.max(view.w, bounds.w, (bounds.h / (1 - HUD_SHARE)) * ASPECT);
  const h = w / ASPECT;
  const x = view.x - (w - view.w) / 2;
  const y = view.y - (h - view.h) / 2;
  return {
    x: Math.max(Math.min(x, bounds.x), bounds.x + bounds.w - w),
    y: Math.max(Math.min(y, bounds.y - h * HUD_SHARE), bounds.y + bounds.h - h),
    w,
    h,
  };
}

/**
 * Kamerayı bir tick ilerletir. Yumuşak hareket eder ama ne olursa olsun verilen kutuların
 * hepsi kadrajda kalır. `previous` yoksa (bölüm başı) doğrudan yerine oturur.
 */
export function stepCamera(
  previous: CameraView | null,
  boxes: readonly Aabb[],
  level: Size,
): CameraView {
  if (boxes.length === 0) return previous ?? idealView({ x: 0, y: 0, w: 0, h: 0 }, level);
  const bounds = boundsOf(boxes, level);
  const target = idealView(bounds, level);
  if (!previous) return contain(target, bounds);

  const ease = (from: number, to: number): number => from + (to - from) * SMOOTHING;
  const w = ease(previous.w, target.w);
  const h = w / ASPECT;
  const centerX = ease(previous.x + previous.w / 2, target.x + target.w / 2);
  const centerY = ease(previous.y + previous.h / 2, target.y + target.h / 2);
  return contain({ x: centerX - w / 2, y: centerY - h / 2, w, h }, bounds);
}
