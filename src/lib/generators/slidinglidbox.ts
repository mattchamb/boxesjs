/**
 * Sliding lid box — ported from boxes.py `boxes/generators/slidinglidbox.py`
 * (class `SlidingLidBox`).
 *
 * A box whose lid slides in from the back between two pairs of rails glued
 * inside the side walls: it rests on the lower rails and the upper rails keep
 * it down. The front wall stops short, leaving the slot the lid slides
 * through.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { STACKABLE_PARAMS } from '../params/common';
import type { ParamValues } from '../params/schema';
import { b, n, s, type GeneratorDef } from './types';

type LidType = 'hole' | 'lip' | 'none';

interface Options {
  x: number;
  y: number;
  h: number;
  outside: boolean;
  bottomEdge: string;
  rail: number;
  marginT: number;
  marginS: number;
  lidType: LidType;
  holeLength: number;
  holeWidth: number;
  holeRadius: number;
}

class SlidingLidBox extends Boxes {
  // boxes.py reassigns x, y and h for outside measurements, and the hole
  // callbacks read the adjusted values, so they live on the instance.
  private x: number;
  private y: number;
  private h: number;
  private railMm = 0;

  constructor(
    private o: Options,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
    this.x = o.x;
    this.y = o.y;
    this.h = o.h;
  }

  private lowerRailHoles(): void {
    // Half a thickness below h, so the top of the rail sits right at h.
    const posH = this.h - 0.5 * this.thickness;
    this.fingerHolesAt(posH, 0, this.y);
  }

  private backHoles(): void {
    const posH = this.h - 0.5 * this.thickness;
    this.fingerHolesAt(0, posH, this.railMm, 0);
    this.fingerHolesAt(this.x, posH, this.railMm, 180);
  }

  private gripHole(lidY: number): void {
    // Half a hole width in from the end of the lid.
    const posX = this.y - this.o.holeWidth;
    const posY = lidY / 2;
    this.rectangularHole(posX, posY, this.o.holeWidth, this.o.holeLength, this.o.holeRadius);
  }

  render(): void {
    const t = this.thickness;
    const be = this.o.bottomEdge;
    // The gap the lid slides in.
    const gap = (1 + this.o.marginT) * t;

    if (this.o.outside) {
      this.x = this.adjustSize(this.x);
      this.y = this.adjustSize(this.y);
      // The top is taken as an `F` edge, and the lid's gap comes off too.
      this.h = this.adjustSize(this.h, 'F', be) - gap;
    }

    this.railMm = this.o.rail * t;
    // What the side rail already takes of the top edge, less the kerf.
    const railMargin = this.railMm - this.burn;
    // The sides and back are taller than the front by the gap.
    const hPlus = this.h + gap;

    this.ctx.save();

    // Fingers below, to meet the front's `F`; a plain run across the gap.
    const sidesCompoundEdge = this.makeCompoundEdge(['f', 'E'], [this.h, gap]);
    this.rectangularWall(this.y, hPlus, [be, sidesCompoundEdge, 'F', 'f'], {
      callback: [null, () => this.lowerRailHoles()],
      move: 'up mirror',
      label: 'right side',
    });
    this.rectangularWall(this.y, hPlus, [be, sidesCompoundEdge, 'F', 'f'], {
      callback: [null, () => this.lowerRailHoles()],
      move: 'up',
      label: 'left side',
    });

    this.rectangularWall(this.y, this.x, 'ffff', { move: 'up', label: 'bottom' });

    // Top rails: the long edge toward the front, the short one toward the back.
    this.rectangularWall(this.y, this.railMm, 'fEee', { move: 'up mirror', label: 'top right rail' });
    this.rectangularWall(this.y, this.railMm, 'fEee', { move: 'up', label: 'top left rail' });
    // Bottom rails: a short edge toward the front, fingers into the back.
    this.rectangularWall(this.y, this.railMm, 'feef', { move: 'up mirror', label: 'bottom right rail' });
    this.rectangularWall(this.y, this.railMm, 'feef', { move: 'up', label: 'bottom left rail' });

    // Narrower than the box by the side margins, so the lid does not jam.
    const lidY = this.x - 2 * this.o.marginS * t;
    if (this.o.lidType === 'lip') {
      const lipCompoundEdge = this.makeCompoundEdge(['E', 'f', 'E'], [railMargin, lidY - 2 * railMargin, railMargin]);
      this.rectangularWall(this.y, lidY, ['e', lipCompoundEdge, 'e', 'e'], { move: 'up', label: 'lid' });
      this.rectangularWall(lidY - 2 * railMargin, gap, 'Feee', { move: 'up', label: 'lid lip' });
    } else if (this.o.lidType === 'hole') {
      this.rectangularWall(this.y, lidY, 'eEee', {
        move: 'up',
        label: 'lid',
        callback: [() => this.gripHole(lidY)],
      });
    } else {
      this.rectangularWall(this.y, lidY, 'eEee', { move: 'up', label: 'lid' });
    }

    this.ctx.restore();
    this.rectangularWall(this.y, hPlus, 'ffff', { move: 'right only' });

    // Plain at the ends, to cover the ends of the side rails.
    const backCompoundEdge = this.makeCompoundEdge(['E', 'f', 'E'], [railMargin, this.x - 2 * railMargin, railMargin]);
    this.rectangularWall(this.x, hPlus, [be, 'F', backCompoundEdge, 'F'], {
      callback: [() => this.backHoles()],
      move: 'up',
      label: 'back',
    });

    // Lower than the other walls, leaving the slot the lid slides through.
    this.rectangularWall(this.x, this.h, [be, 'F', 'e', 'F'], { move: 'up', label: 'front' });

    // Shorter than the box is wide, to make room for the side rails.
    this.rectangularWall(this.x - 2 * railMargin, this.railMm, 'Feee', { move: 'up', label: 'back rail' });
  }
}

export const slidingLidBox: GeneratorDef = {
  meta: {
    id: 'slidinglidbox',
    name: 'Sliding Lid Box',
    group: 'Box',
    summary: 'Box with rails for a lid that slides in from the back',
    description:
      'The lid rests on the lower rails and the upper rails hold it in. With inside measurements the ' +
      'height runs from the bottom to the lid, so the lower rails are inside it. Wider rails are ' +
      'sturdier but make the opening smaller. The side margin makes the lid slightly narrower so it ' +
      'does not jam, and the vertical margin opens the gap between the rails so it slides easily.',
  },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 60, min: 20, max: 1000, step: 1, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Depth', unit: 'mm', default: 220, min: 20, max: 1000, step: 1, group: 'dimensions', help: 'Front to back, the way the lid slides.' },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 60, min: 10, max: 1000, step: 1, group: 'dimensions' },
    {
      key: 'outside',
      kind: 'bool',
      label: 'Outside measurements',
      default: false,
      group: 'dimensions',
      help: 'When on, the sizes above are the finished exterior. When off, they are the usable interior.',
    },
    {
      key: 'bottom_edge',
      kind: 'edge',
      label: 'Bottom edge',
      choices: 'Fhs',
      default: 'F',
      group: 'joints',
      help: 'How the bottom panel attaches. "Stackable feet" lets boxes nest on top of each other.',
    },
    ...STACKABLE_PARAMS,
    {
      key: 'lid_type',
      kind: 'enum',
      label: 'Lid',
      choices: [
        { value: 'hole', label: 'Grip hole' },
        { value: 'lip', label: 'Lip', help: 'A strip standing up across one end of the lid, to pull it by.' },
        { value: 'none', label: 'Plain' },
      ],
      default: 'hole',
      group: 'top',
    },
    {
      key: 'hole_length',
      kind: 'length',
      label: 'Grip hole length',
      unit: 'mm',
      default: 40,
      min: 5,
      max: 200,
      step: 1,
      group: 'top',
      help: 'Across the lid.',
      showIf: (v) => v['lid_type'] === 'hole',
    },
    {
      key: 'hole_width',
      kind: 'length',
      label: 'Grip hole width',
      unit: 'mm',
      default: 20,
      min: 5,
      max: 100,
      step: 1,
      group: 'top',
      help: 'Along the lid. The hole sits half its width in from the back end.',
      showIf: (v) => v['lid_type'] === 'hole',
    },
    {
      key: 'hole_radius',
      kind: 'length',
      label: 'Grip hole corner radius',
      unit: 'mm',
      default: 10,
      min: 0,
      max: 50,
      step: 0.5,
      group: 'top',
      showIf: (v) => v['lid_type'] === 'hole',
    },
    {
      key: 'rail',
      kind: 'number',
      label: 'Rail width',
      unit: '× thickness',
      default: 1.5,
      min: 0.5,
      max: 5,
      step: 0.1,
      group: 'top',
      help: 'Wider rails are sturdier but make the opening smaller.',
    },
    {
      key: 'margin_t',
      kind: 'number',
      label: 'Vertical margin',
      unit: '× thickness',
      default: 0.1,
      min: 0,
      max: 1,
      step: 0.01,
      group: 'top',
      help: 'Opens the gap between the rails so the lid slides easily.',
    },
    {
      key: 'margin_s',
      kind: 'number',
      label: 'Side margin',
      unit: '× thickness',
      default: 0.05,
      min: 0,
      max: 1,
      step: 0.01,
      group: 'top',
      help: 'Taken off each side of the lid so it does not jam.',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new SlidingLidBox(
      {
        x: n(v, 'x', 60),
        y: n(v, 'y', 220),
        h: n(v, 'h', 60),
        outside: b(v, 'outside', false),
        bottomEdge: s(v, 'bottom_edge', 'F'),
        rail: n(v, 'rail', 1.5),
        marginT: n(v, 'margin_t', 0.1),
        marginS: n(v, 'margin_s', 0.05),
        lidType: s(v, 'lid_type', 'hole') as LidType,
        holeLength: n(v, 'hole_length', 40),
        holeWidth: n(v, 'hole_width', 20),
        holeRadius: n(v, 'hole_radius', 10),
      },
      config,
    ),
};
