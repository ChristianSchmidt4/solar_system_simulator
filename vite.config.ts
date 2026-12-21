import { readFileSync } from 'node:fs';
import { Agent } from 'node:https';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { defineConfig, type Plugin } from 'vite';
import { DEFAULT_CATALOG } from './engine/src/astronomy/CelestialBodyCatalog.ts';

const FAVICON_SVG = readFileSync(fileURLToPath(new URL('./public/favicon.svg', import.meta.url)), 'utf8');

// Maskable-Icons werden von Android beschnitten; der Inhalt wird auf ca. 80 % verkleinert, damit er im sicheren Bereich bleibt.
const FAVICON_BODY = FAVICON_SVG.replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '')
  .replace(/<rect[^>]*rx="14"[^>]*\/>/, '');

const MASKABLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect x="0" y="0" width="64" height="64" fill="url(#bg)"/>
<g transform="translate(6.4 6.4) scale(0.8)">${FAVICON_BODY}</g>
</svg>`;

// iOS füllt transparente Ecken schwarz, daher ein quadratischer, deckender Hintergrund ohne Rundung.
const APPLE_TOUCH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect x="0" y="0" width="64" height="64" fill="url(#bg)"/>
${FAVICON_BODY}
</svg>`;

const ICONS = [
  { file: 'icon-192.png', size: 192, svg: FAVICON_SVG, purpose: 'any' },
  { file: 'icon-512.png', size: 512, svg: FAVICON_SVG, purpose: 'any' },
  { file: 'icon-512-maskable.png', size: 512, svg: MASKABLE_SVG, purpose: 'maskable' },
  { file: 'apple-touch-icon.png', size: 180, svg: APPLE_TOUCH_SVG, purpose: 'any' },
] as const;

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
    ...ICONS.filter((icon) => icon.purpose).map((icon) => ({
      src: `/${icon.file}`,
      sizes: `${icon.size}x${icon.size}`,
      type: 'image/png',
      purpose: icon.purpose,
    })),
  ],
};

const MANIFEST_PATH = '/manifest.webmanifest';
const MANIFEST_SOURCE = JSON.stringify(WEB_MANIFEST, null, 2);

function renderIcon(icon: (typeof ICONS)[number]): Buffer {
  return new Resvg(icon.svg, { fitTo: { mode: 'width', value: icon.size } }).render().asPng();
}

// Erzeugt Manifest und PNG-Icons aus einer Quelle, damit Dev-Server und Build dieselben Pfade und Inhalte liefern.
function webManifestPlugin(): Plugin {
  const pngCache = new Map<string, Buffer>();
  const pngFor = (icon: (typeof ICONS)[number]): Buffer => {
    let png = pngCache.get(icon.file);
    if (!png) {
      png = renderIcon(icon);
      pngCache.set(icon.file, png);
    }
    return png;
  };

  return {
    name: 'web-manifest',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: MANIFEST_PATH.slice(1), source: MANIFEST_SOURCE });
      for (const icon of ICONS) {
        this.emitFile({ type: 'asset', fileName: icon.file, source: pngFor(icon) });
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0];
        if (path === MANIFEST_PATH) {
          res.setHeader('Content-Type', 'application/manifest+json');
          res.end(MANIFEST_SOURCE);
          return;
        }
        const icon = ICONS.find((candidate) => `/${candidate.file}` === path);
        if (icon) {
          res.setHeader('Content-Type', 'image/png');
          res.end(pngFor(icon));
          return;
        }
        next();
      });
    },
  };
}

// Horizons sendet keine CORS-Header. Nur für den Entwicklungsserver leitet Vite die Anfragen weiter;
// der Produktionsbuild bleibt rein statisch. Der Agent erlaubt je Körper zwei gleichzeitige Verbindungen.
const HORIZONS_MAX_SOCKETS = 2 * DEFAULT_CATALOG.definitions().length;

export default defineConfig({
  plugins: [webManifestPlugin()],
  server: {
    proxy: {
      '/horizons-api': {
        target: 'https://ssd.jpl.nasa.gov',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/horizons-api/, '/api/horizons.api'),
        agent: new Agent({ keepAlive: true, maxSockets: HORIZONS_MAX_SOCKETS }),
      },
    },
  },
});
