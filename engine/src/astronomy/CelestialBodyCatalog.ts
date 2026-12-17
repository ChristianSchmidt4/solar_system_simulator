import type { BodyRotation, CelestialBodyDefinition } from '../models/CelestialBody.js';

const HORIZONS = 'JPL Horizons, Körper-Datenblatt (COMMAND=<id>, MAKE_EPHEM=NO)';
const SSD_SATS = 'JPL SSD, Planetary Satellite Physical Parameters (https://ssd.jpl.nasa.gov/sats/phys_par/)';

/**
 * Hinweis zu den Planeten-GM-Werten: Die Werte gelten jeweils für den Planeten allein, ohne seine Monde.
 * Das ist konsistent mit der Einzelsimulation der Monde (kein doppeltes Zählen). Gegenprobe: In den NAIF-
 * Konstanten gm_de440.tpc ist BODY5_GM (Jupiter-System) deutlich größer als BODY599_GM (Jupiter allein),
 * und die Horizons-Werte stimmen mit den Planeten-Werten (599, 699, 799, 899, 999) überein, nicht mit den
 * Systemwerten. Leichte Abweichungen zu DE440 (relativ ≤ 3e-4 bei Pluto) beruhen auf neueren Fits.
 */

const ROTATION_SOURCE = 'JPL Horizons, Körper-Datenblatt (Periode); IAU WGCCRE 2015 (Polrichtung)';
const ROTATION_SOURCE_W0 = 'JPL Horizons, Körper-Datenblatt (Periode); IAU WGCCRE 2015 (Polrichtung, W₀)';

/**
 * Siderische Rotation. Perioden und Polrichtungen (RA/Dec, J2000) stammen aus den Horizons-Datenblättern
 * bzw. aus IAU WGCCRE 2015, wo Horizons keinen Wert nennt. Negative Perioden: rückläufige Rotation.
 * W₀ (IAU WGCCRE 2015) ist für Sonne, Planeten, Pluto und Mond gesetzt, nicht für Ceres (keine Textur).
 */
const ROTATIONS: Readonly<Partial<Record<string, BodyRotation>>> = Object.freeze({
  '10': { periodHours: 609.12, poleRaDeg: 286.13, poleDecDeg: 63.87, w0Deg: 84.176, source: ROTATION_SOURCE_W0 },
  '199': { periodHours: 1407.51, poleRaDeg: 281.01, poleDecDeg: 61.45, w0Deg: 329.5988, source: ROTATION_SOURCE_W0 },
  '299': { periodHours: -5832.44, poleRaDeg: 272.76, poleDecDeg: 67.16, w0Deg: 160.2, source: ROTATION_SOURCE_W0 },
  '399': { periodHours: 23.934469, poleRaDeg: 0, poleDecDeg: 90, w0Deg: 190.147, source: ROTATION_SOURCE_W0 },
  '499': { periodHours: 24.622962, poleRaDeg: 317.68143, poleDecDeg: 52.8865, w0Deg: 176.63, source: ROTATION_SOURCE_W0 },
  '599': { periodHours: 9.92492, poleRaDeg: 268.056595, poleDecDeg: 64.495303, w0Deg: 284.95, source: ROTATION_SOURCE_W0 },
  '699': { periodHours: 10.656222, poleRaDeg: 40.589, poleDecDeg: 83.537, w0Deg: 38.9, source: ROTATION_SOURCE_W0 },
  '799': { periodHours: -17.24, poleRaDeg: 257.311, poleDecDeg: -15.175, w0Deg: 203.81, source: ROTATION_SOURCE_W0 },
  '899': { periodHours: 16.11, poleRaDeg: 299.36, poleDecDeg: 43.46, w0Deg: 249.978, source: ROTATION_SOURCE_W0 },
  '999': { periodHours: -153.29335, poleRaDeg: 132.993, poleDecDeg: -6.163, w0Deg: 236.68, source: ROTATION_SOURCE_W0 },
  '2000001': { periodHours: 9.07417, poleRaDeg: 291.4, poleDecDeg: 66.8, source: ROTATION_SOURCE },
  '301': { periodHours: 655.718, poleRaDeg: 266.86, poleDecDeg: 65.64, w0Deg: 38.3213, source: ROTATION_SOURCE_W0 },
  '501': { periodHours: 42.45617, poleRaDeg: 268.05, poleDecDeg: 64.49, w0Deg: 200.39, source: ROTATION_SOURCE_W0 },
  '502': { periodHours: 85.22841, poleRaDeg: 268.08, poleDecDeg: 64.51, w0Deg: 36.022, source: ROTATION_SOURCE_W0 },
  '402': { periodHours: 30.312, poleRaDeg: 316.66, poleDecDeg: 53.5, w0Deg: 79.41, source: ROTATION_SOURCE_W0 },
  '401': { periodHours: 7.6553834, poleRaDeg: 317.68, poleDecDeg: 52.9, w0Deg: 35.06, source: ROTATION_SOURCE_W0 },
  '503': { periodHours: 171.7, poleRaDeg: 268.2, poleDecDeg: 64.57, w0Deg: 44.064, source: ROTATION_SOURCE_W0 },
  '504': { periodHours: 400.5, poleRaDeg: 268.72, poleDecDeg: 64.83, w0Deg: 259.51, source: ROTATION_SOURCE_W0 },
  '606': { periodHours: 382.68, poleRaDeg: 36.41, poleDecDeg: 83.94, w0Deg: 186.5855, source: ROTATION_SOURCE_W0 },
});

/** Standardkatalog: Sonne, acht Planeten, Zwergplaneten (Ceres, Pluto) und 37 Monde. Reihenfolge: Eltern vor Kindern. */
const BODY_DEFINITIONS: readonly Omit<CelestialBodyDefinition, 'rotation'>[] = Object.freeze([
  { id: '10', name: 'Sonne', gm: 132712440041.93938, gmSource: `${HORIZONS}, Sonne`, radiusKm: 695700 },

  { id: '199', name: 'Merkur', gm: 22031.86855, gmSource: HORIZONS, radiusKm: 2439.4, parentId: '10' },
  { id: '299', name: 'Venus', gm: 324858.592, gmSource: HORIZONS, radiusKm: 6051.84, parentId: '10' },
  { id: '399', name: 'Erde', gm: 398600.435436, gmSource: `${HORIZONS} (nur Erde, ohne Mond)`, radiusKm: 6371.01, parentId: '10' },
  { id: '499', name: 'Mars', gm: 42828.375662, gmSource: HORIZONS, radiusKm: 3389.92, parentId: '10' },
  { id: '599', name: 'Jupiter', gm: 126686531.9, gmSource: `${HORIZONS} (nur Planet, ohne Monde)`, radiusKm: 69911, parentId: '10' },
  { id: '699', name: 'Saturn', gm: 37931206.234, gmSource: `${HORIZONS} (nur Planet, ohne Monde)`, radiusKm: 58232, parentId: '10' },
  {
    id: '799',
    name: 'Uranus',
    gm: 5793950.6103,
    gmSource: `${HORIZONS} (nur Planet, ohne Monde)`,
    radiusKm: 25362,
    parentId: '10',
  },
  {
    id: '899',
    name: 'Neptun',
    gm: 6835099.97,
    gmSource: `${HORIZONS} (nur Planet, ohne Monde)`,
    radiusKm: 24624,
    parentId: '10',
  },
  { id: '999', name: 'Pluto', gm: 869.326, gmSource: `${HORIZONS} (nur Pluto, ohne Charon; Brozović & Jacobson 2024)`, radiusKm: 1188.3, parentId: '10' },
  { id: '2000001', name: 'Ceres', gm: 62.6284, gmSource: `${HORIZONS}; JPL SBDB, phys-par (GM aus Dawn-Auswertung, Park et al. 2016)`, radiusKm: 469.7, parentId: '10' },

  { id: '301', name: 'Mond', gm: 4902.800066, gmSource: HORIZONS, radiusKm: 1737.4, semiMajorAxisKm: 384400, parentId: '399' },

  { id: '401', name: 'Phobos', gm: 0.0007087, gmSource: `${SSD_SATS} (MAR097)`, radiusKm: 11.08, semiMajorAxisKm: 9376, parentId: '499' },
  { id: '402', name: 'Deimos', gm: 0.0000962, gmSource: `${SSD_SATS} (MAR097)`, radiusKm: 6.2, semiMajorAxisKm: 23463, parentId: '499' },

  { id: '501', name: 'Io', gm: 5959.91547, gmSource: `${SSD_SATS} (JUP365)`, radiusKm: 1821.49, semiMajorAxisKm: 421700, parentId: '599' },
  { id: '502', name: 'Europa', gm: 3202.7121, gmSource: `${SSD_SATS} (JUP365)`, radiusKm: 1560.8, semiMajorAxisKm: 671034, parentId: '599' },
  { id: '503', name: 'Ganymed', gm: 9887.83275, gmSource: `${SSD_SATS} (JUP365)`, radiusKm: 2631.2, semiMajorAxisKm: 1070412, parentId: '599' },
  { id: '504', name: 'Kallisto', gm: 7179.2834, gmSource: `${SSD_SATS} (JUP365)`, radiusKm: 2410.3, semiMajorAxisKm: 1882709, parentId: '599' },
  { id: '505', name: 'Amalthea', gm: 0.16456, gmSource: `${SSD_SATS} (JUP365)`, radiusKm: 83.5, semiMajorAxisKm: 181366, parentId: '599' },
  { id: '506', name: 'Himalia', gm: 0.15155, gmSource: `${SSD_SATS} (JUP344)`, radiusKm: 85, semiMajorAxisKm: 11461000, parentId: '599' },
  { id: '514', name: 'Thebe', gm: 0.03015, gmSource: `${SSD_SATS} (JUP365)`, radiusKm: 49.3, semiMajorAxisKm: 221900, parentId: '599' },
  { id: '516', name: 'Metis', gm: 0.0025, gmSource: `${SSD_SATS} (JUP365)`, radiusKm: 21.5, semiMajorAxisKm: 127960, parentId: '599' },

  { id: '601', name: 'Mimas', gm: 2.50349, gmSource: `${SSD_SATS} (SAT441)`, radiusKm: 198.2, semiMajorAxisKm: 185539, parentId: '699' },
  { id: '602', name: 'Enceladus', gm: 7.21037, gmSource: `${SSD_SATS} (SAT441)`, radiusKm: 252.1, semiMajorAxisKm: 238042, parentId: '699' },
  { id: '603', name: 'Tethys', gm: 41.21353, gmSource: `${SSD_SATS} (SAT441)`, radiusKm: 531.1, semiMajorAxisKm: 294619, parentId: '699' },
  { id: '604', name: 'Dione', gm: 73.11607, gmSource: `${SSD_SATS} (SAT441)`, radiusKm: 561.4, semiMajorAxisKm: 377396, parentId: '699' },
  { id: '605', name: 'Rhea', gm: 153.94175, gmSource: `${SSD_SATS} (SAT441)`, radiusKm: 763.5, semiMajorAxisKm: 527108, parentId: '699' },
  { id: '606', name: 'Titan', gm: 8978.1371, gmSource: `${SSD_SATS} (SAT441)`, radiusKm: 2574.76, semiMajorAxisKm: 1221870, parentId: '699' },
  { id: '607', name: 'Hyperion', gm: 0.37049, gmSource: `${SSD_SATS} (SAT441)`, radiusKm: 135, semiMajorAxisKm: 1481010, parentId: '699' },
  { id: '608', name: 'Iapetus', gm: 120.51511, gmSource: `${SSD_SATS} (SAT441)`, radiusKm: 734.3, semiMajorAxisKm: 3561300, parentId: '699' },
  { id: '609', name: 'Phoebe', gm: 0.55479, gmSource: `${SSD_SATS} (SAT441)`, radiusKm: 106.5, semiMajorAxisKm: 12947920, parentId: '699' },
  { id: '610', name: 'Janus', gm: 0.12662, gmSource: `${SSD_SATS} (SAT415)`, radiusKm: 89.2, semiMajorAxisKm: 151460, parentId: '699' },
  { id: '611', name: 'Epimetheus', gm: 0.03514, gmSource: `${SSD_SATS} (SAT415)`, radiusKm: 58.2, semiMajorAxisKm: 151422, parentId: '699' },
  { id: '612', name: 'Helene', gm: 0.00048, gmSource: `${SSD_SATS} (SAT441)`, radiusKm: 18, semiMajorAxisKm: 377400, parentId: '699' },
  { id: '615', name: 'Atlas', gm: 0.00037, gmSource: `${SSD_SATS} (SAT415)`, radiusKm: 15.1, semiMajorAxisKm: 137670, parentId: '699' },
  { id: '616', name: 'Prometheus', gm: 0.01071, gmSource: `${SSD_SATS} (SAT415)`, radiusKm: 43.1, semiMajorAxisKm: 139380, parentId: '699' },
  { id: '617', name: 'Pandora', gm: 0.00926, gmSource: `${SSD_SATS} (SAT415)`, radiusKm: 40.6, semiMajorAxisKm: 141700, parentId: '699' },
  { id: '618', name: 'Pan', gm: 0.00028, gmSource: `${SSD_SATS} (SAT415)`, radiusKm: 14, semiMajorAxisKm: 133584, parentId: '699' },

  { id: '701', name: 'Ariel', gm: 83.5, gmSource: `${SSD_SATS} (URA111)`, radiusKm: 578.9, semiMajorAxisKm: 190900, parentId: '799' },
  { id: '702', name: 'Umbriel', gm: 85.1, gmSource: `${SSD_SATS} (URA111)`, radiusKm: 584.7, semiMajorAxisKm: 266000, parentId: '799' },
  { id: '703', name: 'Titania', gm: 226.9, gmSource: `${SSD_SATS} (URA111)`, radiusKm: 788.9, semiMajorAxisKm: 435910, parentId: '799' },
  { id: '704', name: 'Oberon', gm: 205.3, gmSource: `${SSD_SATS} (URA111)`, radiusKm: 761.4, semiMajorAxisKm: 583520, parentId: '799' },
  { id: '705', name: 'Miranda', gm: 4.3, gmSource: `${SSD_SATS} (URA111)`, radiusKm: 235.8, semiMajorAxisKm: 129390, parentId: '799' },

  { id: '801', name: 'Triton', gm: 1428.49546, gmSource: `${SSD_SATS} (NEP097)`, radiusKm: 1352.6, semiMajorAxisKm: 354759, parentId: '899' },
  {
    id: '802',
    name: 'Nereid',
    gm: null,
    gmSource: 'Kein zuverlässiger GM-Wert: JPL SSD (NEP101) und Horizons führen GM als "n.a." bzw. 0',
    radiusKm: 170,
    semiMajorAxisKm: 5513400, parentId: '899',
  },

  { id: '901', name: 'Charon', gm: 106.1, gmSource: `${SSD_SATS} (PLU060)`, radiusKm: 606, semiMajorAxisKm: 19591, parentId: '999' },
  { id: '902', name: 'Nix', gm: 0.0015, gmSource: `${SSD_SATS} (PLU060)`, radiusKm: 18, semiMajorAxisKm: 48694, parentId: '999' },
  { id: '903', name: 'Hydra', gm: 0.002, gmSource: `${SSD_SATS} (PLU060)`, radiusKm: 18.5, semiMajorAxisKm: 64738, parentId: '999' },
]);

/** Standardkatalog: Sonne, acht Planeten, Zwergplaneten (Ceres, Pluto) und 37 Monde. Reihenfolge: Eltern vor Kindern. */
export const DEFAULT_BODY_DEFINITIONS: readonly CelestialBodyDefinition[] = Object.freeze(
  BODY_DEFINITIONS.map((definition) => {
    const rotation = ROTATIONS[definition.id];
    return Object.freeze(rotation === undefined ? { ...definition } : { ...definition, rotation });
  }),
);

/** Veränderbarer, validierender Katalog von Himmelskörpern. */
export class CelestialBodyCatalog {
  private readonly byId = new Map<string, CelestialBodyDefinition>();

  constructor(definitions: readonly CelestialBodyDefinition[] = DEFAULT_BODY_DEFINITIONS) {
    for (const definition of definitions) this.add(definition);
  }

  /** Fügt einen Körper hinzu. Der Eltern-Körper (falls angegeben) muss bereits enthalten sein. */
  add(definition: CelestialBodyDefinition): this {
    if (!/^-?\d+$/.test(definition.id)) throw new RangeError(`Ungültige Körper-ID "${definition.id}".`);
    if (this.byId.has(definition.id)) throw new RangeError(`Körper ${definition.id} ist bereits im Katalog.`);
    if (definition.name.trim() === '') throw new RangeError(`Körper ${definition.id} braucht einen Namen.`);
    if (definition.gm !== null && !(Number.isFinite(definition.gm) && definition.gm >= 0)) {
      throw new RangeError(`Ungültiger GM-Wert für ${definition.name}: ${definition.gm}`);
    }
    if (definition.radiusKm !== undefined && !(Number.isFinite(definition.radiusKm) && definition.radiusKm > 0)) {
      throw new RangeError(`Ungültiger Radius für ${definition.name}: ${definition.radiusKm}`);
    }
    if (definition.parentId !== undefined && !this.byId.has(definition.parentId)) {
      throw new RangeError(`Eltern-Körper ${definition.parentId} von ${definition.name} fehlt im Katalog.`);
    }
    this.byId.set(definition.id, Object.freeze({ ...definition }));
    return this;
  }

  /** Entfernt einen Körper. Körper mit Kindern können nicht entfernt werden. */
  remove(id: string): boolean {
    for (const other of this.byId.values()) {
      if (other.parentId === id) throw new RangeError(`Körper ${id} hat Kind ${other.id} und kann nicht entfernt werden.`);
    }
    return this.byId.delete(id);
  }

  has(id: string): boolean {
    return this.byId.has(id);
  }

  get(id: string): CelestialBodyDefinition | undefined {
    return this.byId.get(id);
  }

  definitions(): CelestialBodyDefinition[] {
    return [...this.byId.values()];
  }

  /** Teilkatalog mit den angegebenen IDs und allen ihren Vorfahren (in Katalogreihenfolge). */
  subset(ids: readonly string[]): CelestialBodyCatalog {
    const wanted = new Set<string>();
    for (const id of ids) {
      let current = this.byId.get(id);
      if (!current) throw new RangeError(`Körper ${id} ist nicht im Katalog.`);
      while (current) {
        wanted.add(current.id);
        current = current.parentId === undefined ? undefined : this.byId.get(current.parentId);
      }
    }
    return new CelestialBodyCatalog(this.definitions().filter((d) => wanted.has(d.id)));
  }
}

export const DEFAULT_CATALOG = new CelestialBodyCatalog();
