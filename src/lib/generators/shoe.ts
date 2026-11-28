/**
 * Shoe — ported from boxes.py `boxes/generators/shoe.py` (class `Shoe`).
 *
 * A shoe-shaped box: two flat sides, a bottom, back and front, and one long
 * top piece that runs over the toe, bends round the instep on a living hinge
 * and climbs to the opening.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { FlexEdge, FlexSettings } from '../edges/flex';
import { FLEX_PARAMS } from '../params/common';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

interface Options {
  width: number;
  length: number;
  height: number;
  frontheight: number;
  fronttop: number;
  tophole: number;
  radius: number;
}

class Shoe extends Boxes {
  constructor(
    private o: Options,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const { width: x, length: y, height: h, frontheight: hf, tophole: yg, fronttop: tf, radius: r } = this.o;
    const t = this.thickness;

    // boxes.py raises ValueError here, and the side outline would not close.
    if (hf > h) {
      this.warn('The front must be no taller than the back.', 'frontheight');
      return;
    }
    // Both raise upstream: a slope over no length divides by zero, and a bend
    // larger than the slope leaves no straight run (math domain error).
    const run = y - yg - tf;
    if (run === 0 || (h - hf - r) ** 2 + run ** 2 <= r ** 2) {
      this.warn('The length must exceed the opening, the bend radius and the flat front together.', 'length');
      return;
    }

    const stretch = (this.getEdge('X').settings as FlexSettings).stretch;

    this.ctx.save();
    this.rectangularWall(y, x, 'FFFF', { move: 'up', label: 'Bottom' });
    const [lf, a] = this.shoeside(y, h, hf, yg, tf, r, 'up', 'Side');
    this.shoeside(y, h, hf, yg, tf, r, 'mirror up', 'Side');
    this.ctx.restore();
    this.rectangularWall(y, x, 'FFFF', { move: 'right only' });
    this.rectangularWall(x, h, 'ffef', { move: 'up', label: 'Back' });
    this.rectangularWall(x, hf, 'ffff', { move: 'up', label: 'front' });
    const dr = (a * (r - t)) / stretch;
    this.shoelip(x, tf, dr, lf, null, 'top');
  }

  private shoelip(x: number, tf: number, dr: number, lf: number, move: string | null, label: string): void {
    const F = this.getEdge('F');
    const e = this.getEdge('e');
    const w = F.spacing();

    const th = tf + dr + lf + F.spacing() + e.spacing();
    const tw = x + 2 * w;
    if (this.move(tw, th, move, true, label)) return;

    this.moveTo(F.spacing(), e.spacing());

    F.call(x);
    this.edgeCorner('F', 'F');
    F.call(tf);
    (this.getEdge('X') as FlexEdge).call(dr, { h: x + 2 * w });
    F.call(lf);
    this.edgeCorner('F', 'e');
    e.call(x);
    this.edgeCorner('e', 'F');
    F.call(lf);
    this.getEdge('E').call(dr);
    F.call(tf);
    this.edgeCorner('F', 'F');

    this.move(tw, th, move, false, label);
  }

  /** Returns the straight run of the slope, and the bend's angle in radians. */
  private shoeside(
    y: number,
    h: number,
    hf: number,
    yg: number,
    tf: number,
    r: number,
    move: string,
    label: string,
  ): [number, number] {
    const f = this.getEdge('f');
    const F = this.getEdge('F');
    const e = this.getEdge('e');

    const tx = y + 2 * F.spacing();
    const ty = h + f.spacing() + e.spacing();

    // boxes.py works out the slope without the bend first and then
    // overwrites both values; only the second pair is used.
    const atemp = Math.atan((h - hf - r) / (y - yg - tf)) / DEG;
    const dtemp = Math.sqrt((h - hf - r) ** 2 + (y - yg - tf) ** 2);
    const lf = Math.sqrt(dtemp ** 2 - r ** 2);
    const af = 90 - atemp - Math.atan(r / lf) / DEG;

    // boxes.py returns before computing these for a "… only" move; nothing here passes one.
    if (this.move(tx, ty, move, true)) return [lf, (90 - af) * DEG];

    this.moveTo(f.margin(), f.margin());

    f.call(y);
    this.edgeCorner('f', 'F', 90);
    F.call(hf);
    this.edgeCorner('F', 'f', 90);
    f.call(tf);
    this.corner(af - 90, r);
    f.call(lf);
    this.edgeCorner('f', 'e', 90 - af);
    e.call(yg);
    this.edgeCorner('e', 'F', 90);
    F.call(h);
    this.edgeCorner('F', 'f', 90);

    this.move(tx, ty, move, false, label);

    return [lf, (90 - af) * DEG];
  }
}

export const shoe: GeneratorDef = {
  meta: {
    id: 'shoe',
    name: 'Shoe',
    group: 'Misc',
    summary: 'Shoe-shaped box with flat sides and a bent top',
    description:
      'Works best with the living hinge under slight compression. The length must exceed the opening, ' +
      'the bend radius and the flat front together, and the back must be taller than the front.',
  },
  params: [
    { key: 'width', kind: 'length', label: 'Width', unit: 'mm', default: 65, min: 20, max: 300, step: 1, group: 'dimensions' },
    { key: 'length', kind: 'length', label: 'Length', unit: 'mm', default: 175, min: 50, max: 500, step: 1, group: 'dimensions', help: 'Front to back.' },
    { key: 'height', kind: 'length', label: 'Height at the back', unit: 'mm', default: 100, min: 20, max: 300, step: 1, group: 'dimensions' },
    { key: 'frontheight', kind: 'length', label: 'Height at the front', unit: 'mm', default: 35, min: 5, max: 300, step: 1, group: 'dimensions' },
    { key: 'fronttop', kind: 'length', label: 'Flat front', unit: 'mm', default: 20, min: 0, max: 200, step: 1, group: 'dimensions', help: 'Length of the flat part over the toe.' },
    { key: 'tophole', kind: 'length', label: 'Opening', unit: 'mm', default: 75, min: 10, max: 400, step: 1, group: 'dimensions', help: 'Length of the opening at the top.' },
    { key: 'radius', kind: 'length', label: 'Bend radius', unit: 'mm', default: 30, min: 5, max: 150, step: 1, group: 'dimensions' },
    ...FLEX_PARAMS,
    {
      key: 'flex_stretch',
      kind: 'number',
      label: 'Hinge stretch',
      unit: '×',
      default: 1.05,
      min: 1,
      max: 1.2,
      step: 0.01,
      group: 'joints',
      section: 'Living hinge',
      help: 'How much longer the hinge gets when bent. The bent run is cut that much shorter.',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new Shoe(
      {
        width: n(v, 'width', 65),
        length: n(v, 'length', 175),
        height: n(v, 'height', 100),
        frontheight: n(v, 'frontheight', 35),
        fronttop: n(v, 'fronttop', 20),
        tophole: n(v, 'tophole', 75),
        radius: n(v, 'radius', 30),
      },
      config,
    ),
};
