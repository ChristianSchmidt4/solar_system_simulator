import { Agent } from 'node:https';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { DEFAULT_CATALOG } from './engine/src/astronomy/CelestialBodyCatalog.ts';
import { BASE_ENV_VAR, HORIZONS_PROXY_SEGMENT, horizonsProxyPath, normalizeBase } from './src/simulation/basePath.ts';

// Horizons sendet keine CORS-Header. Nur für den Entwicklungsserver leitet Vite die Anfragen weiter;
// der Produktionsbuild bleibt rein statisch. Der Agent erlaubt je Körper zwei gleichzeitige Verbindungen.
const HORIZONS_MAX_SOCKETS = 2 * DEFAULT_CATALOG.definitions().length;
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
  server: {
    proxy: {
      // Der Proxy greift vor Vites Basispfad-Middleware, daher steht der Basispfad im Schlüssel.
      [horizonsProxyPath(base)]: {
        target: 'https://ssd.jpl.nasa.gov',
        changeOrigin: true,
        rewrite: (path) => `/api/horizons.api${path.slice(horizonsProxyPath(base).length)}`,
        agent: new Agent({ keepAlive: true, maxSockets: HORIZONS_MAX_SOCKETS }),
      },
    },
  },
});
