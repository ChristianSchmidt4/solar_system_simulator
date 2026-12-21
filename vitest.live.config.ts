import { defineConfig } from 'vitest/config';
import { BASE_ENV_VAR, normalizeBase } from './src/simulation/basePath.ts';

// Tests mit echtem Netzwerkzugriff auf https://ssd.jpl.nasa.gov/api/horizons.api
export default defineConfig({
  base: normalizeBase(process.env[BASE_ENV_VAR]),
  test: {
    include: ['engine/tests/live/**/*.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
