/**
 * 19" and 10" rack boxes — ported from boxes.py
 * `boxes/generators/rack19box.py` (class `Rack19Box`) and
 * `boxes/generators/rack10box.py` (class `Rack10Box`).
 *
 * A closed box whose front widens into the rack's mounting ears, with a lid
 * screwed onto triangles glued into the corners. Rack10Box only changes the
 * width, so both are one class here.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamSpec, ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

/** Overall width of the box in each rack standard, before the walls. */
const RACK_WIDTH = { 19: 448.0, 10: 219.0 } as const;

type RackType = keyof typeof RACK_WIDTH;

interface RackBoxOptions {
  depth: number;
  height: number;
  triangle: number;
  d1: number;
  d2: number;
}

class Rack19Box extends Boxes {
  private x = 0;
  private y = 0;
  private h = 0;

  constructor(
    private o: RackBoxOptions,
    private type: RackType,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private wallxCB = (): void => {
    const t = this.thickness;
    this.fingerHolesAt(0, this.h - 1.5 * t, this.o.triangle, 0);
    this.fingerHolesAt(this.x, this.h - 1.5 * t, this.o.triangle, 180);
  };

  /** The front: the rack's slotted screw holes in the ears, then the side wall's holes. */
  private wallxfCB = (): void => {
    const t = this.thickness;
    for (const x of [8.5, this.x + 2 * 17.0 + 2 * t - 8.5]) {
      for (const y of [6.0, this.h - 6.0 + t]) {
        this.rectangularHole(x, y, 10, 6.5, 3.25);
      }
    }

    this.moveTo(t + 17.0, t);
    this.wallxCB();
  };

  private wallyCB = (): void => {
    const t = this.thickness;
    this.fingerHolesAt(0, this.h - 1.5 * t, this.o.triangle, 0);
    this.fingerHolesAt(this.y, this.h - 1.5 * t, this.o.triangle, 180);
  };

  render(): void {
    const t = this.thickness;
    // A rack unit is 44.45 mm; boxes.py takes 0.787 off for clearance between units.
    const h = (this.h = this.o.height * 44.45 - 0.787 - t);
    const x = (this.x = RACK_WIDTH[this.type] - 2 * t);
    const y = (this.y = this.o.depth);

    const { d1, d2, triangle: tr } = this.o;
    const trh = tr / 3.0;

    this.rectangularWall(y, h, 'ffef', { callback: [this.wallyCB], move: 'right', label: 'right' });
    this.flangedWall(x, h, 'FFEF', {
      callback: [this.wallxfCB],
      r: t,
      flanges: [0.0, 17.0, -t, 17.0],
      move: 'up',
      label: 'front',
    });
    this.rectangularWall(x, h, 'fFeF', { callback: [this.wallxCB], label: 'back' });
    this.rectangularWall(y, h, 'ffef', { callback: [this.wallyCB], move: 'left up', label: 'left' });

    this.rectangularWall(x, y, 'fFFF', { move: 'up', label: 'bottom' });
    const lidHole = () => this.hole(trh, trh, 0, d2);
    this.rectangularWall(x, y, 'eeee', {
      callback: [lidHole, lidHole, lidHole, lidHole],
      move: 'right',
      label: 'lid',
    });

    this.rectangularTriangle(tr, tr, 'ffe', {
      num: 4,
      callback: [null, () => this.hole(trh, trh, 0, d1)],
      label: 'lid supports',
    });
  }
}

const params: ParamSpec[] = [
  { key: 'depth', kind: 'length', label: 'Depth', unit: 'mm', default: 100, min: 30, max: 1000, step: 1, group: 'dimensions', help: 'Inside.' },
  {
    key: 'height',
    kind: 'number',
    label: 'Height',
    unit: 'U',
    default: 2,
    min: 1,
    max: 16,
    step: 1,
    integer: true,
    group: 'dimensions',
    help: 'In rack units of 44.45 mm.',
  },
  { key: 'triangle', kind: 'length', label: 'Lid support size', unit: 'mm', default: 25, min: 10, max: 200, step: 1, group: 'top', help: 'Sides of the triangles the lid screws onto.' },
  { key: 'd1', kind: 'length', label: 'Support screw holes', unit: 'mm', default: 2, min: 0.5, max: 10, step: 0.1, group: 'top', help: 'Diameter, in the triangles.' },
  { key: 'd2', kind: 'length', label: 'Lid screw holes', unit: 'mm', default: 3, min: 0.5, max: 10, step: 0.1, group: 'top', help: 'Diameter, in the lid.' },
];

const create = (type: RackType) => (v: ParamValues, config: BoxesConfig) =>
  new Rack19Box(
    {
      depth: n(v, 'depth', 100),
      height: n(v, 'height', 2),
      triangle: n(v, 'triangle', 25),
      d1: n(v, 'd1', 2),
      d2: n(v, 'd2', 3),
    },
    type,
    config,
  );

// boxes.py narrows the finger-joint margin: at the default 2 U the walls are
// short, and the standard margin would leave them few fingers.
const paramDefaults = { fj_surroundingspaces: 0.5 };

export const rack19Box: GeneratorDef = {
  meta: {
    id: 'rack19box',
    name: '19" Rack Box',
    group: 'Box',
    summary: 'Closed box with ears for mounting in a 19" rack',
    description:
      'A closed box for a standard 19-inch rack. The front extends into ears ' +
      'with slotted screw holes, and the lid screws onto triangles glued into ' +
      'the corners.',
  },
  paramDefaults,
  params,
  create: create(19),
};

export const rack10Box: GeneratorDef = {
  meta: {
    id: 'rack10box',
    name: '10" Rack Box',
    group: 'Box',
    summary: 'Closed box with ears for mounting in a 10" rack',
    description:
      'The 19" rack box at the 10-inch rack width: the front extends into ears ' +
      'with slotted screw holes, and the lid screws onto triangles glued into ' +
      'the corners.',
  },
  paramDefaults,
  params,
  create: create(10),
};
