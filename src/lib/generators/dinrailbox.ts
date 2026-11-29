/**
 * DIN rail box — ported from boxes.py `boxes/generators/dinrailbox.py`
 * (class `DinRailBox`).
 *
 * An enclosure that clips onto a 35 mm (or 15 mm) DIN rail, as in an
 * electrical junction box. The side walls carry the rail's profile cut into
 * their back edge, a sprung latch holds the box on the rail, and the lid is
 * held by a lip at each end.
 *
 * boxes.py calls the latch part `latch`, which would shadow `Boxes.latch`
 * (the flex boxes' door latch) with another signature, so here it is
 * `latchPart`, as Console2's is.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { EdgeCallOptions } from '../edges/base';
import { FingerHoleEdge, type FingerJointSettings } from '../edges/fingerjoint';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

const SQRT2 = 2 ** 0.5;
const INV_SQRT3 = 3 ** -0.5;

/**
 * The back edge of a side wall: finger holes for the back panel, set in 8 mm
 * from the edge, with the rail's profile cut into the edge itself. Local to
 * this generator, as in boxes.py.
 */
class DinRailEdge extends FingerHoleEdge {
  constructor(
    boxes: Boxes,
    settings: FingerJointSettings,
    private width = 35.0,
    private offset = 0.0,
  ) {
    super(boxes, settings);
  }

  override startWidth(): number {
    return 8 + this.settings.thickness;
  }

  override call(length: number, opts: EdgeCallOptions = {}): void {
    this.boxes.savedContext(() => {
      this.fingerHoles.call(
        0,
        this.burn + 8 + this.settings.thickness / 2,
        length,
        0,
        opts.bedBolts ?? null,
        opts.bedBoltSettings ?? null,
      );
    });

    const w = this.width;
    const o = this.offset;
    const l = length;
    this.polyline(
      (l - w) / 2 - o, 45, 2.75 * SQRT2, 90, 2.75 * SQRT2, -45, 0.5, -90,
      w + 0.25,
      -90, 1, 30, 5 * 2 * INV_SQRT3, 60, (l - w) / 2 + o - 3.25,
    );
  }
}

class DinRailBox extends Boxes {
  constructor(
    private o: { x: number; y: number; h: number; railWidth: number; railOffset: number },
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private latchPart(l: number, move?: string): void {
    const t = this.thickness;
    const tw = l + 3 + 6 + t;
    const th = 8;

    if (this.move(tw, th, move, true)) return;

    this.moveTo(tw, th, 180);
    this.polyline(
      2, 90, 0, [-180, 1.5], 0, 90, l + 1.2 * t, 90,
      3, -90, 1, 30, 2 * 2 * INV_SQRT3, 90, 4.5 * 2 * INV_SQRT3, 60,
      4 + 1.25, 90, 4.5, -90, t + 4, -90, 2, 90, l - 0.8 * t - 9, 90, 2, -90, 5 + t, 90, 4, 90,
    );

    // Named without a drawn label: boxes.py leaves it unlabelled.
    this.ctx.nameCurrentPart('latch');
    this.move(tw, th, move);
  }

  private spring(): void {
    const t = this.thickness;
    const l = Math.min(this.o.x / 2 - 1.5 * t, 50);
    this.moveTo(this.o.x / 2 - l, -6 - t, 0);
    this.polyline(
      l + 0.525 * t, 90, 6, 90, 1.1 * t, 90, 3, -90, l - 0.525 * t,
      180, l - 0.525 * t, -90, 1 + 0.1 * t, 90, t - 0.5, -90, 2,
    );
  }

  private lidLip(l: number, move?: string): void {
    const t = this.thickness;
    const tw = l + 2;
    const th = t + 8;

    if (this.move(tw, th, move, true)) return;
    this.moveTo(1, t);
    this.getEdge('f').call(l);

    const poly: Array<number | [number, number]> = [
      0, 90, 6, -60, 0, [120, 2 * INV_SQRT3], 0, 30, 2, 90, 5, [-180, 0.5], 5, 90,
    ];
    this.polyline(...poly, l - 2 * 3, ...[...poly].reverse());

    this.ctx.nameCurrentPart('lid lip');
    this.move(tw, th, move);
  }

  private lidHoles(): void {
    const t = this.thickness;
    this.rectangularHole(0.55 * t, 7, 1.1 * t, 1.6);
    this.rectangularHole(this.o.x - 0.55 * t, 7, 1.1 * t, 1.6);
  }

  render(): void {
    const { x, y, h, railWidth: w, railOffset: o } = this.o;
    const t = this.thickness;

    this.rectangularWall(x, y, 'EEEE', {
      callback: [
        () => this.fingerHolesAt(0.55 * t, 0.05 * t, y - 0.1 * t, 90),
        null,
        () => this.fingerHolesAt(0.55 * t, 0.05 * t, y - 0.1 * t, 90),
        null,
      ],
      move: 'right',
      label: 'Lid',
    });

    this.lidLip(y - 0.1 * t, 'rotated right');
    this.lidLip(y - 0.1 * t, 'rotated right');

    this.rectangularWall(x, y, 'ffff', {
      callback: [() => this.fingerHolesAt(0, (y - w) / 2 - 0.5 * t + o - 9, x, 0)],
      move: 'right',
      label: 'Back',
    });

    // boxes.py retunes the shared finger joint settings here, so every
    // `f`/`F`/`h` edge drawn from now on, not just the rail edge, has its
    // holes 8 mm in from the edge.
    const fj = this.getEdge('f').settings as FingerJointSettings;
    fj.setValues(t, false, { edge_width: 8 });
    const dr = new DinRailEdge(this, fj, w, o);

    this.rectangularWall(y, h, [dr, 'F', 'e', 'F'], {
      ignoreWidths: [1, 6],
      move: 'rotated right',
      label: 'Left Side upsidedown',
    });
    this.rectangularWall(y, h, [dr, 'F', 'e', 'F'], {
      ignoreWidths: [1, 6],
      move: 'rotated mirror right',
      label: 'Right Side',
    });
    this.rectangularWall(x, h, ['h', 'f', 'e', 'f'], {
      ignoreWidths: [1, 6],
      callback: [() => this.spring(), null, () => this.lidHoles()],
      move: 'up',
      label: 'Bottom',
    });
    this.rectangularWall(x, h, ['h', 'f', 'e', 'f'], {
      callback: [null, null, () => this.lidHoles()],
      ignoreWidths: [1, 6],
      move: 'up',
      label: 'Top',
    });

    this.rectangularWall(x, 8, 'feee', {
      callback: [
        () => {
          // Named without a drawn label: boxes.py leaves it unlabelled.
          this.ctx.nameCurrentPart('latch guide');
          this.rectangularHole(x / 2, 2.05 - 0.5 * t, t, t + 4.1);
        },
      ],
      move: 'up',
    });
    this.latchPart((y - w) / 2 + o, 'up');
  }
}

export const dinRailBox: GeneratorDef = {
  meta: {
    id: 'dinrailbox',
    name: 'DIN Rail Box',
    group: 'Wall mounted',
    summary: 'Box that clips onto a DIN rail, as in an electrical junction box',
    description:
      'The side walls carry the rail profile in their back edge, and a sprung latch in the bottom ' +
      'holds the box on the rail. The rail can sit off centre.',
  },
  // boxes.py's own default, for the short joints of a small enclosure.
  paramDefaults: { fj_surroundingspaces: 0.8 },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 70, min: 30, max: 500, step: 1, group: 'dimensions', help: 'Inner width, along the rail.' },
    { key: 'y', kind: 'length', label: 'Height', unit: 'mm', default: 90, min: 50, max: 500, step: 1, group: 'dimensions', help: 'Inner size across the rail.' },
    { key: 'h', kind: 'length', label: 'Depth', unit: 'mm', default: 60, min: 20, max: 500, step: 1, group: 'dimensions', help: 'Inner depth, out from the rail.' },
    {
      key: 'rail_width',
      kind: 'length',
      label: 'Rail width',
      unit: 'mm',
      default: 35,
      min: 10,
      max: 50,
      step: 0.5,
      group: 'dimensions',
      help: 'Usually 35 or 15 mm.',
    },
    {
      key: 'rail_offset',
      kind: 'length',
      label: 'Rail offset',
      unit: 'mm',
      default: 0,
      min: -50,
      max: 50,
      step: 0.5,
      group: 'dimensions',
      help: 'How far the rail sits from the middle of the box.',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new DinRailBox(
      {
        x: n(v, 'x', 70),
        y: n(v, 'y', 90),
        h: n(v, 'h', 60),
        railWidth: n(v, 'rail_width', 35),
        railOffset: n(v, 'rail_offset', 0),
      },
      config,
    ),
};
