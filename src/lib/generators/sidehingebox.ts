/**
 * Side hinge box — ported from boxes.py `boxes/generators/sidehingebox.py`
 * (class `SideHingeBox`).
 *
 * A box whose lid is an outer shell over an inner box, pivoting on pins
 * through the double walls of two sides, so the hinge does not stick out of
 * the back. Opened, it lifts two sides with the lid. An optional latch holds
 * it shut: a Cherry MX compatible key switch under a 3D printed button,
 * whose OpenSCAD source is printed on the sheet.
 */
import { Boxes, type BoxesConfig, type EdgeSpec } from '../boxes';
import { BaseEdge } from '../edges/base';
import { ANNOTATIONS, INNER_CUT } from '../geom/colors';
import type { ParamValues } from '../params/schema';
import { b, n, s, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

/** Python's `str()` of a float: `3.0`, not `3`. */
const pyFloat = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(v));

/**
 * The inner wall's two hinge-side edges as one: fingers up to the pivot, a
 * slot for the hinge pin, and the corner rounded so the lid swings clear.
 * The edge after it must be a `NoopEdge`, since this one turns the corner.
 */
class Inner2SidesEdge extends BaseEdge {
  constructor(
    boxes: Boxes,
    private length: number,
    private height: number,
    private hingeCenter: number,
    private hingeRadius: number,
    private fingeredH: number,
    private reverse: boolean,
  ) {
    super(boxes, null);
  }

  call(): void {
    const actions = [() => this.hingeHole(), () => this.fingers(), () => this.smoothCorner()];
    for (const action of this.reverse ? actions.reverse() : actions) action();
  }

  private fingers(): void {
    this.boxes.getEdge('f').call(this.fingeredH);
  }

  private smoothCorner(): void {
    // the corner has to be rounded to rotate freely
    const t = this.boxes.thickness;
    const hingeToLid = this.height + t - this.hingeCenter;
    const hingeToSide = this.hingeCenter - t;
    const cornerHeight = hingeToLid - Math.sqrt(hingeToLid ** 2 - hingeToSide ** 2);
    const angle = Math.asin(hingeToSide / hingeToLid) / DEG;
    const path: Array<number | [number, number]> = [
      this.height - this.fingeredH - cornerHeight,
      [90 - angle, 0],
      0,
      [angle, hingeToLid],
      t + this.length - this.hingeCenter,
    ];
    this.polyline(...(this.reverse ? path.reverse() : path));
  }

  private hingeHole(): void {
    const direction = this.reverse ? -1 : 1;
    const t = this.boxes.thickness;
    const x = direction * (this.hingeCenter - t - this.boxes.burn);
    const y = this.hingeCenter - t;
    this.boxes.rectangularHole(x, y, 1.5 * t, t);
  }

  override margin(): number {
    return this.reverse ? 0 : this.boxes.getEdge('f').margin();
  }
}

/** The outer wall's counterpart: fingers, a rounded corner, and the pivot. */
class Outer2SidesEdge extends BaseEdge {
  constructor(
    boxes: Boxes,
    private length: number,
    private height: number,
    private hingeCenter: number,
    private hingeRadius: number,
    private fingeredH: number,
    private reverse: boolean,
  ) {
    super(boxes, null);
  }

  call(): void {
    const actions = [() => this.fingers(), () => this.smoothCorner(), () => this.hingeHole()];
    for (const action of this.reverse ? actions.reverse() : actions) action();
  }

  private fingers(): void {
    this.boxes.getEdge('f').call(this.fingeredH);
  }

  private smoothCorner(): void {
    // the corner has to be rounded to rotate freely
    const t = this.boxes.thickness;
    const path: Array<number | [number, number]> = [
      0,
      [-90, 0],
      t,
      [90, 0],
      this.height - this.fingeredH - this.hingeCenter,
      [90, this.hingeCenter],
      t + this.length - this.hingeCenter,
    ];
    this.polyline(...(this.reverse ? path.reverse() : path));
  }

  /**
   * boxes.py decorates this with `@restore` and `@holeCol`, which are the
   * box's protected helpers here, so both are spelled out. `@holeCol` is what
   * puts the circle, which draws in the current colour, on the inner cuts.
   */
  private hingeHole(): void {
    const bx = this.boxes;
    bx.savedContext(() => {
      bx.ctx.stroke();
      bx.savedContext(() => {
        bx.setSourceColor(INNER_CUT);
        const direction = this.reverse ? -1 : 1;
        const t = bx.thickness;
        const x = direction * (this.hingeCenter - this.length - t - bx.burn);
        const y = this.hingeCenter;
        bx.circle(x, y, this.hingeRadius);
        bx.rectangularHole(x, y, t, 1.5 * t);
        bx.ctx.stroke();
      });
    });
    bx.ctx.moveTo(0, 0);
  }

  override margin(): number {
    return this.reverse ? 0 : this.boxes.getEdge('f').margin();
  }
}

interface SideHingeBoxOptions {
  x: number;
  y: number;
  h: number;
  outside: boolean;
  play: number;
  hingeCenter: number;
  hingeRadius: number;
  latches: number;
}

class SideHingeBox extends Boxes {
  private mxWidth = 15.4;
  private mxLength = 0;

  constructor(
    private o: SideHingeBoxOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    let { x, y: yi, h: hi } = this.o;
    const t = this.thickness;
    const p = this.o.play * t;
    const hingeRadius = this.o.hingeRadius;
    const hingeCenter = this.o.hingeCenter || 2 * t + hingeRadius;
    const latches = this.o.latches;
    this.mxWidth = 15.4;
    this.mxLength = t + 16.4 + 2.8; // 2.8 can be removed if the switch is trimmed flush

    if (this.o.outside) {
      x -= 2 * t;
      yi -= 4 * t + 2 * p;
      hi -= 2 * t;
    }

    const yo = yi + 2 * (t + p);
    const ho = hi + t;

    // one side is shared between inside and outside part,
    // so that the lid can rotate and lay flat, without touching the inner bottom
    const fingeredHi = 2 * hingeCenter - t;
    // a small gap is also needed for both part to rotate freely
    // (for a rounded angled finish, a gapless version could be added, with manual sanding or mechanical round milling)
    const gap = Math.sqrt(Math.abs((hingeCenter * Math.sqrt(2)) ** 2 - (hingeCenter - t) ** 2)) - hingeCenter;
    const fingeredHo = ho - gap - 2 * hingeCenter;

    this.savedContext(() => {
      this.innerSide(x, hi, hingeCenter, hingeRadius, fingeredHi, latches, true);
      this.rectangularWall(yi, hi, 'fFeF', {
        callback: [() => this.backCb(yi, latches)],
        move: 'right',
        label: 'inner - full side D',
      });
      this.innerSide(x, hi, hingeCenter, hingeRadius, fingeredHi, latches);
    });
    this.rectangularWall(0, hi, 'ffef', { move: 'up only' });

    this.savedContext(() => {
      this.outerSide(x, ho, hingeCenter, hingeRadius, fingeredHo, latches);
      this.savedContext(() => {
        this.rectangularWall(yo, fingeredHo, 'fFeF', { move: 'up', label: 'outer - small side B' });
        this.moveTo(t + p, 0);
        this.rectangularWall(yi, fingeredHi, 'eFfF', { move: 'right', label: 'inner - small side B' });
      });
      this.rectangularWall(yo, 0, 'fFeF', { move: 'right only' });
      this.outerSide(x, ho, hingeCenter, hingeRadius, fingeredHo, latches, true);
    });
    this.rectangularWall(0, ho, 'ffef', { move: 'up only' });

    const bottomCallback = latches
      ? [
          () => this.fingerHolesAt(x - this.mxWidth - t / 2, 0, this.mxLength),
          () => this.backCb(yi, latches),
          () => {
            if (latches > 1) this.fingerHolesAt(this.mxWidth + t / 2, 0, this.mxLength);
          },
        ]
      : null;
    this.rectangularWall(x, yi, 'FFFF', { callback: bottomCallback, move: 'right', label: 'inner - bottom' });
    this.rectangularWall(x, yo, 'FEFF', { move: 'right', label: 'outer - upper lid' });
    // The small parts boxes.py leaves unlabelled are named without a drawn
    // label: the text is wider than they are, and would change the sheet size.
    const named = (name: string) => [() => this.ctx.nameCurrentPart(name)];
    for (let i = 0; i < 2; i++) {
      this.rectangularWall(2 * t, 1.5 * t, 'eeee', { callback: named('hinge pin'), move: 'right' });
    }

    if (latches) {
      for (let i = 0; i < latches; i++) {
        this.savedContext(() => {
          this.rectangularWall(this.mxWidth, this.mxWidth, 'eeee', { callback: named('latch cover'), move: 'right' });
          this.rectangularWall(this.mxWidth, this.mxWidth, 'ffef', { callback: named('latch side'), move: 'right' });
          this.rectangularWall(this.mxLength, this.mxWidth, 'ffeF', { callback: named('latch mount'), move: 'right' });
        });
        this.rectangularWall(this.mxLength, this.mxWidth, 'ffeF', { move: 'up only' });
      }
      // boxes.py prints this in black, the outer cut colour; here it goes on
      // the annotation layer, so it is never cut. Its size and place are
      // boxes.py's, and so is the sheet it takes up.
      this.ctx.nameCurrentPart('latch button code');
      this.text(latchButtonScad(t), 0, 0, 0, '', 10, ANNOTATIONS);
    }
  }

  private backCb(y: number, latches: number): void {
    if (latches > 0) this.fingerHolesAt(this.mxLength + this.thickness / 2, 0, this.mxWidth);
    if (latches > 1) this.fingerHolesAt(y - this.mxLength - this.thickness / 2, 0, this.mxWidth);
  }

  private innerSideCb(x: number, reverse: boolean): void {
    if (reverse) {
      this.fingerHolesAt(x - this.mxWidth - this.thickness / 2, 0, this.mxWidth);
      this.circle(x - this.mxWidth / 2, this.mxWidth / 2, 5.7 + this.burn);
    } else {
      this.fingerHolesAt(this.mxWidth + this.thickness / 2, 0, this.mxWidth);
      this.circle(this.mxWidth / 2, this.mxWidth / 2, 5.7 + this.burn);
    }
  }

  private innerSide(
    x: number,
    h: number,
    hingeCenter: number,
    hingeRadius: number,
    fingeredH: number,
    latches: number,
    reverse = false,
  ): void {
    const sides = new Inner2SidesEdge(this, x, h, hingeCenter, hingeRadius, fingeredH, reverse);
    const noopEdge = this.makeNoopEdge(reverse ? this.thickness : 0);
    const edges: EdgeSpec[] = reverse ? ['f', 'f', sides, noopEdge] : ['f', sides, noopEdge, 'f'];

    this.rectangularWall(x, h, edges, {
      move: 'right',
      label: 'inner - hinge side ' + (reverse ? 'A' : 'C'),
      callback: (latches && reverse) || latches > 1 ? [() => this.innerSideCb(x, reverse)] : null,
    });
  }

  private outerSide(
    x: number,
    h: number,
    hingeCenter: number,
    hingeRadius: number,
    fingeredH: number,
    latches: number,
    reverse = false,
  ): void {
    const t = this.thickness;
    const sides = new Outer2SidesEdge(this, x, h, hingeCenter, hingeRadius, fingeredH, reverse);
    const noopEdge = this.makeNoopEdge(reverse ? t : 0);

    let [latchX, latchY] = [t + this.mxWidth / 2, this.mxWidth / 2];
    if (reverse) [latchX, latchY] = [latchY, latchX];
    const edges: EdgeSpec[] = reverse ? ['f', 'E', sides, noopEdge] : ['f', sides, noopEdge, 'E'];

    this.rectangularWall(x, h, edges, {
      move: 'right',
      label: 'outer - hinge side ' + (reverse ? 'C' : 'A'),
      callback:
        (latches && !reverse) || latches > 1
          ? [null, null, () => this.circle(latchX, latchY, 5.7 + this.burn)]
          : null,
    });
  }
}

/** The OpenSCAD source boxes.py prints for the latch button, verbatim. */
function latchButtonScad(t: number): string {
  return `
OpenSCAD code for 3D printing the cherry MX latch button:
#############################################
play = 0.1;
plywood_t = ${pyFloat(t)};
ear_t = 0.4;
ear_d = 15;
btn_d = 11.4;
btn_ext_h = min(plywood_t, 3.7);
btn_h = ear_t + plywood_t + btn_ext_h;
module mx_outer() {
  translate([0,0,btn_h+4])
    mirror([0,0,1])
    linear_extrude(height = 4.2) {
      offset(r=1, $fn=32){
        square([4.5, 2.8], center=true);
      }
    };
}
module mx_inner() {
  translate([0,0,btn_h+4.01])
  mirror([0,0,1])
  for (rect = [ [4.05, 1.32], [1.22, 5] ]) {
    linear_extrude(height = 4)
      square(rect, center=true);
    hull() {
      linear_extrude(height = 0.01)
        offset(delta = 0.4)
        square(rect, center=true);
      translate([0, 0, 0.5])
        linear_extrude(height = 0.01)
        square(rect, center=true);
    };
  }
}
angle = atan2(btn_ext_h+0.2, btn_d/2);
rotate([0, angle, 0]) difference(){
  union(){
    cylinder(d=btn_d-2*play, h=btn_h, $fn=512);
    translate([0, 0, btn_h-ear_t/2])
      cube([btn_d/2, ear_d, ear_t], center=true);
    mx_outer();
  }
  rotate([0, 90-angle, 0])
    translate([0, -btn_d/2, 0])
    cube(btn_d);
  mx_inner();
}`;
}

export const sideHingeBox: GeneratorDef = {
  meta: {
    id: 'sidehingebox',
    name: 'Side Hinge Box',
    group: 'Box',
    summary: 'Box whose hinge sits inside double side walls, with an optional latch',
    description:
      'The hinge does not stick out of the back: the lid pivots on pins ' +
      'through double side walls, and lifts two sides with it, which opens ' +
      'the box up for access. The optional latch is one-way: a Cherry MX ' +
      'compatible key switch under a 3D printed button, angled on one side, ' +
      'lets the box close freely but not open by accident. The OpenSCAD code ' +
      'for the button is printed on the sheet.',
  },
  // boxes.py's own default.
  paramDefaults: { fj_finger: 2, fj_space: 2 },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 100, min: 40, max: 1000, step: 1, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Depth', unit: 'mm', default: 100, min: 40, max: 1000, step: 1, group: 'dimensions' },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 100, min: 40, max: 1000, step: 1, group: 'dimensions' },
    {
      key: 'outside',
      kind: 'bool',
      label: 'Outside measurements',
      default: true,
      group: 'dimensions',
      help: 'When on, the sizes above are the finished exterior. When off, they are the usable interior.',
    },
    {
      key: 'cherrymx_latches',
      kind: 'enum',
      label: 'Latches',
      default: '0',
      choices: [
        { value: '0', label: 'None' },
        { value: '1', label: 'One' },
        { value: '2', label: 'Two' },
      ],
      group: 'top',
      help: 'Each needs a Cherry MX compatible key switch and a 3D printed button.',
    },
    { key: 'play', kind: 'number', label: 'Play', default: 0.15, min: 0, max: 1, step: 0.01, group: 'joints', help: 'Between the inner and outer walls, in multiples of the thickness.' },
    { key: 'hinge_center', kind: 'length', label: 'Hinge centre', unit: 'mm', default: 0, min: 0, max: 50, step: 0.5, group: 'joints', help: 'From the hinge centre to the adjacent sides; 0 for twice the thickness plus the hinge radius.' },
    { key: 'hinge_radius', kind: 'length', label: 'Hinge radius', unit: 'mm', default: 5.5, min: 1, max: 20, step: 0.1, group: 'joints', help: 'Of the circle the hinge turns in.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new SideHingeBox(
      {
        x: n(v, 'x', 100),
        y: n(v, 'y', 100),
        h: n(v, 'h', 100),
        outside: b(v, 'outside', true),
        play: n(v, 'play', 0.15),
        hingeCenter: n(v, 'hinge_center', 0),
        hingeRadius: n(v, 'hinge_radius', 5.5),
        latches: Number(s(v, 'cherrymx_latches', '0')),
      },
      config,
    ),
};
