/**
 * Filament spool — ported from boxes.py `boxes/generators/filamentspool.py`
 * (class `FilamentSpool`).
 *
 * A two-part spool for 3D-printer filament: two flanges, and an axle of
 * finger-jointed staves round a polygon. One flange carries the axle; the
 * other twists onto it with BayonetBox's lock, so the spool can be opened to
 * wind filament onto it.
 *
 * boxes.py subclasses BayonetBox for the lock's drawing methods, setting the
 * box's `diameter` and `lugs` itself; here the lock is the `Bayonet` helper
 * BayonetBox draws with, given those two directly.
 */
import { Bayonet } from '../bayonet';
import type { BoxesConfig } from '../boxes';
import type { ParamValues } from '../params/schema';
import { BayonetBox } from './bayonetbox';
import { n, type GeneratorDef } from './types';

interface FilamentSpoolOptions {
  h: number;
  outerDiameter: number;
  innerDiameter: number;
  axleDiameter: number;
  sides: number;
  alignmentPins: number;
}

class FilamentSpool extends BayonetBox {
  private innerDiameter: number;

  constructor(
    private s: FilamentSpoolOptions,
    config: Partial<BoxesConfig>,
  ) {
    // boxes.py skips BayonetBox's own arguments; the lock's size is set in render().
    super({ diameter: 0, lugs: s.sides, alignmentPins: s.alignmentPins, outside: true }, config);
    this.innerDiameter = s.innerDiameter;
  }

  /** The plain flange: the axle hole, and finger holes for the staves round it. */
  private leftsideCB = (): void => {
    const { axleDiameter, sides } = this.s;
    this.hole(0, 0, 0, axleDiameter);
    const [, h, side] = this.regularPolygon(sides, this.innerDiameter / 2);
    for (let i = 0; i < sides; i++) {
      this.fingerHolesAt(-side / 2, h + 0.5 * this.thickness, side, 0);
      this.moveTo(0, 0, 360 / sides);
    }
    this.outerHolesCB();
  };

  /** Slots near the rim to tuck the filament's end into, and one for the start. */
  private outerHolesCB = (): void => {
    const t = this.thickness;
    const { outerDiameter } = this.s;
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 2; j++) {
        this.rectangularHole(0, outerDiameter / 2 - 7.0, ((outerDiameter * Math.PI) / 360) * 8, 5, 2.5);
        this.moveTo(0, 0, 10);
      }
      this.moveTo(0, 0, 360 / 6 - 20);
    }
    this.rectangularHole(
      (outerDiameter + this.innerDiameter) / 4,
      0,
      (outerDiameter - this.innerDiameter) / 2 - 4 * t,
      t,
      t / 2,
    );
  };

  override render(): void {
    const t = this.thickness;
    const { h: height, outerDiameter, axleDiameter, sides } = this.s;

    // The staves stand inside the nominal diameter.
    this.innerDiameter -= 2 * t;
    const [, h, side] = this.regularPolygon(sides, this.innerDiameter / 2);
    // The lock fits inside the axle polygon, one lug per side.
    const bayonet = new Bayonet(this, 2 * h, sides, this.s.alignmentPins);

    this.parts.disc(outerDiameter, { callback: this.leftsideCB, move: 'right', label: 'Flange' });
    this.parts.disc(outerDiameter, {
      hole: axleDiameter,
      callback: () => {
        bayonet.alignmentHoles({ inner: true });
        this.outerHolesCB();
      },
      move: 'right',
      label: 'Bayonet flange',
    });
    this.regularPolygonWall(sides, {
      r: this.innerDiameter / 2,
      edges: 'f',
      callback: [() => bayonet.upperCB()],
      move: 'right',
      label: 'Axle end',
    });
    this.parts.disc(2 * h, { callback: () => bayonet.lowerCB(), move: 'right', label: 'Bayonet ring' });

    for (let i = 0; i < sides; i++) {
      this.rectangularWall(side, height - t, 'feFe', {
        callback: [() => this.hole(side / 2, height - 2 * t, t)],
        move: 'right',
        label: 'Stave',
      });
    }
  }
}

export const filamentSpool: GeneratorDef = {
  meta: {
    id: 'filamentspool',
    name: 'Filament Spool',
    group: 'Misc',
    summary: 'Two-part spool for 3D-printer filament, with a twist lock',
    description:
      'Two flanges on an axle of finger-jointed staves. One flange twists off ' +
      'the axle on a bayonet lock, so filament can be wound on. Glue the ' +
      'lock’s layers before assembling the axle, using small nails through ' +
      'the pin holes to line them up: the inner parts go on the flange, the ' +
      'outer parts inside the axle.',
  },
  params: [
    { key: 'h', kind: 'length', label: 'Width', unit: 'mm', default: 48, min: 10, max: 300, step: 1, group: 'dimensions', help: 'Between the flanges.' },
    { key: 'outer_diameter', kind: 'length', label: 'Flange diameter', unit: 'mm', default: 200, min: 50, max: 500, step: 1, group: 'dimensions' },
    { key: 'inner_diameter', kind: 'length', label: 'Axle diameter', unit: 'mm', default: 100, min: 30, max: 400, step: 1, group: 'dimensions', help: 'Of the centre part the filament winds on.' },
    { key: 'axle_diameter', kind: 'length', label: 'Axle hole', unit: 'mm', default: 50, min: 5, max: 300, step: 1, group: 'dimensions', help: 'Diameter of the hole the spool hangs on.' },
    { key: 'sides', kind: 'number', label: 'Staves', default: 8, min: 3, max: 30, step: 1, integer: true, group: 'dimensions', help: 'Pieces in the centre part; also the bayonet’s lugs.' },
    {
      key: 'alignment_pins',
      kind: 'length',
      label: 'Alignment pin diameter',
      unit: 'mm',
      default: 1.0,
      min: 0.5,
      max: 5,
      step: 0.1,
      group: 'dimensions',
      help: 'Holes for nails that line the lock’s layers up while the glue sets.',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new FilamentSpool(
      {
        h: n(v, 'h', 48),
        outerDiameter: n(v, 'outer_diameter', 200),
        innerDiameter: n(v, 'inner_diameter', 100),
        axleDiameter: n(v, 'axle_diameter', 50),
        sides: n(v, 'sides', 8),
        alignmentPins: n(v, 'alignment_pins', 1.0),
      },
      config,
    ),
};
