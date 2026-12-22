// Lädt die Zustände aller Katalogkörper für jeden Monatsersten (00:00 UTC) im Bereich MONTH_FIRST bis MONTH_LAST
// von JPL Horizons und schreibt je Monat eine Datei public/data/months/jjjj-mm.json (Snapshot-Format, kompakt).
// Fehlt für einen Monat auch nur ein Körper, wird der Monat verworfen. Vorhandene Dateien werden übersprungen.
// Aufruf: npm run months (Neuerzeugung siehe Skill .opencode/skills/monatsdaten/SKILL.md)
import { access, mkdir, writeFile } from 'node:fs/promises';
import {
  DEFAULT_CATALOG,
  HORIZONS_API_URL,
  HorizonsClient,
  epochFromUtc,
  epochToJulianDateTdb,
} from '../engine/dist/index.js';

const OUTPUT_DIR = new URL('../public/data/months/', import.meta.url);
const MONTH_FIRST = { year: 1972, month: 2 };
const MONTH_LAST = { year: 2050, month: 1 };

function monthsInRange() {
  const months = [];
  for (let y = MONTH_FIRST.year, m = MONTH_FIRST.month; y < MONTH_LAST.year || (y === MONTH_LAST.year && m <= MONTH_LAST.month); ) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    months.push({ key, epoch: epochFromUtc(new Date(Date.UTC(y, m - 1, 1))) });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return months;
}

async function exists(url) {
  try {
    await access(url);
    return true;
  } catch {
    return false;
  }
}

const all = monthsInRange();
const pending = [];
for (const month of all) {
  if (!(await exists(new URL(`${month.key}.json`, OUTPUT_DIR)))) pending.push(month);
}
const ids = DEFAULT_CATALOG.definitions().map((d) => d.id);
console.log(`${all.length} Monate im Bereich, ${pending.length} fehlen. ${ids.length} Körper.`);
if (pending.length === 0) process.exit(0);

const client = new HorizonsClient({ maxConcurrency: 4, requestTimeoutMs: 120_000 });
const epochs = pending.map((m) => m.epoch);
/** Körper-ID → Zustände in der Reihenfolge von `pending`, `null` bei fehlender Ephemeride. */
const series = new Map();
let done = 0;
await Promise.all(
  ids.map(async (id) => {
    try {
      series.set(id, await client.getStateVectorSeries(id, epochs));
    } catch (error) {
      console.warn(`Körper ${id}: ${error.message}`);
      series.set(id, null);
    }
    done += 1;
    console.log(`${done}/${ids.length} Körper geladen (${id})`);
  }),
);

await mkdir(OUTPUT_DIR, { recursive: true });
const dropped = [];
let written = 0;
for (const [index, month] of pending.entries()) {
  const missing = ids.filter((id) => !series.get(id)?.[index]);
  if (missing.length > 0) {
    dropped.push(`${month.key} (fehlend: ${missing.join(', ')})`);
    continue;
  }
  const states = ids.map((id) => {
    const s = series.get(id)[index];
    return {
      id,
      position: [s.position.x, s.position.y, s.position.z],
      velocity: [s.velocity.x, s.velocity.y, s.velocity.z],
    };
  });
  const file = {
    source: HORIZONS_API_URL,
    frame: 'Ekliptik J2000, Baryzentrum des Sonnensystems, km und km/s',
    jdTdb: epochToJulianDateTdb(month.epoch),
    tdbSecondsSinceJ2000: month.epoch.tdbSecondsSinceJ2000,
    states,
  };
  await writeFile(new URL(`${month.key}.json`, OUTPUT_DIR), `${JSON.stringify(file)}\n`);
  written += 1;
}

console.log(`${written} Monatsdateien geschrieben: public/data/months/`);
if (dropped.length > 0) {
  console.warn(`${dropped.length} Monate verworfen:\n  ${dropped.join('\n  ')}`);
  process.exitCode = 1;
}
