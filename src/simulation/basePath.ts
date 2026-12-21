/** Pfadsegment des Horizons-Proxys unterhalb des Basispfads. Dev-Server und App verwenden denselben Wert. */
export const HORIZONS_PROXY_SEGMENT = 'horizons-api';

/** Umgebungsvariable für den Basispfad, z. B. `APP_BASE=/solar_system_simulator/ npm run build`. */
export const BASE_ENV_VAR = 'APP_BASE';

/** Normalisiert einen Basispfad auf die Form `/pfad/`. Ohne Angabe gilt der Root `/`. */
export function normalizeBase(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/^\/+|\/+$/g, '');
  return trimmed === '' ? '/' : `/${trimmed}/`;
}

/** Pfad des Horizons-Proxys, wie ihn der Browser unter dem Basispfad aufruft. */
export function horizonsProxyPath(base: string): string {
  return `${base}${HORIZONS_PROXY_SEGMENT}`;
}
