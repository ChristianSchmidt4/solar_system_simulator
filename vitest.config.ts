import { defineConfig } from 'vitest/config';

// Lokale Tests ohne Netzwerkzugriff. Tests gegen JPL Horizons laufen separat: `npm run test:live`.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts', 'engine/tests/**/*.test.ts'],
    exclude: ['node_modules/**', 'engine/tests/live/**'],
  },
});
