import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// Bazı ortamlarda tarayıcı hazır kuruludur; yoksa `npx playwright install chromium` indirir.
const PREINSTALLED = '/opt/pw-browsers/chromium';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: true,
  // Her test birkaç sekmede 60 fps oyun çalıştırır; fazlası makineyi boğup ölçümleri bozar.
  workers: 2,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4190/',
    trace: 'retain-on-failure',
    launchOptions: {
      ...(existsSync(PREINSTALLED) ? { executablePath: PREINSTALLED } : {}),
      // Aynı bilgisayardaki sekmeler mDNS olmadan da birbirini bulabilsin.
      args: ['--disable-features=WebRtcHideLocalIpsWithMdns'],
    },
  },
  webServer: [
    {
      command: 'npx peerjs --host 127.0.0.1 --port 9100 --path /',
      url: 'http://127.0.0.1:9100/',
      timeout: 20_000,
      reuseExistingServer: false,
    },
    {
      command:
        'npx vite build --mode e2e --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 4190 --strictPort',
      url: 'http://localhost:4190/',
      reuseExistingServer: false,
    },
  ],
});
