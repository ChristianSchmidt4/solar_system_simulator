import { defineConfig } from 'vitest/config';
import { BASE_ENV_VAR, normalizeBase } from './src/simulation/basePath.ts';

// Lokale Tests ohne Netzwerkzugriff. Tests gegen JPL Horizons laufen separat: `npm run test:live`.
// Der Basispfad kommt aus `APP_BASE` wie beim Build, damit `import.meta.env.BASE_URL` in Tests stimmt.
export default defineConfig({
  base: normalizeBase(process.env[BASE_ENV_VAR]),
  test: {
    include: ['tests/**/*.test.ts', 'engine/tests/**/*.test.ts'],
    exclude: ['node_modules/**', 'engine/tests/live/**'],
  },
});
