import { expect, test, type Browser } from '@playwright/test';
import { BAD_NETWORK, Tab } from './room';

/** Oda sahibi lobide modu seçer, misafir linkten girer ve oyun başlar. */
async function startMode(browser: Browser, mode: RegExp, network = ''): Promise<[Tab, Tab]> {
  const host = await Tab.open(await browser.newContext(), network);
  const link = await host.host('Ayşe');
  await host.page.getByRole('button', { name: 'Değiştir' }).click();
  await host.page.getByRole('button', { name: mode }).click();
  const guest = await Tab.open(await browser.newContext(), network);
  await guest.follow(link);
  await expect(guest.page.locator('.chosen')).toContainText(mode);
  await guest.readyAs('Mehmet');
  await host.page.getByRole('button', { name: 'Oyunu Başlat' }).click();
  for (const tab of [host, guest]) await expect.poll(async () => (await tab.players()).length).toBe(2);
  return [host, guest];
}

const gameOf = (tab: Tab) =>
  tab.page.evaluate(() => {
    const { mode, run, match, world } = window.omuzOmuza.current!.game!;
    return { mode, run, match, status: world.status, chaser: world.chaser, versus: world.versus };
  });

test('Sonsuz Mod online: aynı parkur, ortak canlar, rekor herkese kaydedilir', async ({ browser }) => {
  const [host, guest] = await startMode(browser, /Sonsuz Mod/, BAD_NETWORK);
  const [mine, theirs] = [await gameOf(host), await gameOf(guest)];
  expect(theirs).toMatchObject({ mode: 'endless', run: { seed: mine.run!.seed, lives: 3 } });

  // Biraz ilerlerler; rende de yola çıkar.
  for (const tab of [host, guest]) await tab.page.keyboard.down('d');
  await expect.poll(async () => (await gameOf(guest)).run!.distance).toBeGreaterThan(0);
  for (const tab of [host, guest]) await tab.page.keyboard.up('d');
  await expect.poll(async () => (await gameOf(guest)).chaser).toBeGreaterThan(-150);

  await host.page.evaluate(() => {
    const { run, world } = window.omuzOmuza.current!.game!;
    run!.lives = 1;
    world.chaser = world.players[0]!.x + 200;
  });
  for (const tab of [host, guest]) {
    await expect.poll(async () => (await gameOf(tab)).run!.over, { timeout: 10_000 }).toBe(true);
    await expect.poll(() => tab.page.evaluate(() => window.omuzOmuza.hud?.result)).toMatch(/İlk rekor/);
    const saved = await tab.page.evaluate(() => localStorage.getItem('omuz-omuza-sonsuz'));
    expect(JSON.parse(saved!)['2']).toBeGreaterThan(0);
  }
});

test('Savaş Modu online: geri sayım, puan ve şampiyon herkeste aynı', async ({ browser }) => {
  const [host, guest] = await startMode(browser, /Savaş Modu/, BAD_NETWORK);
  const before = await guest.player(1);
  await guest.page.keyboard.down('ArrowLeft');
  await guest.page.waitForTimeout(500);
  expect((await guest.player(1)).x).toBe(before.x); // Geri sayım sürüyor.
  await expect.poll(async () => (await guest.player(1)).x, { timeout: 8000 }).toBeLessThan(before.x - 20);
  await guest.page.keyboard.up('ArrowLeft');

  // Misafir iki tur almış olsun; bunu da kazanınca maç onundur.
  await host.page.evaluate(() => {
    const { match, world } = window.omuzOmuza.current!.game!;
    match!.wins = [1, 2];
    world.players[0]!.out = true;
    world.versus!.scores = [0, 599];
    world.time = 45 * 60 - 1;
  });
  for (const tab of [host, guest]) {
    await expect.poll(async () => (await gameOf(tab)).status).toBe('complete');
    await expect.poll(async () => (await gameOf(tab)).match!.wins).toEqual([1, 3]);
  }
});

test('menüden modlar açılır, aynı ekranda da oynanır', async ({ browser }) => {
  const tab = await Tab.open(await browser.newContext());
  const { page } = tab;
  await page.goto(tab.url());
  await page.getByRole('button', { name: 'Sonsuz Mod' }).click();
  await expect(page.locator('.record')).toContainText('henüz rekor yok');
  await page.getByRole('button', { name: '3 oyuncu' }).click();
  await page.getByRole('button', { name: 'Aynı Ekranda Başla' }).click();
  await expect.poll(async () => (await gameOf(tab)).mode).toBe('endless');
  expect(await tab.players()).toHaveLength(3);

  // Oyun sürerken diğer moda geçilir.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Bölüm Seç' }).click();
  await page.getByRole('button', { name: /Savaş Modu/ }).click();
  await expect.poll(async () => (await gameOf(tab)).mode).toBe('battle');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Ana Menü' }).click();

  await page.getByRole('button', { name: 'Savaş Modu' }).click();
  await page.getByRole('button', { name: 'Online Oda Kur' }).click();
  await expect(page.locator('.chosen')).toContainText('Savaş Modu');
});
