// Lädt einmalig die Anfangszustände aller Katalogkörper von JPL Horizons und legt sie als statisches
// Asset ab. Die Anfangszustände gelten immer für J2000.0 (JD 2451545.0 TDB, 01.01.2000).
// Aufruf: npm run snapshot
import { mkdir, writeFile } from 'node:fs/promises';
import {
  DEFAULT_CATALOG,
  HORIZONS_API_URL,
  HorizonsClient,
  epochFromTdbSeconds,
  epochToJulianDateTdb,
} from '../engine/dist/index.js';

const OUTPUT = new URL('../public/data/snapshot.json', import.meta.url);
const EPOCH = epochFromTdbSeconds(0);

const client = new HorizonsClient({ cache: true, log: (message, details) => console.log(message, details) });
const ids = DEFAULT_CATALOG.definitions().map((d) => d.id);
console.log(`Lade ${ids.length} Körper für J2000.0 (JD ${epochToJulianDateTdb(EPOCH)} TDB) …`);

const set = await client.getStateVectors(ids, EPOCH, { onMissingEphemeris: 'skip' });
for (const [id, failure] of set.failures) console.warn(`Ohne Ephemeride übersprungen: ${id} (${failure.message})`);

const snapshot = {
  source: HORIZONS_API_URL,
  frame: 'Ekliptik J2000, Baryzentrum des Sonnensystems, km und km/s',
  jdTdb: epochToJulianDateTdb(set.epoch),
  tdbSecondsSinceJ2000: set.epoch.tdbSecondsSinceJ2000,
  states: [...set.states.values()].map((s) => ({
    id: s.bodyId,
    position: [s.position.x, s.position.y, s.position.z],
    velocity: [s.velocity.x, s.velocity.y, s.velocity.z],
  })),
};

await mkdir(new URL('./', OUTPUT), { recursive: true });
await writeFile(OUTPUT, `${JSON.stringify(snapshot, null, 1)}\n`);
console.log(`${snapshot.states.length} Zustände geschrieben: public/data/snapshot.json`);
