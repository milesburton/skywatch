import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // satellite.js ships an optional WebAssembly build whose worker uses top-level await.
  worker: { format: 'es' },
  test: { include: ['test/**/*.test.ts'] },
});
