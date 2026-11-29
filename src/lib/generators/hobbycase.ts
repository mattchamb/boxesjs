/**
 * Hobby case — ported from boxes.py `boxes/generators/hobbycase.py`
 * (class `HobbyCase`).
 *
 * A cabinet of columns, each divided into rows of equal height. Each column
 * gets its number of shelves; the rows left over get a set of rails, three
 * strips with stackable feet that sit in the shelf slots.
 *
 * Neighbouring columns are separated by a pair of walls, and the top, bottom
 * and back take both through one set of slots twice the usual width. boxes.py
 * builds that second finger-hole object at render time from the user's finger
 * joint settings with `width` forced to 2; the port does the same.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { FingerHoles, FingerJointSettings } from '../edges/fingerjoint';
import { STACKABLE_PARAMS } from '../params/common';
import type { ParamValues } from '../params/schema';
import { parseSections } from '../params/sections';
import { b, n, s, type GeneratorDef } from './types';

interface Options {
  unitD: number;
  unitH: number;
  unitW: number[];
  rows: number;
  shelvesN: number[];
  addRails: boolean;
  addCover: boolean;
  insetShelves: boolean;
}

/** Python's `str()` of a float, which the labels interpolate. */
const pyFloat = (x: number): string => (Number.isInteger(x) ? `${x}.0` : String(x));

class HobbyCase extends Boxes {
  private cols = 0;
  private insideW = 0;
  private outsideW = 0;
  private insideH = 0;
  private outsideH = 0;
  private shelvesN: number[] = [];
  private railsets: number[] = [];
  private insideDepth = 0;
  private outsideDepth = 0;
  private doubleFingerHoles!: FingerHoles;

  constructor(
    private o: Options,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private prepare(): void {
    const t = this.thickness;
    const { unitW, rows, unitH } = this.o;
    this.cols = unitW.length;

    const sumW = unitW.reduce((a, c) => a + c, 0);
    this.insideW = sumW + 2 * (this.cols - 1) * t;
    this.outsideW = this.insideW + 2 * t;

    const sumH = rows * unitH;
    this.insideH = sumH + (rows - 1) * t;
    this.outsideH = this.insideH + 2 * t;

    // Python's int() truncates.
    this.shelvesN = this.o.shelvesN.map((w) => Math.trunc(w));
    if (this.shelvesN.length < this.cols) {
      throw new Error('HobbyCase: give a shelf count for every column');
    }
    this.railsets = this.shelvesN.map((shelve) => rows - 1 - shelve);

    this.insideDepth = this.o.unitD;
    this.outsideDepth = this.o.insetShelves ? this.o.unitD + 2 * t : this.o.unitD;

    const fj = { ...(this.edgeSettings['FingerJoint'] ?? {}), width: 2.0 };
    this.doubleFingerHoles = new FingerHoles(this, new FingerJointSettings(t, true, fj));
  }

  private topAndBottom(move = 'up'): void {
    for (const name of ['bottom', 'top']) {
      this.rectangularWall(this.insideW, this.outsideDepth, 'fFeF', {
        callback: [() => this.cutDoubleWallHoles(this.insideDepth)],
        move,
        label: `${name} (${pyFloat(this.insideW)}x${pyFloat(this.outsideDepth)})`,
      });
    }
  }

  private verticalWalls(move = 'up'): void {
    const t = this.thickness;
    this.ctx.save();

    this.verticalWall(this.outsideDepth, this.insideH, 'left');
    for (let i = 0; i < 2 * (this.cols - 1); i++) {
      this.verticalWall(this.insideDepth, this.insideH, 'vertical wall');
    }
    this.verticalWall(this.outsideDepth, this.insideH, 'right', 'up');

    this.move(this.outsideDepth, this.insideH + 2 * t, move);
  }

  private verticalWall(x: number, y: number, label: string, move = 'right'): void {
    this.rectangularWall(x, y, 'feff', {
      callback: [() => this.cutShelveHolesInSingleColumn(this.insideDepth, 0)],
      move,
      label: `${label}\n(${pyFloat(x)}x${pyFloat(y)})`,
    });
  }

  private cover(move = 'up'): void {
    const x = this.outsideW;
    const y = this.outsideH - this.thickness;

    const holeEdgeLength = this.o.unitW[0]! / 2;
    const straightEdgeLength = (x - 2 * holeEdgeLength) / 3;
    const lengths = [straightEdgeLength, holeEdgeLength, straightEdgeLength, holeEdgeLength, straightEdgeLength];
    const edgeWithCutouts = this.makeCompoundEdge(['e', 'z', 'e', 'z', 'e'], lengths);

    this.rectangularWall(x, y, ['e', 'e', edgeWithCutouts, 'e'], {
      move,
      label: `cover plate\n(${pyFloat(x)}x${pyFloat(y)})`,
    });
  }

  private shelves(move = 'up'): void {
    this.o.unitW.forEach((unitWidth, columnIndex) => {
      const x = unitWidth;
      const y = this.insideDepth;
      this.partsMatrix(this.shelvesN[columnIndex]!, 0, move, (m) =>
        this.rectangularWall(x, y, 'efff', {
          move: m,
          label: `shelf (column ${columnIndex})\n(${pyFloat(x)}x${pyFloat(y)})`,
        }),
      );
    });
  }

  private rails(move = 'up'): void {
    this.o.unitW.forEach((unitWidth, colIdx) => {
      for (let i = 0; i < this.railsets[colIdx]!; i++) this.railSet(this.insideDepth, unitWidth, move);
    });
  }

  private railSet(sideLength: number, backLength: number, move: string): void {
    const t = this.thickness;
    // boxes.py leaves the rails unlabelled; naming them from a callback keeps
    // the labelled sheet the size boxes.py makes it.
    const rail = (label: string, length: number) =>
      this.rectangularWall(length, 0, 'feSe', { callback: [() => this.ctx.nameCurrentPart(label)], move: 'right' });
    this.ctx.save();
    rail('side rail', sideLength);
    rail('back rail', backLength - 8 * t);
    rail('side rail', sideLength);
    this.move(2 * sideLength + backLength, 3 * t, move);
  }

  private basePlate(move = 'up'): void {
    const t = this.thickness;
    this.rectangularWall(this.insideW, this.insideH, 'FFFF', {
      callback: [
        () => {
          for (let col = 0; col < this.cols; col++) {
            const posx = this.o.unitW.slice(0, col).reduce((a, c) => a + c, 0) + col * 2 * t;
            this.cutShelveHolesInSingleColumn(this.o.unitW[col]!, posx);
          }
          this.cutDoubleWallHoles(this.insideH);
        },
      ],
      label: `base plate\n(${pyFloat(this.insideW)}x${pyFloat(this.insideH)})`,
      move,
    });
  }

  private cutDoubleWallHoles(length: number): void {
    const t = this.thickness;
    for (let col = 1; col < this.cols; col++) {
      const posx = t + this.o.unitW.slice(0, col).reduce((a, c) => a + c, 0) + (col - 1) * 2 * t;
      this.doubleFingerHoles.call(posx, 0, length, 90);
    }
  }

  private cutShelveHolesInSingleColumn(length: number, posx = 0): void {
    const t = this.thickness;
    for (let row = 1; row < this.o.rows; row++) {
      const posy = 0.5 * t + row * this.o.unitH + (row - 1) * t;
      this.fingerHolesAt(posx, posy, length, 0);
    }
  }

  render(): void {
    this.prepare();
    this.basePlate();
    this.shelves();
    if (this.o.addCover) this.cover();
    this.topAndBottom();
    this.verticalWalls();
    if (this.o.addRails) this.rails();
  }
}

export const hobbyCase: GeneratorDef = {
  meta: {
    id: 'hobbycase',
    name: 'Hobby Case',
    group: 'Tray',
    summary: 'Cabinet of shelved columns for organising small pieces',
    description:
      'The case is built from cells: give the depth and height of one cell, the width of each column ' +
      'and the number of rows. Every row boundary gets slots, and each slot takes either a shelf, which ' +
      'spans the full width and depth of its column and stiffens the case, or a set of three rails ' +
      'sticking out from the side and back walls, which can carry sliding drawers or leave room for ' +
      'taller things on the shelf below. A shelf every two to four rows is recommended. Columns are ' +
      'separated by double walls, and an optional cover closes the front with two finger grooves.',
  },
  // boxes.py's rails stand on square feet with no flat ends.
  paramDefaults: { st_angle: 90, st_width: 0.0, st_height: 2.0 },
  params: [
    { key: 'unit_d', kind: 'length', label: 'Cell depth', unit: 'mm', default: 128, min: 20, max: 1000, step: 1, group: 'dimensions' },
    { key: 'unit_h', kind: 'length', label: 'Cell height', unit: 'mm', default: 50, min: 10, max: 500, step: 1, group: 'dimensions' },
    {
      key: 'unit_w',
      kind: 'sections',
      label: 'Column widths',
      default: '215*3',
      group: 'dimensions',
      itemLabel: 'column',
      help: 'Width of each column, left to right, e.g. 215*3 or 150:215:150.',
    },
    { key: 'rows', kind: 'number', label: 'Rows', default: 6, min: 1, max: 30, step: 1, group: 'dimensions' },
    {
      key: 'shelves_n',
      kind: 'sections',
      label: 'Shelves per column',
      default: '2:3:2',
      group: 'dimensions',
      itemLabel: 'column',
      help: 'Whole numbers, one per column, e.g. 2:3:2.',
    },
    {
      key: 'add_rails',
      kind: 'bool',
      label: 'Rails',
      default: true,
      group: 'dimensions',
      help: 'Rails for every row boundary not taken by a shelf.',
    },
    { key: 'add_cover', kind: 'bool', label: 'Cover', default: true, group: 'dimensions' },
    {
      key: 'inset_shelves',
      kind: 'bool',
      label: 'Inset shelves',
      default: true,
      group: 'dimensions',
      help: 'Set the inner walls and shelves back from the front edge by twice the thickness.',
    },
    ...STACKABLE_PARAMS.map((spec) => ({
      ...spec,
      ...(spec.key === 'st_width' ? { min: 0 } : {}),
      showIf: (v: ParamValues) => v['add_rails'] !== false,
    })),
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new HobbyCase(
      {
        unitD: n(v, 'unit_d', 128),
        unitH: n(v, 'unit_h', 50),
        unitW: parseSections(s(v, 'unit_w', '215*3')),
        rows: Math.trunc(n(v, 'rows', 6)),
        shelvesN: parseSections(s(v, 'shelves_n', '2:3:2')),
        addRails: b(v, 'add_rails', true),
        addCover: b(v, 'add_cover', true),
        insetShelves: b(v, 'inset_shelves', true),
      },
      config,
    ),
};
