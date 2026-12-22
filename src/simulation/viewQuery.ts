import { DISPLAY_SCALE_DEFAULT, DISPLAY_SCALE_MAX, DISPLAY_SCALE_MIN } from './layout';
import { FOV_MAX_DEG, FOV_MIN_DEG } from './fov';

export const FOCUS_PARAM = 'focus';
export const OBSERVER_PARAM = 'observer';

/** Wertebereiche wie die Schieberegler in `index.html`. */
const SPEED_RANGE = { min: -3.16, max: 3 };
const FOV_RANGE = { min: FOV_MIN_DEG, max: FOV_MAX_DEG };

/** Ansicht und Darstellung, so wie sie in der Adresszeile stehen. Körper als Slugs, z. B. "earth". */
export interface ViewParams {
  /** `null` heißt: kein Fokus. */
  readonly focusSlug: string | null;
  readonly observerSlug: string | null;
  readonly speed: number;
  readonly fov: number;
  readonly paused: boolean;
  readonly music: boolean;
  readonly orbits: boolean;
  readonly labels: boolean;
  readonly grid: boolean;
  readonly textures: boolean;
  /** Himmelsgewölbe mit Sternen, Sternbildlinien und Sternbild-Namen. */
  readonly sky: boolean;
  readonly debug: boolean;
  readonly schematic: boolean;
  readonly scale: number;
  /** Seitenpanel eingeklappt. */
  readonly collapsed: boolean;
  /** Ausgeblendete Körper. Ein leeres Feld heißt: alle sichtbar. */
  readonly hiddenSlugs: readonly string[];
  /** Kameraversatz auf der Linie Beobachter → Fokus in Szenen-Einheiten. `null`, wenn keine Linie besteht. */
  readonly offset: number | null;
}

/** Standardwerte, wie sie in `index.html` vorgegeben sind. Ohne Adressparameter gilt genau diese Ansicht. */
export const DEFAULT_VIEW: ViewParams = {
  focusSlug: null,
  observerSlug: null,
  speed: 0,
  fov: 50,
  paused: false,
  music: false,
  orbits: true,
  labels: true,
  grid: false,
  textures: true,
  sky: true,
  debug: false,
  schematic: false,
  scale: DISPLAY_SCALE_DEFAULT,
  collapsed: false,
  hiddenSlugs: [],
  offset: null,
};

/** Gelesene Parameter. Fehlt ein Parameter oder ist er ungültig, fehlt der Schlüssel hier. */
export type ViewQuery = Partial<ViewParams>;

/** Liest die Ansicht aus der Query. Ungültige Werte werden ignoriert, unbekannte Slugs verworfen. */
export function readViewQuery(search: string, knownSlugs: ReadonlySet<string>): ViewQuery {
  const params = new URLSearchParams(search);
  const raw = (name: string): string | null => params.get(name);
  const slug = (name: string): string | null | undefined => {
    const value = raw(name);
    if (value === null) return undefined;
    if (value === '') return null;
    return knownSlugs.has(value) ? value : undefined;
  };
  const flag = (name: string): boolean | undefined => {
    const value = raw(name);
    return value === '1' ? true : value === '0' ? false : undefined;
  };
  const number = (name: string, range: { min: number; max: number }): number | undefined => {
    const value = raw(name);
    if (value === null || value.trim() === '') return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= range.min && parsed <= range.max ? parsed : undefined;
  };
  const hidden = raw('hidden');
  return {
    focusSlug: slug(FOCUS_PARAM),
    observerSlug: slug(OBSERVER_PARAM),
    speed: number('speed', SPEED_RANGE),
    fov: number('fov', FOV_RANGE),
    paused: flag('paused'),
    music: flag('music'),
    orbits: flag('orbits'),
    labels: flag('labels'),
    grid: flag('grid'),
    textures: flag('textures'),
    sky: flag('sky'),
    debug: flag('debug'),
    schematic: flag('schematic'),
    scale: number('scale', { min: DISPLAY_SCALE_MIN, max: DISPLAY_SCALE_MAX }),
    collapsed: flag('collapsed'),
    hiddenSlugs: hidden === null ? undefined : hidden.split(',').filter((id) => knownSlugs.has(id)),
    offset: number('offset', { min: -Infinity, max: Infinity }),
  };
}

/** Legt die gelesene Query über die Basis. Gesetzte Parameter haben Vorrang, fehlende lassen die Basis stehen. */
export function mergeViewQuery(base: ViewParams, query: ViewQuery): ViewParams {
  const given = Object.entries(query).filter(([, value]) => value !== undefined);
  return { ...base, ...Object.fromEntries(given) };
}

/** Schreibt alle Ansichtsparameter. Fremde Parameter bleiben erhalten. Fehlende Auswahl wird als leerer Wert geschrieben. */
export function writeViewQuery(search: string, view: ViewParams): string {
  const params = new URLSearchParams(search);
  params.set(FOCUS_PARAM, view.focusSlug ?? '');
  params.set(OBSERVER_PARAM, view.observerSlug ?? '');
  params.set('speed', String(view.speed));
  params.set('fov', String(view.fov));
  params.set('paused', bit(view.paused));
  params.set('music', bit(view.music));
  params.set('orbits', bit(view.orbits));
  params.set('labels', bit(view.labels));
  params.set('grid', bit(view.grid));
  params.set('textures', bit(view.textures));
  params.set('sky', bit(view.sky));
  params.set('debug', bit(view.debug));
  params.set('schematic', bit(view.schematic));
  params.set('scale', String(Number(view.scale.toPrecision(6))));
  params.set('collapsed', bit(view.collapsed));
  params.set('hidden', view.hiddenSlugs.join(','));
  if (view.offset === null) params.delete('offset');
  else params.set('offset', String(Number(view.offset.toPrecision(6))));
  const text = params.toString().replace(/%2C/g, ',');
  return text ? `?${text}` : '';
}

function bit(value: boolean): string {
  return value ? '1' : '0';
}
