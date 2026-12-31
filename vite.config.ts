import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Göreli adresler: oyun GitHub Pages'te /omuz-omuza/ gibi bir alt klasörden yayınlanır.
  base: './',
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
