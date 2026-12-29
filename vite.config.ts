import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

/** The commit being built, or 'unknown' outside a git checkout. */
const commit = (): string => {
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
};

export default defineConfig({
  base: './',
  define: {
    __VERSION__: JSON.stringify(pkg.version),
    __BUILD_COMMIT__: JSON.stringify(commit()),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
  // satellite.js ships an optional WebAssembly build whose worker uses top-level await.
  worker: { format: 'es' },
  test: { include: ['test/**/*.test.ts'] },
});
