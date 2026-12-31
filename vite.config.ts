import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Göreli adresler: oyun GitHub Pages'te /omuz-omuza/ gibi bir alt klasörden yayınlanır.
  base: './',
  build: {
    // Oyunun yanında karakter tasarımı sayfası da yayınlanır.
    rolldownOptions: { input: ['index.html', 'karakterler.html'] },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // Dakikalarca oyunu simüle eden testler var; GitHub'ın makineleri yereldekinden yavaştır.
    testTimeout: 20_000,
  },
});
