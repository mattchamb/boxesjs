/**
 * Fill test — ported from boxes.py `boxes/generators/filltest.py`
 * (class `FillTest`).
 *
 * A panel with a concave outline drawn on it and filled with holes, for
 * trying the hole-pattern settings.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { ANNOTATIONS } from '../geom/colors';
import type { ParamValues } from '../params/schema';
import { fillHolesParams, fillWith, readFillHoles, type FillHoles } from '../fillholes';
import { n, type GeneratorDef } from './types';

class FillTest extends Boxes {
  constructor(
    private x: number,
    private y: number,
    private fill: FillHoles,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private xHoles(): void {
    const { x, y } = this;
    // boxes.py's 320 x 220 test outline, scaled to the panel.
    const border: [number, number][] = [
      [(5 / 320) * x, (10 / 220) * y],
      [(245 / 320) * x, (10 / 220) * y],
      [(225 / 320) * x, (150 / 220) * y],
      [(235 / 320) * x, (150 / 220) * y],
      [(255 / 320) * x, (10 / 220) * y],
      [(290 / 320) * x, (10 / 220) * y],
      [(270 / 320) * x, (190 / 220) * y],
      [(45 / 320) * x, (190 / 220) * y],
      [(45 / 320) * x, (50 / 220) * y],
      [(35 / 320) * x, (50 / 220) * y],
      [(35 / 320) * x, (190 / 220) * y],
      [(5 / 320) * x, (190 / 220) * y],
    ];
    this.showBorderPoly(border);
    this.text('Area to be filled', x / 2, (190 / 220) * y, 0, 'bottom center', 10, ANNOTATIONS);
    fillWith(this, this.fill, border);
  }

  render(): void {
    this.rectangularWall(this.x, this.y, 'eeee', { callback: [() => this.xHoles()], label: 'fill test' });
  }
}

export const fillTest: GeneratorDef = {
  meta: {
    id: 'filltest',
    name: 'Fill Test',
    group: 'Misc',
    summary: 'Panel for trying hole patterns',
    description:
      'A panel with an awkward outline marked on it, filled with holes. Use it to see how a hole pattern and its spacing look before using them on a box.',
  },
  paramDefaults: { fillHoles_fill_pattern: 'hex' },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 320, min: 50, max: 1000, step: 1, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Height', unit: 'mm', default: 220, min: 50, max: 1000, step: 1, group: 'dimensions' },
    ...fillHolesParams(),
  ],
  create: (v: ParamValues, config: BoxesConfig) => new FillTest(n(v, 'x', 320), n(v, 'y', 220), readFillHoles(v), config),
};
