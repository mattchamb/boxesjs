/**
 * Integrated Hinge Box, ported from boxes.py
 * `boxes/generators/integratedhingebox.py`.
 *
 * The hinge is cut into the side walls (`edges/chesthinge.ts`): each box side
 * ends in a knuckle, each lid side in a hook round it, and the lid's back
 * carries the pins. The box's back steps down by the knuckle's height at its
 * ends, where the knuckles stand.
 */
import { Boxes, type BoxesConfig, type EdgeSpec } from '../boxes';
import { CompoundEdge } from '../edges/base';
import { chestHingeParams } from '../params/common';
import type { ParamValues } from '../params/schema';
import { b, n, type GeneratorDef } from './types';

class IntegratedHingeBox extends Boxes {
  constructor(
    private x: number,
    private y: number,
    private h: number,
    private outside: boolean,
    private lidheight: number,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    let { x, y, h } = this;
    const hl = this.lidheight;

    if (this.outside) {
      x = this.adjustSize(x);
      y = this.adjustSize(y);
      h = this.adjustSize(h);
    }

    const hy = this.getEdge('O').startWidth();
    const hy2 = this.getEdge('P').startWidth();

    if (hl - hy2 < 0) {
      this.warn('The lid is not high enough to fit the hinge.', 'lidheight');
      return;
    }
    if (h - hy < 0) {
      this.warn('The box is not high enough to fit the hinge.', 'h');
      return;
    }

    const F = this.getEdge('F');
    const e = this.getEdge('e');
    const e1 = new CompoundEdge(this, [F, e], [h - hy, hy]);
    const e2 = new CompoundEdge(this, [e, F], [hy, h - hy]);
    const eBack: EdgeSpec[] = ['F', e1, 'e', e2];

    this.rectangularWall(y, h - hy, 'FfOf', { ignoreWidths: [2], move: 'up', label: 'Left' });
    this.rectangularWall(y, hl - hy2, 'pfFf', { ignoreWidths: [1], move: 'up', label: 'Lid left' });
    this.rectangularWall(y, h - hy, 'Ffof', { ignoreWidths: [5], move: 'up', label: 'Right' });
    this.rectangularWall(y, hl - hy2, 'PfFf', { ignoreWidths: [6], move: 'up', label: 'Lid right' });
    this.rectangularWall(x, h, 'FFeF', { move: 'up', label: 'Front' });
    this.rectangularWall(x, h, eBack, { move: 'up', label: 'Back' });
    this.rectangularWall(x, hl, 'FFeF', { move: 'up', label: 'Lid front' });
    this.rectangularWall(x, hl - hy2, 'FFqF', { move: 'up', label: 'Lid back' });

    this.rectangularWall(y, x, 'ffff', { move: 'up', label: 'Lid top' });
    this.rectangularWall(y, x, 'ffff', { label: 'Bottom' });
  }
}

export const integratedHingeBox: GeneratorDef = {
  meta: {
    id: 'integratedhingebox',
    name: 'Integrated Hinge Box',
    group: 'Box',
    summary: 'Box with a lid hinged by knuckles cut into its sides',
    description:
      'No hardware: the side walls end in round knuckles, and pins on the lid’s back ' +
      'drop into them.',
  },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Depth', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions' },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions' },
    {
      key: 'outside',
      kind: 'bool',
      label: 'Outside measurements',
      default: true,
      group: 'dimensions',
      help: 'When on, the sizes above are the finished exterior, lid not included. When off, they are the usable interior.',
    },
    { key: 'lidheight', kind: 'length', label: 'Lid height', unit: 'mm', default: 20, min: 5, max: 500, step: 1, group: 'top' },
    ...chestHingeParams(() => true),
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new IntegratedHingeBox(
      n(v, 'x', 100),
      n(v, 'y', 100),
      n(v, 'h', 100),
      b(v, 'outside', true),
      n(v, 'lidheight', 20),
      config,
    ),
};
