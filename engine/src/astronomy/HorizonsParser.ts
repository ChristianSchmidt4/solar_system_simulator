import { HorizonsApiError, HorizonsNoEphemerisError, HorizonsParseError, HorizonsTargetError } from './HorizonsErrors.js';

/** Eine Datenzeile der Horizons-Vektortabelle (VEC_TABLE=2, CSV). */
export interface HorizonsVectorRow {
  /** Julianisches Datum in der Zeitskala der Antwort (TDB oder UT). */
  readonly julianDate: number;
  /** Kalenderdatum exakt wie von Horizons ausgegeben. */
  readonly calendarDate: string;
  /** km */
  readonly position: readonly [number, number, number];
  /** km/s */
  readonly velocity: readonly [number, number, number];
}

export interface HorizonsVectorTable {
  readonly timeScale: 'TDB' | 'UT';
  readonly rows: readonly HorizonsVectorRow[];
  /** Name und ID des Ziels laut Antwort, z. B. "Earth (399)". */
  readonly targetName?: string;
  readonly targetId?: string;
}

/** Äußere JSON-Hülle der Horizons-API (`format=json`). */
export interface HorizonsJsonEnvelope {
  result?: unknown;
  error?: unknown;
  message?: unknown;
}

const SOE = '$$SOE';
const EOE = '$$EOE';

function snippet(text: string, max = 300): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  return compact.length > max ? `${compact.slice(0, max)}…` : compact;
}

/**
 * Wertet die JSON-Hülle aus und liefert den Ergebnistext.
 * Horizons meldet Fehler häufig mit HTTP 200 und einem `error`-Feld.
 */
export function extractResultText(envelope: HorizonsJsonEnvelope, bodyId: string): string {
  if (typeof envelope.error === 'string' && envelope.error.length > 0) {
    throw classifyHorizonsMessage(envelope.error, bodyId);
  }
  if (typeof envelope.message === 'string' && typeof envelope.result !== 'string') {
    throw new HorizonsApiError(`Horizons-Fehler: ${snippet(envelope.message)}`);
  }
  if (typeof envelope.result !== 'string') {
    throw new HorizonsParseError('Horizons-Antwort enthält kein Textfeld "result".');
  }
  return envelope.result;
}

/** Ordnet eine Fehlermeldung von Horizons einer spezifischen Fehlerklasse zu. */
export function classifyHorizonsMessage(message: string, bodyId: string): HorizonsApiError {
  if (/No ephemeris for target/i.test(message)) {
    return new HorizonsNoEphemerisError(bodyId, `Keine Ephemeride für Körper ${bodyId}: ${snippet(message)}`);
  }
  if (/No matches found|Multiple (major-)?bod(y|ies)|Ambiguous target|out of bounds/i.test(message)) {
    return new HorizonsTargetError(bodyId, `Ungültiges oder mehrdeutiges Ziel ${bodyId}: ${snippet(message)}`);
  }
  return new HorizonsApiError(`Horizons-Fehler für Körper ${bodyId}: ${snippet(message)}`);
}

function parseNumber(token: string, column: string, line: string): number {
  const value = Number(token);
  if (token.length === 0 || !Number.isFinite(value)) {
    throw new HorizonsParseError(`Ungültiger Zahlenwert "${token}" in Spalte ${column}: ${snippet(line, 160)}`);
  }
  return value;
}

/**
 * Parst die Vektortabelle zwischen `$$SOE` und `$$EOE`.
 * Die Spaltenreihenfolge wird aus der Kopfzeile gelesen, Metadaten (Ursprung, Bezugssystem,
 * Einheiten, Zeitskala) werden gegen die Anforderungen der Engine geprüft.
 */
export function parseHorizonsVectorResult(text: string, bodyId: string): HorizonsVectorTable {
  const soe = text.indexOf(SOE);
  const eoe = text.indexOf(EOE);
  if (soe < 0 || eoe < 0 || eoe < soe) {
    const trimmed = text.trim();
    throw classifyOrParseFailure(trimmed, bodyId);
  }

  const preamble = text.slice(0, soe);
  const body = text.slice(soe + SOE.length, eoe);

  const headerLine = findHeaderLine(preamble);
  if (headerLine === undefined) throw new HorizonsParseError('Spaltenkopf der Vektortabelle nicht gefunden.');
  const columns = headerLine.split(',').map((c) => c.trim());
  const index = (name: string): number => {
    const i = columns.findIndex((c) => c === name);
    if (i < 0) throw new HorizonsParseError(`Spalte ${name} fehlt in der Horizons-Antwort: ${columns.join(', ')}`);
    return i;
  };
  const jdColumn = columns.findIndex((c) => /^JD(TDB|UT)$/.test(c));
  if (jdColumn < 0) throw new HorizonsParseError(`Keine JD-Spalte in der Horizons-Antwort: ${columns.join(', ')}`);
  const timeScale = columns[jdColumn] === 'JDTDB' ? 'TDB' : 'UT';
  const [ix, iy, iz, ivx, ivy, ivz] = ['X', 'Y', 'Z', 'VX', 'VY', 'VZ'].map(index) as [
    number, number, number, number, number, number,
  ];
  const calendarColumn = columns.findIndex((c) => c.startsWith('Calendar Date'));

  validateMetadata(preamble);
  const target = /Target body name:\s*(.+?)\s*(?:\{|$)/m.exec(preamble)?.[1];
  const targetId = target === undefined ? undefined : /\((-?\d+)\)\s*$/.exec(target)?.[1];

  const rows: HorizonsVectorRow[] = [];
  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0) continue;
    const cells = line.split(',').map((c) => c.trim());
    const needed = Math.max(jdColumn, ix, iy, iz, ivx, ivy, ivz) + 1;
    if (cells.length < needed) {
      throw new HorizonsParseError(`Datenzeile hat zu wenige Spalten (${cells.length} < ${needed}): ${snippet(line, 160)}`);
    }
    rows.push({
      julianDate: parseNumber(cells[jdColumn]!, columns[jdColumn]!, line),
      calendarDate: calendarColumn >= 0 ? (cells[calendarColumn] ?? '') : '',
      position: [
        parseNumber(cells[ix]!, 'X', line),
        parseNumber(cells[iy]!, 'Y', line),
        parseNumber(cells[iz]!, 'Z', line),
      ],
      velocity: [
        parseNumber(cells[ivx]!, 'VX', line),
        parseNumber(cells[ivy]!, 'VY', line),
        parseNumber(cells[ivz]!, 'VZ', line),
      ],
    });
  }
  if (rows.length === 0) throw new HorizonsParseError('Zwischen $$SOE und $$EOE stehen keine Datenzeilen.');

  return { timeScale, rows, targetName: target, targetId };
}

function findHeaderLine(preamble: string): string | undefined {
  const lines = preamble.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/^\s*JD(TDB|UT)\b/.test(lines[i]!)) return lines[i];
  }
  return undefined;
}

function validateMetadata(preamble: string): void {
  const center = /Center body name:\s*(.+?)\s*(?:\{|$)/m.exec(preamble)?.[1];
  if (center !== undefined && !/Solar System Barycenter \(0\)/i.test(center)) {
    throw new HorizonsParseError(`Unerwarteter Ursprung "${center}", erwartet wird das Sonnensystem-Baryzentrum.`);
  }
  const frame = /Reference frame\s*:\s*(.+)$/m.exec(preamble)?.[1]?.trim();
  if (frame !== undefined && !/^Ecliptic of J2000\.0/i.test(frame)) {
    throw new HorizonsParseError(`Unerwartetes Bezugssystem "${frame}", erwartet wird die Ekliptik J2000.`);
  }
  const units = /Output units\s*:\s*(.+)$/m.exec(preamble)?.[1]?.trim();
  if (units !== undefined && units !== 'KM-S') {
    throw new HorizonsParseError(`Unerwartete Einheiten "${units}", erwartet wird KM-S.`);
  }
  const outputType = /Output type\s*:\s*(.+)$/m.exec(preamble)?.[1]?.trim();
  if (outputType !== undefined && !/GEOMETRIC/i.test(outputType)) {
    throw new HorizonsParseError(`Unerwarteter Ausgabetyp "${outputType}", erwartet werden geometrische Zustände.`);
  }
}

function classifyOrParseFailure(text: string, bodyId: string): Error {
  if (/No ephemeris for target/i.test(text) || /No matches found|Multiple (major-)?bod|Ambiguous/i.test(text)) {
    return classifyHorizonsMessage(text, bodyId);
  }
  return new HorizonsParseError(
    `Antwort enthält keinen Datenblock zwischen ${SOE} und ${EOE}: ${snippet(text)}`,
  );
}
