import { defineConfig, type Plugin } from 'vite';

const WEB_MANIFEST = {
  name: 'Sonnensystem-Simulator',
  short_name: 'Sonnensystem',
  description: 'Interaktive N-Körper-Simulation des Sonnensystems mit three.js',
  lang: 'de',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#000005',
  theme_color: '#0c1226',
  icons: [
    {
      src: '/favicon.svg',
      sizes: 'any',
      type: 'image/svg+xml',
      purpose: 'any',
    },
  ],
};

const MANIFEST_PATH = '/manifest.webmanifest';
const MANIFEST_SOURCE = JSON.stringify(WEB_MANIFEST, null, 2);

// Erzeugt das Web-Manifest aus einer Quelle, damit Dev-Server und Build denselben Pfad und Inhalt liefern.
function webManifestPlugin(): Plugin {
  return {
    name: 'web-manifest',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: MANIFEST_PATH.slice(1), source: MANIFEST_SOURCE });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== MANIFEST_PATH) {
          next();
          return;
        }
        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(MANIFEST_SOURCE);
      });
    },
  };
}

// Horizons sendet keine CORS-Header. Nur für den Entwicklungsserver leitet Vite die Anfragen weiter;
// der Produktionsbuild bleibt rein statisch.
export default defineConfig({
  plugins: [webManifestPlugin()],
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
