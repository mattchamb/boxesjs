/**
 * Side door housing — ported from boxes.py
 * `boxes/generators/sidedoorhousing.py` (class `SideDoorHousing`).
 *
 * A housing for electronics whose sides come off: one or both of the x
 * sides is a hatch held by Console2's sprung latches, so the box re-opens
 * with a simple tool but not by hand. It subclasses Console2 for the latch,
 * its clamp and the slot it drops into, as in boxes.py.
 */
import type { BoxesConfig } from '../boxes';
import { STACKABLE_PARAMS } from '../params/common';
import type { ParamValues } from '../params/schema';
import { Console2 } from './console2';
import { b, n, s, type GeneratorDef } from './types';

interface SideDoorHousingOptions {
  x: number;
  y: number;
  h: number;
  bottomEdge: string;
  doubleDoor: boolean;
}

class SideDoorHousing extends Console2 {
  constructor(
    private d: SideDoorHousingOptions,
    config: Partial<BoxesConfig>,
  ) {
    // Console2's own options go unread: none of the parts that use them are
    // drawn here. These are its defaults.
    super(
      {
        x: d.x,
        y: d.y,
        h: d.h,
        outside: false,
        bottomEdge: d.bottomEdge,
        frontHeight: 30,
        angle: 50,
        removableBackwall: true,
        removablePanel: true,
        gluedPanel: true,
      },
      config,
    );
  }

  override render(): void {
    const { x, y, h, doubleDoor } = this.d;
    const t = this.thickness;
    const bottom = this.getEdge(this.d.bottomEdge);

    const latchpos = 3 * t;

    this.rectangularWall(x, y, 'ffff', { move: 'right', label: 'Floor' });
    this.rectangularWall(x, y, doubleDoor ? 'EFEF' : 'EFFF', { move: 'right', label: 'Top' });

    for (const move of ['right', 'mirror right']) {
      // The side's vertical edges are finger-jointed only where the hatch's
      // fixed strip meets them; above it the hatch closes against a plain edge.
      const re = this.makeCompoundEdge(['f', 'e'], [bottom.endWidth() + t, h - t]);
      const le = doubleDoor ? this.makeCompoundEdge(['e', 'f'], [h - t, bottom.endWidth() + t]) : 'f';
      this.rectangularWall(y, h, [bottom, re, 'f', le], {
        ignoreWidths: [1, 6],
        callback: [
          null,
          null,
          () => {
            this.rectangularHole(1.55 * t, latchpos, 1.1 * t, 1.1 * t);
            if (doubleDoor) this.rectangularHole(y - 1.55 * t, latchpos, 1.1 * t, 1.1 * t);
          },
        ],
        move,
        label: 'Side',
      });
    }

    for (let i = 0; i < (doubleDoor ? 2 : 1); i++) {
      this.rectangularWall(x, t, [bottom, 'F', 'e', 'F'], { ignoreWidths: [1, 6], move: 'up', label: 'Door sill' });
      this.rectangularWall(x, h - 1.1 * t, 'eEeE', {
        callback: [
          () => this.fingerHolesAt(0.5 * t, 0, h - 4.05 * t - latchpos),
          () => this.latchHole(h - 1.2 * t - latchpos),
          () => this.fingerHolesAt(0.5 * t, 3.05 * t + latchpos, h - 4.05 * t - latchpos),
          () => this.latchHole(latchpos),
        ],
        move: 'right',
        label: 'Door',
      });
      this.rectangularWall(x, t, [bottom, 'F', 'e', 'F'], { ignoreWidths: [1, 6], move: 'down only' });
    }
    if (!doubleDoor) {
      this.rectangularWall(x, h, [bottom, 'F', 'f', 'F'], { ignoreWidths: [1, 6], move: 'right', label: 'Back' });
    }

    // hardware for the doors
    const latches = doubleDoor ? 4 : 2;

    this.partsMatrix(latches, 0, 'right', (move) =>
      this.rectangularWall(2 * t, h - 4.05 * t - latchpos, 'EeEf', { move, label: 'Guide' }),
    );
    this.partsMatrix(latches, 2, 'up', this.latchPart);
    this.partsMatrix(2 * latches, 2, 'up', this.latchClamp);
  }
}

export const sideDoorHousing: GeneratorDef = {
  meta: {
    id: 'sidedoorhousing',
    name: 'Side Door Housing',
    group: 'Box',
    summary: 'Electronics housing with latched hatches in its sides',
    description:
      'A housing for electronics with one or two removable sides, held by ' +
      'sprung latches. Built from thin enough material it cannot be opened ' +
      'by hand, only with a simple tool. Glue the lips to each hatch, set ' +
      'the latches in with their springs pointing inwards and their angled ' +
      'ends towards the side walls, and glue the U-shaped clamps over them ' +
      'without gluing the latches. To open a hatch, press its latches in and ' +
      'slide them aside.',
  },
  // boxes.py narrows the finger-joint margin, as for Console2.
  paramDefaults: { fj_surroundingspaces: 0.5 },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 100, min: 30, max: 1000, step: 1, group: 'dimensions', help: 'Along the hatches.' },
    { key: 'y', kind: 'length', label: 'Depth', unit: 'mm', default: 100, min: 30, max: 1000, step: 1, group: 'dimensions' },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 100, min: 30, max: 1000, step: 1, group: 'dimensions' },
    {
      key: 'double_door',
      kind: 'bool',
      label: 'Hatches on both sides',
      default: true,
      group: 'dimensions',
      help: 'Off, only one side comes off and the other is glued.',
    },
    {
      key: 'bottom_edge',
      kind: 'edge',
      label: 'Bottom edge',
      choices: 'Fhse',
      default: 's',
      group: 'joints',
      help: 'How the floor attaches. "Stackable feet" lets housings sit on each other.',
    },
    ...STACKABLE_PARAMS,
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new SideDoorHousing(
      {
        x: n(v, 'x', 100),
        y: n(v, 'y', 100),
        h: n(v, 'h', 100),
        bottomEdge: s(v, 'bottom_edge', 's'),
        doubleDoor: b(v, 'double_door', true),
      },
      config,
    ),
};
