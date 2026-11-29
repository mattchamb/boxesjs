/**
 * Hole pattern — ported from boxes.py `boxes/generators/holepattern.py`
 * (class `HolePattern`).
 *
 * A patch of holes in a simple outline, to cut into a panel of your own.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamValues } from '../params/schema';
import { fillHolesParams, fillWith, readFillHoles, type FillHoles } from '../fillholes';
import { n, s, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

class HolePattern extends Boxes {
  constructor(
    private x: number,
    private y: number,
    private shape: string,
    private fill: FillHoles,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const { x, y } = this;
    let border: [number, number][];
    if (this.shape === 'ellipse') {
      border = [];
      for (let a = 0; a < 360; a += 18) border.push([x * (0.5 + Math.sin(a * DEG) / 2), y * (0.5 + Math.cos(a * DEG) / 2)]);
    } else if (this.shape === 'oval') {
      // boxes.py's quarter arcs repeat each joining point; kept, since GEOS
      // drops repeated points the same as `polygon.ts` does.
      const r = Math.min(x, y) / 2;
      const dx = Math.max(x - y, 0);
      const dy = Math.max(y - x, 0);
      border = [];
      for (let q = 0; q < 4; q++) {
        for (let a = 90 * q; a < 90 * q + 91; a += 18) {
          border.push([
            r * (0.5 + Math.cos(a * DEG) / 2) + (q === 0 || q === 3 ? dx : 0),
            r * (0.5 + Math.sin(a * DEG) / 2) + (q === 1 || q === 2 ? dy : 0),
          ]);
        }
      }
    } else if (this.shape === 'hexagon') {
      const dx = Math.min(y / 3 ** 0.5 / 2, x / 2);
      border = [
        [dx, 0],
        [x - dx, 0],
        [x, 0.5 * y],
        [x - dx, y],
        [dx, y],
        [0, 0.5 * y],
      ];
    } else if (this.shape === 'octagon') {
      const d = 2 ** 0.5 / (2 + 2 * 2 ** 0.5);
      const d2 = 1 - d;
      border = [
        [d * x, 0],
        [d2 * x, 0],
        [x, d * y],
        [x, d2 * y],
        [d2 * x, y],
        [d * x, y],
        [0, d2 * y],
        [0, d * y],
      ];
    } else {
      border = [
        [0, 0],
        [x, 0],
        [x, y],
        [0, y],
      ];
    }
    fillWith(this, this.fill, border);
    // boxes.py draws the holes without a move, so they have no name of their own.
    this.ctx.nameCurrentPart('hole pattern');
  }
}

export const holePattern: GeneratorDef = {
  meta: {
    id: 'holepattern',
    name: 'Hole Pattern',
    group: 'Misc',
    summary: 'A patch of holes in a simple shape',
    description: 'Holes filling a rectangle, ellipse, oval, hexagon or octagon, to cut into a panel of your own as a vent or a speaker grille.',
  },
  paramDefaults: { fillHoles_fill_pattern: 'hex' },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Height', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions' },
    {
      key: 'shape',
      kind: 'enum',
      label: 'Shape',
      default: 'rectangle',
      choices: ['rectangle', 'ellipse', 'oval', 'hexagon', 'octagon'].map((value) => ({
        value,
        label: value[0]!.toUpperCase() + value.slice(1),
      })),
      group: 'dimensions',
      help: 'Outline the holes fill.',
    },
    ...fillHolesParams(),
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new HolePattern(n(v, 'x', 100), n(v, 'y', 100), s(v, 'shape', 'rectangle'), readFillHoles(v), config),
};
