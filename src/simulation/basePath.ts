/** Umgebungsvariable für den Basispfad, z. B. `APP_BASE=/solar_system_simulator/ npm run build`. */
export const BASE_ENV_VAR = 'APP_BASE';

/** Normalisiert einen Basispfad auf die Form `/pfad/`. Ohne Angabe gilt der Root `/`. */
export function normalizeBase(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/^\/+|\/+$/g, '');
  return trimmed === '' ? '/' : `/${trimmed}/`;
}
