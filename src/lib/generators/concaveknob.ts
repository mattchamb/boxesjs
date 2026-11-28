/**
 * Concave knob — ported from boxes.py `boxes/generators/concaveknob.py`
 * (class `ConcaveKnob`).
 *
 * Three discs with scooped flutes round the rim, stacked and glued: one with
 * a D-shaped hole for the shaft, one with a hexagonal pocket for a bolt head,
 * and a plain cap over it.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

interface ConcaveKnobOptions {
  diameter: number;
  serrations: number;
  rounded: number;
  angle: number;
  bolthole: number;
  dhole: number;
  hexhead: number;
}

class ConcaveKnob extends Boxes {
  constructor(
    private o: ConcaveKnobOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const { diameter, serrations, rounded, angle, bolthole, dhole, hexhead } = this.o;
    // boxes.py's parts take no label; naming from the callback keeps the
    // labelled sheet the size boxes.py makes it.
    const name = (label: string) => this.ctx.nameCurrentPart(label);

    this.parts.concaveKnob(diameter, {
      n: serrations,
      rounded,
      angle,
      callback: () => {
        name('shaft layer');
        this.dHole(0, 0, { d: bolthole, relW: dhole });
      },
      move: 'right',
    });
    this.parts.concaveKnob(diameter, {
      n: serrations,
      rounded,
      angle,
      callback: () => {
        name('bolt head layer');
        this.nutHole(hexhead);
      },
      move: 'right',
    });
    this.parts.concaveKnob(diameter, { n: serrations, rounded, angle, callback: () => name('cap') });
  }
}

export const concaveKnob: GeneratorDef = {
  meta: {
    id: 'concaveknob',
    name: 'Concave Knob',
    group: 'Misc',
    summary: 'Fluted knob with concave dents, for a bolt or a D-shaft',
    description:
      'Three discs to stack and glue: one with a D-shaped hole for the shaft, one with a hexagonal pocket for a bolt head, and a plain cap. Concave flutes round the rim give the fingers something to push against.',
  },
  params: [
    { key: 'diameter', kind: 'length', label: 'Diameter', unit: 'mm', default: 50, min: 5, max: 300, step: 1, group: 'dimensions' },
    { key: 'serrations', kind: 'number', label: 'Flutes', default: 3, min: 2, max: 30, step: 1, integer: true, group: 'dimensions' },
    {
      key: 'rounded',
      kind: 'number',
      label: 'Rounded share',
      default: 0.2,
      min: 0.05,
      max: 0.9,
      step: 0.05,
      group: 'dimensions',
      help: 'Of the circumference, left convex between the flutes.',
    },
    {
      key: 'angle',
      kind: 'number',
      label: 'Flute angle',
      unit: '°',
      default: 70,
      min: 10,
      max: 90,
      step: 1,
      group: 'dimensions',
      help: 'Between the rim and each flute. Higher for deeper flutes.',
    },
    { key: 'bolthole', kind: 'length', label: 'Bolt hole', unit: 'mm', default: 6, min: 0, max: 100, step: 0.1, group: 'dimensions', help: 'Diameter.' },
    {
      key: 'dhole',
      kind: 'number',
      label: 'D-flat',
      unit: '× diameter',
      default: 1,
      min: 0.5,
      max: 1,
      step: 0.01,
      group: 'dimensions',
      help: 'Width across the flat, as a fraction of the bolt hole. 1 for a round hole.',
    },
    { key: 'hexhead', kind: 'length', label: 'Hex head', unit: 'mm', default: 10, min: 0, max: 100, step: 0.1, group: 'dimensions', help: 'Width across the flats of the bolt head.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new ConcaveKnob(
      {
        diameter: n(v, 'diameter', 50),
        serrations: n(v, 'serrations', 3),
        rounded: n(v, 'rounded', 0.2),
        angle: n(v, 'angle', 70),
        bolthole: n(v, 'bolthole', 6),
        dhole: n(v, 'dhole', 1),
        hexhead: n(v, 'hexhead', 10),
      },
      config,
    ),
};
