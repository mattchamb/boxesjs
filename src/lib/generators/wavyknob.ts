/**
 * Wavy knob — ported from boxes.py `boxes/generators/wavyknob.py`
 * (class `WavyKnob`).
 *
 * Three discs with a serrated rim, stacked and glued: one with a D-shaped
 * hole for the shaft, one with a hexagonal pocket for a bolt head, and a plain
 * cap over it.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

interface WavyKnobOptions {
  diameter: number;
  serrations: number;
  serrationangle: number;
  bolthole: number;
  dhole: number;
  hexhead: number;
}

class WavyKnob extends Boxes {
  constructor(
    private o: WavyKnobOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const { diameter, serrations, serrationangle: angle, bolthole, dhole, hexhead } = this.o;
    // boxes.py's parts take no label; naming from the callback keeps the
    // labelled sheet the size boxes.py makes it.
    const name = (label: string) => this.ctx.nameCurrentPart(label);

    this.parts.wavyKnob(diameter, {
      n: serrations,
      angle,
      callback: () => {
        name('shaft layer');
        this.dHole(0, 0, { d: bolthole, relW: dhole });
      },
      move: 'right',
    });
    this.parts.wavyKnob(diameter, {
      n: serrations,
      angle,
      callback: () => {
        name('bolt head layer');
        this.nutHole(hexhead);
      },
      move: 'right',
    });
    this.parts.wavyKnob(diameter, { n: serrations, angle, callback: () => name('cap') });
  }
}

export const wavyKnob: GeneratorDef = {
  meta: {
    id: 'wavyknob',
    name: 'Wavy Knob',
    group: 'Misc',
    summary: 'Round knob with a serrated rim, for a bolt or a D-shaft',
    description:
      'Three discs to stack and glue: one with a D-shaped hole for the shaft, one with a hexagonal pocket for a bolt head, and a plain cap. The rim is serrated so it is easy to grip.',
  },
  params: [
    { key: 'diameter', kind: 'length', label: 'Diameter', unit: 'mm', default: 50, min: 5, max: 300, step: 1, group: 'dimensions' },
    { key: 'serrations', kind: 'number', label: 'Serrations', default: 20, min: 2, max: 100, step: 1, integer: true, group: 'dimensions' },
    {
      key: 'serrationangle',
      kind: 'number',
      label: 'Serration angle',
      unit: '°',
      default: 45,
      min: 0,
      max: 85,
      step: 1,
      group: 'dimensions',
      help: 'Higher for deeper serrations.',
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
    new WavyKnob(
      {
        diameter: n(v, 'diameter', 50),
        serrations: n(v, 'serrations', 20),
        serrationangle: n(v, 'serrationangle', 45),
        bolthole: n(v, 'bolthole', 6),
        dhole: n(v, 'dhole', 1),
        hexhead: n(v, 'hexhead', 10),
      },
      config,
    ),
};
