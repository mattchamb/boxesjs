/**
 * NEMA mount — ported from boxes.py `boxes/generators/nemamount.py`
 * (class `NemaMount`).
 *
 * An L-shaped bracket for a NEMA stepper: the motor plate, two triangular
 * braces and a base with slots for the mounting screws.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamValues } from '../params/schema';
import { NEMA_SIZE_PARAM } from './nemapattern';
import { s, type GeneratorDef } from './types';

class NemaMount extends Boxes {
  constructor(
    private size: number,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const [motor, , holes, screws] = Boxes.nemaSizes[this.size] ?? Boxes.nemaSizes[8]!;
    const t = this.thickness;

    const x = motor + 2 * t;
    const y = x;
    const h = x;

    this.rectangularWall(x, y, 'ffef', {
      callback: [() => this.NEMA(this.size, x / 2, y / 2)],
      move: 'right',
      label: 'motor plate',
    });
    this.rectangularTriangle(x, h, 'fFe', { num: 2, move: 'right', label: 'brace' });
    const slot = () => this.rectangularHole((x - holes) / 2, y / 2, screws, holes, screws / 2);
    this.rectangularWall(x, h, 'FFeF', { callback: [slot, null, slot], move: 'right', label: 'base' });
    // boxes.py ends with three rows of finger slots past the base, outside any
    // part of its own: where the bracket's walls would meet a panel it stands on.
    this.moveTo(t, 0);
    this.fingerHolesAt(0.5 * t, t, x, 90);
    this.fingerHolesAt(1.5 * t + x, t, x, 90);
    this.fingerHolesAt(t, 0.5 * t, x, 0);
    this.ctx.nameCurrentPart('mating slots');
  }
}

export const nemaMount: GeneratorDef = {
  meta: {
    id: 'nemamount',
    name: 'NEMA Mount',
    group: 'Misc',
    summary: 'Mounting bracket for a NEMA stepper motor',
    description:
      'A finger-jointed L bracket: the motor bolts to the upright plate, two braces hold it square, and the base has slots for its screws.',
  },
  params: [NEMA_SIZE_PARAM],
  create: (v: ParamValues, config: BoxesConfig) => new NemaMount(Number(s(v, 'size', '8')), config),
};
