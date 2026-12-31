/** Oyun alanını en-boy oranını bozmadan ekrana ortalayan dönüşüm (cihaz pikseli). */
export interface Viewport {
  pixelWidth: number;
  pixelHeight: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

export function fitViewport(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  worldWidth: number,
  worldHeight: number,
): Viewport {
  const pixelWidth = Math.max(1, Math.round(cssWidth * dpr));
  const pixelHeight = Math.max(1, Math.round(cssHeight * dpr));
  const scale = Math.min(pixelWidth / worldWidth, pixelHeight / worldHeight);
  return {
    pixelWidth,
    pixelHeight,
    scale,
    offsetX: (pixelWidth - worldWidth * scale) / 2,
    offsetY: (pixelHeight - worldHeight * scale) / 2,
  };
}
