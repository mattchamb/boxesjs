/**
 * Flex test 2 — ported from boxes.py `boxes/generators/flextest2.py`
 * (class `FlexTest2`).
 *
 * A panel cut with the two-way flex pattern, for trying it in your material.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

class FlexTest2 extends Boxes {
  constructor(
    private x: number,
    private y: number,
    private fw: number,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const { x, y } = this;
    this.rectangularWall(x, y, 'eeee', { callback: [() => this.flex2D(x, y, this.fw)], label: 'flex panel' });
  }
}

export const flexTest2: GeneratorDef = {
  meta: {
    id: 'flextest2',
    name: 'Flex Test 2D',
    group: 'Misc',
    summary: 'Panel for testing two-way flex',
    description: 'A panel cut with interlocking spirals so it bends along both axes. Cut one to see how your material takes it.',
  },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Height', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions' },
    {
      key: 'fw',
      kind: 'number',
      label: 'Cut spacing',
      unit: '× thickness',
      default: 1,
      min: 0.5,
      max: 10,
      step: 0.1,
      group: 'dimensions',
      help: 'Distance between the flex cuts.',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) => new FlexTest2(n(v, 'x', 100), n(v, 'y', 100), n(v, 'fw', 1), config),
};
