import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Engine-Tests isoliert ausführen: `npm run test:engine`. Live-Tests bleiben ausgeschlossen.
// Die Engine kennt keinen Basispfad, daher keine `base`-Option.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/live/**'],
  },
});
