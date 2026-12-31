import { expect, test } from '@playwright/test';
import { BAD_NETWORK, Tab, startGame } from './room';

test('lobi: kod, link, isimler, karakterler ve hazır durumu', async ({ browser }) => {
  const host = await Tab.open(await browser.newContext());
  const link = await host.host('Ayşe');
  const code = new URL(link).searchParams.get('oda')!;
  expect(code).toMatch(/^[A-Z]{4}$/);
  await expect(host.page.locator('.code')).toHaveText(code);
  await expect(host.page.getByRole('button', { name: 'Oyunu Başlat' })).toBeDisabled();

  // Biri linkle, biri kodu yazarak girer.
  const byLink = await Tab.open(await browser.newContext());
  await byLink.follow(link);
  const byCode = await Tab.open(await browser.newContext());
  await byCode.page.goto(byCode.url());
  await byCode.page.getByRole('button', { name: 'Online Oyna' }).click();
  await byCode.page.getByLabel('Adın').fill('Zeynep');
  await byCode.page.getByLabel('Oda kodu').fill(code.toLowerCase());
  await byCode.page.getByRole('button', { name: 'Katıl' }).click();
  await byLink.readyAs('Mehmet');

  for (const tab of [host, byLink, byCode]) {
    const rows = tab.page.locator('.players li');
    await expect(rows.nth(0)).toContainText('Ayşe');
    await expect(rows.nth(0)).toContainText('Domates · Oda sahibi');
    await expect(rows.nth(1)).toContainText('Mehmet');
    await expect(rows.nth(1)).toContainText('Havuç');
    await expect(rows.nth(1)).toContainText('Hazır');
    await expect(rows.nth(2)).toContainText('Zeynep');
    await expect(rows.nth(2)).toContainText('Bekliyor');
    await expect(rows.nth(2)).toContainText(/\d+ ms/);
    await expect(rows.nth(3)).toContainText('Boş yer');
  }
  await expect(host.page.getByRole('button', { name: 'Oyunu Başlat' })).toBeDisabled();
  await byCode.page.getByRole('button', { name: 'Hazırım' }).click();
  await expect(host.page.getByRole('button', { name: 'Oyunu Başlat' })).toBeEnabled();
});

for (const count of [2, 4]) {
  test(`${count} sekme, 150 ms gecikme ve %10 kayıp: herkes oynar ve aynı dünyayı görür`, async ({
    browser,
  }) => {
    const tabs = await startGame(browser, count, BAD_NETWORK);

    // Zıplama hem W hem yukarı okla çalışır ve oda sahibine ulaşır.
    const jumper = tabs[1]!;
    const floor = (await jumper.player(1)).y;
    await jumper.page.keyboard.press('w', { delay: 50 });
    await expect.poll(async () => (await tabs[0]!.player(1)).y).toBeLessThan(floor - 20);
    await expect.poll(async () => (await tabs[0]!.player(1)).y).toBe(floor);
    await jumper.page.keyboard.press('ArrowUp', { delay: 50 });
    await expect.poll(async () => (await tabs[0]!.player(1)).y).toBeLessThan(floor - 20);
    await expect.poll(async () => (await tabs[0]!.player(1)).y).toBe(floor);

    // Herkes sırayla, bir tek numaralı harflerle bir çift numaralı oklarla sağa gider.
    for (let i = count - 1; i >= 0; i--) {
      const { page } = tabs[i]!;
      const before = await tabs[i]!.player(i);
      const key = i % 2 === 0 ? 'd' : 'ArrowRight';
      await page.keyboard.down(key);
      // Kendi ekranında, sinyalin oda sahibine gidip gelmesinden (300 ms) çok önce kıpırdar.
      const reaction = await page.evaluate(
        ([index, x]) =>
          new Promise<number>((resolve) => {
            const start = performance.now();
            const check = (): void => {
              const p = window.omuzOmuza.current!.game!.world.players[index!]!;
              if (p.x > x! + 1) resolve(performance.now() - start);
              else requestAnimationFrame(check);
            };
            check();
          }),
        [i, before.x],
      );
      expect(reaction).toBeLessThan(200);
      await page.waitForTimeout(600);
      await page.keyboard.up(key);
    }

    // Tuşlar bırakılınca bütün ekranlar oda sahibininkinde birleşir.
    await expect(async () => {
      const truth = await tabs[0]!.players();
      for (const tab of tabs) {
        (await tab.players()).forEach((p, i) => {
          expect(Math.abs(p.x - truth[i]!.x)).toBeLessThan(0.5);
          expect(Math.abs(p.y - truth[i]!.y)).toBeLessThan(0.5);
        });
      }
    }).toPass({ timeout: 10_000 });
    const hud = await jumper.page.evaluate(() => window.omuzOmuza.current!.hud);
    expect(hud.hints[0]).toMatch(/Ping: \d{3} ms/);
  });
}

test('bölümü oda sahibi seçer, biten bölüm herkesin tarayıcısına kaydedilir', async ({ browser }) => {
  const host = await Tab.open(await browser.newContext());
  const link = await host.host('Ayşe');
  const guest = await Tab.open(await browser.newContext());
  await guest.follow(link);
  await expect(guest.page.getByRole('button', { name: 'Değiştir' })).toHaveCount(0);
  await host.page.getByRole('button', { name: 'Değiştir' }).click();
  await host.page.getByRole('button', { name: /Basılı Tut/ }).click();
  for (const tab of [host, guest]) {
    await expect(tab.page.locator('.chosen')).toContainText('3. Basılı Tut');
  }

  await guest.readyAs('Mehmet');
  await host.page.getByRole('button', { name: 'Oyunu Başlat' }).click();
  for (const tab of [host, guest]) await expect.poll(() => tab.levelIndex()).toBe(2);

  // Oyun sürerken de değiştirebilir.
  await host.page.keyboard.press('Escape');
  await host.page.getByRole('button', { name: 'Bölüm Seç' }).click();
  await host.page.getByRole('button', { name: /Omuz Ver/ }).click();
  for (const tab of [host, guest]) await expect.poll(() => tab.levelIndex()).toBe(0);

  // Tepki hem tuşla hem düğmeyle gider, herkeste görünür.
  await guest.page.keyboard.press('3');
  await host.page.getByRole('button', { name: /Kalp/ }).click();
  for (const tab of [host, guest]) {
    await expect.poll(() => tab.emotes()).toEqual(['0:1', '1:2']);
  }

  // Oda sahibinin menüsü oyunu herkes için durdurur.
  await host.page.keyboard.press('Escape');
  await expect(host.page.getByRole('dialog', { name: 'Duraklatıldı' })).toBeVisible();
  await expect(guest.notice()).toContainText('duraklattı');
  await host.page.keyboard.press('Escape');
  await expect(guest.notice()).toBeEmpty();

  await host.finishLevel();
  for (const tab of [host, guest]) {
    await expect
      .poll(() => tab.page.evaluate(() => localStorage.getItem('omuz-omuza-ilerleme')))
      .toContain('omuz-ver');
  }
});

test('oda sahibinin sekmesi arka plana geçince oyun sürer ve uyarı çıkar', async ({ browser }) => {
  const [host, guest] = await startGame(browser, 2);
  // Arka plandaki sekmenin davranışı: gizli görünür, ekran çizimi durur, zamanlayıcılar kısılır.
  await host!.page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    window.requestAnimationFrame = () => 0;
    window.setInterval = (() => 0) as unknown as typeof setInterval;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(guest!.notice()).toContainText('Oda sahibi başka bir sekmede');
  await expect(host!.page).toHaveTitle(/Oyun sürüyor/);

  const before = await host!.tick();
  const { x } = await host!.player(1);
  await guest!.page.keyboard.down('d');
  await guest!.page.waitForTimeout(1000);
  await guest!.page.keyboard.up('d');
  expect((await host!.tick()) - before).toBeGreaterThan(45);
  expect((await host!.player(1)).x).toBeGreaterThan(x + 100);

  await host!.page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(guest!.notice()).toBeEmpty();
  await expect(host!.notice()).toContainText('Sekmen arka plandayken oyun sürdü');
});

test('sayfası yenilenen oyuncu aynı yerine döner', async ({ browser }) => {
  const [host, guest] = await startGame(browser, 2);
  await guest!.page.keyboard.down('ArrowRight');
  await guest!.page.waitForTimeout(500);
  await guest!.page.keyboard.up('ArrowRight');
  await guest!.page.waitForTimeout(500);
  const { x } = await host!.player(1);

  await guest!.page.goto('about:blank');
  await expect(host!.notice()).toContainText('Mehmet koptu', { timeout: 15_000 });
  await guest!.page.goBack();
  await expect.poll(async () => (await guest!.players()).length, { timeout: 15_000 }).toBe(2);
  expect((await guest!.player(1)).x).toBeCloseTo(x, 0);
  await expect(host!.notice()).toBeEmpty();
});

test('oda sahibi çıkınca misafir nedenini görür', async ({ browser }) => {
  const [host, guest] = await startGame(browser, 2);
  await host!.page.close();
  await expect(guest!.page.getByRole('heading', { name: 'Oda sahibi ayrıldı' })).toBeVisible({
    timeout: 15_000,
  });
  await guest!.page.getByRole('button', { name: 'Ana Menü' }).click();
  await expect(guest!.page.getByRole('button', { name: 'Online Oyna' })).toBeVisible();
});

test('olmayan oda ve ulaşılamayan sunucu için neden ve çözüm yazılır', async ({ browser }) => {
  const tab = await Tab.open(await browser.newContext());
  await tab.page.goto(tab.url('?oda=ZZZZ'));
  await expect(tab.page.getByRole('heading', { name: 'Oda bulunamadı' })).toBeVisible({
    // Eşleştirme sunucusu olmayan odayı birkaç saniye bekleyip bildirir.
    timeout: 15_000,
  });
  await expect(tab.page.getByRole('listitem').first()).toBeVisible();
  await expect(tab.page.getByRole('button', { name: 'Yeniden Dene' })).toBeVisible();

  const blocked = await Tab.open(await browser.newContext());
  await blocked.page.routeWebSocket(/9100/, (socket) => socket.close());
  await blocked.page.goto(blocked.url());
  await blocked.page.getByRole('button', { name: 'Online Oyna' }).click();
  await blocked.page.getByRole('button', { name: 'Oda Kur' }).click();
  await expect(
    blocked.page.getByRole('heading', { name: 'Eşleştirme sunucusuna ulaşılamadı' }),
  ).toBeVisible({ timeout: 15_000 });
});

test('aynı ekranda oynama çalışır', async ({ browser }) => {
  const tab = await Tab.open(await browser.newContext());
  await tab.page.goto(tab.url());
  await tab.page.getByRole('button', { name: 'Aynı Ekranda Oyna' }).click();
  await expect(tab.page.locator('.level')).toHaveCount(12);
  await tab.page.getByRole('button', { name: /Omuz Ver/ }).click();
  await expect.poll(async () => (await tab.players()).length).toBe(2);
  await tab.page.keyboard.press('3');
  await expect.poll(async () => (await tab.players()).length).toBe(3);

  const before = await tab.players();
  for (const key of ['a', 'l']) await tab.page.keyboard.down(key);
  await tab.page.waitForTimeout(500);
  for (const key of ['a', 'l']) await tab.page.keyboard.up(key);
  const after = await tab.players();
  expect(after[0]!.x).toBeLessThan(before[0]!.x - 30);
  expect(after[1]!.x).toBeCloseTo(before[1]!.x, 0);
  expect(after[2]!.x).toBeGreaterThan(before[2]!.x + 30);

  // Biten bölüm süresiyle birlikte seçme ekranında görünür.
  await tab.finishLevel();
  await expect.poll(() => tab.page.evaluate(() => window.omuzOmuza.hud?.result)).toMatch(/Süre/);
  await tab.page.waitForTimeout(1600);
  await tab.page.keyboard.press('w', { delay: 50 });
  await expect.poll(() => tab.levelIndex()).toBe(1);
  await tab.page.keyboard.press('Escape');
  await tab.page.getByRole('button', { name: 'Bölüm Seç' }).click();
  await expect(tab.page.getByRole('button', { name: /Omuz Ver/ })).toContainText('✓');
  await expect(tab.page.locator('.lead')).toContainText('3 kişiyle 1/12');
});

test('ayarlar uygulanır ve saklanır, menü oyunu durdurur, ses çalar', async ({ browser }) => {
  const tab = await Tab.open(await browser.newContext());
  const { page } = tab;
  await page.addInitScript(() => {
    const { start } = AudioScheduledSourceNode.prototype;
    AudioScheduledSourceNode.prototype.start = function (when) {
      document.documentElement.dataset.sounds = String(1 + soundCount());
      start.call(this, when);
    };
    const soundCount = (): number => Number(document.documentElement.dataset.sounds ?? 0);
  });
  const sounds = (): Promise<number> =>
    page.evaluate(() => Number(document.documentElement.dataset.sounds ?? 0));
  await page.goto(tab.url());
  expect(await sounds()).toBe(0); // Tarayıcı izin vermeden ses açılmaz.
  await page.getByRole('button', { name: 'Ayarlar' }).click();
  await expect.poll(sounds).toBeGreaterThan(10); // Müzik başladı.
  await page.getByLabel('Müzik').fill('20');
  await page.getByLabel('Ekran sarsıntısı').uncheck();
  await page.reload();
  await page.getByRole('button', { name: 'Ayarlar' }).click();
  await expect(page.getByLabel('Müzik')).toHaveValue('20');
  await expect(page.getByLabel('Ekran sarsıntısı')).not.toBeChecked();
  await page.getByRole('button', { name: 'Geri' }).click();

  await page.getByRole('button', { name: 'Aynı Ekranda Oyna' }).click();
  await page.getByRole('button', { name: /Omuz Ver/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Duraklatıldı' })).toBeVisible();
  const paused = await tab.tick();
  await page.waitForTimeout(400);
  expect(await tab.tick()).toBe(paused);
  await page.getByRole('button', { name: 'Devam Et' }).click();
  await expect.poll(() => tab.tick()).toBeGreaterThan(paused);
});
