import { defineConfig } from 'vitest/config';

// Tests mit echtem Netzwerkzugriff auf https://ssd.jpl.nasa.gov/api/horizons.api
export default defineConfig({
  test: {
    include: ['engine/tests/live/**/*.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
