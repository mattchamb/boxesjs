/**
 * Dice Box, ported from boxes.py `boxes/generators/dicebox.py`.
 *
 * A shallow box and lid on a chest hinge cut into the sides
 * (`edges/chesthinge.ts`), with an inner floor in each holding seven dice in
 * rounded hexagonal pockets, plus two magnet holes to keep it shut. The inner
 * floors stop short of the hinge pins at the back.
 */
import { Boxes, type BoxesConfig, type EdgeSpec } from '../boxes';
import { CompoundEdge } from '../edges/base';
import type { ChestHingeSettings } from '../edges/chesthinge';
import { chestHingeParams } from '../params/common';
import type { ParamValues } from '../params/schema';
import { b, n, type GeneratorDef } from './types';

class DiceBox extends Boxes {
  constructor(
    private x: number,
    private y: number,
    private h: number,
    private outside: boolean,
    private lidheight: number,
    private hexHoleCornerRadius: number,
    private magnetDiameter: number,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private diceCB(): void {
    const t = this.thickness;
    // boxes.py sizes the pockets from the parameters as given, not the
    // adjusted inner sizes, whether or not `outside` is set.
    const xi = this.x - 2 * t;
    const yi = this.y - 2 * t;
    const xc = xi / 2;
    const yc = yi / 2;
    const cr = this.hexHoleCornerRadius;

    // Four gaps of t across (two at the joints, two round the centre pocket)
    // and six apothems, two per hexagon.
    const apothem = (Math.min(xi, yi) - 4 * t) / 6;
    const r = (apothem * 2) / Math.sqrt(3);

    const centers: [number, number][] = [[xc, yc]];
    const polarR = 2 * apothem + t;
    for (let i = 0; i < 6; i++) {
      const theta = (i * Math.PI) / 3;
      centers.push([xc + polarR * Math.cos(theta), yc + polarR * Math.sin(theta)]);
    }
    for (const [cx, cy] of centers) {
      this.regularPolygonHole(cx, cy, r, 0, 6, 30, 0, cr);
    }

    const d = this.magnetDiameter;
    const mo = t + d / 2;
    this.hole(mo, mo, 0, d);
    this.hole(xi - mo, mo, 0, d);
  }

  render(): void {
    let { x, y, h } = this;
    let hl = this.lidheight;

    if (this.outside) {
      x = this.adjustSize(x);
      y = this.adjustSize(y);
      h = this.adjustSize(h);
      hl = this.adjustSize(hl);
    }

    const t = this.thickness;

    const hy = this.getEdge('O').startWidth();
    const hy2 = this.getEdge('P').startWidth();

    if (hl - hy2 + t < 0) {
      this.warn('The lid is not high enough to fit the hinge.', 'lidheight');
      return;
    }
    if (h - hy + t < 0) {
      this.warn('The box is not high enough to fit the hinge.', 'h');
      return;
    }

    const F = this.getEdge('F');
    const f = this.getEdge('f');
    const e = this.getEdge('e');
    const e1 = new CompoundEdge(this, [e, F], [hy - t, h - hy + t]);
    const e2 = new CompoundEdge(this, [F, e], [h - hy + t, hy - t]);
    const eBack: EdgeSpec[] = ['F', e1, 'F', e2];

    const p = (this.getEdge('o').settings as ChestHingeSettings).pin_height;
    const eInner1 = new CompoundEdge(this, [f, e], [y - p, p]);
    const eInner2 = new CompoundEdge(this, [e, f], [p, y - p]);
    const eInnerTopBot: EdgeSpec[] = ['f', eInner1, 'f', eInner2];

    const dice = () => this.diceCB();

    this.ctx.save();
    this.rectangularWall(x, y, eInnerTopBot, { move: 'up', callback: [dice], label: 'Inner floor' });
    this.rectangularWall(x, y, eInnerTopBot, { move: 'up', callback: [dice], label: 'Inner lid floor' });
    this.rectangularWall(x, h, 'FFFF', { ignoreWidths: [1, 2, 5, 6], move: 'up', label: 'Front' });
    this.rectangularWall(x, h, eBack, { move: 'up', label: 'Back' });
    this.rectangularWall(x, hl, 'FFFF', { ignoreWidths: [1, 2, 5, 6], move: 'up', label: 'Lid front' });
    this.rectangularWall(x, hl - hy2 + t, 'FFqF', { move: 'up', label: 'Lid back' });
    this.ctx.restore();
    this.rectangularWall(x, y, 'ffff', { move: 'right only' });

    this.rectangularWall(y, x, 'ffff', { move: 'up', label: 'Bottom' });
    this.rectangularWall(y, x, 'ffff', { move: 'up', label: 'Lid top' });
    this.rectangularWall(y, hl - hy2 + t, 'Ffpf', { ignoreWidths: [5, 6], move: 'up', label: 'Lid left' });
    this.rectangularWall(y, h - hy + t, 'OfFf', { ignoreWidths: [5, 6], move: 'up', label: 'Left' });
    this.rectangularWall(y, h - hy + t, 'Ffof', { ignoreWidths: [5, 6], move: 'up', label: 'Right' });
    this.rectangularWall(y, hl - hy2 + t, 'PfFf', { ignoreWidths: [5, 6], move: 'up', label: 'Lid right' });
  }
}

export const diceBox: GeneratorDef = {
  meta: {
    id: 'dicebox',
    name: 'Dice Box',
    group: 'Box',
    summary: 'Hinged box with pockets for fourteen dice',
    description:
      'A shallow box and lid on a hinge cut into the sides. Each half holds seven dice ' +
      'in hexagonal pockets, and two magnets hold it closed.',
  },
  // boxes.py runs finger joints along the hinged edges, which are long here.
  paramDefaults: { chesthinge_finger_joints_on_box: true, chesthinge_finger_joints_on_lid: true },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 100, min: 40, max: 500, step: 1, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Depth', unit: 'mm', default: 100, min: 40, max: 500, step: 1, group: 'dimensions' },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 18, min: 10, max: 200, step: 1, group: 'dimensions' },
    {
      key: 'outside',
      kind: 'bool',
      label: 'Outside measurements',
      default: true,
      group: 'dimensions',
      help: 'When on, the sizes above are the finished exterior. When off, they are the usable interior.',
    },
    { key: 'lidheight', kind: 'length', label: 'Lid height', unit: 'mm', default: 18, min: 10, max: 200, step: 1, group: 'top' },
    {
      key: 'hex_hole_corner_radius',
      kind: 'length',
      label: 'Pocket corner radius',
      unit: 'mm',
      default: 5,
      min: 0,
      max: 20,
      step: 0.5,
      group: 'dimensions',
      help: 'Rounds the corners of the hexagonal dice pockets.',
    },
    {
      key: 'magnet_diameter',
      kind: 'length',
      label: 'Magnet diameter',
      unit: 'mm',
      default: 6,
      min: 1,
      max: 20,
      step: 0.5,
      group: 'dimensions',
      help: 'Holes for the magnets that hold the box closed.',
    },
    ...chestHingeParams(() => true),
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new DiceBox(
      n(v, 'x', 100),
      n(v, 'y', 100),
      n(v, 'h', 18),
      b(v, 'outside', true),
      n(v, 'lidheight', 18),
      n(v, 'hex_hole_corner_radius', 5),
      n(v, 'magnet_diameter', 6),
      config,
    ),
};
