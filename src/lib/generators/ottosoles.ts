/**
 * Otto soles — ported from boxes.py `boxes/generators/ottosoles.py`
 * (class `OttoSoles`).
 *
 * Foam soles for the Otto DIY robot's feet: each sole is a chamfered
 * rectangular ring cut as one strip, its ends joined by a small dovetail.
 * The strips nest inside each other on the sheet.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

interface OttoSolesOptions {
  x: number;
  y: number;
  width: number;
  chamfer: number;
  num: number;
}

class OttoSoles extends Boxes {
  constructor(
    private o: OttoSolesOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const { x, y } = this.o;
    const c = this.o.chamfer;
    const c2 = c * 2 ** 0.5;
    // boxes.py first clamps the stripe to the chamfer, then overwrites that
    // with the unclamped width on the next line; the clamp never applies.
    const w = this.o.width;
    const w2 = w * 2 ** 0.5 - c2 / 2;
    const d = w * Math.tan(22.5 * DEG);

    // The dovetail is scaled to the stripe width, not the material.
    this.getEdge('d').settings!.setValues(w, true, { size: 0.4, depth: 0.3, radius: 0.05 });

    // boxes.py draws every sole into the one default part, with no move.
    this.ctx.nameCurrentPart('soles');
    this.moveTo(0, y, -90);

    for (let i = 0; i < this.o.num * 2; i++) {
      if (c2 >= 2 * d) {
        this.polyline([c2, 1], 45, [y - 2 * c, 1], 45, c2 / 2, 90);
        this.getEdge('d').call(w);
        this.polyline(
          0, 90, c2 / 2 - d, -45, [y - 2 * c - 2 * d, 1], -45,
          [c2 - 2 * d, 1], -45,
          [x - 2 * c - 2 * d, 1], -45, c2 / 2 - d, 90,
        );
        this.getEdge('D').call(w);
        this.polyline(0, 90, c2 / 2, 45, [x - 2 * c, 1], 45);
        this.moveTo(0, w + c2 / 2 + 2 * 2 ** 0.5 * this.burn);
      } else {
        this.polyline([c2, 1], 45, [y - 2 * c, 1], 45, c2 / 2, 90);
        this.getEdge('d').call(w2);
        this.polyline(0, 45, [y - 2 * w, 1], -90, [x - 2 * w, 1], 45);
        this.getEdge('D').call(w2);
        this.polyline(0, 90, c2 / 2, 45, [x - 2 * c, 3], 45);
        this.moveTo(0, w * 2 ** 0.5 + 2 * 2 ** 0.5 * this.burn);
      }
    }
  }
}

export const ottoSoles: GeneratorDef = {
  meta: {
    id: 'ottosoles',
    name: 'Otto Soles',
    group: 'Misc',
    summary: 'Foam soles for the Otto DIY robot',
    description:
      'Cut from foam sheet. Each ring is a chamfered strip closed with a ' +
      'small dovetail; the rings nest inside each other on the sheet.',
  },
  params: [
    { key: 'x', kind: 'length', label: 'Length', unit: 'mm', default: 58, min: 20, max: 200, step: 0.5, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Width', unit: 'mm', default: 38, min: 20, max: 200, step: 0.5, group: 'dimensions' },
    { key: 'width', kind: 'length', label: 'Stripe width', unit: 'mm', default: 4, min: 1, max: 10, step: 0.5, group: 'dimensions' },
    { key: 'chamfer', kind: 'length', label: 'Corner chamfer', unit: 'mm', default: 5, min: 1, max: 20, step: 0.5, group: 'dimensions' },
    { key: 'num', kind: 'number', label: 'Soles', default: 2, min: 1, max: 10, step: 1, integer: true, group: 'dimensions', help: 'Two rings are cut for each.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new OttoSoles(
      {
        x: n(v, 'x', 58),
        y: n(v, 'y', 38),
        width: n(v, 'width', 4),
        chamfer: n(v, 'chamfer', 5),
        num: n(v, 'num', 2),
      },
      config,
    ),
};
