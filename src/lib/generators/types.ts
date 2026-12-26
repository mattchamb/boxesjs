import type { Boxes, BoxesConfig } from '../boxes';
import type { ParamSpec, ParamValue, ParamValues } from '../params/schema';

/** A file linked from a generator's page. */
export interface GeneratorFile {
  /** Link text. */
  label: string;
  /** Path under public/, without the site's base path. */
  path: string;
  /** What to do with it, after the link. */
  note?: string;
}

export interface GeneratorMeta {
  id: string;
  name: string;
  /** Gallery grouping: Box, Tray, Shelf, Wall mounted, Misc. */
  group: string;
  /** One line, shown on the gallery card. */
  summary: string;
  /** Longer explanation shown on the generator page. */
  description?: string;
  /**
   * Files that go with the design but are not cut, such as a CAD model of a
   * part to print. Each lives under public/ and is linked from the page.
   */
  files?: GeneratorFile[];
  /**
   * Settings for the gallery thumbnail, where the defaults would look like
   * another generator's. Only the picture uses them.
   */
  thumbnail?: ParamValues;
}

/** One of the materials of a design that mixes them: gets a preset of its own in the panel. */
export interface StockSpec {
  /** As passed to `Boxes.useStock`. */
  id: string;
  label: string;
  /** Keys of the parameters its preset sets. The preset is shown above the thickness. */
  thickness: string;
  kerf: string;
}

export interface GeneratorDef {
  meta: GeneratorMeta;
  /** Generator-specific parameters; the common ones are appended by the registry. */
  params: ParamSpec[];
  /**
   * New defaults for shared parameters. Some designs only work with different
   * joint proportions — a tray with many short divider walls needs a smaller
   * edge margin than a big box, or the walls end up with no fingers at all.
   * The user can still change these; only the starting value moves.
   */
  paramDefaults?: Record<string, ParamValue>;
  /** Shared parameters that do nothing for this design, kept out of the panel. */
  hide?: string[];
  /**
   * The materials, for a design that mixes them. They replace the page's one
   * preset, with its shared `thickness` and `burn`.
   */
  stocks?: StockSpec[];
  create(values: ParamValues, config: BoxesConfig): Boxes;
}

/** Small typed readers so generators stay free of casts. */
export function n(values: ParamValues, key: string, fallback = 0): number {
  const v = values[key];
  return typeof v === 'number' ? v : typeof v === 'string' && v !== '' && Number.isFinite(Number(v)) ? Number(v) : fallback;
}

export function b(values: ParamValues, key: string, fallback = false): boolean {
  const v = values[key];
  return typeof v === 'boolean' ? v : fallback;
}

export function s(values: ParamValues, key: string, fallback = ''): string {
  const v = values[key];
  return typeof v === 'string' ? v : fallback;
}
