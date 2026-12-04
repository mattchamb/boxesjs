/**
 * Vent Spreader — not from boxes.py, which has nothing like it.
 *
 * A flat nozzle for the end of an exhaust hose, so a laser cutter's fumes
 * can leave through the gap under a closed door or a window open a crack.
 * The hose pushes into the back wall of a tall end, and the top slopes down
 * to a slot as thin as the gap and wide enough to pass the hose's air.
 *
 * Coordinates for the side elevation: u along the length from the back's
 * outer face, v up from the bottom's outer face. Every size the user gives
 * is an outside size, since what matters is what fits through the gap.
 *
 * The joints are ClosedBox's, lying on its side: the two sides are its
 * all-`F` walls and own every corner, and the panels between them have `f`
 * edges into the sides. The sides are polygons drawn on the outer profile,
 * their `F` legs exactly as long as the panel edges they meet and plain legs
 * for the rest. The back stands on the bottom with a finger joint. The two
 * creases on top, back to slope and slope to slot, are not square, so they
 * are butt joints with square-cut ends, laid out so neither panel runs into
 * the other; the small wedge left inside each is caulked.
 */
import { type BoxesConfig } from '../boxes';
import type { ParamSpec, ParamValues } from '../params/schema';
import { MARGIN_PARAM, PanelBox, mm, type Item } from './bafflebox';
import { n, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

/** Below this inside height a slot is barely a duct at all. */
export const MIN_SLOT_INSIDE = 3;

export interface VentSpreaderOptions {
  /** Outside width. */
  x: number;
  /** Outside height of the back; 0 for the least the hose allows. */
  h: number;
  /** Outside height of the slot. */
  slotH: number;
  /** Length of the slot's flat top. */
  slotLen: number;
  /** Slope of the top, in degrees. */
  angle: number;
  hoseD: number;
  ribs: number;
  thickness: number;
  /** Between the hose hole and the joints round the back, in thicknesses. */
  openingMargin: number;
}

export interface Message {
  message: string;
  param: string;
}

export interface VentSpreaderLayout {
  t: number;
  /** Inside width, between the sides. */
  wi: number;
  /** Outside height of the back, as used. */
  h1: number;
  /** Horizontal run of the slope, and the whole length. */
  run: number;
  length: number;
  /** Length of each panel along the side, which is also its `F` leg's. */
  bottom: number;
  back: number;
  slope: number;
  slot: number;
  /** Height of the back panel's top above the bottom's outer face. */
  backTop: number;
  /** Rib centres across the inside, from the left side's inner face. */
  ribs: number[];
  ribHeight: number;
  /** The hose hole's centre on the back, in its panel's frame. */
  hole: [number, number];
  /** Side polygon: alternating leg and turn, and the edge on each leg. */
  borders: number[];
  edges: string;
  /** Inside cross-section of the slot, less the ribs, and the hose's. */
  slotArea: number;
  hoseArea: number;
  warnings: Message[];
  notes: Message[];
}

/** The hose hole needs this much back panel above the bottom. */
function holeNeeds(o: VentSpreaderOptions): number {
  return o.hoseD + 2 * o.openingMargin * o.thickness;
}

/**
 * How far the back's top and the slope's underside sit below the outer
 * corner at the top of the back: the slope's inner face passes over the
 * back's whole thickness, so the back stops where it meets the inner side.
 */
function topDrop(t: number, a: number): number {
  return t * Math.tan(a) + t / Math.cos(a);
}

/**
 * The whole geometry, or null where it would turn itself inside out. The
 * warnings go into `warnings` either way, so a failure can say why. Pure, so the tests can hold it to the panels' fit.
 */
export function ventSpreaderLayout(o: VentSpreaderOptions, warnings: Message[] = []): VentSpreaderLayout | null {
  const t = o.thickness;
  const a = o.angle * DEG;
  const notes: Message[] = [];
  const wi = o.x - 2 * t;
  const needs = holeNeeds(o);

  if (o.slotH - 2 * t < MIN_SLOT_INSIDE) {
    warnings.push({
      message: `The slot is only ${Math.max(0, o.slotH - 2 * t).toFixed(1)} mm inside, after its top and bottom. Make it at least ${mm(2 * t + MIN_SLOT_INSIDE)}, or use thinner material.`,
      param: 'slot_h',
    });
    return null;
  }

  // Auto, the back is the least that keeps the margin round the hole,
  // rounded up to a whole millimetre outside.
  const h1 = o.h > 0 ? o.h : Math.ceil(t + needs + topDrop(t, a) - 1e-9);
  if (o.h <= 0) notes.push({ message: `${mm(h1)}, for the hose and its margin.`, param: 'h' });
  const backTop = h1 - topDrop(t, a);
  const back = backTop - t;
  const run = (h1 - o.slotH) / Math.tan(a);
  // The slope's square-cut upper end has its inner corner on the back's
  // outer face, so its outer corner stands t·sin(a) in from it.
  const slope = (run - t * Math.sin(a)) / Math.cos(a);

  if (back <= 2 * t || slope <= 2 * t) {
    warnings.push({ message: `The back must stand well above the slot. Make it at least ${mm(o.slotH + 2 * t + topDrop(t, a) + 2 * t)}, or leave it at 0.`, param: 'h' });
    return null;
  }
  if (o.h > 0 && back < needs) {
    warnings.push({
      message: `The hose hole comes within ${mm(o.openingMargin * t)} of the joints round the back. Make the back at least ${mm(t + needs + topDrop(t, a))} tall, or leave it at 0.`,
      param: 'h',
    });
  }
  if (wi < needs) {
    warnings.push({
      message: `The hose hole comes within ${mm(o.openingMargin * t)} of the sides. Make the width at least ${mm(needs + 2 * t)}.`,
      param: 'x',
    });
  }

  const length = run + o.slotLen;
  notes.push({ message: `The slope runs ${mm(run)}; the spreader is ${mm(length)} long overall.`, param: 'angle' });

  const ribHeight = o.slotH - 2 * t;
  const ribs = Array.from({ length: o.ribs }, (_, i) => ((i + 1) * wi) / (o.ribs + 1));
  const slotArea = (wi - o.ribs * t) * ribHeight;
  const hoseArea = (Math.PI * o.hoseD ** 2) / 4;
  if (slotArea < hoseArea) {
    // Width that would match, with the same ribs.
    const need = hoseArea / ribHeight + o.ribs * t + 2 * t;
    warnings.push({
      message: `The slot passes less air than the hose (${Math.round(slotArea)} of ${Math.round(hoseArea)} mm²), which will hold back the fan. Make it at least ${mm(need)} wide, or the slot taller.`,
      param: 'x',
    });
  }

  const bottom = length - t;
  // Outer profile, anticlockwise from the bottom of the back. Each `F` leg
  // is as long as the panel edge it takes; the plain legs fill the corners
  // the sides own and the short run past the slope's upper end.
  const borders = [
    t, 0,
    bottom, 90,
    o.slotH, 90,
    o.slotLen, -o.angle,
    slope, 0,
    t * Math.tan(a), 90 + o.angle,
    h1 - backTop, 0,
    back, 0,
    t, 90,
  ];
  const edges = 'eFeFFeeFe';

  return {
    t,
    wi,
    h1,
    run,
    length,
    bottom,
    back,
    slope,
    slot: o.slotLen,
    backTop,
    ribs,
    ribHeight,
    hole: [wi / 2, back / 2],
    borders,
    edges,
    slotArea,
    hoseArea,
    warnings,
    notes,
  };
}

class VentSpreader extends PanelBox {
  constructor(
    private o: VentSpreaderOptions & { collarRings: number; collarW: number },
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const t = this.thickness;
    const warnings: Message[] = [];
    const lay = ventSpreaderLayout({ ...this.o, thickness: t }, warnings);
    for (const w of warnings) this.warn(w.message, w.param);
    if (!lay) return;
    for (const m of lay.notes) this.note(m.message, m.param);
    const { wi } = lay;

    const ribHoles = (y0: number) => () => {
      for (const x of lay.ribs) this.fingerHolesAt(x, y0, lay.slot, 90);
    };
    const side = (label: string): Item => ({
      w: lay.length,
      h: lay.h1,
      draw: (move) => this.polygonWall(lay.borders, { edge: Array.from(lay.edges), correctCorners: false, move, label }),
    });
    const items: Item[] = [
      side('left side'),
      side('right side'),
      // Panels run across the width; their `f` edges go into the sides.
      this.wall(wi, lay.bottom, 'ffef', 'bottom', [ribHoles(lay.bottom - lay.slot)]),
      this.wall(wi, lay.back, 'Ffef', 'back', [() => this.hole(lay.hole[0], lay.hole[1], this.o.hoseD / 2)]),
      this.wall(wi, lay.slope, 'efef', 'slope top'),
      this.wall(wi, lay.slot, 'efef', 'slot top', [ribHoles(0)]),
      ...lay.ribs.map((_, i) => this.wall(lay.slot, lay.ribHeight, 'fefe', `rib ${i + 1}`)),
    ];
    const ring = this.o.hoseD + 2 * this.o.collarW;
    for (let i = 0; i < this.o.collarRings; i++) {
      items.push({
        w: ring,
        h: ring,
        draw: (move) => this.parts.disc(ring, { hole: this.o.hoseD, move, label: `collar ring ${i + 1}` }),
      });
    }
    this.layOut(items);
  }
}

export const ventSpreader: GeneratorDef = {
  meta: {
    id: 'ventspreader',
    name: 'Vent Spreader',
    group: 'Misc',
    summary: 'Flat nozzle that takes an exhaust hose out under a door or through a window gap',
    description: [
      'Fits on the end of an exhaust hose (a laser cutter\'s, say) so the air can leave through a narrow gap: under a ' +
        'closed door, or through a window open a crack. The hose pushes into the back, and the top slopes down to a ' +
        'thin, wide slot.',
      '',
      '- Every size is outside, so set the slot\'s height to the gap and its length to a little more than the door ' +
        'or frame is thick.',
      '- The hole in the back is cut to the hose\'s outside diameter. The collar rings glue over it on the outside to ' +
        'make a deeper socket; tape or clamp the hose in it.',
      '- The ribs keep a wide slot from sagging shut, and stop a door pressing it flat.',
      '- The two creases on top are plain butt joints. Glue them, and caulk or tape every seam, since the hose ' +
        'pushes air at them.',
      '',
      'It warns when the slot passes less air than the hose, which would hold back the fan. At the defaults the ' +
        'bottom is about 600 × 330 mm, so check it fits your laser\'s bed.',
    ].join('\n'),
  },
  params: [
    { key: 'hose_d', kind: 'length', label: 'Hose diameter', unit: 'mm', default: 100, min: 30, max: 300, step: 0.5, group: 'dimensions', help: 'Outside diameter of the hose or its cuff; the hole in the back is cut to it.' },
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 600, min: 60, max: 1500, step: 1, group: 'dimensions', help: 'Outside, across the slot.' },
    { key: 'slot_h', kind: 'length', label: 'Slot height', unit: 'mm', default: 20, min: 6, max: 100, step: 0.5, group: 'dimensions', help: 'Outside: the gap under the door, or the window\'s opening.' },
    { key: 'slot_len', kind: 'length', label: 'Slot length', unit: 'mm', default: 60, min: 10, max: 500, step: 1, group: 'dimensions', help: 'The flat part that passes through the gap: the door\'s thickness and some to spare.' },
    { key: 'h', kind: 'length', label: 'Back height', unit: 'mm', default: 0, min: 0, max: 500, step: 1, group: 'dimensions', help: 'Outside. 0 for the least the hose needs.' },
    { key: 'angle', kind: 'number', label: 'Slope', unit: '°', default: 20, min: 5, max: 60, step: 1, group: 'dimensions', help: 'Of the top, down to the slot. Shallower is longer, and easier on the air.' },
    { key: 'ribs', kind: 'number', label: 'Ribs', default: 2, min: 0, max: 10, step: 1, integer: true, group: 'dimensions', help: 'Spacers inside the slot, holding it open.' },
    { key: 'collar_rings', kind: 'number', label: 'Collar rings', default: 2, min: 0, max: 6, step: 1, integer: true, group: 'dimensions', help: 'Rings glued round the hose hole, for a deeper socket.' },
    { key: 'collar_w', kind: 'length', label: 'Collar ring width', unit: 'mm', default: 15, min: 5, max: 50, step: 0.5, group: 'dimensions', showIf: (v) => Number(v.collar_rings ?? 2) > 0 },
    MARGIN_PARAM,
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new VentSpreader(
      {
        x: n(v, 'x', 600),
        h: n(v, 'h', 0),
        slotH: n(v, 'slot_h', 20),
        slotLen: n(v, 'slot_len', 60),
        angle: n(v, 'angle', 20),
        hoseD: n(v, 'hose_d', 100),
        ribs: Math.max(0, Math.round(n(v, 'ribs', 2))),
        collarRings: Math.max(0, Math.round(n(v, 'collar_rings', 2))),
        collarW: n(v, 'collar_w', 15),
        thickness: 0,
        openingMargin: n(v, 'opening_margin', 2),
      },
      config,
    ),
};
