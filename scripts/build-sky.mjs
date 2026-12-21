// Erzeugt die Sterndaten und die Sternbildlinien für den Sternenhimmel.
// Sterne: HYG-Like aus AT-HYG v3.2 (CC BY-SA 4.0, Codeberg astronexus/hyg), Sterne bis MAX_MAGNITUDE.
// Sternbildlinien: d3-celestial (BSD-3-Clause, ofrohn).
// Ergebnis: public/data/stars.json und public/data/constellations.json.
// Aufruf: npm run sky
import { mkdir, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const STARS_URL =
  'https://codeberg.org/api/v1/repos/astronexus/hyg/media/data/athyg_v3/hyglike_from_athyg_v32.csv.gz';
const LINES_URL = 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.lines.json';
const STARS_OUT = new URL('../public/data/stars.json', import.meta.url);
const CONSTELLATIONS_OUT = new URL('../public/data/constellations.json', import.meta.url);

const MAX_MAGNITUDE = 8;

const NAMES = {
  And: 'Andromeda', Ant: 'Antlia', Aps: 'Apus', Aqr: 'Aquarius', Aql: 'Aquila', Ara: 'Ara', Ari: 'Aries',
  Aur: 'Auriga', Boo: 'Boötes', Cae: 'Caelum', Cam: 'Camelopardalis', Cnc: 'Cancer', CVn: 'Canes Venatici',
  CMa: 'Canis Major', CMi: 'Canis Minor', Cap: 'Capricornus', Car: 'Carina', Cas: 'Cassiopeia', Cen: 'Centaurus',
  Cep: 'Cepheus', Cet: 'Cetus', Cha: 'Chamaeleon', Cir: 'Circinus', Col: 'Columba', Com: 'Coma Berenices',
  CrA: 'Corona Australis', CrB: 'Corona Borealis', Crv: 'Corvus', Crt: 'Crater', Cru: 'Crux', Cyg: 'Cygnus',
  Del: 'Delphinus', Dor: 'Dorado', Dra: 'Draco', Equ: 'Equuleus', Eri: 'Eridanus', For: 'Fornax', Gem: 'Gemini',
  Gru: 'Grus', Her: 'Hercules', Hor: 'Horologium', Hya: 'Hydra', Hyi: 'Hydrus', Ind: 'Indus', Lac: 'Lacerta',
  Leo: 'Leo', LMi: 'Leo Minor', Lep: 'Lepus', Lib: 'Libra', Lup: 'Lupus', Lyn: 'Lynx', Lyr: 'Lyra', Men: 'Mensa',
  Mic: 'Microscopium', Mon: 'Monoceros', Mus: 'Musca', Nor: 'Norma', Oct: 'Octans', Oph: 'Ophiuchus',
  Ori: 'Orion', Pav: 'Pavo', Peg: 'Pegasus', Per: 'Perseus', Phe: 'Phoenix', Pic: 'Pictor', Psc: 'Pisces',
  PsA: 'Piscis Austrinus', Pup: 'Puppis', Pyx: 'Pyxis', Ret: 'Reticulum', Sge: 'Sagitta', Sgr: 'Sagittarius',
  Sco: 'Scorpius', Scl: 'Sculptor', Sct: 'Scutum', Ser: 'Serpens', Sex: 'Sextans', Tau: 'Taurus',
  Tel: 'Telescopium', Tri: 'Triangulum', TrA: 'Triangulum Australe', Tuc: 'Tucana', UMa: 'Ursa Major',
  UMi: 'Ursa Minor', Vel: 'Vela', Vir: 'Virgo', Vol: 'Volans', Vul: 'Vulpecula',
};

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

/** Zerlegt eine CSV-Zeile; Felder in Anführungszeichen dürfen Kommas enthalten. */
function splitCsvLine(line) {
  return line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((field) => field.replace(/,$/, '').replace(/^"|"$/g, ''));
}

/** Liest RA (Stunden), Dez (Grad) und Helligkeit; Sonne (id 0) und Sterne ohne Helligkeit entfallen. */
function parseStars(text) {
  const [header, ...rows] = text.split('\n');
  const columns = splitCsvLine(header.trim());
  const at = (name) => columns.indexOf(name);
  const [idCol, raCol, decCol, magCol] = ['id', 'ra', 'dec', 'mag'].map(at);
  if (idCol < 0 || raCol < 0 || decCol < 0 || magCol < 0) throw new Error('Spalten id/ra/dec/mag fehlen');

  const stars = [];
  for (const row of rows) {
    if (row.trim() === '') continue;
    const fields = splitCsvLine(row.trim());
    const id = Number(fields[idCol]);
    const mag = Number(fields[magCol]);
    if (id === 0 || fields[magCol] === '' || !Number.isFinite(mag) || mag > MAX_MAGNITUDE) continue;
    stars.push([round(Number(fields[raCol]) * 15, 4), round(Number(fields[decCol]), 4), round(mag, 2)]);
  }
  return stars;
}

async function fetchStars() {
  const text = gunzipSync(await download(STARS_URL)).toString('utf8');
  return parseStars(text);
}

async function fetchConstellations() {
  const data = JSON.parse((await download(LINES_URL)).toString('utf8'));
  const byId = new Map();
  for (const feature of data.features) {
    const name = NAMES[feature.id];
    if (!name) throw new Error(`Kein Name für Sternbild ${feature.id}`);
    const entry = byId.get(feature.id) ?? { id: feature.id, name, lines: [] };
    for (const line of feature.geometry.coordinates) {
      entry.lines.push(line.map(([ra, dec]) => [round(ra, 4), round(dec, 4)]));
    }
    byId.set(feature.id, entry);
  }
  if (byId.size !== 88) throw new Error(`88 Sternbilder erwartet, ${byId.size} gefunden`);
  return [...byId.values()];
}

const stars = await fetchStars();
const constellations = await fetchConstellations();

await mkdir(new URL('./', STARS_OUT), { recursive: true });
await writeFile(STARS_OUT, `${JSON.stringify(stars)}\n`);
await writeFile(CONSTELLATIONS_OUT, `${JSON.stringify(constellations)}\n`);
console.log(`${stars.length} Sterne bis Helligkeit ${MAX_MAGNITUDE}: public/data/stars.json`);
console.log(`${constellations.length} Sternbilder: public/data/constellations.json`);
