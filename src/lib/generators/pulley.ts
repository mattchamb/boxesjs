/**
 * Pulley — ported from boxes.py `boxes/generators/pulley.py` (class `Pulley`).
 *
 * A timing-belt pulley, as a stack of identical toothed discs, with an
 * optional rim disc to keep the belt on.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { Pulley } from '../pulley';
import type { ParamValues } from '../params/schema';
import { b, n, s, type GeneratorDef } from './types';

interface PulleyOptions {
  h: number;
  profile: string;
  teeth: number;
  axle: number;
  insideout: boolean;
  top: number;
}

class PulleyGen extends Boxes {
  private pulley = new Pulley(this);

  constructor(
    private o: PulleyOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private disk(diameter: number, hole: number, move = '', label = ''): void {
    const w = diameter + 2 * this.spacing;

    if (this.move(w, w, move, true)) return;

    this.moveTo(w / 2, w / 2);

    if (hole) this.hole(0, 0, hole / 2.0);

    this.moveTo(diameter / 2 + this.burn, 0, 90);
    this.corner(360, diameter / 2);
    this.move(w, w, move, false, label);
  }

  render(): void {
    const { o } = this;

    if (o.top) {
      this.disk(this.pulley.diameter(o.teeth, o.profile) + 2 * o.top, o.axle, 'right', 'rim');
    }

    const layers = Math.ceil(o.h / this.thickness);
    for (let i = 0; i < layers; i++) {
      this.pulley.call(o.teeth, o.profile, {
        insideout: o.insideout,
        rAxle: o.axle / 2.0,
        move: 'right',
        label: `pulley ${i + 1}`,
      });
    }
  }
}

export const pulley: GeneratorDef = {
  meta: {
    id: 'pulley',
    name: 'Pulley',
    group: 'Misc',
    summary: 'Timing belt pulleys for common belt profiles',
    description:
      'Toothed discs for GT2, HTD, T, AT, MXL, XL, H and 40DP belts, enough of them to stack to the height you ask for, and an optional rim to keep the belt on.',
  },
  params: [
    {
      key: 'profile',
      kind: 'enum',
      label: 'Belt profile',
      default: 'GT2_2mm',
      choices: Pulley.getProfiles().map((p) => ({ value: p, label: p.replace('_', ' ') })),
      group: 'dimensions',
    },
    { key: 'teeth', kind: 'number', label: 'Teeth', default: 20, min: 10, max: 200, step: 1, integer: true, group: 'dimensions' },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 6, min: 1, max: 100, step: 0.5, group: 'dimensions', help: 'Enough discs are cut to stack at least this high.' },
    { key: 'axle', kind: 'length', label: 'Axle diameter', unit: 'mm', default: 5, min: 0, max: 50, step: 0.1, group: 'dimensions' },
    {
      key: 'insideout',
      kind: 'bool',
      label: 'Inside out',
      default: false,
      group: 'dimensions',
      help: 'A ring the belt is pushed against from within. The axle diameter becomes the ring\'s outside.',
    },
    {
      key: 'top',
      kind: 'length',
      label: 'Rim overlap',
      unit: 'mm',
      default: 0,
      min: 0,
      max: 20,
      step: 0.5,
      group: 'dimensions',
      help: 'How far a rim disc overhangs the teeth to keep the belt on. 0 for no rim.',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new PulleyGen(
      {
        h: n(v, 'h', 6),
        profile: s(v, 'profile', 'GT2_2mm'),
        teeth: Math.round(n(v, 'teeth', 20)),
        axle: n(v, 'axle', 5),
        insideout: b(v, 'insideout', false),
        top: n(v, 'top', 0),
      },
      config,
    ),
};
