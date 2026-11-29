/**
 * Otto legs — ported from boxes.py `boxes/generators/ottolegs.py`
 * (class `OttoLegs`).
 *
 * The legs and feet of Otto LC, a laser-cut chassis for the Otto DIY biped
 * robot: two hollow legs, each holding a hip servo, two feet with ankles, and
 * rings for the servo horns. The dimensions are fixed by the servos; only the
 * leg length and the ankle bolt holes can change.
 */
import { Boxes, type BoxesConfig, type EdgeSpec } from '../boxes';
import { BaseEdge } from '../edges/base';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

/**
 * The foot of a leg's front wall: a 12 mm wide round notch with a 3 mm hole,
 * where the servo horn's screw goes. Generator-local, as in boxes.py.
 */
class LegEdge extends BaseEdge {
  call(l: number): void {
    const d0 = (l - 12.0) / 2;
    this.hole(l / 2, 6, 3.0);
    this.polyline(d0, 90, 0, [-180, 6], 0, 90, d0);
  }
}

interface OttoLegsOptions {
  anklebolt1: number;
  anklebolt2: number;
  length: number;
}

class OttoLegs extends Boxes {
  constructor(
    private o: OttoLegsOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private foot(x: number, y: number, ly: number, l: number, r = 5, move?: string): void {
    if (this.move(x, y, move, true)) return;

    const t = this.thickness;
    const w = ly + 5.5 + 2 * t;
    this.fingerHolesAt(x / 2 - w / 2, 0, l, 90);
    this.fingerHolesAt(x / 2 + w / 2, 0, l, 90);
    this.moveTo(r, 0);

    for (const side of [x, y, x, y]) {
      this.polyline([side - 2 * r, 2], 45, r * 2 ** 0.5, 45);
    }

    this.move(x, y, move, false, 'foot');
  }

  /** Two ankle plates, drawn head to tail in one part. */
  private ankles(x: number, h: number, callback: Array<(() => void) | null>, move?: string): void {
    const f = 0.5;
    const tw = x;
    const th = 2 * h + this.thickness;

    if (this.move(tw, th, move, true)) return;

    this.moveTo(0, this.thickness);
    for (let i = 0; i < 2; i++) {
      this.cc(callback, 0);
      this.getEdge('f').call(x);
      this.polyline(0, 90);
      this.cc(callback, 1);
      this.polyline(
        [h, 2], 90, [f * x, 1], 45, [2 ** 0.5 * (1 - f) * x, 1], 45,
        [h - (1 - f) * x, 1], 90,
      );
      this.moveTo(tw, th, 180);
      this.ctx.stroke();
    }
    this.move(tw, th, move, false, 'ankles');
  }

  private ankle1(): void {
    // from vertical edge
    this.hole(15, 10, 3.45); // 3.45 for servo arm, 2.3 for knob
  }

  private ankle2(): void {
    // from vertical edge
    this.hole(15, 10, this.o.anklebolt1 / 2);
  }

  private servoring(move: string): void {
    if (this.move(20, 20, move, true)) return;
    // Named without a drawn label: boxes.py leaves it unlabelled, and the
    // text is wider than the ring, which would change the sheet size.
    this.ctx.nameCurrentPart('servo ring');
    this.moveTo(10, 10, 90);
    this.moveTo(3.45, 0, -90);
    this.polyline(0, [-264, 3.45], 0, 36, 6.55, 108, 0);
    // boxes.py's (330, 9.0, 4): this one corner carries holding tabs.
    this.corner(330, 9.0, 4);
    this.polyline(0, 108, 6.55);
    this.move(20, 20, move);
  }

  render(): void {
    const t = this.thickness;

    const ws = 25;
    const [lx, ly, lh] = [12.4, 23.5, Math.max(this.o.length, ws + 6 + t)];

    this.ctx.save();
    // Legs

    const c1 = this.makeCompoundEdge(['F', 'E'], [ly - 7.0, 7.0]);
    const c2 = this.makeCompoundEdge(['E', 'F'], [7.0, lh - 7.0]);
    const e: EdgeSpec[] = [c1, c2, 'F', 'F'];

    for (let i = 0; i < 2; i++) {
      this.rectangularWall(lx, lh - 7, [new LegEdge(this, null), 'f', 'F', 'f'], {
        callback: [null, () => this.fingerHolesAt(ws - 7, 0, lx)],
        move: 'right',
        label: 'front',
      });
      this.rectangularWall(lx, lh, 'FfFf', {
        callback: [() => this.hole(lx / 2, 7, this.o.anklebolt2 / 2)],
        move: 'right',
        label: 'back',
      });
      this.rectangularWall(ly, lh, e, {
        callback: [null, () => this.fingerHolesAt(ws, 7.0, ly - 7.0 - 3.0)],
        move: 'right',
        label: 'side',
      });
      this.rectangularWall(ly, lh, e, {
        callback: [
          () => this.rectangularHole(ly / 2, ws + 3 + 0.5 * t, 12, 6, 3),
          () => this.fingerHolesAt(ws, 7.0, ly - 7.0 - 3.0),
        ],
        move: 'right',
        label: 'side',
      });
    }

    // top
    this.partsMatrix(2, 1, 'right', (m) =>
      this.rectangularWall(ly, lx, 'ffff', {
        callback: [null, () => this.hole(lx / 2, ly / 2, 2.3)],
        move: m,
        label: 'top',
      }),
    );
    this.partsMatrix(2, 1, 'right', (m) =>
      this.rectangularWall(lx, ly, 'eeee', {
        callback: [() => this.hole(lx / 2, ly / 2, 1.5)],
        move: m,
        label: 'cap',
      }),
    );
    // hold servo at the front
    this.partsMatrix(2, 1, 'right', (m) => this.rectangularWall(4.6, lx, 'efee', { move: m, label: 'clip' }));
    // bottom
    this.partsMatrix(2, 1, 'right', (m) => this.rectangularWall(lx, ly - 7.0, 'efff', { move: m, label: 'bottom' }));
    // hold servo inside
    this.partsMatrix(2, 1, 'right', (m) =>
      this.rectangularWall(lx, ly - 7.0 - 3.0, 'efef', { move: m, label: 'holder' }),
    );

    this.ctx.restore();
    this.rectangularWall(lx, lh, 'ffff', { move: 'up only' });

    // feet
    this.foot(60, 40, ly, 30, 5, 'right');
    this.foot(60, 40, ly, 30, 5, 'right');
    this.ankles(30, 25, [null, () => this.ankle1()], 'right');
    this.ankles(30, 25, [null, () => this.ankle2()], 'right');
    this.partsMatrix(2, 2, 'right', (m) => this.servoring(m));
  }
}

export const ottoLegs: GeneratorDef = {
  meta: {
    id: 'ottolegs',
    name: 'Otto Legs',
    group: 'Misc',
    summary: 'Legs and feet for Otto LC, a laser-cut Otto DIY robot',
    description:
      'The legs, feet and ankles of Otto LC. The parts are sized for the ' +
      'standard Otto servos, so only the leg length and the ankle bolt holes ' +
      'can change.',
  },
  // boxes.py's own default: the leg walls are only 12 mm wide.
  paramDefaults: { fj_finger: 1, fj_space: 1, fj_surroundingspaces: 1 },
  params: [
    { key: 'length', kind: 'length', label: 'Leg length', unit: 'mm', default: 34, min: 34, max: 100, step: 0.5, group: 'dimensions', help: 'At least 34 mm, and at least 31 mm plus the thickness, to fit the servo.' },
    { key: 'anklebolt1', kind: 'length', label: 'Foot ankle bolt', unit: 'mm', default: 3, min: 1, max: 6, step: 0.1, group: 'dimensions', help: 'Hole diameter for the ankle bolt, on the foot side.' },
    { key: 'anklebolt2', kind: 'length', label: 'Leg ankle bolt', unit: 'mm', default: 2.6, min: 1, max: 6, step: 0.1, group: 'dimensions', help: 'Hole diameter for the ankle bolt, on the leg side.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new OttoLegs(
      { anklebolt1: n(v, 'anklebolt1', 3), anklebolt2: n(v, 'anklebolt2', 2.6), length: n(v, 'length', 34) },
      config,
    ),
};
