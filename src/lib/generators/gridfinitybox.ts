/**
 * Gridfinity box — this port's own; boxes.py has no counterpart.
 *
 * A plain finger-jointed box whose outside fits a whole number of Gridfinity
 * cells, meant to stand on 3D-printed Gridfinity feet, one per cell, in a
 * baseplate such as the Gridfinity Strip Grid. Lining printed feet up under a
 * laser-cut floor by eye is fiddly, so the floor has four holes per cell for
 * pins printed on each foot: they place the foot on its cell and square it.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { LID_PARAMS, MOUNTING_PARAMS, MOUNTING_SIDE_PARAM, STACKABLE_PARAMS } from '../params/common';
import type { ParamValues } from '../params/schema';
import { topEdges } from '../topedge';
import { GRIDFINITY_PITCH, gridfinityHeight } from './gridfinitytraylayout';
import { b, n, s, type GeneratorDef } from './types';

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

  private pinHoles(): void {
    const { nx, ny, margin, pinDiameter, pinOffset } = this.o;
    for (const cell of gridfinityPinCentres(nx, ny, margin, this.thickness, pinOffset)) {
      for (const [x, y] of cell) this.hole(x, y, 0, pinDiameter);
    }
  }

  /** Warns where the pins would run into the floor's edge or each other. */
  private checkPins(x: number, y: number): void {
    const { nx, ny, margin, pinDiameter: dia, pinOffset } = this.o;
    const t = this.thickness;
    const r = dia / 2;
    // Neighbouring holes, one from each diagonal, are offset·√2 apart.
    if (pinOffset * Math.SQRT2 - dia < t) {
      this.warn('The pin holes of a cell run together. Move them further from the centre.', 'pin_offset');
    }
    // A web of one material thickness keeps the floor's edge whole, where
    // the walls' finger slots sit on the other side of it.
    const centres = gridfinityPinCentres(nx, ny, margin, t, pinOffset).flat();
    if (centres.some(([px, py]) => px - r < t || py - r < t || px + r > x - t || py + r > y - t)) {
      this.warn('Pin holes in the outer cells come too close to the edge of the floor. Move them nearer the centre.', 'pin_offset');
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

    if (this.o.pinHoles) this.checkPins(x, y);

    const b = 'F';
    const [t1, t2, t3, t4] = topEdges(this, this.o.topEdge);

    this.rectangularWall(x, h, [b, 'f', t1, 'f'], { ignoreWidths: [1, 6], move: 'right', label: 'Front' });
    this.rectangularWall(y, h, [b, 'F', t2, 'F'], { ignoreWidths: [1, 6], move: 'up', label: 'Left' });
    this.rectangularWall(y, h, [b, 'F', t3, 'F'], { ignoreWidths: [1, 6], label: 'Right' });
    this.rectangularWall(x, h, [b, 'f', t4, 'f'], { ignoreWidths: [1, 6], move: 'left up', label: 'Back' });
    this.rectangularWall(x, y, 'ffff', {
      callback: this.o.pinHoles ? [() => this.pinHoles()] : null,
      move: 'right',
      label: 'Bottom',
    });
    this.lid(x, y, this.o.topEdge);
  }
}

const cells = (key: string, label: string, def: number) =>
  ({ key, kind: 'number', label, default: def, min: 1, max: 20, step: 1, integer: true, group: 'dimensions' }) as const;

const pinsOn = (v: ParamValues) => v['pin_holes'] === true;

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
      'square, either way round.',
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
      },
      config,
    ),
};
