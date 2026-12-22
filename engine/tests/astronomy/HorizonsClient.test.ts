import { describe, expect, it, vi } from 'vitest';
import { HorizonsClient, SERIES_CHUNK_SIZE } from '../../src/astronomy/HorizonsClient.js';
import type { FetchLike } from '../../src/astronomy/HorizonsClient.js';
import {
  HorizonsApiError,
  HorizonsNetworkError,
  HorizonsNoEphemerisError,
  HorizonsParseError,
  HorizonsTimeMismatchError,
} from '../../src/astronomy/HorizonsErrors.js';
import { epochFromTdbSeconds, epochFromUtc } from '../../src/time/Epoch.js';
import { J2000_JD, fixtureFetch, fixtures, noSleep, queryOf, response } from '../helpers.js';

const J2000 = epochFromTdbSeconds(0);
const okBody = (id = '399'): string => JSON.stringify(fixtures.all[id]);

function client(fetchImpl: FetchLike, extra: Record<string, unknown> = {}): HorizonsClient {
  return new HorizonsClient({ fetch: fetchImpl, sleep: noSleep, retryBaseDelayMs: 1, ...extra });
}

describe('HorizonsClient: Anfrage', () => {
  it('sendet alle geforderten Horizons-Parameter', () => {
    const url = new HorizonsClient({ fetch: fixtureFetch() }).buildUrl('399', J2000);
    expect(url.startsWith('https://ssd.jpl.nasa.gov/api/horizons.api?')).toBe(true);
    const q = queryOf(url);
    expect(Object.fromEntries(q)).toMatchObject({
      format: 'json',
      COMMAND: "'399'",
      MAKE_EPHEM: 'YES',
      EPHEM_TYPE: 'VECTORS',
      CENTER: "'500@0'",
      REF_PLANE: 'ECLIPTIC',
      REF_SYSTEM: 'ICRF',
      OUT_UNITS: 'KM-S',
      VEC_TABLE: '2',
      VEC_CORR: 'NONE',
      CSV_FORMAT: 'YES',
    });
  });

  it('fragt einen diskreten Zeitpunkt in TDB per TLIST an, keinen Zeitbereich', () => {
    const q = queryOf(new HorizonsClient({ fetch: fixtureFetch() }).buildUrl('399', J2000));
    expect(q.get('TLIST')).toBe(`'${J2000_JD}'`);
    expect(q.get('TLIST_TYPE')).toBe('JD');
    expect(q.get('TIME_TYPE')).toBe('TDB');
    expect(q.has('START_TIME')).toBe(false);
    expect(q.has('STOP_TIME')).toBe(false);
    expect(q.has('STEP_SIZE')).toBe(false);
  });

  it('weist ungültige Körper-IDs ab, bevor eine Anfrage gesendet wird', async () => {
    const fetchImpl = vi.fn(fixtureFetch());
    const c = client(fetchImpl);
    await expect(c.getStateVector("399'; DROP", J2000)).rejects.toThrow(RangeError);
    await expect(c.getStateVector('', J2000)).rejects.toThrow(RangeError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('HorizonsClient: Zustandsvektoren', () => {
  it('lädt den Zustand der Erde', async () => {
    const s = await client(fixtureFetch()).getStateVector('399', J2000);
    expect(s.bodyId).toBe('399');
    expect(s.returnedJulianDateTdb).toBe(2451545);
    expect(s.position.x).toBeCloseTo(-2.756674048281145e7, 3);
    expect(s.velocity.y).toBeCloseTo(-5.482119695478543, 12);
    expect(Object.isFrozen(s)).toBe(true);
    expect(Object.isFrozen(s.position)).toBe(true);
  });

  it('lädt mehrere Körper mit gemeinsamem Zeitpunkt', async () => {
    const set = await client(fixtureFetch()).getStateVectors(['10', '399', '301', '599'], J2000);
    expect([...set.states.keys()].sort()).toEqual(['10', '301', '399', '599']);
    expect(set.failures.size).toBe(0);
    for (const s of set.states.values()) expect(s.returnedJulianDateTdb).toBe(2451545);
  });

  it('dedupliziert IDs', async () => {
    const calls: string[] = [];
    await client(fixtureFetch(calls)).getStateVectors(['399', '399', '10'], J2000);
    expect(calls).toHaveLength(2);
  });

  it('lädt das gesamte Sonnensystem (Katalog)', async () => {
    const set = await client(fixtureFetch()).getSolarSystemState(J2000);
    expect(set.states.size).toBe(48);
    expect(set.states.has('10')).toBe(true);
    expect(set.states.has('903')).toBe(true);
  });

  it('wandelt UTC-Eingaben nach TDB um und fragt TDB an', async () => {
    const calls: string[] = [];
    const fetchImpl: FetchLike = (url) => {
      calls.push(url);
      return Promise.resolve(response({ body: JSON.stringify({ error: 'stop' }) }));
    };
    await client(fetchImpl).getStateVector('399', new Date('2000-01-01T12:00:00Z')).catch(() => undefined);
    const q = queryOf(calls[0]!);
    expect(q.get('TIME_TYPE')).toBe('TDB');
    // UTC 12:00 = TDB 12:01:04.184 ⇒ JD 2451545 + 64.184/86400
    expect(Number(q.get('TLIST')!.replaceAll("'", ''))).toBeCloseTo(2451545 + 64.184 / 86400, 8);
    expect(epochFromUtc(new Date('2000-01-01T12:00:00Z')).tdbSecondsSinceJ2000).toBeCloseTo(64.184, 3);
  });

  it('prüft, dass der zurückgegebene Zeitpunkt zum angefragten passt', async () => {
    const wrongTime = okBody().replace('2451545.000000000, A.D. 2000-Jan-01 12:00:00.0000', '2451546.000000000, A.D. 2000-Jan-02 12:00:00.0000');
    const c = client(() => Promise.resolve(response({ body: wrongTime })));
    await expect(c.getStateVector('399', J2000)).rejects.toThrow(HorizonsTimeMismatchError);
  });

  it('erkennt abweichende Zeitpunkte zwischen Körpern', async () => {
    const shifted = okBody('10').replace('2451545.000000000, A.D.', '2451545.000000100, A.D.');
    let first = true;
    const fetchImpl: FetchLike = (url) => {
      const id = queryOf(url).get('COMMAND')!.replaceAll("'", '');
      if (id === '10' && first) {
        first = false;
        return Promise.resolve(response({ body: shifted }));
      }
      return fixtureFetch()(url);
    };
    await expect(client(fetchImpl).getStateVectors(['10', '399'], J2000)).rejects.toThrow(HorizonsTimeMismatchError);
  });

  it('weist UT-Zeitskala und mehrere Zeilen ab', async () => {
    const ut = okBody().replace('JDTDB', 'JDUT ');
    await expect(client(() => Promise.resolve(response({ body: ut }))).getStateVector('399', J2000)).rejects.toThrow(
      HorizonsTimeMismatchError,
    );
    const two = okBody().replace('$$EOE', () => '2451546.000000000, x, 1, 2, 3, 4, 5, 6,\\n$$EOE');
    await expect(client(() => Promise.resolve(response({ body: two }))).getStateVector('399', J2000)).rejects.toThrow(
      /genau eine Zeile/,
    );
  });

  it('erkennt, wenn Horizons einen anderen Körper liefert', async () => {
    const c = client(() => Promise.resolve(response({ body: okBody('299') })));
    await expect(c.getStateVector('399', J2000)).rejects.toThrow(/angefragt war 399/);
  });
});

describe('HorizonsClient: Fehlerbehandlung', () => {
  it('meldet fehlende Ephemeriden (HTTP 200 mit error-Feld)', async () => {
    const c = client(() => Promise.resolve(response({ body: JSON.stringify(fixtures.errors.noEphemeris) })));
    await expect(c.getStateVector('401', J2000)).rejects.toThrow(HorizonsNoEphemerisError);
  });

  it('überspringt fehlende Ephemeriden bei onMissingEphemeris=skip', async () => {
    const fetchImpl: FetchLike = (url) =>
      queryOf(url).get('COMMAND') === "'401'"
        ? Promise.resolve(response({ body: JSON.stringify(fixtures.errors.noEphemeris) }))
        : fixtureFetch()(url);
    const c = client(fetchImpl);
    const set = await c.getStateVectors(['399', '401'], J2000, { onMissingEphemeris: 'skip' });
    expect([...set.states.keys()]).toEqual(['399']);
    expect([...set.failures.keys()]).toEqual(['401']);
    await expect(c.getStateVectors(['399', '401'], J2000)).rejects.toThrow(HorizonsNoEphemerisError);
  });

  it('wirft, wenn für keinen Körper Daten vorliegen', async () => {
    const c = client(() => Promise.resolve(response({ body: JSON.stringify(fixtures.errors.noEphemeris) })));
    await expect(c.getStateVectors(['401'], J2000, { onMissingEphemeris: 'skip' })).rejects.toThrow(HorizonsNoEphemerisError);
  });

  it('wiederholt bei Netzwerkfehlern mit exponentiellem Backoff und gelingt dann', async () => {
    const sleep = vi.fn((_ms: number) => Promise.resolve());
    let calls = 0;
    const fetchImpl: FetchLike = () => {
      calls++;
      if (calls < 3) return Promise.reject(new TypeError('fetch failed'));
      return Promise.resolve(response({ body: okBody() }));
    };
    const s = await new HorizonsClient({ fetch: fetchImpl, sleep, retryBaseDelayMs: 100 }).getStateVector('399', J2000);
    expect(s.bodyId).toBe('399');
    expect(calls).toBe(3);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200]);
  });

  it('wiederholt bei HTTP 5xx und 429 und beachtet Retry-After', async () => {
    const sleep = vi.fn((_ms: number) => Promise.resolve());
    const statuses = [503, 429, 200];
    const fetchImpl: FetchLike = () => {
      const status = statuses.shift()!;
      return Promise.resolve(
        status === 200
          ? response({ body: okBody() })
          : response({ status, body: 'busy', headers: status === 429 ? { 'Retry-After': '2' } : {} }),
      );
    };
    await new HorizonsClient({ fetch: fetchImpl, sleep, retryBaseDelayMs: 10 }).getStateVector('399', J2000);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 2000]);
  });

  it('gibt nach erschöpften Versuchen HorizonsNetworkError mit Versuchszahl zurück', async () => {
    const fetchImpl = vi.fn<FetchLike>(() => Promise.resolve(response({ status: 502, body: 'bad gateway' })));
    const err = await client(fetchImpl, { maxRetries: 2 }).getStateVector('399', J2000).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HorizonsNetworkError);
    expect((err as HorizonsNetworkError).attempts).toBe(3);
    expect((err as HorizonsNetworkError).httpStatus).toBe(502);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('wiederholt nicht bei permanenten Fehlern (HTTP 400/404)', async () => {
    const fetchImpl = vi.fn<FetchLike>(() => Promise.resolve(response({ status: 400, body: '{"message":"bad"}' })));
    await expect(client(fetchImpl).getStateVector('399', J2000)).rejects.toThrow(HorizonsApiError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('wiederholt nicht bei Horizons-Fehlern im Antworttext', async () => {
    const fetchImpl = vi.fn<FetchLike>(() => Promise.resolve(response({ body: JSON.stringify(fixtures.errors.badTlist) })));
    await expect(client(fetchImpl).getStateVector('399', J2000)).rejects.toThrow(HorizonsApiError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('wiederholt bei HTML-Fehlerseiten statt JSON', async () => {
    const fetchImpl = vi.fn<FetchLike>(() => Promise.resolve(response({ body: '<html>Service Unavailable</html>' })));
    await expect(client(fetchImpl, { maxRetries: 1 }).getStateVector('399', J2000)).rejects.toThrow(HorizonsNetworkError);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('meldet ungültiges JSON als Parse-Fehler', async () => {
    const c = client(() => Promise.resolve(response({ body: '{"result": ' + 'x' + '}' })));
    await expect(c.getStateVector('399', J2000)).rejects.toThrow(HorizonsParseError);
  });

  it('bricht bei Zeitüberschreitung ab und wiederholt', async () => {
    const fetchImpl = vi.fn<FetchLike>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error));
        }),
    );
    const err = await client(fetchImpl, { requestTimeoutMs: 5, maxRetries: 1 })
      .getStateVector('399', J2000)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HorizonsNetworkError);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('unterstützt Abbruch durch den Aufrufer', async () => {
    const controller = new AbortController();
    controller.abort(new Error('abgebrochen'));
    const fetchImpl = vi.fn(fixtureFetch());
    await expect(client(fetchImpl).getStateVector('399', J2000, controller.signal)).rejects.toThrow('abgebrochen');
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('HorizonsClient: Parallelität und Cache', () => {
  it('begrenzt gleichzeitige Anfragen', async () => {
    let active = 0;
    let maxActive = 0;
    const fetchImpl: FetchLike = async (url, init) => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return fixtureFetch()(url, init);
    };
    await client(fetchImpl, { maxConcurrency: 3 }).getStateVectors(['10', '199', '299', '399', '499', '599', '699', '799'], J2000);
    expect(maxActive).toBe(3);
  });

  it('hält während der Wartezeit eines Retry keinen Slot besetzt', async () => {
    const order: string[] = [];
    let failed = false;
    const base = fixtureFetch();
    const fetchImpl: FetchLike = (url, init) => {
      const id = queryOf(url).get('COMMAND')!.replace(/'/g, '');
      order.push(id);
      if (id === '399' && !failed) {
        failed = true;
        return Promise.resolve(response({ status: 503, body: 'busy' }));
      }
      return base(url, init);
    };
    const sleep = async (): Promise<void> => {
      for (let i = 0; i < 1000 && order.length < 3; i++) await new Promise((r) => setTimeout(r, 1));
    };
    const set = await new HorizonsClient({ fetch: fetchImpl, sleep, retryBaseDelayMs: 1, maxConcurrency: 1 })
      .getStateVectors(['399', '10', '199'], J2000);
    expect(set.states.size).toBe(3);
    expect(order).toEqual(['399', '10', '199', '399']);
  });

  it('cached identische Anfragen nur auf Wunsch', async () => {
    const calls: string[] = [];
    const cached = client(fixtureFetch(calls), { cache: true });
    const a = await cached.getStateVector('399', J2000);
    const b = await cached.getStateVector('399', J2000);
    expect(calls).toHaveLength(1);
    expect(b).toBe(a);
    cached.clearCache();
    await cached.getStateVector('399', J2000);
    expect(calls).toHaveLength(2);

    const plainCalls: string[] = [];
    const plain = client(fixtureFetch(plainCalls));
    await plain.getStateVector('399', J2000);
    await plain.getStateVector('399', J2000);
    expect(plainCalls).toHaveLength(2);
  });

  it('cached keine Fehler', async () => {
    let fail = true;
    const fetchImpl: FetchLike = (url, init) => {
      if (fail) {
        fail = false;
        return Promise.resolve(response({ status: 400, body: 'x' }));
      }
      return fixtureFetch()(url, init);
    };
    const c = client(fetchImpl, { cache: true });
    await expect(c.getStateVector('399', J2000)).rejects.toThrow();
    await expect(c.getStateVector('399', J2000)).resolves.toBeDefined();
  });
});

describe('HorizonsClient: Zeitreihen', () => {
  /** Fake-fetch, der für jede angefragte Zeit eine Zeile mit x = JD − 2451545 liefert. */
  function seriesFetch(calls: string[], dropLast = false): FetchLike {
    const template = okBody();
    return (url) => {
      calls.push(url);
      const jds = queryOf(url).get('TLIST')!.split(' ').map((s) => Number(s.replaceAll("'", '')));
      const used = dropLast ? jds.slice(0, -1) : jds;
      const rows = used.map((jd) => `${jd.toFixed(9)}, A.D. x, ${jd - 2451545}, 2, 3, 4, 5, 6,`).join('\n');
      const body = JSON.parse(template) as { result: string };
      body.result = body.result.replace(/\$\$SOE[\s\S]*?\$\$EOE/, () => `$$SOE\n${rows}\n$$EOE`);
      return Promise.resolve(response({ body: JSON.stringify(body) }));
    };
  }

  it('fragt mehrere Zeitpunkte per TLIST an und teilt in Blöcke', async () => {
    const calls: string[] = [];
    const epochs = Array.from({ length: SERIES_CHUNK_SIZE + 3 }, (_, i) => epochFromTdbSeconds(i * 86400));
    const states = await client(seriesFetch(calls)).getStateVectorSeries('399', epochs);
    expect(calls).toHaveLength(2);
    expect(queryOf(calls[0]!).get('TLIST')!.split(' ')).toHaveLength(SERIES_CHUNK_SIZE);
    expect(states).toHaveLength(epochs.length);
    states.forEach((s, i) => {
      expect(s.epoch).toBe(epochs[i]);
      expect(s.position.x).toBeCloseTo(i, 6);
    });
  });

  it('erkennt, wenn Horizons weniger Zeilen liefert als angefragt', async () => {
    const epochs = [epochFromTdbSeconds(0), epochFromTdbSeconds(86400)];
    await expect(client(seriesFetch([], true)).getStateVectorSeries('399', epochs)).rejects.toThrow(
      HorizonsTimeMismatchError,
    );
  });
});
