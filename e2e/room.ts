import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import type { App } from '../src/app/app';

declare global {
  interface Window {
    omuzOmuza: App;
  }
}

/** İstenen kötü ağ: her sekme gelen trafiğe 150 ms gecikme, dalgalanma ve %10 kayıp ekler. */
export const BAD_NETWORK = 'gecikme=150&dalgalanma=30&kayip=10';

export interface PlayerView {
  x: number;
  y: number;
  connected: boolean;
}

/** Bir oyuncunun sekmesi. */
export class Tab {
  constructor(
    readonly page: Page,
    private readonly network: string,
  ) {}

  static async open(context: BrowserContext, network = ''): Promise<Tab> {
    const page = await context.newPage();
    page.on('pageerror', (error) => {
      throw error;
    });
    return new Tab(page, network);
  }

  url(path = ''): string {
    const url = new URL(path || './', 'http://localhost:4190/');
    url.searchParams.set('hata-ayikla', '');
    new URLSearchParams(this.network).forEach((value, key) => url.searchParams.set(key, value));
    return url.toString();
  }

  /** Oda kurar, davet linkini döndürür. */
  async host(name: string): Promise<string> {
    await this.page.goto(this.url());
    await this.page.getByRole('button', { name: 'Online Oyna' }).click();
    await this.page.getByLabel('Adın').fill(name);
    await this.page.getByRole('button', { name: 'Oda Kur' }).click();
    const link = this.page.getByLabel('Davet linki');
    await expect(link).toBeVisible();
    return link.inputValue();
  }

  /** Davet linkine tıklar; başka bir şey yapmadan lobiye düşmelidir. */
  async follow(link: string): Promise<void> {
    await this.page.goto(this.url(link));
    await expect(this.page.getByRole('button', { name: 'Hazırım' })).toBeVisible();
  }

  async readyAs(name: string): Promise<void> {
    await this.page.getByLabel('Adın').fill(name);
    await this.page.getByRole('button', { name: 'Hazırım' }).click();
    await expect(this.page.getByRole('button', { name: 'Hazır Değilim' })).toBeVisible();
  }

  /** Bu sekmenin ekranındaki oyuncular. */
  players(): Promise<PlayerView[]> {
    return this.page.evaluate(() => {
      const session = window.omuzOmuza.current;
      return (session?.game?.world.players ?? []).map(({ x, y }, i) => ({
        x,
        y,
        connected: !session!.hud.players[i]?.offline,
      }));
    });
  }

  async player(index: number): Promise<PlayerView> {
    return (await this.players())[index]!;
  }

  tick(): Promise<number> {
    return this.page.evaluate(() => window.omuzOmuza.current?.game?.world.tick ?? -1);
  }

  /** Ekranda görünen tepkiler, `oyuncu:tepki` biçiminde. */
  emotes(): Promise<string[]> {
    return this.page.evaluate(() =>
      (window.omuzOmuza.hud?.emotes ?? []).map((e) => `${e.player}:${e.emote}`).sort(),
    );
  }

  levelIndex(): Promise<number> {
    return this.page.evaluate(() => window.omuzOmuza.current?.game?.levelIndex ?? -1);
  }

  /** Oyunu yürüten sekmede bölümü bitmiş sayar; geçilebilirlik ayrı testlerde kanıtlanır. */
  finishLevel(): Promise<void> {
    return this.page.evaluate(() => {
      const { world } = window.omuzOmuza.current!.game!;
      world.exitOpen = true;
      for (const p of world.players) p.inside = true;
    });
  }

  notice() {
    return this.page.locator('#notice');
  }
}

/** Oda kurulur, herkes linkten girip hazır olur ve oyun başlar. İlk sekme oda sahibidir. */
export async function startGame(browser: Browser, count: number, network = ''): Promise<Tab[]> {
  const names = ['Ayşe', 'Mehmet', 'Zeynep', 'Can'].slice(0, count);
  const tabs: Tab[] = [];
  let link = '';
  for (const name of names) {
    // Her oyuncu kendi tarayıcısında: ayrı context.
    const tab = await Tab.open(await browser.newContext(), network);
    if (tabs.length === 0) {
      link = await tab.host(name);
    } else {
      await tab.follow(link);
      await tab.readyAs(name);
    }
    tabs.push(tab);
  }
  const [host] = tabs;
  for (const name of names) await expect(host!.page.getByText(name, { exact: false }).first()).toBeVisible();
  await host!.page.getByRole('button', { name: 'Oyunu Başlat' }).click();
  for (const tab of tabs) await expect.poll(async () => (await tab.players()).length).toBe(count);
  return tabs;
}
