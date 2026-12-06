/**
 * Gridfinity box — this port's own; boxes.py has no counterpart.
 *
 * A plain finger-jointed box whose outside fits a whole number of Gridfinity
 * cells, meant to stand on 3D-printed Gridfinity feet, one per cell, in a
 * baseplate such as the Gridfinity Strip Grid. Lining printed feet up under a
 * laser-cut floor by eye is fiddly, so the floor has four holes per cell for
 * pins printed on each foot: they place the foot on its cell and square it.
 * The plywood floor is stiff enough to span a cell, so a big box can stand on
 * feet under only its corner or outer cells, which saves printing the rest.
 *
 * Dividers split it into evenly spaced compartments, built as TypeTray builds
 * them: an egg-crate, slotted halfway where they cross, finger-jointed into
 * the floor and walls. Even spacing keeps every set of holes symmetric, so
 * the mirrored walls (front and back, left and right) share one callback.
 */
import { Boxes, type BoxesConfig, type EdgeSpec } from '../boxes';
import { LID_PARAMS, MOUNTING_PARAMS, MOUNTING_SIDE_PARAM, STACKABLE_PARAMS } from '../params/common';
import type { ParamValues } from '../params/schema';
import { FingerHoleEdge, FingerHoleEdgeSettings } from '../edges/fingerhole';
import { SlottedEdge } from '../edges/slots';
import { topEdges } from '../topedge';
import { GRIDFINITY_PITCH, gridfinityHeight } from './gridfinitytraylayout';
import { b, n, s, type GeneratorDef } from './types';

/** Which cells stand on a foot, and so have pin holes above them. */
export type FeetUnder = 'every' | 'outer' | 'corners';

export type Scoops = 'none' | 'front' | 'front-and-back';

export interface GridfinityBoxOptions {
  nx: number;
  ny: number;
  margin: number;
  /** Height as typed: millimetres, or a count of 7 mm units ending in "u". */
  h: string;
  /** Height of the printed foot, taken off heights given in units. */
  footHeight: number;
  topEdge: string;
  pinHoles: boolean;
  pinDiameter: number;
  /** From the cell's centre to each pin's. */
  pinOffset: number;
  feetUnder: FeetUnder;
  scoops: Scoops;
  scoopWidth: number;
  /** Fraction of the wall's height. */
  scoopDepth: number;
  scoopRadius: number;
  /** Compartments across (split by dividers running front to back). */
  divX: number;
  /** Compartments deep (split by dividers running side to side). */
  divY: number;
}

/** `n` equal compartments across `inner`, less a divider's thickness between each. */
export function compartments(inner: number, n: number, thickness: number): number[] {
  const w = (inner - (n - 1) * thickness) / n;
  return Array.from({ length: n }, () => w);
}

/** Centre lines of the dividers between `sections`, from the start of the inner face. */
export function dividerCentres(sections: number[], thickness: number): number[] {
  const out: number[] = [];
  let pos = -thickness / 2;
  for (const w of sections.slice(0, -1)) {
    pos += w + thickness;
    out.push(pos);
  }
  return out;
}

/** Whether cell (i, j) of an nx × ny box stands on a foot. */
export function hasFoot(i: number, j: number, nx: number, ny: number, feet: FeetUnder): boolean {
  const atX = i === 0 || i === nx - 1;
  const atY = j === 0 || j === ny - 1;
  if (feet === 'corners') return atX && atY;
  if (feet === 'outer') return atX || atY;
  return true;
}

/**
 * Pin hole centres in the floor's callback coordinates, whose origin is the
 * inner corner of the floor: the grid starts a wall and half the margin
 * further out, as in `gridfinityBaseplateEtching`. A foot's two pins sit on
 * one diagonal, which is as far apart as a cell allows. Each cell has holes on
 * both diagonals, so a foot that covers only one diagonal (the light foot)
 * goes on either way round: a full foot uses two of the four and fits the
 * same. Each cell lists one diagonal's pair, then the other's.
 */
export function gridfinityPinCentres(
  nx: number,
  ny: number,
  margin: number,
  thickness: number,
  offset: number,
): [number, number][][] {
  const origin = -thickness - margin / 2 + GRIDFINITY_PITCH / 2;
  const d = offset / Math.SQRT2;
  const cells: [number, number][][] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const cx = origin + i * GRIDFINITY_PITCH;
      const cy = origin + j * GRIDFINITY_PITCH;
      cells.push([
        [cx - d, cy - d],
        [cx + d, cy + d],
        [cx + d, cy - d],
        [cx - d, cy + d],
      ]);
    }
  }
  return cells;
}

class GridfinityBox extends Boxes {
  constructor(
    private o: GridfinityBoxOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private sx: number[] = [];
  private sy: number[] = [];
  private h = 0;

  /** Finger holes in the floor for both sets of dividers, broken where they cross. */
  private floorSlots(): void {
    const t = this.thickness;
    for (const px of dividerCentres(this.sx, t)) {
      let py = 0;
      for (const w of this.sy) {
        this.fingerHolesAt(px, py, w);
        py += w + t;
      }
    }
    for (const py of dividerCentres(this.sy, t)) {
      let px = 0;
      for (const w of this.sx) {
        this.fingerHolesAt(px, py, w, 0);
        px += w + t;
      }
    }
  }

  /** Finger holes up a wall for the dividers that meet it, `sections` along it. */
  private wallSlots(sections: number[]): void {
    for (const p of dividerCentres(sections, this.thickness)) this.fingerHolesAt(p, 0, this.h, 90);
  }

  /** Pin hole centres of the cells that stand on a foot. */
  private pinCentres(): [number, number][] {
    const { nx, ny, margin, pinOffset, feetUnder } = this.o;
    return gridfinityPinCentres(nx, ny, margin, this.thickness, pinOffset)
      .filter((_, k) => hasFoot(k % nx, Math.floor(k / nx), nx, ny, feetUnder))
      .flat();
  }

  private pinHoles(): void {
    for (const [x, y] of this.pinCentres()) this.hole(x, y, 0, this.o.pinDiameter);
  }

  /** Warns where the pins would run into the floor's edge or each other. */
  private checkPins(x: number, y: number): void {
    const { pinDiameter: dia, pinOffset } = this.o;
    const t = this.thickness;
    const r = dia / 2;
    // Neighbouring holes, one from each diagonal, are offset·√2 apart.
    if (pinOffset * Math.SQRT2 - dia < t) {
      this.warn('The pin holes of a cell run together. Move them further from the centre.', 'pin_offset');
    }
    // A web of one material thickness keeps the floor's edge whole, where
    // the walls' finger slots sit on the other side of it.
    if (this.pinCentres().some(([px, py]) => px - r < t || py - r < t || px + r > x - t || py + r > y - t)) {
      this.warn('Pin holes in the outer cells come too close to the edge of the floor. Move them nearer the centre.', 'pin_offset');
    }
    // A divider's finger holes in the floor must not break into a pin hole.
    const clear = r + t / 2;
    const hits = (lines: number[], axis: 0 | 1) =>
      this.pinCentres().some((c) => lines.some((l) => Math.abs(c[axis] - l) < clear));
    if (hits(dividerCentres(this.sx, t), 0)) {
      this.warn('A divider running front to back crosses pin holes. Change the number of compartments or the pin distance.', 'div_x');
    }
    if (hits(dividerCentres(this.sy, t), 1)) {
      this.warn('A divider running side to side crosses pin holes. Change the number of compartments or the pin distance.', 'div_y');
    }
  }

  render(): void {
    const t = this.thickness;
    const { nx, ny, margin } = this.o;
    const x = GRIDFINITY_PITCH * nx - margin - 2 * t;
    const y = GRIDFINITY_PITCH * ny - margin - 2 * t;

    const outside = gridfinityHeight(this.o.h, this.o.footHeight, false);
    if (outside === null) {
      this.warn('Give the height as a whole number of mm, or of Gridfinity units ending in "u".', 'h');
      return;
    }
    // The height is the outside, floor included: the walls' finger-jointed
    // bottom edge adds the floor's thickness below their inner height.
    const h = outside - this.getEdge('F').startWidth();
    if (h <= 0) {
      this.warn('The box is too short for its floor.', 'h');
      return;
    }

    this.h = h;
    this.sx = compartments(x, this.o.divX, t);
    this.sy = compartments(y, this.o.divY, t);
    if (this.sx[0]! <= 0 || this.sy[0]! <= 0) {
      this.warn('Too many compartments for the box: the dividers fill it.', this.sx[0]! <= 0 ? 'div_x' : 'div_y');
      return;
    }

    if (this.o.pinHoles) this.checkPins(x, y);

    const b = 'F';
    let [t1, t2, t3, t4]: EdgeSpec[] = topEdges(this, this.o.topEdge);

    // Scoops only cut a plain top: the other top edges stack, carry a lid or
    // mount the box, and a scoop would cut through what they are there for.
    if (this.o.scoops !== 'none' && this.o.topEdge === 'e') {
      const fh = new FingerHoleEdgeSettings(t, true, {
        radius: this.o.scoopRadius,
        absolute_width: this.o.scoopWidth,
        relative_width: 0,
        relative_depth: this.o.scoopDepth,
      });
      fh.wallheight = h;
      // One scoop per compartment, each centred between its dividers.
      const scoop = new SlottedEdge(this, this.sx, new FingerHoleEdge(this, fh));
      t1 = scoop;
      if (this.o.scoops === 'front-and-back') t4 = scoop;
    }

    const xHoles = [() => this.wallSlots(this.sx)];
    const yHoles = [() => this.wallSlots(this.sy)];
    const wall = { ignoreWidths: [1, 6] };
    this.rectangularWall(x, h, [b, 'f', t1, 'f'], { ...wall, callback: xHoles, move: 'right', label: 'Front' });
    this.rectangularWall(y, h, [b, 'F', t2, 'F'], { ...wall, callback: yHoles, move: 'up', label: 'Left' });
    this.rectangularWall(y, h, [b, 'F', t3, 'F'], { ...wall, callback: yHoles, label: 'Right' });
    this.rectangularWall(x, h, [b, 'f', t4, 'f'], { ...wall, callback: xHoles, move: 'left up', label: 'Back' });
    this.rectangularWall(x, y, 'ffff', {
      callback: [
        () => {
          if (this.o.pinHoles) this.pinHoles();
          this.floorSlots();
        },
      ],
      move: 'right',
      label: 'Bottom',
    });
    this.lid(x, y, this.o.topEdge);

    // Named as in TypeTray: dividers along run front to back and are slotted
    // up from the bottom, dividers across run side to side and are slotted
    // down from the top, each half the height, so the two sets cross.
    for (let i = 0; i < this.sx.length - 1; i++) {
      this.rectangularWall(y, h, [new SlottedEdge(this, this.sy, 'f', h / 2), 'f', 'e', 'f'], {
        move: 'right',
        label: `Divider along ${i + 1}`,
      });
    }
    for (let i = 0; i < this.sy.length - 1; i++) {
      this.rectangularWall(x, h, [new SlottedEdge(this, this.sx, 'f'), 'f', new SlottedEdge(this, this.sx, 'e', h / 2), 'f'], {
        move: 'right',
        label: `Divider across ${i + 1}`,
      });
    }
  }
}

const cells = (key: string, label: string, def: number) =>
  ({ key, kind: 'number', label, default: def, min: 1, max: 20, step: 1, integer: true, group: 'dimensions' }) as const;

const pinsOn = (v: ParamValues) => v['pin_holes'] === true;
const compartmentsParam = (key: string, label: string, help: string) =>
  ({ key, kind: 'number', label, default: 1, min: 1, max: 12, step: 1, integer: true, group: 'dimensions', help }) as const;
const scoopsOn = (v: ParamValues) => v['scoops'] !== undefined && v['scoops'] !== 'none' && v['top_edge'] === 'e';

export const gridfinityBox: GeneratorDef = {
  meta: {
    id: 'gridfinitybox',
    name: 'Gridfinity Box',
    group: 'Tray',
    summary: 'Plain box sized for a Gridfinity grid, with holes to locate printed feet',
    description:
      'A finger-jointed box whose outside fits a whole number of Gridfinity ' +
      'cells, to stand on 3D-printed Gridfinity feet in a baseplate such as ' +
      'the Gridfinity Strip Grid. Four holes under each cell, on both diagonals, ' +
      'take the pins on its foot, so the feet glue on in the right place and ' +
      'square, either way round. A big box can stand on feet under only its ' +
      'outer or corner cells. Dividers split it into even compartments, and ' +
      'the front can have a finger scoop for each.',
    files: [
      {
        label: 'Printable foot with pins (FreeCAD)',
        path: 'models/gridfinity-pin-foot.FCStd',
        note: 'one per cell. Its Params spreadsheet matches the defaults here; change pinOffset, pinHoleDia and floorT there to match your settings.',
      },
      {
        label: 'Light printable foot (FreeCAD)',
        path: 'models/gridfinity-pin-foot-light.FCStd',
        note: 'a band of the same foot along the pin diagonal, seating on two opposite corners. Less plastic and quicker to print, and fits along either diagonal; widen bandWidth if a box rocks.',
      },
    ],
  },
  params: [
    cells('nx', 'Cells across', 2),
    cells('ny', 'Cells deep', 2),
    compartmentsParam('div_x', 'Compartments across', 'Split evenly by dividers running front to back. One for none.'),
    compartmentsParam('div_y', 'Compartments deep', 'Split evenly by dividers running side to side. One for none.'),
    {
      key: 'h',
      kind: 'text',
      label: 'Height',
      default: '6u',
      group: 'dimensions',
      help:
        'Outside height, floor included: a whole number of mm, or of 7 mm Gridfinity ' +
        'units with a "u" after it, such as 6u, which counts the printed foot.',
    },
    {
      key: 'pin_holes',
      kind: 'bool',
      label: 'Locating pin holes',
      default: true,
      group: 'dimensions',
      help: 'Four holes under each cell, on both diagonals, for the two pins on its printed foot.',
    },
    {
      key: 'pin_diameter',
      kind: 'length',
      label: 'Pin hole diameter',
      unit: 'mm',
      default: 5,
      min: 0.5,
      max: 12,
      step: 0.1,
      group: 'dimensions',
      help: 'Cut to size after kerf. Make the pins a little smaller. Thicker pins print better and are much harder to snap.',
      showIf: pinsOn,
    },
    {
      key: 'pin_offset',
      kind: 'length',
      label: 'Pin distance from centre',
      unit: 'mm',
      default: 12,
      min: 1,
      max: 25,
      step: 0.5,
      group: 'dimensions',
      help: 'Each hole sits this far from its cell’s centre, one at each end of both diagonals.',
      showIf: pinsOn,
    },
    {
      key: 'feet_under',
      kind: 'enum',
      label: 'Feet under',
      default: 'every',
      choices: [
        { value: 'every', label: 'Every cell' },
        { value: 'outer', label: 'Outer cells', help: 'Leaves out the feet under the middle of the box.' },
        { value: 'corners', label: 'Corner cells', help: 'Four feet at most. The floor spans the cells between.' },
      ],
      group: 'dimensions',
      help: 'Pin holes go only under the cells that stand on a foot.',
      showIf: pinsOn,
    },
    {
      key: 'scoops',
      kind: 'enum',
      label: 'Finger scoops',
      default: 'none',
      choices: [
        { value: 'none', label: 'None' },
        { value: 'front', label: 'Front' },
        { value: 'front-and-back', label: 'Front and back' },
      ],
      group: 'top',
      help: 'A rounded notch in the top of the wall, to get a finger to what is inside. Only with a plain top edge.',
      showIf: (v) => v['top_edge'] === 'e',
    },
    {
      key: 'scoop_width',
      kind: 'length',
      label: 'Scoop width',
      unit: 'mm',
      default: 30,
      min: 5,
      max: 400,
      step: 1,
      group: 'top',
      help: 'At the top of the wall. No wider than the wall.',
      showIf: scoopsOn,
    },
    {
      key: 'scoop_depth',
      kind: 'number',
      label: 'Scoop depth',
      unit: '× wall height',
      default: 0.5,
      min: 0.1,
      max: 0.9,
      step: 0.05,
      group: 'top',
      showIf: scoopsOn,
    },
    {
      key: 'scoop_radius',
      kind: 'length',
      label: 'Scoop corner radius',
      unit: 'mm',
      default: 10,
      min: 0,
      max: 50,
      step: 0.5,
      group: 'top',
      help: 'Capped at half the width and the full depth, so a large radius makes a round-bottomed scoop.',
      showIf: scoopsOn,
    },
    {
      key: 'top_edge',
      kind: 'edge',
      label: 'Top edge',
      choices: 'eStG',
      default: 'e',
      group: 'top',
    },
    {
      key: 'margin',
      kind: 'length',
      label: 'Margin',
      unit: 'mm',
      default: 0.75,
      min: 0,
      max: 10,
      step: 0.05,
      group: 'advanced',
      help: 'Total clearance taken off the outside, so the box fits the grid.',
    },
    {
      key: 'foot_height',
      kind: 'length',
      label: 'Foot height',
      unit: 'mm',
      default: 4.75,
      min: 0,
      max: 20,
      step: 0.05,
      group: 'advanced',
      help: 'Height of the printed feet, taken off heights given in units. 4.75 is a standard Gridfinity foot.',
    },
    ...STACKABLE_PARAMS,
    ...MOUNTING_PARAMS,
    MOUNTING_SIDE_PARAM,
    ...LID_PARAMS,
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new GridfinityBox(
      {
        nx: n(v, 'nx', 2),
        ny: n(v, 'ny', 2),
        margin: n(v, 'margin', 0.75),
        h: s(v, 'h', '6u').trim(),
        footHeight: n(v, 'foot_height', 4.75),
        topEdge: s(v, 'top_edge', 'e'),
        pinHoles: b(v, 'pin_holes', true),
        pinDiameter: n(v, 'pin_diameter', 5),
        pinOffset: n(v, 'pin_offset', 12),
        feetUnder: s(v, 'feet_under', 'every') as FeetUnder,
        scoops: s(v, 'scoops', 'none') as Scoops,
        scoopWidth: n(v, 'scoop_width', 30),
        scoopDepth: n(v, 'scoop_depth', 0.5),
        scoopRadius: n(v, 'scoop_radius', 10),
        divX: n(v, 'div_x', 1),
        divY: n(v, 'div_y', 1),
      },
      config,
    ),
};
