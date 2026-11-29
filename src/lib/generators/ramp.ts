/**
 * Ramp, ported from boxes.py `boxes/generators/ramp.py`.
 *
 * A triangular prism: two right-triangle sides, a vertical wall, a bottom and
 * the sloped top, with optional triangular ribs inside. The sloped top meets
 * the vertical wall and the bottom at an angle, so its two end strips are
 * plain and sized for the wall thickness at that angle.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { CompoundEdge } from '../edges/base';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

class Ramp extends Boxes {
  constructor(
    private x: number,
    private y: number,
    private h: number,
    private ribs: number,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private fingerHolesCB(sections: number[], height: number): () => void {
    return () => {
      let posx = 0;
      for (const x of sections) {
        posx += x + this.thickness;
        this.fingerHolesAt(posx, 0, height);
      }
    };
  }

  render(): void {
    const { x, y, h } = this;
    const nRibs = this.ribs;
    const t = this.thickness;

    const a = Math.atan(h / y);
    // The triangle sides sit inside the walls they join.
    const tx = y - t - t * Math.sin(a) - (2 * t) / Math.tan(a);
    const ty = tx * Math.tan(a);
    const tz = (tx ** 2 + ty ** 2) ** 0.5;

    // boxes.py takes over the hinge characters `k`/`K` for the sloped top's
    // edges, which no other part here uses.
    const E = this.getEdge('E');
    const F = this.getEdge('F');
    this.edges['k'] = new CompoundEdge(this, [E, F, E], [t / Math.sin(a), tz, t / Math.cos(a)]);
    this.edges['K'] = new CompoundEdge(this, [E, F, E], [t / Math.cos(a), tz, t / Math.sin(a)]);

    this.rectangularTriangle(tx, ty, 'fff', { move: 'up', label: 'Side', num: 2 });
    this.rectangularTriangle(tx, ty, 'ffe', { move: 'up', label: 'Inside', num: nRibs });

    const holes = new Array<number>(nRibs).fill(x / (nRibs + 1) - t);

    this.rectangularWall(x, ty, 'FFeF', { move: 'up', label: 'Vertical Wall', callback: [this.fingerHolesCB(holes, ty)] });
    this.rectangularWall(x, tx, 'eFfF', { move: 'up', label: 'Bottom', callback: [this.fingerHolesCB(holes, tx)] });

    this.rectangularWall(x, tz + t / Math.sin(a) + t / Math.cos(a), 'eKek', { move: 'up', label: 'Diagonal' });
  }
}

export const ramp: GeneratorDef = {
  meta: {
    id: 'ramp',
    name: 'Ramp',
    group: 'Misc',
    summary: 'Wedge-shaped ramp for a step or kerb',
    description:
      'A triangular prism to roll a wheelchair, trolley or robot up a step. ' +
      'Add ribs inside to stiffen a wide ramp.',
  },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions', help: 'Usually the width of the step.' },
    { key: 'y', kind: 'length', label: 'Height', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions', help: 'The height of the step.' },
    { key: 'h', kind: 'length', label: 'Depth', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions', help: 'How far the ramp runs out from the step. Longer is gentler.' },
    { key: 'n', kind: 'number', label: 'Ribs', default: 0, min: 0, max: 20, step: 1, group: 'dimensions', help: 'Triangular ribs inside, to stiffen it.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new Ramp(n(v, 'x', 100), n(v, 'y', 100), n(v, 'h', 100), Math.floor(n(v, 'n', 0)), config),
};
