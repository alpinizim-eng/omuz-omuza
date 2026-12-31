import { expect, test } from '@playwright/test';

test('karakterler sayfası: üç stil çizilir, düğmeler çalışır, siluetler birbirinden ayrılır', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('karakterler.html');
  await expect(page.locator('#buyuk canvas')).toHaveCount(12);
  await expect(page.locator('#tablolar canvas')).toHaveCount(72);

  await page.getByRole('button', { name: 'Zıplama' }).click();
  await expect(page.locator('#simdi')).toHaveText('Zıplama');
  await expect(page.getByRole('button', { name: 'Zıplama' })).toHaveAttribute('aria-pressed', 'true');

  // Sayfa boyunca inilir; görünen her canvas boyanmış olmalı. Küçük bir kopyadan ölçmek yeter.
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 500) {
    await page.evaluate((top) => scrollTo(0, top), y);
    await expect
      .poll(() =>
        page.locator('canvas').evaluateAll((all) => {
          const seen = (all as HTMLCanvasElement[]).filter((c) => {
            const box = c.getBoundingClientRect();
            return box.bottom > 20 && box.top < innerHeight - 20;
          });
          return seen.filter((c) => {
            const copy = document.createElement('canvas');
            copy.width = copy.height = 40;
            const ctx = copy.getContext('2d')!;
            ctx.drawImage(c, 0, 0, 40, 40);
            const { data } = ctx.getImageData(0, 0, 40, 40);
            return data.filter((value, i) => i % 4 === 3 && value > 40).length < 80;
          }).length;
        }),
      )
      .toBe(0);
  }

  // Aynı stildeki iki siluet üst üste konunca ortak alan, toplam alanın çok altında kalmalı.
  await page.locator('#siluet').scrollIntoViewIfNeeded();
  const overlaps = await page.locator('#siluet canvas').evaluateAll((canvases) =>
    (canvases as HTMLCanvasElement[]).flatMap((c) => {
      const w = Math.floor(c.width / 4);
      const h = Math.floor(c.height * 0.75);
      const masks = [0, 1, 2, 3].map((i) => c.getContext('2d')!.getImageData(i * w, 0, w, h).data);
      const pairs: number[] = [];
      for (let a = 0; a < 4; a++) {
        for (let b = a + 1; b < 4; b++) {
          let [both, either] = [0, 0];
          for (let i = 3; i < w * h * 4; i += 4) {
            const [p, q] = [masks[a]![i]! > 128, masks[b]![i]! > 128];
            if (p && q) both++;
            if (p || q) either++;
          }
          pairs.push(both / either);
        }
      }
      return pairs;
    }),
  );
  expect(overlaps).toHaveLength(18);
  for (const overlap of overlaps) expect(overlap).toBeLessThan(0.78);
  expect(errors).toEqual([]);
});

test('karakterler sayfası telefonda yana taşmaz', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('karakterler.html');
  await expect(page.locator('#buyuk canvas').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
