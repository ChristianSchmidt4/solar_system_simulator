import type { Vec3 } from '../math/Vector3.js';
import { frozenVec3 } from '../math/Vector3.js';
import type { HorizonsStateVector } from '../models/StateVectorResult.js';
import { epochToJulianDateTdb, epochToUtc, toEpoch } from '../time/Epoch.js';
import type { Epoch, TimeInput } from '../time/Epoch.js';
import { formatJulianDateTdb } from '../time/JulianDateFormat.js';
import { Semaphore } from '../util/Semaphore.js';
import { DEFAULT_CATALOG, type CelestialBodyCatalog } from './CelestialBodyCatalog.js';
import {
  HorizonsApiError,
  HorizonsError,
  HorizonsNetworkError,
  HorizonsNoEphemerisError,
  HorizonsParseError,
  HorizonsTimeMismatchError,
} from './HorizonsErrors.js';
import { extractResultText, parseHorizonsVectorResult } from './HorizonsParser.js';
import type { HorizonsJsonEnvelope, HorizonsVectorTable } from './HorizonsParser.js';

export const HORIZONS_API_URL = 'https://ssd.jpl.nasa.gov/api/horizons.api';

/**
 * Maximal zulässige Abweichung zwischen angefragtem und zurückgegebenem JD. Horizons gibt das JD mit
 * 9 Nachkommastellen aus (Rundung ≤ 5e-10 d); dazu kommt die Doppelpräzisions-Auflösung bei JD ≈ 2,45e6
 * (≈ 4,7e-10 d). 2e-9 d entsprechen ≈ 0,17 ms.
 */
const JD_TOLERANCE_DAYS = 2e-9;

/**
 * Höchstzahl an Zeitpunkten pro Anfrage in {@link HorizonsClient.getStateVectorSeries}. Horizons beantwortet
 * längere Zeitlisten ohne Fehlermeldung nur teilweise (gemessen: 80 von 100 Zeilen).
 */
export const SERIES_CHUNK_SIZE = 50;

export type FetchLike = (input: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  text(): Promise<string>;
}>;

export interface HorizonsClientOptions {
  /** Standard: globales `fetch`. */
  readonly fetch?: FetchLike;
  readonly baseUrl?: string;
  /** Maximale Zahl gleichzeitiger HTTP-Anfragen. Standard: 4. */
  readonly maxConcurrency?: number;
  /** Zusätzliche Versuche nach einem temporären Fehler. Standard: 3. */
  readonly maxRetries?: number;
  /** Basiswartezeit der exponentiellen Verzögerung in ms (Verdopplung je Versuch). Standard: 500. */
  readonly retryBaseDelayMs?: number;
  /** Obergrenze der Wartezeit zwischen Versuchen in ms. Standard: 10 000. */
  readonly retryMaxDelayMs?: number;
  /** Zeitlimit pro HTTP-Anfrage in ms. Standard: 30 000. */
  readonly requestTimeoutMs?: number;
  /** In-Memory-Cache für identische (Körper, Zeitpunkt)-Anfragen. Standard: aus. */
  readonly cache?: boolean;
  /** Ersetzbare Wartefunktion (für Tests). */
  readonly sleep?: (ms: number) => Promise<void>;
  /** Körperkatalog für `getSolarSystemState`. Standard: {@link DEFAULT_CATALOG}. */
  readonly catalog?: CelestialBodyCatalog;
  /** Lesbare Protokollausgabe: Kopf der Abfrage und Ergebnisblock als Array. Standard: aus. */
  readonly log?: (message: string, details?: unknown) => void;
}

export interface GetStatesOptions {
  /**
   * Verhalten, wenn für einen Körper keine Ephemeride existiert:
   * `throw` (Standard) bricht ab, `skip` lässt den Körper aus und meldet ihn in `failures`.
   * Netzwerk- und Formatfehler führen immer zum Abbruch.
   */
  readonly onMissingEphemeris?: 'throw' | 'skip';
  readonly signal?: AbortSignal;
}

/** Zustände mehrerer Körper zu einem gemeinsamen Zeitpunkt. */
export interface StateVectorSet {
  readonly epoch: Epoch;
  readonly states: ReadonlyMap<string, HorizonsStateVector>;
  /** Körper, für die keine Ephemeride verfügbar war (nur bei `onMissingEphemeris: 'skip'`). */
  readonly failures: ReadonlyMap<string, HorizonsNoEphemerisError>;
}

const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

type AttemptResult =
  | { readonly ok: true; readonly body: string }
  | { readonly ok: false; readonly error: unknown; readonly status?: number; readonly retryAfterMs?: number };

/**
 * Client für die JPL-Horizons-API (Vektortabellen).
 *
 * Fest verwendete Parameter: EPHEM_TYPE=VECTORS, CENTER=500@0 (Baryzentrum), REF_PLANE=ECLIPTIC,
 * REF_SYSTEM=ICRF, OUT_UNITS=KM-S, VEC_TABLE=2, VEC_CORR=NONE, CSV_FORMAT=YES.
 * Zeitpunkte werden als TDB-Julianisches Datum über `TLIST` angefragt (diskrete Zeitliste statt
 * Zeitbereich), damit der Zustand exakt zum gewünschten Zeitpunkt gilt.
 */
export class HorizonsClient {
  private readonly fetchImpl: FetchLike;
  private readonly baseUrl: string;
  private readonly semaphore: Semaphore;
  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;
  private readonly retryMaxDelayMs: number;
  private readonly requestTimeoutMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly cache: Map<string, Promise<HorizonsStateVector>> | null;
  private readonly catalog: CelestialBodyCatalog;
  private readonly log: ((message: string, details?: unknown) => void) | undefined;

  constructor(options: HorizonsClientOptions = {}) {
    const fetchImpl =
      options.fetch ??
      (typeof fetch === 'function' ? ((input, init) => fetch(input, init)) as FetchLike : undefined);
    if (!fetchImpl) throw new HorizonsError('Keine fetch-Implementierung verfügbar (Node.js ≥ 18 erforderlich).');
    this.fetchImpl = fetchImpl;
    this.baseUrl = options.baseUrl ?? HORIZONS_API_URL;
    this.semaphore = new Semaphore(options.maxConcurrency ?? 4);
    this.maxRetries = options.maxRetries ?? 3;
    this.retryBaseDelayMs = options.retryBaseDelayMs ?? 500;
    this.retryMaxDelayMs = options.retryMaxDelayMs ?? 10_000;
    this.requestTimeoutMs = options.requestTimeoutMs ?? 30_000;
    this.sleep = options.sleep ?? defaultSleep;
    this.cache = options.cache ? new Map() : null;
    this.catalog = options.catalog ?? DEFAULT_CATALOG;
    this.log = options.log;
    if (!Number.isInteger(this.maxRetries) || this.maxRetries < 0) {
      throw new RangeError('maxRetries muss eine ganze Zahl ≥ 0 sein.');
    }
  }

  /**
   * Lädt den Zustandsvektor eines Körpers.
   * `timestamp`: `Date` wird als UTC interpretiert und nach TDB umgerechnet, `Epoch` gilt als TDB.
   */
  async getStateVector(bodyId: string, timestamp: TimeInput, signal?: AbortSignal): Promise<HorizonsStateVector> {
    validateBodyId(bodyId);
    const epoch = toEpoch(timestamp);
    this.logHeader(epoch, [bodyId]);
    const state = await this.loadState(bodyId, epoch, signal);
    this.logResults(epoch, [bodyId], new Map([[bodyId, state]]), new Map());
    return state;
  }

  /**
   * Lädt mehrere Zustandsvektoren zu einem gemeinsamen Zeitpunkt. Die von Horizons zurückgegebenen
   * Zeitpunkte werden geprüft und müssen für alle Körper übereinstimmen.
   */
  async getStateVectors(
    bodyIds: readonly string[],
    timestamp: TimeInput,
    options: GetStatesOptions = {},
  ): Promise<StateVectorSet> {
    const unique = [...new Set(bodyIds)];
    if (unique.length === 0) throw new RangeError('Mindestens ein Körper muss angefragt werden.');
    unique.forEach(validateBodyId);
    const epoch = toEpoch(timestamp);
    this.logHeader(epoch, unique);

    type Outcome =
      | { readonly id: string; readonly state: HorizonsStateVector }
      | { readonly id: string; readonly error: HorizonsNoEphemerisError };
    const outcomes = await Promise.all(
      unique.map(async (id): Promise<Outcome> => {
        try {
          return { id, state: await this.loadState(id, epoch, options.signal) };
        } catch (error) {
          if (options.onMissingEphemeris === 'skip' && error instanceof HorizonsNoEphemerisError) {
            return { id, error };
          }
          throw error;
        }
      }),
    );

    const states = new Map<string, HorizonsStateVector>();
    const failures = new Map<string, HorizonsNoEphemerisError>();
    for (const outcome of outcomes) {
      if ('state' in outcome) states.set(outcome.id, outcome.state);
      else failures.set(outcome.id, outcome.error);
    }
    if (states.size === 0) {
      throw new HorizonsNoEphemerisError(unique.join(','), 'Für keinen der angefragten Körper existiert eine Ephemeride.');
    }

    const reference = [...states.values()][0]!;
    for (const state of states.values()) {
      if (Math.abs(state.returnedJulianDateTdb - reference.returnedJulianDateTdb) > JD_TOLERANCE_DAYS) {
        throw new HorizonsTimeMismatchError(
          `Zeitpunkte stimmen nicht überein: ${reference.bodyId} bei JD ${reference.returnedJulianDateTdb}, ` +
            `${state.bodyId} bei JD ${state.returnedJulianDateTdb}.`,
        );
      }
    }
    this.logResults(epoch, unique, states, failures);
    return { epoch, states, failures };
  }

  /** Lädt den Anfangszustand aller Körper des Katalogs (oder der übergebenen IDs). */
  getSolarSystemState(
    timestamp: TimeInput,
    options: GetStatesOptions & { readonly bodyIds?: readonly string[] } = {},
  ): Promise<StateVectorSet> {
    const ids = options.bodyIds ?? this.catalog.definitions().map((b) => b.id);
    return this.getStateVectors(ids, timestamp, options);
  }

  clearCache(): void {
    this.cache?.clear();
  }

  /**
   * Lädt die Zustände eines Körpers zu vielen Zeitpunkten (TDB). Die Zeitpunkte werden in Blöcke zu
   * höchstens {@link SERIES_CHUNK_SIZE} aufgeteilt, je Block eine Anfrage mit mehreren `TLIST`-Einträgen.
   * Ergebnis in der Reihenfolge von `epochs`. Jeder zurückgegebene Zeitpunkt wird geprüft.
   */
  async getStateVectorSeries(
    bodyId: string,
    epochs: readonly Epoch[],
    signal?: AbortSignal,
  ): Promise<HorizonsStateVector[]> {
    validateBodyId(bodyId);
    if (epochs.length === 0) throw new RangeError('Mindestens ein Zeitpunkt muss angefragt werden.');
    const chunks: Epoch[][] = [];
    for (let i = 0; i < epochs.length; i += SERIES_CHUNK_SIZE) chunks.push(epochs.slice(i, i + SERIES_CHUNK_SIZE));
    const results = await Promise.all(
      chunks.map(async (chunk) => {
        const text = await this.requestWithRetry(this.buildUrl(bodyId, chunk), bodyId, signal);
        return interpretSeriesResponse(text, bodyId, chunk);
      }),
    );
    return results.flat();
  }

  /** Baut die Abfrage-URL. Öffentlich, damit Parameter ohne Netzwerkzugriff prüfbar sind. */
  buildUrl(bodyId: string, epoch: Epoch | readonly Epoch[]): string {
    validateBodyId(bodyId);
    const epochs: readonly Epoch[] = Array.isArray(epoch) ? epoch : [epoch as Epoch];
    const params = new URLSearchParams({
      format: 'json',
      COMMAND: `'${bodyId}'`,
      OBJ_DATA: 'NO',
      MAKE_EPHEM: 'YES',
      EPHEM_TYPE: 'VECTORS',
      CENTER: "'500@0'",
      REF_PLANE: 'ECLIPTIC',
      REF_SYSTEM: 'ICRF',
      OUT_UNITS: 'KM-S',
      VEC_TABLE: '2',
      VEC_CORR: 'NONE',
      CSV_FORMAT: 'YES',
      TIME_TYPE: 'TDB',
      TLIST_TYPE: 'JD',
      TLIST: epochs.map((e) => `'${formatJulianDateTdb(e)}'`).join(' '),
    });
    return `${this.baseUrl}?${params.toString()}`;
  }

  private loadState(bodyId: string, epoch: Epoch, signal?: AbortSignal): Promise<HorizonsStateVector> {
    if (!this.cache) return this.fetchStateVector(bodyId, epoch, signal);

    const key = `${bodyId}|${epoch.tdbSecondsSinceJ2000}`;
    let entry = this.cache.get(key);
    if (!entry) {
      entry = this.fetchStateVector(bodyId, epoch, signal);
      this.cache.set(key, entry);
      entry.catch(() => this.cache?.delete(key));
    }
    return entry;
  }

  private logHeader(epoch: Epoch, bodyIds: readonly string[]): void {
    this.log?.(`Horizons-Abfrage: ${bodyIds.length} Körper`, {
      Körper: bodyIds.join(', '),
      'Zeitpunkt (TDB, s seit J2000)': epoch.tdbSecondsSinceJ2000,
      'JD TDB': epochToJulianDateTdb(epoch),
      'Datum (UTC)': epochToUtc(epoch).toISOString(),
      Endpunkt: this.baseUrl,
    });
  }

  private logResults(
    epoch: Epoch,
    bodyIds: readonly string[],
    states: ReadonlyMap<string, HorizonsStateVector>,
    failures: ReadonlyMap<string, HorizonsNoEphemerisError>,
  ): void {
    if (!this.log) return;
    const block = bodyIds.map((id) => {
      const state = states.get(id);
      if (!state) return { body_id: id, error: failures.get(id)?.message ?? 'keine Ephemeride' };
      return {
        body_id: id,
        name: state.targetName,
        request_url: decodeURIComponent(this.buildUrl(id, epoch)),
        position_km: [state.position.x, state.position.y, state.position.z],
        velocity_km_s: [state.velocity.x, state.velocity.y, state.velocity.z],
        jd_tdb: state.returnedJulianDateTdb,
        date_utc: epochToUtc(state.epoch).toISOString(),
      };
    });
    this.log(`Horizons-Ergebnis: ${block.length} Körper`, block);
  }

  private async fetchStateVector(bodyId: string, epoch: Epoch, signal?: AbortSignal): Promise<HorizonsStateVector> {
    const text = await this.requestWithRetry(this.buildUrl(bodyId, epoch), bodyId, signal);
    return interpretResponse(text, bodyId, epoch);
  }

  private async requestWithRetry(url: string, bodyId: string, signal?: AbortSignal): Promise<string> {
    const totalAttempts = this.maxRetries + 1;
    let lastError: unknown;
    let lastStatus: number | undefined;

    for (let attempt = 1; attempt <= totalAttempts; attempt++) {
      if (signal?.aborted) throw signal.reason ?? new HorizonsError('Anfrage abgebrochen.');
      const result = await this.semaphore.run(() => this.attemptOnce(url, bodyId, signal));
      if (result.ok) return result.body;
      lastError = result.error;
      lastStatus = result.status ?? lastStatus;

      if (attempt < totalAttempts) {
        const backoff = Math.min(this.retryBaseDelayMs * 2 ** (attempt - 1), this.retryMaxDelayMs);
        await this.sleep(Math.min(Math.max(result.retryAfterMs ?? 0, backoff), this.retryMaxDelayMs));
      }
    }

    throw new HorizonsNetworkError(
      `Horizons-Anfrage für Körper ${bodyId} nach ${totalAttempts} Versuch(en) fehlgeschlagen: ${describe(lastError)}`,
      totalAttempts,
      lastStatus,
      { cause: lastError },
    );
  }

  /** Ein einzelner HTTP-Versuch. Läuft im Semaphor, die Wartezeit zwischen Versuchen nicht. */
  private async attemptOnce(url: string, bodyId: string, signal?: AbortSignal): Promise<AttemptResult> {
    try {
      const response = await this.fetchOnce(url, signal);
      if (response.ok) {
        const body = await response.text();
        if (looksLikeJson(body)) return { ok: true, body };
        return {
          ok: false,
          status: response.status,
          error: new Error(`Antwort ist kein JSON: ${body.slice(0, 120)}`),
        };
      }
      if (isRetryableStatus(response.status)) {
        return {
          ok: false,
          status: response.status,
          error: new Error(`HTTP ${response.status}`),
          retryAfterMs: parseRetryAfter(response.headers.get('retry-after')),
        };
      }
      const body = await response.text().catch(() => '');
      throw new HorizonsApiError(
        `Horizons antwortete mit HTTP ${response.status} für Körper ${bodyId}: ${body.slice(0, 300)}`,
        response.status,
      );
    } catch (error) {
      if (error instanceof HorizonsError) throw error;
      if (signal?.aborted) throw error;
      return { ok: false, error };
    }
  }

  private async fetchOnce(url: string, callerSignal?: AbortSignal): ReturnType<FetchLike> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`Zeitüberschreitung nach ${this.requestTimeoutMs} ms`)), this.requestTimeoutMs);
    const onAbort = (): void => controller.abort(callerSignal?.reason);
    callerSignal?.addEventListener('abort', onAbort, { once: true });
    try {
      return await this.fetchImpl(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    } finally {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onAbort);
    }
  }
}

/** Wertet eine Antwort aus (JSON-Hülle → Text → Tabelle) und prüft Ziel und Zeitpunkt. */
export function interpretResponse(rawJson: string, bodyId: string, epoch: Epoch): HorizonsStateVector {
  const table = parseTable(rawJson, bodyId);
  if (table.rows.length !== 1) {
    throw new HorizonsTimeMismatchError(
      `Für einen Einzelzeitpunkt wurde genau eine Zeile erwartet, erhalten: ${table.rows.length}.`,
    );
  }
  return stateFromRow(table, 0, bodyId, epoch);
}

/** Wie {@link interpretResponse}, aber für eine Zeitliste: genau eine Zeile je angefragtem Zeitpunkt. */
export function interpretSeriesResponse(rawJson: string, bodyId: string, epochs: readonly Epoch[]): HorizonsStateVector[] {
  const table = parseTable(rawJson, bodyId);
  if (table.rows.length !== epochs.length) {
    throw new HorizonsTimeMismatchError(
      `Körper ${bodyId}: ${epochs.length} Zeitpunkte angefragt, ${table.rows.length} Zeilen erhalten.`,
    );
  }
  return epochs.map((epoch, i) => stateFromRow(table, i, bodyId, epoch));
}

function parseTable(rawJson: string, bodyId: string): HorizonsVectorTable {
  let envelope: HorizonsJsonEnvelope;
  try {
    envelope = JSON.parse(rawJson) as HorizonsJsonEnvelope;
  } catch (error) {
    throw new HorizonsParseError('Horizons-Antwort ist kein gültiges JSON.', { cause: error });
  }
  const text = extractResultText(envelope, bodyId);
  const table = parseHorizonsVectorResult(text, bodyId);

  if (table.timeScale !== 'TDB') {
    throw new HorizonsTimeMismatchError(`Horizons lieferte Zeitskala ${table.timeScale}, erwartet wurde TDB.`);
  }
  if (table.targetId !== undefined && table.targetId !== bodyId) {
    throw new HorizonsParseError(`Horizons lieferte Körper ${table.targetId}, angefragt war ${bodyId}.`);
  }
  return table;
}

function stateFromRow(table: HorizonsVectorTable, index: number, bodyId: string, epoch: Epoch): HorizonsStateVector {
  const row = table.rows[index]!;
  const requestedJd = epochToJulianDateTdb(epoch);
  if (Math.abs(row.julianDate - requestedJd) > JD_TOLERANCE_DAYS) {
    throw new HorizonsTimeMismatchError(
      `Körper ${bodyId}: angefragt JD ${requestedJd} TDB, zurückgegeben JD ${row.julianDate}.`,
    );
  }
  const position: Vec3 = frozenVec3(...row.position);
  const velocity: Vec3 = frozenVec3(...row.velocity);
  return Object.freeze({
    bodyId,
    epoch,
    returnedJulianDateTdb: row.julianDate,
    position,
    velocity,
    targetName: table.targetName,
  });
}

function validateBodyId(bodyId: string): void {
  if (!/^-?\d+$/.test(bodyId)) {
    throw new RangeError(`Ungültige Horizons-ID "${bodyId}". Erwartet wird eine ganze Zahl als Text, z. B. "399".`);
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function looksLikeJson(body: string): boolean {
  return body.trimStart().startsWith('{');
}

function parseRetryAfter(value: string | null): number | undefined {
  if (value === null) return undefined;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : undefined;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
