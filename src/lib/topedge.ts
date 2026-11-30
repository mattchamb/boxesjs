/**
 * Top-edge handling, ported from `_TopEdge` in boxes.py `boxes/lids.py`.
 *
 * The single "top edge" choice on a box actually implies four different edges —
 * left, back, right, front — plus which extra lid parts to draw. This keeps
 * that mapping in one place.
 *
 * The UI's choice list is `TOP_EDGE_CHOICES`: boxes.py's own list, less the
 * handle edges `y`/`Y`, which this port does not offer as a top edge.
 */
import type { Boxes, EdgeSpec } from './boxes';
import { MOUNTING_SIDE, type MountingSettings } from './edges/mounting';
import type { HingeSettings } from './edges/hinge';
import type { CabinetHingeEdge } from './edges/cabinethinge';

/** Top edges this build supports, in boxes.py's menu order. */
export const TOP_EDGE_CHOICES = 'efFhcESŠikvLtG';

/** Bottom edges this build supports, in menu order. */
export const BOTTOM_EDGE_CHOICES = 'Fhse';

/**
 * Expand a top-edge choice into the four edges of a wall, in
 * [left, back, right, front] order.
 */
export function topEdges(box: Boxes, topEdge: string): [EdgeSpec, EdgeSpec, EdgeSpec, EdgeSpec] {
  const base = box.edges[topEdge] ? topEdge : 'e';
  let tl: EdgeSpec = base;
  let tb: EdgeSpec = base;
  let tr: EdgeSpec = base;
  let tf: EdgeSpec = base;

  if (base === 'i') {
    // The lid is hinged at the back only; its eye is at the start of the back.
    tl = tr = 'e';
    tb = 'j';
  } else if (base === 'k') {
    tl = tr = 'e';
  } else if (base === 'L') {
    // The lid slides in from the front, under rails on the sides.
    tl = 'M';
    tf = 'e';
    tr = 'N';
  } else if (base === 'v') {
    tl = tr = tf = 'e';
  } else if (base === 't') {
    // The handle triangle only makes sense on the two long sides.
    tf = 'e';
    tb = 'e';
  } else if (base === 'G') {
    // Mounting holes go on exactly one side.
    tl = tb = tr = tf = 'e';
    const side = (box.edges['G']!.settings as MountingSettings).side;
    if (side === MOUNTING_SIDE.LEFT) tl = 'G';
    else if (side === MOUNTING_SIDE.RIGHT) tr = 'G';
    else if (side === MOUNTING_SIDE.FRONT) tf = 'G';
    else tb = 'G';
  }

  return [tl, tb, tr, tf];
}

/** True when the chosen top edge means the box gets a solid top panel. */
export function isClosedTop(topEdge: string): boolean {
  return 'fFhŠ'.includes(topEdge);
}

/**
 * Draw the lid parts implied by the top edge.
 * Returns false when the top edge needs no extra parts.
 */
export function drawLid(box: Boxes, x: number, y: number, topEdge: string): boolean {
  // boxes.py passes the bottom's bed bolts to the click-on lid, but the click
  // edges ignore them, so they are not taken here.
  if (topEdge === 'c') {
    box.rectangularWall(x, y, 'CCCC', { move: 'up', label: 'Top' });
  } else if (topEdge === 'f') {
    box.rectangularWall(x, y, 'FFFF', { move: 'up', label: 'Top' });
  } else if ('FhŠ'.includes(topEdge)) {
    box.rectangularWall(x, y, 'ffff', { move: 'up', label: 'Top' });
  } else if (topEdge === 'L') {
    box.rectangularWall(x, y, 'Enlm', { move: 'up', label: 'Lid top' });
  } else if (topEdge === 'i') {
    box.rectangularWall(x, y, 'JeIE', { move: 'up', label: 'Lid top' });
  } else if (topEdge === 'k') {
    // Two half lids, each hinged at one side, with a grip where they meet.
    // boxes.py restores `outset` afterwards but leaves `grip_length` at five
    // thicknesses, so anything drawn later with these edges keeps the grip.
    const settings = box.edges['k']!.settings as HingeSettings;
    const outset = settings.outset;
    settings.setValues(box.thickness, true, { outset: true });
    const lx = x / 2.0 - 0.1 * box.thickness;
    settings.setValues(box.thickness, true, { grip_length: 5 });
    box.rectangularWall(lx, y, 'IeJe', { move: 'right', label: 'Lid top left' });
    box.rectangularWall(lx, y, 'IeJe', { move: 'mirror up', label: 'Lid top right' });
    box.rectangularWall(lx, y, 'IeJe', { move: 'left only' });
    settings.setValues(box.thickness, true, { outset });
  } else if (topEdge === 'v') {
    box.rectangularWall(x, y, 'VEEE', { move: 'up', label: 'Lid top' });
    (box.edges['v'] as CabinetHingeEdge).parts('up');
  } else if (topEdge === 'E') {
    box.rectangularWall(x, y, 'EEEE', { move: 'up', label: 'Lid top' });
    box.rectangularWall(x, y, 'eeee', { move: 'up', label: 'Lid bottom' });
  } else {
    return false;
  }
  return true;
}

/** Per-family overrides, keyed by the setting's boxes.py name. */
type FamilyOverrides = Record<string, number | string | boolean>;

/** Form-key prefix of each settings family `addTopEdgeSettings` takes. */
const TOP_EDGE_SETTING_PREFIXES = {
  fingerjoint: 'fj_',
  stackable: 'st_',
  hinge: 'hinge_',
  cabinethinge: 'cabinethinge_',
  slideonlid: 'slideonlid_',
  click: 'click_',
  roundedtriangle: 'rt_',
  mounting: 'mount_',
  handle: 'he_',
} as const;

/**
 * `_TopEdge.addTopEdgeSettings` (lids.py): a generator's own defaults for the
 * settings families its top edges use. boxes.py registers each family with
 * the overrides as argument defaults; here they become `paramDefaults` form
 * keys (PORTING §5), so `addTopEdgeSettings({ fingerjoint: { surroundingspaces:
 * 0.5 } })` reads exactly as the Python does.
 */
export function addTopEdgeSettings(
  overrides: Partial<Record<keyof typeof TOP_EDGE_SETTING_PREFIXES, FamilyOverrides>> = {},
): Record<string, number | string | boolean> {
  const out: Record<string, number | string | boolean> = {};
  for (const [family, values] of Object.entries(overrides)) {
    const prefix = TOP_EDGE_SETTING_PREFIXES[family as keyof typeof TOP_EDGE_SETTING_PREFIXES];
    for (const [k, v] of Object.entries(values ?? {})) out[prefix + k] = v;
  }
  return out;
}
