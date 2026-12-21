import { DEFAULT_CATALOG } from '../../engine/src/index.js';
import type { BodyRotation, CelestialBodyDefinition } from '../../engine/src/index.js';

/** Reine Darstellungsdaten. Name, Radius, Masse und Eltern-Körper stammen aus dem Engine-Katalog. */
export interface BodyAppearance {
  /** Darstellungsradius in Szenen-Einheiten (nicht maßstabsgetreu). */
  visualRadius: number;
  color: number;
  description: string;
  /** Ringsystem als Vielfaches des visualRadius. */
  ringRadii?: { inner: number; outer: number };
}

export type BodyKind = 'star' | 'planet' | 'dwarf-planet' | 'moon';

export interface BodyDefinition extends BodyAppearance {
  /** Horizons-ID aus dem Engine-Katalog, z. B. "399". */
  id: string;
  /** Lesbarer, stabiler Kurzname für URLs, z. B. "earth". */
  slug: string;
  kind: BodyKind;
  name: string;
  /** Zentralkörper; fehlt bei der Sonne. */
  parent?: string;
  radiusKm?: number;
  /** Mittlere Bahnhalbachse in km relativ zum Eltern-Körper. */
  semiMajorAxisKm?: number;
  /** Bekannter GM-Wert (km³/s²); `null` bei Körpern ohne zuverlässigen Wert. */
  gm: number | null;
  /** Eigenrotation; fehlt, wenn keine Daten vorliegen. */
  rotation?: BodyRotation;
}

export const SUN_ID = '10';

/** Körper, die um die Sonne laufen, aber als Zwergplanet gelten (statt als Planet). */
const DWARF_PLANET_IDS: ReadonlySet<string> = new Set(['2000001', '999']);

function kindOf(def: CelestialBodyDefinition): BodyKind {
  if (def.id === SUN_ID) return 'star';
  if (def.parentId !== undefined && def.parentId !== SUN_ID) return 'moon';
  return DWARF_PLANET_IDS.has(def.id) ? 'dwarf-planet' : 'planet';
}

const FALLBACK_COLOR = 0xaaaaaa;

const SLUGS: Record<string, string> = {
  '10': 'sun',
  '199': 'mercury',
  '299': 'venus',
  '399': 'earth',
  '301': 'moon',
  '499': 'mars',
  '401': 'phobos',
  '402': 'deimos',
  '599': 'jupiter',
  '501': 'io',
  '502': 'europa',
  '503': 'ganymede',
  '504': 'callisto',
  '505': 'amalthea',
  '506': 'himalia',
  '514': 'thebe',
  '516': 'metis',
  '699': 'saturn',
  '601': 'mimas',
  '602': 'enceladus',
  '603': 'tethys',
  '604': 'dione',
  '605': 'rhea',
  '606': 'titan',
  '607': 'hyperion',
  '608': 'iapetus',
  '609': 'phoebe',
  '610': 'janus',
  '611': 'epimetheus',
  '612': 'helene',
  '615': 'atlas',
  '616': 'prometheus',
  '617': 'pandora',
  '618': 'pan',
  '799': 'uranus',
  '701': 'ariel',
  '702': 'umbriel',
  '703': 'titania',
  '704': 'oberon',
  '705': 'miranda',
  '899': 'neptune',
  '801': 'triton',
  '802': 'nereid',
  '999': 'pluto',
  '901': 'charon',
  '902': 'nix',
  '903': 'hydra',
  '2000001': 'ceres',
};

const PLANET_APPEARANCE: Record<string, BodyAppearance> = {
  '10': {
    visualRadius: 2.5,
    color: 0xffcc33,
    description: 'Zentralstern des Sonnensystems. Enthält rund 99,86 % der Masse.',
  },
  '199': { visualRadius: 0.25, color: 0x9c9c9c, description: 'Kleinster Planet und der Sonne am nächsten.' },
  '299': { visualRadius: 0.4, color: 0xe6c27a, description: 'Heißester Planet, mit dichter CO₂-Atmosphäre.' },
  '399': {
    visualRadius: 0.42,
    color: 0x3b7bd8,
    description: 'Unser Heimatplanet, bisher einziger bekannter Ort mit Leben.',
  },
  '499': { visualRadius: 0.3, color: 0xc1440e, description: 'Roter Planet mit dem höchsten Vulkan des Sonnensystems.' },
  '599': { visualRadius: 1.2, color: 0xd9a066, description: 'Größter Planet. Besitzt den Großen Roten Fleck.' },
  '699': {
    visualRadius: 1.0,
    color: 0xe8d7a0,
    description: 'Bekannt für sein auffälliges Ringsystem.',
    ringRadii: { inner: 1.3, outer: 2.2 },
  },
  '799': {
    visualRadius: 0.7,
    color: 0x7de3f4,
    description: 'Eisriese, der um die Seite gekippt rotiert.',
    ringRadii: { inner: 1.6, outer: 2.0 },
  },
  '899': {
    visualRadius: 0.68,
    color: 0x3457d5,
    description: 'Äußerster Planet, mit den stärksten Winden im Sonnensystem.',
  },
  '2000001': {
    visualRadius: 0.08,
    color: 0x8f8b84,
    description: 'Größtes Objekt des Asteroidengürtels, als Zwergplanet eingestuft.',
  },
  '999': { visualRadius: 0.15, color: 0xbfa98c, description: 'Zwergplanet im Kuipergürtel.' },
};

const MOON_APPEARANCE: Record<string, BodyAppearance> = {
  '301': {
    visualRadius: 0.12,
    color: 0xb8b8b8,
    description: 'Natürlicher Satellit der Erde. Stabilisiert die Erdachse.',
  },
  '401': { visualRadius: 0.05, color: 0x8a7f74, description: 'Innerer, unregelmäßig geformter Marsmond.' },
  '402': { visualRadius: 0.04, color: 0x9a8f84, description: 'Äußerer, kleinerer Marsmond.' },
  '501': { visualRadius: 0.1, color: 0xe5d27a, description: 'Vulkanisch aktivster Körper des Sonnensystems.' },
  '502': { visualRadius: 0.09, color: 0xcdbfa6, description: 'Eismond mit einem Ozean unter der Kruste.' },
  '503': { visualRadius: 0.13, color: 0xa39a8e, description: 'Größter Mond des Sonnensystems.' },
  '504': { visualRadius: 0.12, color: 0x6f665e, description: 'Stark verkraterter Eismond.' },
  '505': { visualRadius: 0.05, color: 0xc0583a, description: 'Rötlicher, unregelmäßiger Innenmond des Jupiter.' },
  '506': { visualRadius: 0.05, color: 0x9d9a94, description: 'Größter unregelmäßiger Mond des Jupiter.' },
  '514': { visualRadius: 0.04, color: 0x8c8580, description: 'Kleiner innerer Jupitermond mit dunklem Material.' },
  '516': { visualRadius: 0.03, color: 0x9a948c, description: 'Kleiner innerer Jupitermond nahe dem Ring.' },
  '601': { visualRadius: 0.05, color: 0xc9c9c9, description: 'Kleiner Eismond mit riesigem Krater (Herschel).' },
  '602': { visualRadius: 0.06, color: 0xf2f6fa, description: 'Eismond mit Geysiren am Südpol.' },
  '603': { visualRadius: 0.07, color: 0xe3e3e3, description: 'Eismond mit riesigem Grabensystem.' },
  '604': { visualRadius: 0.07, color: 0xd9d9d4, description: 'Eismond mit hellen Eisklippen.' },
  '605': { visualRadius: 0.08, color: 0xd0d0cc, description: 'Zweitgrößter Saturnmond.' },
  '606': { visualRadius: 0.13, color: 0xd9a95a, description: 'Größter Saturnmond mit dichter Atmosphäre.' },
  '607': { visualRadius: 0.04, color: 0x9b8f7e, description: 'Unregelmäßig geformter Mond mit schwammartiger Oberfläche.' },
  '608': { visualRadius: 0.08, color: 0x8c7f70, description: 'Zweifarbiger Mond: eine Hälfte hell, eine dunkel.' },
  '609': { visualRadius: 0.03, color: 0x6b6259, description: 'Dunkler Mond auf rückläufiger Bahn, vermutlich ein eingefangener Asteroid.' },
  '610': { visualRadius: 0.03, color: 0xbab3a8, description: 'Kleiner innerer Saturnmond, teilt seine Bahn mit Epimetheus.' },
  '611': { visualRadius: 0.03, color: 0xb0a99e, description: 'Kleiner innerer Saturnmond, teilt seine Bahn mit Janus.' },
  '612': { visualRadius: 0.02, color: 0xd7d2c8, description: 'Kleiner Trojaner-Mond, der Dione auf seiner Bahn begleitet.' },
  '615': { visualRadius: 0.02, color: 0xa8a197, description: 'Kleiner Mond am Rand der A-Ringe mit linsenförmiger Gestalt.' },
  '616': { visualRadius: 0.02, color: 0x9e958a, description: 'Kleiner innerer Mond, der den F-Ring formt.' },
  '617': { visualRadius: 0.02, color: 0xa39a8f, description: 'Kleiner innerer Mond, der den F-Ring formt.' },
  '618': { visualRadius: 0.02, color: 0xb6ae9f, description: 'Kleiner Hirtenmond in der Encke-Lücke.' },
  '701': { visualRadius: 0.07, color: 0xb9c4c9, description: 'Heller Uranusmond mit jungen Oberflächenstrukturen.' },
  '702': { visualRadius: 0.07, color: 0x7d8387, description: 'Dunkler, alter Uranusmond.' },
  '703': { visualRadius: 0.08, color: 0xa9aaa8, description: 'Größter Mond des Uranus.' },
  '704': { visualRadius: 0.08, color: 0x9c8f88, description: 'Äußerer großer Uranusmond.' },
  '705': { visualRadius: 0.06, color: 0xc2c6c8, description: 'Kleiner Uranusmond mit zerklüfteter Oberfläche.' },
  '801': { visualRadius: 0.11, color: 0xd9d4cc, description: 'Größter Neptunmond. Umläuft Neptun rückläufig.' },
  '802': { visualRadius: 0.05, color: 0xa9adb3, description: 'Neptunmond auf extrem exzentrischer Bahn.' },
  '901': { visualRadius: 0.09, color: 0xa39d97, description: 'Größter Mond des Pluto. Beide umkreisen einen gemeinsamen Schwerpunkt.' },
  '902': { visualRadius: 0.04, color: 0xbdb7b0, description: 'Kleiner Plutomond.' },
  '903': { visualRadius: 0.04, color: 0xc5bfb8, description: 'Kleiner Plutomond.' },
};

export interface SphereSegments {
  /** Segmente um die Polachse (Längengrade). */
  width: number;
  /** Segmente von Pol zu Pol (Breitengrade). */
  height: number;
}

const DEFAULT_SPHERE_SEGMENTS: SphereSegments = { width: 48, height: 32 };

/** Dreiecke wachsen mit width × height. Körper ohne Eintrag nutzen DEFAULT_SPHERE_SEGMENTS. */
export const SPHERE_SEGMENTS: Readonly<Record<string, SphereSegments>> = {
  '10': { width: 128, height: 64 },
  '599': { width: 96, height: 64 },
  '699': { width: 96, height: 64 },
  '799': { width: 80, height: 48 },
  '899': { width: 80, height: 48 },
  '299': { width: 64, height: 48 },
  '399': { width: 64, height: 48 },
  '499': { width: 64, height: 48 },
};

export function sphereSegmentsOf(id: string): SphereSegments {
  return SPHERE_SEGMENTS[id] ?? DEFAULT_SPHERE_SEGMENTS;
}

function appearanceOf(def: CelestialBodyDefinition): BodyAppearance {
  return (
    PLANET_APPEARANCE[def.id] ??
    MOON_APPEARANCE[def.id] ?? { visualRadius: 0.05, color: FALLBACK_COLOR, description: 'Natürlicher Satellit.' }
  );
}

/** Körper in Katalogreihenfolge (Eltern vor Kindern). */
export const BODIES: BodyDefinition[] = DEFAULT_CATALOG.definitions().map((def) => ({
  ...appearanceOf(def),
  id: def.id,
  slug: SLUGS[def.id] ?? def.id,
  kind: kindOf(def),
  name: def.name,
  parent: def.parentId,
  radiusKm: def.radiusKm,
  semiMajorAxisKm: def.semiMajorAxisKm,
  gm: def.gm,
  rotation: def.rotation,
}));

export function findBody(id: string): BodyDefinition | undefined {
  return BODIES.find((body) => body.id === id);
}

export function findBodyBySlug(slug: string): BodyDefinition | undefined {
  return BODIES.find((body) => body.slug === slug);
}
