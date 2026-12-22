import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { BASE_ENV_VAR, normalizeBase } from './src/simulation/basePath.ts';

const base = normalizeBase(process.env[BASE_ENV_VAR]);

export default defineConfig({
  base,
  plugins: [
    VitePWA({
      strategies: 'generateSW',
      injectRegister: false,
      workbox: { globPatterns: [] },
      devOptions: { enabled: true },
      manifest: {
        name: 'Sonnensystem-Simulator',
        short_name: 'Sonnensystem',
        description: 'Interaktive N-Körper-Simulation des Sonnensystems mit three.js',
        lang: 'de',
        display: 'standalone',
        background_color: '#000005',
        theme_color: '#0c1226',
      },
      pwaAssets: {
        overrideManifestIcons: true,
        includeHtmlHeadLinks: true,
        injectThemeColor: false,
        preset: {
          transparent: { sizes: [192, 512] },
          maskable: { sizes: [512], padding: 0.1, resizeOptions: { fit: 'contain', background: '#000005' } },
          // iOS füllt transparente Ecken schwarz, daher deckender Hintergrund auf dem vollen Quadrat.
          apple: { sizes: [180], padding: 0, resizeOptions: { fit: 'contain', background: '#0c1226' } },
        },
      },
    }),
  ],
});
