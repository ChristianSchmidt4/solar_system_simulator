import { DEIMOS_MAP_URL, EUROPA_MAP_URL, GANYMED_MAP_URL, IO_MAP_URL, KALLISTO_MAP_URL, PHOBOS_MAP_URL, TITAN_MAP_URL } from './surfaceMaps';

/** Oberflächentextur eines Körpers als äquirektangulare Karte (Länge und Breite). */
export interface SurfaceTexture {
  /** Lokaler Pfad unter `public/` oder öffentlich erreichbare URL mit CORS-Header (`Access-Control-Allow-Origin: *`). */
  url: string;
  /** Optionale Höhenkarte (Graustufen) für Relief; wirkt nur zusammen mit der Farbkarte. */
  bump?: string;
  /** Herkunft und Lizenz der Karte. */
  source: string;
}

const THREE_JS_PLANETS = 'https://threejs.org/examples/textures/planets';
const THREE_JS_SOURCE = 'three.js-Beispieltexturen (Lizenz im Repo nicht eindeutig angegeben)';
const THREEX_IMAGES = 'https://raw.githubusercontent.com/jeromeetienne/threex.planets/master/images';
const THREEX_SOURCE = 'threex.planets (MIT, jeromeetienne), Herkunft der Bilder im Repo nicht angegeben';
const EMBEDDED_NASA_SOURCE = 'NASA-Fotos über Wikimedia Commons (Public Domain), zu Äquatorkarten umgerechnet';
const LOCAL_TEXTURES = `${import.meta.env.BASE_URL}textures`;
const BLUE_MARBLE_SOURCE = 'NASA Blue Marble 2002 (Public Domain), über Wikimedia Commons auf 8192×4096 verkleinert';

/** Ringstreifen: Farbe und optional Alphakarte, jeweils von innerem zu äußerem Ringrand. */
export interface RingTexture {
  color: string;
  /** Alphakarte; fehlt, wenn die Farbkarte selbst transparente Bereiche hat. */
  alpha?: string;
  source: string;
}

const THREEX_RING_SOURCE = 'threex.planets (MIT, jeromeetienne), Herkunft der Bilder im Repo nicht angegeben';

/** Ringtexturen je Horizons-ID. Körper ohne Eintrag behalten die einfarbigen Ringe. */
export const RING_TEXTURES: Readonly<Record<string, RingTexture>> = Object.freeze({
  '699': {
    color: `${THREEX_IMAGES}/saturnringcolor.jpg`,
    alpha: `${THREEX_IMAGES}/saturnringpattern.gif`,
    source: THREEX_RING_SOURCE,
  },
  '799': {
    color: `${THREEX_IMAGES}/uranusringcolour.jpg`,
    alpha: `${THREEX_IMAGES}/uranusringtrans.gif`,
    source: THREEX_RING_SOURCE,
  },
});

/** Texturen je Horizons-ID. Körper ohne Eintrag werden einfarbig dargestellt. */
export const SURFACE_TEXTURES: Readonly<Record<string, SurfaceTexture>> = Object.freeze({
  '10': { url: `${THREEX_IMAGES}/sunmap.jpg`, source: THREEX_SOURCE },
  '199': {
    url: `${THREEX_IMAGES}/mercurymap.jpg`,
    bump: `${THREEX_IMAGES}/mercurybump.jpg`,
    source: THREEX_SOURCE,
  },
  '299': { url: `${THREEX_IMAGES}/venusmap.jpg`, source: THREEX_SOURCE },
  '399': {
    url: `${LOCAL_TEXTURES}/earth_8k.jpg`,
    bump: `${THREEX_IMAGES}/earthbump1k.jpg`,
    source: `${BLUE_MARBLE_SOURCE}; Höhenkarte: ${THREEX_SOURCE}`,
  },
  '301': {
    url: `${THREE_JS_PLANETS}/moon_1024.jpg`,
    bump: `${THREEX_IMAGES}/moonbump1k.jpg`,
    source: `${THREE_JS_SOURCE}; Höhenkarte: ${THREEX_SOURCE}`,
  },
  '499': {
    url: `${THREEX_IMAGES}/marsmap1k.jpg`,
    bump: `${THREEX_IMAGES}/marsbump1k.jpg`,
    source: THREEX_SOURCE,
  },
  '599': { url: `${THREEX_IMAGES}/jupitermap.jpg`, source: THREEX_SOURCE },
  '699': { url: `${THREEX_IMAGES}/saturnmap.jpg`, source: THREEX_SOURCE },
  '799': { url: `${THREEX_IMAGES}/uranusmap.jpg`, source: THREEX_SOURCE },
  '899': { url: `${THREEX_IMAGES}/neptunemap.jpg`, source: THREEX_SOURCE },
  '999': {
    url: `${THREEX_IMAGES}/plutomap1k.jpg`,
    bump: `${THREEX_IMAGES}/plutobump1k.jpg`,
    source: THREEX_SOURCE,
  },
  '401': { url: PHOBOS_MAP_URL, source: 'NASA, PIA10368 (gemeinfrei), Rückseite aus der Vorderseite erzeugt' },
  '402': { url: DEIMOS_MAP_URL, source: 'NASA (gemeinfrei), Rückseite aus der Vorderseite erzeugt' },
  '501': { url: IO_MAP_URL, source: EMBEDDED_NASA_SOURCE },
  '502': { url: EUROPA_MAP_URL, source: EMBEDDED_NASA_SOURCE },
  '503': { url: GANYMED_MAP_URL, source: EMBEDDED_NASA_SOURCE },
  '504': { url: KALLISTO_MAP_URL, source: 'schoepfung.eu (Foto), Lizenz ungeklärt, zu Äquatorkarte umgerechnet' },
  '606': { url: TITAN_MAP_URL, source: EMBEDDED_NASA_SOURCE },
});
