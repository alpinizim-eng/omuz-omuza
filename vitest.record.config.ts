import { defineConfig } from 'vitest/config';

/** `npm run record`: bölüm ve parkur çözümlerini arayıp `tests/recordings/` içine yazar. */
export default defineConfig({ test: { include: ['tests/recorder/record.ts', 'tests/recorder/record-stages.ts'] } });
