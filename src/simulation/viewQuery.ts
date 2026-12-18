export const FOCUS_PARAM = 'focus';
export const OBSERVER_PARAM = 'observer';

/** Fokus und Beobachter als Slugs, z. B. "earth". */
export interface ViewSelection {
  readonly focusSlug: string | null;
  readonly observerSlug: string | null;
}

/** Liest Fokus und Beobachter aus der Query. Unbekannte Slugs werden ignoriert. */
export function readViewQuery(search: string, knownSlugs: ReadonlySet<string>): ViewSelection {
  const params = new URLSearchParams(search);
  const pick = (name: string): string | null => {
    const slug = params.get(name);
    return slug !== null && knownSlugs.has(slug) ? slug : null;
  };
  return { focusSlug: pick(FOCUS_PARAM), observerSlug: pick(OBSERVER_PARAM) };
}

/** Schreibt Fokus und Beobachter in die Query. Fremde Parameter bleiben erhalten, leere Werte werden entfernt. */
export function writeViewQuery(search: string, view: ViewSelection): string {
  const params = new URLSearchParams(search);
  setOrDelete(params, FOCUS_PARAM, view.focusSlug);
  setOrDelete(params, OBSERVER_PARAM, view.observerSlug);
  const text = params.toString();
  return text ? `?${text}` : '';
}

function setOrDelete(params: URLSearchParams, name: string, value: string | null): void {
  if (value === null) params.delete(name);
  else params.set(name, value);
}
