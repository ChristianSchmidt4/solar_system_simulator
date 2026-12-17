import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { FetchLike } from '../src/astronomy/HorizonsClient.js';

export interface Fixtures {
  readonly all: Record<string, { result: string }>;
  readonly errors: Record<string, { error?: string; result?: string }>;
}

function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), 'utf8')) as T;
}

/** Echte, am 2026-12-16 aufgezeichnete Horizons-Antworten für JD 2451545.0 TDB (J2000.0). */
export const fixtures: Fixtures = {
  all: readJson('j2000-all.json'),
  errors: readJson('errors.json'),
};

export const J2000_JD = '2451545.000000000000';

export interface FakeResponseInit {
  readonly status?: number;
  readonly body: string;
  readonly headers?: Record<string, string>;
}

export function response({ status = 200, body, headers = {} }: FakeResponseInit): Awaited<ReturnType<FetchLike>> {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
    text: () => Promise.resolve(body),
  };
}

export function queryOf(url: string): URLSearchParams {
  return new URL(url).searchParams;
}

/** Fake-fetch, der für jeden Körper die aufgezeichnete J2000-Antwort liefert (nur für TLIST = J2000). */
export function fixtureFetch(calls?: string[]): FetchLike {
  return (url) => {
    calls?.push(url);
    const q = queryOf(url);
    const id = q.get('COMMAND')!.replaceAll("'", '');
    const tlist = q.get('TLIST')!.replaceAll("'", '');
    const entry = fixtures.all[id];
    if (!entry) return Promise.resolve(response({ body: JSON.stringify({ error: `unbekannt ${id}` }) }));
    if (Number(tlist) !== Number(J2000_JD)) {
      return Promise.resolve(response({ body: JSON.stringify({ error: `Fixture nur für J2000, angefragt: ${tlist}` }) }));
    }
    return Promise.resolve(response({ body: JSON.stringify(entry) }));
  };
}

export const noSleep = (): Promise<void> => Promise.resolve();
