/**
 * NEMA pattern — ported from boxes.py `boxes/generators/nemapattern.py`
 * (class `NemaPattern`).
 *
 * The mounting holes for a NEMA stepper motor, to copy into another design.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamSpec, ParamValues } from '../params/schema';
import { n, s, type GeneratorDef } from './types';

/** The frame sizes boxes.py offers, as menu choices; shared with NemaMount. */
export const NEMA_SIZE_PARAM: ParamSpec = {
  key: 'size',
  kind: 'enum',
  label: 'NEMA size',
  default: '8',
  choices: Object.keys(Boxes.nemaSizes)
    .map(Number)
    .sort((a, b) => a - b)
    .map((k) => ({ value: String(k), label: `NEMA ${k}`, help: `${Boxes.nemaSizes[k]![0]} mm frame` })),
  group: 'dimensions',
  help: 'Frame size of the motor, in tenths of an inch.',
};

class NemaPattern extends Boxes {
  constructor(
    private size: number,
    private screwholes: number,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const [motor] = Boxes.nemaSizes[this.size] ?? Boxes.nemaSizes[8]!;
    this.NEMA(this.size, motor / 2, motor / 2, 0, this.screwholes);
    // boxes.py draws the pattern without a move, so it has no name of its own.
    this.ctx.nameCurrentPart('nema pattern');
  }
}

export const nemaPattern: GeneratorDef = {
  meta: {
    id: 'nemapattern',
    name: 'NEMA Pattern',
    group: 'Misc',
    summary: 'Mounting holes for a NEMA stepper motor',
    description: 'The flange hole and four screw holes of a NEMA stepper motor, to cut into a panel of your own.',
  },
  params: [
    NEMA_SIZE_PARAM,
    {
      key: 'screwholes',
      kind: 'length',
      label: 'Screw hole diameter',
      unit: 'mm',
      default: 0,
      min: 0,
      max: 12,
      step: 0.1,
      group: 'dimensions',
      help: '0 uses the standard size for the motor.',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new NemaPattern(Number(s(v, 'size', '8')), n(v, 'screwholes', 0), config),
};
