/**
 * Material presets.
 *
 * Thickness and kerf are the two values you retype on every job in boxes.py,
 * and speed/power are the ones you retype in LightBurn. Keeping all four in one
 * named preset means picking "3mm Birch Ply" is the only setup step: the model
 * regenerates with the right joint sizes and the exported file opens with the
 * layers already dialled in.
 */
import { LAYERS, type Layer } from './geom/colors';

export interface LayerMachineSettings {
  /** mm/s */
  speed: number;
  /** percent */
  power: number;
  passes: number;
  airAssist: boolean;
  /** Skip this layer entirely when exporting. */
  enabled: boolean;
}

export interface Material {
  id: string;
  name: string;
  /** mm — drives every relative joint dimension. */
  thickness: number;
  /** mm — half the beam width, applied as burn compensation. */
  kerf: number;
  layers: Record<Layer, LayerMachineSettings>;
  /** True for the shipped presets, which cannot be deleted. */
  builtin?: boolean;
}

const cut = (speed: number, power: number, passes = 1): LayerMachineSettings => ({
  speed,
  power,
  passes,
  airAssist: true,
  enabled: true,
});

const engrave = (speed: number, power: number): LayerMachineSettings => ({
  speed,
  power,
  passes: 1,
  airAssist: true,
  enabled: true,
});

/** The annotation layer is a tool layer: it exists to be looked at, not run. */
const toolLayer: LayerMachineSettings = {
  speed: 0,
  power: 0,
  passes: 1,
  airAssist: false,
  enabled: false,
};

/**
 * Inner cuts get the outline's settings. The layer exists for its order —
 * holes first, while the part is still held by the sheet — not for different
 * settings: the controller already slows for tight features, and a slower
 * feed only puts more heat into the finger holes and slots, widening them.
 */
function makeLayers(
  cutSetting: LayerMachineSettings,
  engraveSetting: LayerMachineSettings,
  scoreSetting: LayerMachineSettings,
): Record<Layer, LayerMachineSettings> {
  return {
    engrave: engraveSetting,
    score: scoreSetting,
    // Marked, not cut: cutting the bee icon's outlines would drop its etched
    // pieces out of the lid.
    yellow: { ...scoreSetting },
    inner: { ...cutSetting },
    cut: cutSetting,
    annotate: toolLayer,
  };
}

/**
 * Starting points, not gospel — every machine differs. These assume a 40 W
 * optical diode (Creality Falcon2 Pro 40W and friends): a 450 nm beam, so cuts
 * run at low feed rates and thick stock needs multiple passes. No cut goes over
 * 80% power, to spare the diode; the feed is slowed to make up for it.
 * Dial them in on scrap and save your own preset.
 *
 * No clear acrylic preset: a blue diode passes straight through transparent
 * acrylic and will not cut it at any speed, so only the opaque grade is listed.
 *
 * The first entry is what a fresh browser starts on, so it is the stock most
 * jobs here are actually cut from.
 */
export const BUILTIN_MATERIALS: Material[] = [
  {
    // Measured on the owner's machine: 500 mm/min at 100% clears 7mm in one
    // pass. Scaled from that to 400 mm/min at 80%, which is yet to be measured.
    id: 'ply-7',
    name: '7mm Plywood',
    thickness: 7.0,
    kerf: 0.1,
    layers: makeLayers(cut(6.67, 80), engrave(150, 20), engrave(60, 45)),
    builtin: true,
  },
  {
    id: 'ply-3',
    name: '3mm Birch Ply',
    thickness: 3.0,
    kerf: 0.09,
    layers: makeLayers(cut(9.6, 80), engrave(150, 20), engrave(60, 45)),
    builtin: true,
  },
  {
    // Not measured. The cut is worked out from the one on 4.8mm MDF, by
    // thickness and then a tenth slower: 800 mm/min. The rest is 4.8mm's.
    id: 'mdf-3',
    name: '3mm MDF',
    thickness: 3.0,
    kerf: 0.1,
    layers: makeLayers(cut(13.33, 80), engrave(120, 25), engrave(50, 50)),
    builtin: true,
  },
  {
    // The cut is measured on the owner's machine: 550 mm/min at 80% clears it
    // in one pass. The engrave layers are 6mm MDF's starting points.
    id: 'mdf-4.8',
    name: '4.8mm MDF',
    thickness: 4.8,
    kerf: 0.1,
    layers: makeLayers(cut(550 / 60, 80), engrave(120, 25), engrave(50, 50)),
    builtin: true,
  },
  {
    // The cut is the one measured on 9mm MDF, so it should clear this with
    // room to spare. One pass may do, but that is yet to be measured.
    id: 'mdf-6',
    name: '6mm MDF',
    thickness: 6.0,
    kerf: 0.1,
    layers: makeLayers(cut(8.33, 80, 2), engrave(120, 25), engrave(50, 50)),
    builtin: true,
  },
  {
    // The cut is measured on the owner's machine: 500 mm/min at 80% clears it
    // in two passes. The kerf and engrave layers are 6mm MDF's starting points.
    id: 'mdf-9',
    name: '9mm MDF',
    thickness: 9.0,
    kerf: 0.1,
    layers: makeLayers(cut(8.33, 80, 2), engrave(120, 25), engrave(50, 50)),
    builtin: true,
  },
  {
    id: 'acrylic-3',
    name: '3mm Black Acrylic',
    thickness: 3.0,
    kerf: 0.07,
    layers: makeLayers(cut(4.8, 80, 2), engrave(100, 15), engrave(40, 40)),
    builtin: true,
  },
  {
    id: 'card-2',
    name: '2mm Greyboard',
    thickness: 2.0,
    kerf: 0.05,
    layers: makeLayers(cut(25, 70), engrave(200, 12), engrave(100, 25)),
    builtin: true,
  },
  {
    // Single-wall corrugated, as from a shipping box. The cut is measured on
    // the owner's machine: 2100 mm/min at 70% clears it in one pass. The
    // engrave layers are still starting points. The flutes char wider than a
    // solid sheet does, hence the kerf. Air assist keeps them from catching, and
    // engraving burns through the thin outer liner quickly, so it runs light.
    id: 'corrugated-3',
    name: '3mm Corrugated Cardboard',
    thickness: 3.0,
    kerf: 0.1,
    layers: makeLayers(cut(35, 70), engrave(250, 10), engrave(120, 20)),
    builtin: true,
  },
];

const STORAGE_KEY = 'boxesjs.materials.v1';
const SELECTED_KEY = 'boxesjs.material.selected.v1';

function hasStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

/** Built-in presets plus anything the user has saved. */
export function loadMaterials(): Material[] {
  if (!hasStorage()) return [...BUILTIN_MATERIALS];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...BUILTIN_MATERIALS];
    const custom = JSON.parse(raw) as Material[];
    if (!Array.isArray(custom)) return [...BUILTIN_MATERIALS];
    return [...BUILTIN_MATERIALS, ...custom.map(upgradeMaterial).filter(isMaterial).map((m) => ({ ...m, builtin: false }))];
  } catch {
    return [...BUILTIN_MATERIALS];
  }
}

export function saveCustomMaterials(materials: Material[]): void {
  if (!hasStorage()) return;
  const custom = materials.filter((m) => !m.builtin);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(custom));
}

export function upsertMaterial(material: Material): Material[] {
  const all = loadMaterials();
  const idx = all.findIndex((m) => m.id === material.id);
  if (idx >= 0 && !all[idx]!.builtin) all[idx] = material;
  else if (idx < 0) all.push(material);
  saveCustomMaterials(all);
  return all;
}

export function deleteMaterial(id: string): Material[] {
  const all = loadMaterials().filter((m) => m.builtin || m.id !== id);
  saveCustomMaterials(all);
  return all;
}

export function getSelectedMaterialId(): string | null {
  if (!hasStorage()) return null;
  return localStorage.getItem(SELECTED_KEY);
}

export function setSelectedMaterialId(id: string): void {
  if (!hasStorage()) return;
  localStorage.setItem(SELECTED_KEY, id);
}

const STOCKS_KEY = 'boxesjs.material.stocks.v1';

function savedStocks(): Record<string, string> {
  if (!hasStorage()) return {};
  try {
    return (JSON.parse(localStorage.getItem(STOCKS_KEY) ?? '{}') as Record<string, string> | null) ?? {};
  } catch {
    return {};
  }
}

/**
 * The preset for one material of a design that mixes them: the one last chosen
 * for it, or else the one nearest its thickness.
 */
export function stockMaterial(generator: string, stock: string, thickness: number, all: Material[]): Material | undefined {
  const saved = savedStocks()[`${generator}.${stock}`];
  const off = (m: Material) => Math.abs(m.thickness - thickness);
  return (
    all.find((m) => m.id === saved) ??
    all.reduce<Material | undefined>((best, m) => (!best || off(m) < off(best) - 1e-9 ? m : best), undefined)
  );
}

export function setStockMaterialId(generator: string, stock: string, id: string): void {
  if (!hasStorage()) return;
  localStorage.setItem(STOCKS_KEY, JSON.stringify({ ...savedStocks(), [`${generator}.${stock}`]: id }));
}

export function findMaterial(id: string | null | undefined): Material | undefined {
  if (!id) return undefined;
  return loadMaterials().find((m) => m.id === id);
}

/** Duplicate a preset so a built-in can be used as a starting point. */
export function cloneMaterial(source: Material, name: string): Material {
  return {
    ...structuredClone(source),
    id: `custom-${Date.now().toString(36)}`,
    name,
    builtin: false,
  };
}

export function exportMaterials(materials: Material[]): string {
  return JSON.stringify(
    { version: 1, materials: materials.filter((m) => !m.builtin) },
    null,
    2,
  );
}

export function importMaterials(json: string): Material[] {
  const parsed = JSON.parse(json) as { materials?: unknown };
  const list = Array.isArray(parsed.materials) ? parsed.materials : [];
  const valid = list.map(upgradeMaterial).filter(isMaterial).map((m) => ({ ...m, builtin: false }));
  if (valid.length === 0) throw new Error('No valid materials found in that file');
  const all = [...loadMaterials().filter((m) => !m.builtin), ...valid];
  saveCustomMaterials(all);
  return loadMaterials();
}

/**
 * Presets saved before the yellow layer existed lack it; give them their
 * deep-engrave settings rather than dropping the whole preset as invalid.
 */
export function upgradeMaterial(v: unknown): unknown {
  if (typeof v !== 'object' || v === null) return v;
  const layers = (v as { layers?: Record<string, unknown> }).layers;
  if (typeof layers !== 'object' || layers === null || 'yellow' in layers) return v;
  if (typeof layers['score'] !== 'object') return v;
  return { ...v, layers: { ...layers, yellow: { ...(layers['score'] as object) } } };
}

function isMaterial(v: unknown): v is Material {
  if (typeof v !== 'object' || v === null) return false;
  const m = v as Partial<Material>;
  return (
    typeof m.id === 'string' &&
    typeof m.name === 'string' &&
    typeof m.thickness === 'number' &&
    typeof m.kerf === 'number' &&
    typeof m.layers === 'object' &&
    m.layers !== null &&
    LAYERS.every((l) => typeof (m.layers as Record<string, unknown>)[l] === 'object')
  );
}

/** Rough job time from cut length and the preset's feed rates, in seconds. */
export function estimateSeconds(
  lengthByLayer: Record<Layer, number>,
  material: Material,
): number {
  let seconds = 0;
  for (const layer of LAYERS) {
    const settings = material.layers[layer];
    if (!settings.enabled || settings.speed <= 0) continue;
    seconds += (lengthByLayer[layer] / settings.speed) * settings.passes;
  }
  return seconds;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  if (m === 0) return `${s}s`;
  const h = Math.floor(m / 60);
  if (h === 0) return `${m}m ${s}s`;
  return `${h}h ${m % 60}m`;
}
