import { defineConfig } from 'vitest/config';

/** `npm run record`: bölüm çözümlerini arayıp `tests/recordings/` içine yazar. */
export default defineConfig({ test: { include: ['tests/recorder/record.ts'] } });
