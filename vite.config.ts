import { defineConfig } from 'vite';

// Horizons sendet keine CORS-Header. Nur für den Entwicklungsserver leitet Vite die Anfragen weiter;
// der Produktionsbuild bleibt rein statisch.
export default defineConfig({
  server: {
    proxy: {
      '/horizons-api': {
        target: 'https://ssd.jpl.nasa.gov',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/horizons-api/, '/api/horizons.api'),
      },
    },
  },
});
