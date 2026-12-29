/**
 * Card Display Case — this port's own; boxes.py has no counterpart.
 *
 * A lockable counter-top case for trading cards that comes apart and packs
 * flat in a suitcase. It is cut from three different sheets:
 *
 * - `walls`: thick plywood, for the box itself, which takes the locks.
 * - `stand`: thin sheet, for the sloped shelves and the ribs under them. Those
 *   slot together without glue.
 * - `base`: medium sheet, for the floor, the strips that hold it up, and the
 *   cheeks: strong enough there, and they would take a third of the plywood.
 *
 * Each is a stock of its own (`Boxes.useStock`), with its own thickness, kerf
 * and layers, so one file cuts the lot. The shared `thickness` and `burn` are
 * unused: they follow a single material preset, and this has three.
 *
 * The lid is a plain rectangle of clear sheet with no hinge. Its front edge
 * sits under a lip on the front wall. For selling it is propped up on two
 * cheeks, whose hooks hold its back edge; for closing the cheeks come out, it
 * lies flat on the walls, and padlocks through the back wall's lugs hold it.
 *
 * `cardCaseGeometry` works in the case's own frame: x = 0 and y = 0 in the
 * middle, y towards the back, z = 0 on the table. Side views are (y, z).
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamValues } from '../params/schema';
import { n, s, type GeneratorDef } from './types';

export type SheetName = 'walls' | 'stand' | 'base';
export type Pt = readonly [number, number];

export interface CardCaseOptions {
  columns: number;
  rows: number;
  itemWidth: number;
  itemHeight: number;
  itemThickness: number;
  /** Slope of the shelves, degrees. */
  lean: number;
  /** Height of the closed lid's underside; 0 for as low as the cards allow. */
  height: number;
  wall: number;
  stand: number;
  base: number;
  lid: number;
  slotFit: number;
  shackleHole: number;
  /** Lid cut from the base's sheet, to try the case without buying acrylic. */
  practiceLid: boolean;
  /** Add the plate and tab that find the right slot width. */
  gauge: boolean;
}

export interface Vertex {
  x: number;
  y: number;
  /** Corner radius. */
  r?: number;
  /**
   * Replace the edge from here to the next corner with most of a circle of
   * this radius, cut into the part: a notch end too round to start a crack.
   */
  bite?: number;
}

export type CaseHole =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r?: number }
  | { kind: 'round'; x: number; y: number; d: number };

export interface CasePart {
  name: string;
  sheet: SheetName;
  /** Counter-clockwise. */
  outline: Vertex[];
  holes: CaseHole[];
  copies?: string[];
}

export interface FlatPack {
  long: number;
  short: number;
  /** Thickness of one case's stack, with padding. */
  stack: number;
}

export interface CardCaseGeometry {
  inner: { width: number; depth: number };
  width: number;
  /** The closed lid's underside. */
  height: number;
  colPitch: number;
  rowPitch: number;
  shelf: { width: number; depth: number; z: number };
  /** Along the shelf from its front edge to the item's foot. */
  itemOffset: number;
  /** Left to right. Their posts alternate from row to row. */
  ribs: number[];
  floor: number;
  lid: { width: number; depth: number; thickness: number };
  /** Widest stretch of closed lid between things that hold it up. */
  lidSpan: number;
  parts: CasePart[];
  pack: FlatPack;
  /** kg, of one empty case with its lid. */
  mass: number;
  fatal: { message: string; param: string } | null;
}

const RAD = Math.PI / 180;
/**
 * How far the lid opens. Lower keeps the cheeks low, but leaves less room to
 * reach in from the back, where the padlock lugs take some of it.
 */
const OPEN = 15;
/** How far the strips under the base stick out from the walls. */
const LEDGE = 5;
/** Room left for the stand's parts when packed flat, which the ledges stay within. */
const PACK_GAP = 10;
const LIP = 14;
/** Over the closed lid: enough for it to tilt to 20°, so more than `OPEN` needs. */
const LIP_GAP = 2.5;
const SUPPORT = 10;
const RUNNER = 30;
/** How far a rib's feet reach to each side, where there is room. */
const FOOT = 20;
/** Tall enough for the joint to hold a rib upright, and no more. */
const FOOT_HEIGHT = 16;
/** The feet push on by hand, so that they stay on when the stand is lifted. */
const FOOT_FIT = 0.1;
/** Furthest apart the ribs may stand, unless one column is wider: a loaded shelf sags past this. */
const RIB_SPAN = 270;
const HOOK = 20;
const REACH = 11;
const TAB = 15;
/** The stand's slots are this much wider than the sheet, and tabs this much shorter. */
const LOOSE = 0.2;
/** Front to back between the stand and the walls: enough to lower it in under the lid support. */
const STAND_PLAY = 0.5;
/**
 * How far the thumbscrew's hole in a cheek reaches up and down. The cheek stands
 * on the base and its ledge, so a sheet off its stated thickness counts twice.
 */
const THUMB_PLAY = 1;
const PADDING = 4;
/** kg/m³. */
const DENSITY = { ply: 560, mdf: 750, acrylic: 1190 };

const rect = (x0: number, y0: number, x1: number, y1: number): Vertex[] => [
  { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
];
const v = (x: number, y: number, r = 0): Vertex => ({ x, y, r });
const half = (x: number) => Math.floor(x * 2 + 1e-6) / 2;

export function ringArea(p: readonly { x: number; y: number }[]): number {
  return p.reduce((a, q, i) => {
    const w = p[(i + 1) % p.length]!;
    return a + (q.x * w.y - w.x * q.y) / 2;
  }, 0);
}

export function cardCaseGeometry(o: CardCaseOptions): CardCaseGeometry {
  const { columns, rows, wall: p, stand: t, base: b, lid } = o;
  const lean = o.lean * RAD;
  const [sin, cos, tan] = [Math.sin(lean), Math.cos(lean), Math.tan(lean)];

  // Across. A rib's post stands between two columns, a millimetre from each.
  const colPitch = o.itemWidth + t + 2;
  // Ribs stand in the outermost gaps, or outside the cards if there is only
  // one gap, and as few as will do between: one in every gap looks crowded.
  const outer = columns > 2 ? columns / 2 - 1 : columns / 2;
  const between = Math.max(1, Math.min(3, Math.floor(RIB_SPAN / colPitch)));
  const bays = Math.ceil((2 * outer) / between);
  const ribs = Array.from({ length: bays + 1 }, (_, i) => (Math.round((i * 2 * outer) / bays) - outer) * colPitch);
  // Three columns once had ribs outside the cards too. The case keeps that
  // width, so that parts cut then still fit.
  const reach = (Math.min(columns, 3) / 2) * colPitch;
  // At the default sizes this only just lies straight on a 415 mm sheet, so
  // widening it costs a lot of them.
  const shelfWidth = Math.max(columns * colPitch - (t + 2) + 1, 2 * reach + 16);
  // Between the cheeks, which are cut from the base's sheet.
  const innerW = shelfWidth + 2 * b + 2;
  const width = innerW + 2 * p + 12;
  const xEnd = innerW / 2 + p / 2;

  // Front to back. An item's face must not reach over the card stop in front
  // of its foot, so a thicker one starts further up the shelf.
  const itemOffset = o.itemThickness * tan + 0.08;
  const step = 2;
  const pitch = half((o.itemHeight + itemOffset - 0.95) * cos - 0.35);
  const depth = rows * pitch + 4;
  const front = -depth / 2;
  const back = depth / 2;
  const shelfDepth = Math.floor((pitch - 10.9) / cos + 1e-6);
  const tooth = pitch - t;

  // Up.
  const floor = 2 * b;
  const shelfZ = Math.max(17, floor + 6);
  const itemTop = shelfZ + (rows - 1) * step + (itemOffset + o.itemHeight) * sin + (t + o.itemThickness) * cos;
  const lowest = Math.ceil(itemTop + 5);
  const h = o.height > 0 ? o.height : Math.max(70, lowest);
  const foot = shelfZ - floor;
  const postTop = h - floor - 0.2;
  const slopeZ = (tooth - t * sin) * tan;
  // The stop ends just under the overhang of the items in front of it.
  const stopH = Math.round(slopeZ + t / cos - 3.5 - step);
  const hookTop = Math.min(22, stopH - 5, Math.floor(slopeZ - step - 1));
  const hook0 = hookTop - 10;

  const fail = (): CardCaseGeometry['fatal'] => {
    if (o.height > 0 && o.height < lowest) {
      return { message: `The cards need at least ${lowest} mm to close the lid. Raise this, or set 0 to fit them.`, param: 'height' };
    }
    if (hook0 < 3 || shelfDepth < 45) {
      return { message: 'Items this short leave no room for the card stops at this slope. Use a steeper card angle or taller items.', param: 'item_height' };
    }
    return null;
  };

  const parts: CasePart[] = [];
  const add = (sheet: SheetName, name: string, outline: Vertex[], holes: CaseHole[] = [], copies?: string[]) =>
    parts.push({ name, sheet, outline, holes, ...(copies ? { copies } : {}) });

  // --- Walls ---------------------------------------------------------------
  const tabZ = [h / 4, (3 * h) / 4];
  const corners: CaseHole[] = [-xEnd, xEnd].flatMap((x): CaseHole[] => [
    ...tabZ.map((y): CaseHole => ({ kind: 'rect', x, y, w: p + o.slotFit, h: TAB + o.slotFit })),
    { kind: 'round', x, y: h / 2, d: 4.4 },
  ]);
  const frontH = h + lid + LIP_GAP + LIP;
  const w2 = width / 2;
  add('walls', 'front', [v(-w2, 0), v(w2, 0), v(w2, frontH, 6), v(-w2, frontH, 6)], corners);

  // The hole starts just above the closed lid, so the shackle lies over the
  // lid's back edge. The lug is narrower on the side the other leg comes down.
  const lockX = (5 / 16) * width - 20;
  const lockZ = h + lid + 0.7 + o.shackleHole / 2;
  const lugTop = lockZ + o.shackleHole / 2 + 14;
  const lug = (x: number) => [v(x + 26, h, 5), v(x + 26, lugTop, 8), v(x - 16, lugTop, 8), v(x - 16, h, 5)];
  add('walls', 'back', [v(-w2, 0), v(w2, 0), v(w2, h), ...lug(lockX), ...lug(-lockX), v(-w2, h)], [
    ...corners,
    ...[-lockX, lockX].map((x): CaseHole => ({ kind: 'round', x, y: lockZ, d: o.shackleHole })),
  ]);

  // Side view, front to the left. The pair is alike: the second is turned over.
  const link = depth / 2 - 43;
  // High enough that its slot in the cheek stays clear of the floor.
  const linkLow = Math.max(24, floor + 14.5);
  const thumb: Pt = [depth / 2 - 45, h - 10];
  const [t0, t1] = tabZ.map((z) => [z - TAB / 2, z + TAB / 2] as const) as [readonly [number, number], readonly [number, number]];
  const out = depth / 2 + p;
  // A square nut sits in the pocket, and the corner's screw runs in the slot.
  const nut = (k: 1 | -1): Vertex[] => {
    const pts: Pt[] = [[depth / 2, -2.2], [depth / 2 - 8.5, -2.2], [depth / 2 - 8.5, -3.6], [depth / 2 - 12, -3.6], [depth / 2 - 12, -2.2], [depth / 2 - 15, -2.2]];
    const all: Pt[] = [...pts, ...[...pts].reverse().map(([x, y]): Pt => [x, -y])];
    return all.map(([x, y]) => v(k * x, h / 2 + k * y));
  };
  const side = (k: 1 | -1): Vertex[] => {
    const [lo, hi] = k === 1 ? [t0, t1] : [t1, t0];
    const [e, f] = k === 1 ? [0, 1] : [1, 0];
    const tab = (z: readonly [number, number]) => [v(k * depth / 2, z[e]!), v(k * out, z[e]!), v(k * out, z[f]!), v(k * depth / 2, z[f]!)];
    return [...tab(lo), ...nut(k), ...tab(hi)];
  };
  add('walls', 'end', [v(front, 0), v(back, 0), ...side(1), v(back, h), v(front, h), ...side(-1)], [
    { kind: 'round', x: -link, y: h - 15, d: 6.5 },
    { kind: 'round', x: link, y: linkLow, d: 6.5 },
    { kind: 'round', x: thumb[0], y: thumb[1], d: 8 },
  ], ['right end', 'left end']);
  add('walls', 'lip', rect(0, 0, width - 12, LIP));
  add('walls', 'lid support', rect(0, 0, innerW - 2, SUPPORT));

  // A cheek fills the side under the raised lid. `at` is a point beside the
  // lid: d along it from its front edge, up from its underside.
  const lidDepth = depth - 1;
  const [os, oc] = [Math.sin(OPEN * RAD), Math.cos(OPEN * RAD)];
  const at = (d: number, up: number, r = 0): Vertex => v(front + 2.4 + d * oc - up * os, h + d * os + up * oc, r);
  const grip = lid + 0.6;
  const end = lidDepth + LIP_GAP;
  const corner = at(end, 0);
  const biteR = 7;
  const biteAt = lidDepth + 3 - Math.sqrt(biteR ** 2 - (grip / 2) ** 2);
  const cheek: Vertex[] = [
    v(front + 14.5, floor + 14, 2),
    v(front + 28.5, floor, 2),
    v(back - 13, floor, 4),
    v(back - 13, h + 2, 6),
    v(corner.x + 42.5, corner.y - 26.5, 8),
    v(corner.x + 42.5, corner.y + 17.5, 4),
    at(lidDepth + 40, grip + HOOK, 6),
    at(end - REACH, grip + HOOK, 4),
    at(end - REACH, grip, 0.8),
    { ...at(biteAt, grip), bite: biteR },
    at(biteAt, 0),
    at(12.1 / oc, 0),
  ];
  const linkSlot = (y0: number, z: number): CaseHole => ({ kind: 'rect', x: y0 + 6.75, y: z, w: 29.5, h: 16, r: 8 });
  add('base', 'cheek', cheek, [
    { kind: 'rect', x: thumb[0], y: thumb[1], w: 6.6, h: 6.6 + 2 * THUMB_PLAY, r: 3.3 },
    // Room for the bolts that join two cases, and for the cheek to slide.
    linkSlot(-link - 13, h - 15),
    linkSlot(link - 13, linkLow + 1),
  ], ['right cheek', 'left cheek']);

  if (o.gauge) {
    const first = p - 0.5;
    const holes: CaseHole[] = [];
    for (let i = 0; i < GAUGE_SLOTS; i++) {
      holes.push({ kind: 'rect', x: 15 + 20 * i, y: 24, w: first + GAUGE_STEP * i, h: TAB + 0.1 });
    }
    add('walls', 'slot test', rect(0, 0, 130, 40), holes);
    add('walls', 'slot test tab', [v(0, 0), v(50, 0), v(50, 12.5), v(50 + 15, 12.5), v(50 + 15, 27.5), v(50, 27.5), v(50, 40), v(0, 40)]);
  }

  // --- Stand ---------------------------------------------------------------
  const mid = shelfDepth / 2;
  const post0 = Math.round(0.325 * pitch);
  const postW = Math.round(0.42 * pitch);
  const inset = t * sin;
  const seat = (i: number, a: number) => foot + i * step + (a - inset) * tan;
  const onShelf = (i: number, d: number, up: number) => v(i * pitch + inset + d * cos - up * sin, foot + i * step + d * sin + up * cos);
  // Feet across the ribs keep them from leaning sideways. Each crosses its rib
  // half and half, pushed on from below, hidden under the first or last shelf
  // between a post and the shelf's back edge.
  const footAt = (post0 + postW + inset + shelfDepth * cos) / 2;
  const footH = Math.min(FOOT_HEIGHT, Math.floor(seat(0, footAt - t / 2 - FOOT_FIT) - 0.5));
  const footSlot = (t + FOOT_FIT) / 2;
  const footSlots = [rows - 1, 0].flatMap((row) => {
    const x = row * pitch + footAt;
    const z = footH / 2 + LOOSE / 2;
    return [v(x + footSlot, 0), v(x + footSlot, z), v(x - footSlot, z), v(x - footSlot, 0)];
  });
  // Each row has a post on every other rib, and the next row on the rest.
  const posted = (rib: number, row: number) => (rib + row) % 2 === 0;
  const ribOutline = (rib: number): Vertex[] => {
    const top: Vertex[] = [];
    for (let i = 0; i < rows; i++) {
      const x = i * pitch;
      if (i === 0) top.push(v(0, foot), onShelf(0, 0, 0));
      else top.push(v(x + t + 1.2, foot + i * step), v(x + t + 1.2, seat(i, t + 1.2)));
      if (posted(rib, i)) {
        top.push(v(x + post0, seat(i, post0), 1.5), v(x + post0, postTop, 2), v(x + post0 + postW, postTop, 2), v(x + post0 + postW, seat(i, post0 + postW), 1.5));
      } else {
        top.push(onShelf(i, mid - 10, 0), onShelf(i, mid - 10, t - LOOSE), onShelf(i, mid + 10, t - LOOSE), onShelf(i, mid + 10, 0));
      }
      if (i < rows - 1) {
        // A hook the card stop pushes on to, and the flat it slides along.
        const z = foot + (i + 1) * step;
        top.push(v(x + tooth, seat(i, tooth)), v(x + tooth, z + hookTop), v(x + pitch, z + hookTop), v(x + pitch, z + hook0), v(x + tooth, z + hook0), v(x + tooth, z));
      } else {
        // A finger behind the last row, under the closed lid's back edge. It
        // reaches the back wall, so the stand cannot slide.
        const end = depth - STAND_PLAY;
        top.push(v(x + pitch - 7.5, seat(i, pitch - 7.5)), v(x + pitch - 7.5, postTop, 1), v(end, postTop, 1), v(end, 0));
      }
    }
    // Listed front to back over the top, so reversed to run counter-clockwise.
    return [v(0, 0), ...top, ...footSlots].reverse();
  };
  const every2nd = (names: string[], from: number) => names.filter((_, i) => i % 2 === from);
  const ribNames = ribs.length === 2 ? ['left rib', 'right rib'] : ribs.map((_, i) => `rib ${i + 1}`);
  const shelfNames = Array.from({ length: rows }, (_, i) => `shelf ${i + 1}`);
  const PAIR = [['odd', 0], ['even', 1]] as const;
  for (const [name, k] of PAIR) add('stand', `${name} rib`, ribOutline(k), [], every2nd(ribNames, k));

  const slot = t + LOOSE;
  const s0 = (post0 - inset) / cos - 2;
  const s1 = (post0 - inset + postW + inset) / cos + 2;
  const sw = shelfWidth / 2;
  // With two ribs, one of these is the other turned over.
  for (const [name, row] of PAIR) {
    add('stand', `${name} shelf`, rect(-sw, 0, sw, shelfDepth), ribs.map((x, k): CaseHole => (posted(k, row)
      ? { kind: 'rect', x, y: (s0 + s1) / 2, w: slot, h: s1 - s0 }
      : { kind: 'rect', x, y: mid, w: slot, h: 20 + LOOSE })), every2nd(shelfNames, row));
  }
  add('stand', 'card stop', rect(-sw, 0, sw, stopH),
    ribs.map((x): CaseHole => ({ kind: 'rect', x, y: hook0 + 5, w: slot, h: 10 + LOOSE })),
    Array.from({ length: rows - 1 }, (_, i) => `card stop ${i + 1}`));

  // Neither past the shelves' ends nor into the next rib's.
  const outward = Math.min(FOOT, sw - outer * colPitch);
  const inward = Math.min(FOOT, (Math.min(...ribs.slice(1).map((x, i) => x - ribs[i]!)) - 2) / 2);
  const footZ = footH / 2 - LOOSE / 2;
  add('stand', 'foot', [
    v(-outward, 0), v(inward, 0), v(inward, footH, 3), v(footSlot, footH), v(footSlot, footZ), v(-footSlot, footZ), v(-footSlot, footH), v(-outward, footH, 3),
  ], [], ribNames.flatMap((q) => ['front', 'back'].map((end) => `${q} ${end} foot`)));

  // --- Base ----------------------------------------------------------------
  const lidWidth = width - 2;
  add('base', 'base', rect(0, 0, innerW - 1, depth - 1));
  if (o.practiceLid) add('base', 'practice lid', rect(0, 0, lidWidth, lidDepth));
  add('base', 'ledge', rect(0, 0, innerW - 22, LEDGE), [], ['front ledge', 'back ledge']);
  add('base', 'end ledge', rect(0, 0, depth - 2, LEDGE), [], ['right ledge', 'left ledge']);
  // On the table under each rib, so weight on the lid goes straight down. Ribs
  // outside the cards stand beside the end ledges, with no room or need for one.
  const under = ribs.filter((x) => Math.abs(x) < (columns / 2) * colPitch - 1);
  if (under.length) add('base', 'runner', rect(0, 0, depth - 26, RUNNER), [], under.map((_, i) => `runner ${i + 1}`));

  const props = [-innerW / 2, ...ribs, innerW / 2];
  const lidSpan = Math.max(...props.slice(1).map((x, i) => x - props[i]!));

  const thick = { walls: p, stand: t, base: b };
  const volume = (q: CasePart) => {
    const holes = q.holes.reduce((a, k) => a + (k.kind === 'round' ? (Math.PI * k.d ** 2) / 4 : k.w * k.h), 0);
    return (ringArea(q.outline) - holes) * thick[q.sheet] * (q.copies?.length ?? 1);
  };
  const mass = parts.filter((q) => !/slot test|practice/.test(q.name))
    .reduce((m, q) => m + volume(q) * (q.sheet === 'walls' ? DENSITY.ply : DENSITY.mdf), lidWidth * lidDepth * lid * DENSITY.acrylic) / 1e9;

  const standHeights = [
    ...Array<number>(rows).fill(shelfDepth),
    ...Array<number>(ribs.length).fill(postTop),
    ...Array<number>(rows - 1).fill(stopH),
    ...Array<number>(2 * ribs.length).fill(footH),
  ];
  const wallsFlat = frontH + lugTop + 2 * h;
  const layers = Math.max(1, Math.floor(PACK_GAP / t));
  // Laid inside face up, the walls' ledges stand up in two pairs, with the
  // stand's parts in the troughs between them: below the lid support, between
  // the pairs, and beyond the last pair. The CAD model's stack leaves a shelf
  // sticking out there nearly whole, so allow for that even where a tighter
  // arrangement might be found.
  let extra = shelfDepth - 10;
  const troughs = () => [h - b - SUPPORT, lugTop + h - 2 * b, h - b + extra];
  while (extra < 1000 && !fitsLayers(standHeights, troughs(), layers)) extra += 5;
  const cheekX = cheek.map((q) => q.x);
  const pack: FlatPack = {
    long: Math.max(width, depth + 2 * p, Math.max(...cheekX) - Math.min(...cheekX)),
    short: Math.max(lidDepth, wallsFlat + extra, pairHeight(cheek)),
    stack: p + PACK_GAP + b + b + b + lid + PADDING,
  };

  return {
    inner: { width: innerW, depth },
    width,
    height: h,
    colPitch,
    rowPitch: pitch,
    shelf: { width: shelfWidth, depth: shelfDepth, z: shelfZ },
    itemOffset,
    ribs,
    floor,
    lid: { width: lidWidth, depth: lidDepth, thickness: lid },
    lidSpan,
    parts,
    pack,
    mass,
    fatal: fail(),
  };
}

const GAUGE_SLOTS = 6;
const GAUGE_STEP = 0.2;

/** Whether strips this wide fit the troughs, each filled in `layers`, first fit. */
function fitsLayers(strips: number[], troughs: number[], layers: number): boolean {
  const room = troughs.flatMap((w) => Array<number>(layers).fill(w));
  return [...strips].sort((a, b) => b - a).every((w) => {
    const i = room.findIndex((r) => r >= w);
    if (i < 0) return false;
    room[i]! -= w;
    return true;
  });
}

/** Width of two of these side by side, one turned end for end, 2 mm apart. */
function pairHeight(outline: Vertex[]): number {
  const xs = outline.map((q) => q.x);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const low = Math.min(...outline.map((q) => q.y));
  const top = (x: number) => {
    let best = low;
    outline.forEach((a, i) => {
      const c = outline[(i + 1) % outline.length]!;
      if (x < Math.min(a.x, c.x) || x > Math.max(a.x, c.x)) return;
      best = Math.max(best, a.x === c.x ? Math.max(a.y, c.y) : a.y + ((c.y - a.y) * (x - a.x)) / (c.x - a.x));
    });
    return best;
  };
  let sum = 0;
  for (let i = 0; i <= 400; i++) {
    const x = x0 + ((x1 - x0) * i) / 400;
    sum = Math.max(sum, top(x) + top(x0 + x1 - x));
  }
  return sum + 2 - 2 * low;
}

/** How many of a flat-packed case fit in a suitcase, stacked. */
export function casesInSuitcase(f: FlatPack, bag: readonly [number, number, number]): number {
  const [a, c] = [Math.max(bag[0], bag[1]), Math.min(bag[0], bag[1])];
  const [l, w] = [Math.max(f.long, f.short), Math.min(f.long, f.short)];
  return l <= a && w <= c ? Math.floor(bag[2] / f.stack + 1e-9) : 0;
}

/** The smallest turn, in degrees, at which a part fits the bed; null if none does. */
export function bedAngle(outline: Vertex[], bed: readonly [number, number]): number | null {
  // A quarter turn is as good as none.
  for (let a = 0; a <= 90; a++) {
    const deg = a <= 1 ? a * 90 : a - 1;
    const [c, q] = [Math.cos(deg * RAD), Math.sin(deg * RAD)];
    const xs = outline.map((k) => k.x * c - k.y * q);
    const ys = outline.map((k) => k.x * q + k.y * c);
    if (Math.max(...xs) - Math.min(...xs) <= bed[0] && Math.max(...ys) - Math.min(...ys) <= bed[1]) return deg;
  }
  return null;
}

export interface CardCaseSetup {
  /** Half the beam's width in each material. */
  kerf: Record<SheetName, number>;
  build: 'case' | 'test';
  bed: readonly [number, number];
  baseCut: 'auto' | 'laser' | 'saw';
  /** Inside, or null not to check. */
  suitcase: readonly [number, number, number] | null;
}

/**
 * The options for a small case with the full one's joints: up to 3 × 3, or
 * fewer if a part would not lie square on the bed.
 */
export function testOptions(o: CardCaseOptions, bed: readonly [number, number]): CardCaseOptions {
  const make = (columns: number, rows: number): CardCaseOptions => ({ ...o, columns, rows, lid: o.base, practiceLid: true, gauge: true });
  for (const [c, r] of [[3, 3], [3, 2], [2, 3], [2, 2]] as const) {
    if (c > o.columns || r > o.rows) continue;
    const small = make(c, r);
    if (cardCaseGeometry(small).parts.every((q) => [0, 90].includes(bedAngle(q.outline, bed) ?? -1))) return small;
  }
  return make(2, 2);
}

const mm = (x: number) => String(Math.round(x * 10 + 1e-6) / 10);
const SHEETS: SheetName[] = ['walls', 'stand', 'base'];
const SHEET_LABEL: Record<SheetName, string> = { walls: 'Walls', stand: 'Shelves and ribs', base: 'Base and cheeks' };

export class CardCase extends Boxes {
  constructor(
    private o: CardCaseOptions,
    private setup: CardCaseSetup,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const { setup } = this;
    const o = setup.build === 'test' ? testOptions(this.o, setup.bed) : this.o;
    const g = cardCaseGeometry(o);
    if (g.fatal) {
      this.warn(g.fatal.message, g.fatal.param);
      return;
    }
    const base = g.parts.find((q) => q.name === 'base')!;
    const sawn = setup.baseCut === 'saw' || (setup.baseCut === 'auto' && bedAngle(base.outline, setup.bed) === null);
    const parts = g.parts.filter((q) => !(sawn && q === base));
    this.describe(o, g, sawn);
    this.checkBed(parts);
    this.checkSuitcase(o, g);

    const thickness = { walls: o.wall, stand: o.stand, base: o.base };
    for (const sheet of SHEETS) {
      this.useStock({ id: sheet, name: `${SHEET_LABEL[sheet]}, ${mm(thickness[sheet])} mm` }, setup.kerf[sheet]);
      const mine = parts.filter((q) => q.sheet === sheet);
      const widest = Math.max(...mine.map((q) => size(q.outline).w));
      this.ctx.save();
      for (const q of mine) for (const name of q.copies ?? [q.name]) this.part(q, name);
      this.ctx.restore();
      this.rectangularWall(widest, 10, 'eeee', { move: 'right only' });
    }
  }

  private describe(o: CardCaseOptions, g: CardCaseGeometry, sawn: boolean): void {
    const test = this.setup.build === 'test';
    this.note(
      `${o.columns} × ${o.rows} holds ${o.columns * o.rows}. The case is ${mm(g.width)} × ${mm(g.inner.depth + 2 * o.wall)} mm.`,
      test ? 'build' : 'columns',
    );
    this.note(
      'Also needs four M4 × 20 screws with square nuts, two M6 × 10 thumbscrews with 6 mm long inserts for 8 mm holes, ' +
        'and two padlocks with 6–8 mm shackles. To join two cases: two M6 × 40 bolts with wing nuts and 12 mm spacers.',
      'build',
    );
    this.note(`With the ledges in, the base’s top is ${mm(g.floor)} mm above the table. The holes for the thumbscrews line up only then.`, 'base_thickness');
    if (!(o.height > 0)) this.note(`${mm(g.height)} mm.`, 'height');
    if (test) this.note(`The practice lid is ${mm(g.lid.thickness)} mm, from the base sheet, and the hooks and lip are cut to suit it.`, 'lid_thickness');
    else this.note(`Order the lid ${mm(g.lid.width)} × ${mm(g.lid.depth)} mm, with polished edges and no holes.`, 'lid_thickness');
    if (test) {
      this.note(
        `Cut the slot test first. Its slots run from ${mm(o.wall - 0.5)} to ${mm(o.wall - 0.5 + (GAUGE_SLOTS - 1) * GAUGE_STEP)} mm, left to right; the walls’ are ${mm(o.wall + o.slotFit)} mm. Use the one the tab pushes into by hand.`,
        'slot_fit',
      );
    }
    if (o.base < 4) this.warn('The cheeks are cut from this sheet too, and will wobble under the open lid if it is much thinner than 4.75 mm.', 'base_thickness');
    if (sawn) this.note(`Not drawn: saw the base ${mm(g.inner.width - 1)} × ${mm(g.inner.depth - 1)} mm.`, 'base_thickness');
    // The proportions this design was worked out with.
    if (!test && (g.lidSpan > 248 || g.inner.depth > 390) && o.lid < 6) {
      this.warn('This case is larger than the 5 × 4 toploader one it was designed as, so the lid may sag or flex more. Consider a thicker lid.', 'lid_thickness');
    }
  }

  private checkBed(parts: CasePart[]): void {
    const { bed } = this.setup;
    const never = parts.filter((q) => bedAngle(q.outline, bed) === null);
    if (never.length) {
      this.warn(`Too big for the sheet at any angle: ${never.map((q) => q.name).join(', ')}. Use fewer columns or rows.`, 'sheet_width');
    }
  }

  private checkSuitcase(o: CardCaseOptions, g: CardCaseGeometry): void {
    const { suitcase } = this.setup;
    const f = g.pack;
    const flat = `Packs flat to about ${Math.ceil(f.long)} × ${Math.ceil(f.short)} × ${Math.ceil(f.stack)} mm and ${mm(g.mass)} kg a case, without cards or hardware.`;
    if (!suitcase) {
      this.note(flat, 'suitcase');
      return;
    }
    const fit = casesInSuitcase(f, suitcase);
    this.note(`${flat} This suitcase holds ${fit}.`, 'suitcase');
    if (fit > 0 || this.setup.build === 'test') return;
    // Offer the case with the most room for cards that would fit.
    let best: { columns: number; rows: number } | null = null;
    for (let columns = 2; columns <= MAX_COLUMNS; columns++) {
      for (let rows = 2; rows <= MAX_ROWS; rows++) {
        const other = cardCaseGeometry({ ...o, columns, rows });
        if (other.fatal || casesInSuitcase(other.pack, suitcase) < 1) continue;
        // The base can be sawn instead.
        if (other.parts.some((q) => q.name !== 'base' && bedAngle(q.outline, this.setup.bed) === null)) continue;
        if (!best || columns * rows > best.columns * best.rows) best = { columns, rows };
      }
    }
    this.warn(
      'The case does not fit this suitcase. ' +
        (best ? `${best.columns} columns × ${best.rows} rows would.` : 'No other size that fits the laser would either.'),
      'suitcase',
    );
  }

  private part(q: CasePart, label: string): void {
    const { x, y, w, h } = size(q.outline);
    if (this.move(w, h, 'up', true, label)) return;
    this.moveTo(-x, -y);
    for (const k of q.holes) {
      if (k.kind === 'round') this.hole(k.x, k.y, k.d / 2);
      else this.rectangularHole(k.x, k.y, k.w, k.h, k.r ?? 0);
    }
    this.trace(q.outline);
    this.move(w, h, 'up', false, label);
  }

  /** Cut round an outline with the turtle, so its corners are true arcs. */
  private trace(pts: Vertex[]): void {
    const { start, heading, path } = turtlePath(pts);
    this.withRestore(() => {
      this.moveTo(start[0], start[1], heading);
      // The turtle runs a kerf outside the outline.
      this.moveTo(0, -this.burn);
      this.polyline(...path);
    });
  }
}

export function size(outline: Vertex[]) {
  const xs = outline.map((q) => q.x);
  const ys = outline.map((q) => q.y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** An outline as `polyline` takes it: lengths and turns, starting on the first edge. */
export function turtlePath(pts: Vertex[]): { start: Pt; heading: number; path: Array<number | [number, number]> } {
  const count = pts.length;
  const norm = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
  const legs = pts.map((a, i) => {
    const c = pts[(i + 1) % count]!;
    const length = Math.hypot(c.x - a.x, c.y - a.y);
    const chord = Math.atan2(c.y - a.y, c.x - a.x) / RAD;
    if (!a.bite) return { length, from: chord, to: chord, arc: null };
    const dip = Math.asin(length / 2 / a.bite) / RAD;
    return { length, from: chord + 180 - dip, to: chord + 180 + dip, arc: [-(360 - 2 * dip), a.bite] as [number, number] };
  });
  const turns = pts.map((_, i) => norm(legs[i]!.from - legs[(i + count - 1) % count]!.to));
  // How much of each edge a rounded corner uses up, at most half.
  const cut = pts.map((q, i) => {
    const k = Math.tan((Math.abs(turns[i]!) / 2) * RAD);
    const r = Math.min(q.r ?? 0, (0.499 * Math.min(legs[i]!.length, legs[(i + count - 1) % count]!.length)) / Math.max(k, 1e-9));
    return { r, trim: r * k };
  });
  const path: Array<number | [number, number]> = [];
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const leg = legs[i]!;
    if (leg.arc) path.push(0, leg.arc, 0);
    else path.push(leg.length - cut[i]!.trim - cut[j]!.trim);
    path.push([turns[j]!, cut[j]!.r]);
  }
  const h = legs[0]!.from;
  const d = cut[0]!.trim;
  return { start: [pts[0]!.x + d * Math.cos(h * RAD), pts[0]!.y + d * Math.sin(h * RAD)], heading: h, path };
}

const MAX_COLUMNS = 8;
const MAX_ROWS = 6;

/** Width, height and thickness, in mm. */
const ITEMS: Record<string, readonly [number, number, number]> = {
  toploader: [77, 102, 2.4],
  sleeve: [67, 93, 1],
  card: [64, 89, 0.5],
  slab: [83, 137, 6.5],
};
/** Inside, in mm. */
const SUITCASES: Record<string, readonly [number, number, number]> = {
  large: [700, 450, 250],
  medium: [600, 400, 230],
  cabin: [500, 340, 200],
};
const custom = (p: ParamValues) => p.item === 'custom';
const full = (p: ParamValues) => p.build !== 'test';

const pick = <T extends string>(x: string, all: readonly T[]): T => (all.includes(x as T) ? (x as T) : all[0]!);

export const cardCase: GeneratorDef = {
  meta: {
    id: 'cardcase',
    name: 'Card Display Case',
    group: 'Misc',
    summary: 'Lockable case for cards and toploaders that packs flat in a suitcase',
    description:
      'Rows of cards on sloped shelves under a clear lid. Two cheeks prop the lid up for selling; without them it lies flat ' +
      'and takes two padlocks. The corners are slotted and screwed, and the shelves slot together over ribs with feet pushed on from below, so it all comes apart ' +
      'and packs flat. It uses three sheets: thick plywood walls, thin shelves and ribs, and a base and cheeks in between. The file has all of ' +
      `them, each on its own sheets and layers, with the settings of its own preset. Glue the ledges flat along the feet of the walls, level with the bottom and reaching ${LEDGE} mm in, the runners flat under the base in line with the ribs, and the lip ` +
      'and lid support inside the front. The lip holds the lid down, so clamp it well and test it before use. ' +
      'Order the clear lid cut to size, since a diode laser cannot cut it. Only laser untreated plywood. ' +
      'Cut the small test case first, to check the fit.',
    thumbnail: { pack: false },
  },
  params: [
    {
      key: 'build',
      kind: 'enum',
      label: 'Make',
      default: 'case',
      group: 'dimensions',
      choices: [
        { value: 'case', label: 'Full case' },
        { value: 'test', label: 'Small test case', help: 'Up to 3 × 3, with the same joints, small enough to lie square on the laser bed. Adds a practice lid and a slot test.' },
      ],
    },
    {
      key: 'item',
      kind: 'enum',
      label: 'Holds',
      default: 'toploader',
      group: 'dimensions',
      help: 'Typical outside sizes. Measure yours, and use Custom if they differ.',
      choices: [
        { value: 'toploader', label: 'Toploaders', help: '77 × 102 × 2.4 mm.' },
        { value: 'sleeve', label: 'Sleeved cards', help: '67 × 93 × 1 mm.' },
        { value: 'card', label: 'Bare cards', help: '64 × 89 × 0.5 mm.' },
        { value: 'slab', label: 'Graded slabs', help: '83 × 137 × 6.5 mm. Makers’ slabs differ, so measure one.' },
        { value: 'custom', label: 'Custom' },
      ],
    },
    { key: 'item_width', kind: 'length', label: 'Item width', unit: 'mm', default: 77, min: 50, max: 200, step: 0.5, group: 'dimensions', showIf: custom, help: 'Of the widest one you will put in.' },
    { key: 'item_height', kind: 'length', label: 'Item height', unit: 'mm', default: 102, min: 70, max: 200, step: 0.5, group: 'dimensions', showIf: custom },
    { key: 'item_thickness', kind: 'length', label: 'Item thickness', unit: 'mm', default: 2.4, min: 0.3, max: 15, step: 0.1, group: 'dimensions', showIf: custom },
    { key: 'columns', kind: 'number', label: 'Columns', default: 5, min: 2, max: MAX_COLUMNS, step: 1, integer: true, group: 'dimensions', showIf: full },
    { key: 'rows', kind: 'number', label: 'Rows', default: 4, min: 2, max: MAX_ROWS, step: 1, integer: true, group: 'dimensions', showIf: full },
    {
      key: 'suitcase',
      kind: 'enum',
      label: 'Suitcase',
      default: 'large',
      group: 'dimensions',
      help: 'Rough inside sizes. Measure yours, between the handle rails; if it opens into halves, use the depth of one.',
      choices: [
        { value: 'large', label: 'Large, checked', help: '700 × 450 × 250 mm inside.' },
        { value: 'medium', label: 'Medium, checked', help: '600 × 400 × 230 mm inside.' },
        { value: 'cabin', label: 'Cabin', help: '500 × 340 × 200 mm inside.' },
        { value: 'custom', label: 'Custom' },
        { value: 'none', label: 'Do not check' },
      ],
    },
    { key: 'suitcase_length', kind: 'length', label: 'Inside length', unit: 'mm', default: 700, min: 200, max: 1200, step: 5, group: 'dimensions', showIf: (p) => p.suitcase === 'custom' },
    { key: 'suitcase_width', kind: 'length', label: 'Inside width', unit: 'mm', default: 450, min: 150, max: 900, step: 5, group: 'dimensions', showIf: (p) => p.suitcase === 'custom' },
    { key: 'suitcase_depth', kind: 'length', label: 'Inside depth', unit: 'mm', default: 250, min: 40, max: 600, step: 5, group: 'dimensions', showIf: (p) => p.suitcase === 'custom' },
    { key: 'wall_thickness', kind: 'length', label: 'Wall thickness', unit: 'mm', default: 7, min: 5, max: 8, step: 0.05, group: 'material', help: 'Plywood. Measure it: many sheets are thinner than their label.' },
    { key: 'stand_thickness', kind: 'length', label: 'Shelf and rib thickness', unit: 'mm', default: 3, min: 2, max: 5, step: 0.05, group: 'material', help: 'MDF or plywood.' },
    { key: 'base_thickness', kind: 'length', label: 'Base thickness', unit: 'mm', default: 4.75, min: 3, max: 9, step: 0.05, group: 'material', help: 'MDF. Measure it: the lid’s cheeks and the ribs stand on the base and its ledges, so an error counts twice. Also the runners, and the test case’s practice lid.' },
    { key: 'lid_thickness', kind: 'length', label: 'Lid thickness', unit: 'mm', default: 4.5, min: 3, max: 8, step: 0.05, group: 'material', help: 'Clear acrylic. Measure it before cutting the walls: the hooks, lip and lock holes follow it.' },
    { key: 'wall_kerf', kind: 'length', label: 'Wall kerf', unit: 'mm', default: 0.1, min: 0, max: 0.5, step: 0.01, group: 'material', section: 'Kerf', help: 'Half the beam’s width. Comes with the preset.' },
    { key: 'stand_kerf', kind: 'length', label: 'Shelf and rib kerf', unit: 'mm', default: 0.09, min: 0, max: 0.5, step: 0.01, group: 'material', section: 'Kerf', help: 'Half the beam’s width. Comes with the preset.' },
    { key: 'base_kerf', kind: 'length', label: 'Base kerf', unit: 'mm', default: 0.1, min: 0, max: 0.5, step: 0.01, group: 'material', section: 'Kerf', help: 'Half the beam’s width. Comes with the preset.' },
    { key: 'slot_fit', kind: 'length', label: 'Wall slot clearance', unit: 'mm', default: 0.1, min: 0, max: 0.6, step: 0.05, group: 'joints', help: 'Added to the wall thickness for the corner slots. The test case comes with a plate for finding it.' },
    { key: 'shackle_hole', kind: 'length', label: 'Padlock hole', unit: 'mm', default: 10.5, min: 6, max: 13, step: 0.5, group: 'advanced' },
    {
      key: 'base_cut',
      kind: 'enum',
      label: 'Cut the base',
      default: 'auto',
      group: 'advanced',
      choices: [
        { value: 'auto', label: 'On the laser if it fits' },
        { value: 'laser', label: 'On the laser' },
        { value: 'saw', label: 'With a saw', help: 'It is a plain rectangle, so it is left out of the drawing.' },
      ],
    },
    { key: 'card_angle', kind: 'number', label: 'Card angle', unit: '°', default: 20, min: 15, max: 25, step: 1, group: 'advanced', help: 'Steeper shows the cards better, and may make the case taller.' },
    { key: 'height', kind: 'length', label: 'Height under the lid', unit: 'mm', default: 0, min: 0, max: 200, step: 1, group: 'advanced', help: '0 for as low as the cards allow, and at least 70 mm.' },
  ],
  // Sheets as large as a Falcon2 Pro's bed, turned as finely as the long walls need. The
  // shelves of a 5 × 4 case are 406 mm long, which a 5 mm offset would refuse.
  paramDefaults: { sheet_width: 400, sheet_height: 415, sheet_margin: 4, pack_angle_step: '45', pack: true },
  stocks: [
    { id: 'walls', label: 'Walls', thickness: 'wall_thickness', kerf: 'wall_kerf' },
    { id: 'stand', label: 'Shelves and ribs', thickness: 'stand_thickness', kerf: 'stand_kerf' },
    { id: 'base', label: 'Base and cheeks', thickness: 'base_thickness', kerf: 'base_kerf' },
  ],
  // No finger joints, and `polyline` is given no tabs.
  hide: [
    'thickness', 'burn', 'tabs', 'fj_finger', 'fj_space', 'fj_play', 'fj_surroundingspaces', 'fj_width',
    'fj_edge_width', 'fj_extra_length', 'fj_style',
  ],
  create: (p: ParamValues, config: BoxesConfig) => {
    const item = ITEMS[s(p, 'item', 'toploader')] ?? [n(p, 'item_width', 77), n(p, 'item_height', 102), n(p, 'item_thickness', 2.4)];
    const bag = s(p, 'suitcase', 'large');
    return new CardCase(
      {
        columns: Math.round(n(p, 'columns', 5)),
        rows: Math.round(n(p, 'rows', 4)),
        itemWidth: item[0],
        itemHeight: item[1],
        itemThickness: item[2],
        lean: n(p, 'card_angle', 20),
        height: n(p, 'height', 0),
        wall: n(p, 'wall_thickness', 7),
        stand: n(p, 'stand_thickness', 3),
        base: n(p, 'base_thickness', 4.75),
        lid: n(p, 'lid_thickness', 4.5),
        slotFit: n(p, 'slot_fit', 0.1),
        shackleHole: n(p, 'shackle_hole', 10.5),
        practiceLid: false,
        gauge: false,
      },
      {
        kerf: { walls: n(p, 'wall_kerf', 0.1), stand: n(p, 'stand_kerf', 0.09), base: n(p, 'base_kerf', 0.1) },
        build: pick(s(p, 'build'), ['case', 'test']),
        bed: [n(p, 'sheet_width', 400), n(p, 'sheet_height', 415)],
        baseCut: pick(s(p, 'base_cut'), ['auto', 'laser', 'saw']),
        suitcase: bag === 'none' ? null : SUITCASES[bag] ?? [n(p, 'suitcase_length', 700), n(p, 'suitcase_width', 450), n(p, 'suitcase_depth', 250)],
      },
      config,
    );
  },
};
