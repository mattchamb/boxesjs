/**
 * A right-angled triangular panel with a chosen edge on each side — boxes.py
 * `triangularwall.py` (class `TriangularWall`). The triangle counterpart of
 * the Rectangular Panel.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import {
  DOVETAIL_PARAMS,
  STACKABLE_PARAMS,
  cabinetHingeParams,
  chestHingeParams,
  clickParams,
  hingeParams,
  rackEdgeParams,
  slideOnLidParams,
} from '../params/common';
import type { ParamValues } from '../params/schema';
import { n, s, type GeneratorDef } from './types';

/** boxes.py's own choice list for every side. */
const TRIANGLE_EDGES = 'cCdDeEfFghiIjJkKlLmMnNoOpPqQRsSšŠuUvV';

class TriangularWall extends Boxes {
  constructor(
    private x: number,
    private h: number,
    private radius: number,
    /** Bottom, right, then the diagonal, which boxes.py calls the left edge. */
    private edgetypes: string[],
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const t = this.thickness;
    const { x, h } = this;
    const r = Math.min(this.radius, x, h);

    // Finger-jointed sides get matching slots so a wall can meet this panel.
    const cb = (nr: number) => {
      const l = [x, h, Math.sqrt((x - r) ** 2 + (h - r) ** 2)][nr]!;
      if (this.edgetypes[nr] === 'f') this.fingerHolesAt(0, -2.5 * t, l, 0);
    };

    this.moveTo(3 * t, 3 * t);
    this.rectangularTriangle(x, h, this.edgetypes, { callback: cb, r: this.radius });
    // boxes.py draws the triangle without a label or a move.
    this.ctx.nameCurrentPart('triangle');
  }
}

const edgeParam = (key: string, label: string) =>
  ({
    key,
    kind: 'edge' as const,
    label,
    choices: TRIANGLE_EDGES,
    default: 'e',
    group: 'dimensions' as const,
  });

export const triangularWall: GeneratorDef = {
  meta: {
    id: 'triangularwall',
    name: 'Triangular Panel',
    group: 'Misc',
    summary: 'One right-angled triangle, with any edge type on each side',
    description:
      'A single triangular part, its corner towards the diagonal rounded. Use it as a gusset, ' +
      'a corner brace, or the end of a sloped shelf.',
    thumbnail: { bottom_edge: 'f', right_edge: 'F' },
  },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions' },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions' },
    {
      key: 'radius',
      kind: 'length',
      label: 'Corner radius',
      unit: 'mm',
      default: 20,
      min: 0,
      max: 200,
      step: 1,
      group: 'dimensions',
      help: 'Rounds the corners towards the diagonal, to strengthen them.',
    },
    edgeParam('bottom_edge', 'Bottom edge'),
    edgeParam('right_edge', 'Right edge'),
    edgeParam('left_edge', 'Diagonal edge'),
    ...DOVETAIL_PARAMS,
    ...STACKABLE_PARAMS,
    ...hingeParams(),
    ...chestHingeParams(),
    ...cabinetHingeParams(),
    ...slideOnLidParams(),
    ...clickParams(),
    ...rackEdgeParams(),
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new TriangularWall(
      n(v, 'x', 100),
      n(v, 'h', 100),
      n(v, 'radius', 20),
      [s(v, 'bottom_edge', 'e'), s(v, 'right_edge', 'e'), s(v, 'left_edge', 'e')],
      config,
    ),
};
