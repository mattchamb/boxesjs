/**
 * Hinge Box, ported from boxes.py `boxes/generators/hingebox.py`.
 *
 * A box and a shallow lid, joined at the back by cabinet hinges whose loose
 * eyes turn on metal pins (`u`/`U` edges, `edges/cabinethinge.ts`). With
 * `splitlid`, the lid is cut in two across its depth and each part is hinged
 * on its own side, front and back, so it opens from the middle.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { CabinetHingeEdge } from '../edges/cabinethinge';
import { cabinetHingeParams } from '../params/common';
import type { ParamValues } from '../params/schema';
import { b, n, type GeneratorDef } from './types';

class HingeBox extends Boxes {
  constructor(
    private x: number,
    private y: number,
    private h: number,
    private outside: boolean,
    private lidheight: number,
    private splitlid: number,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    let { x, y, h } = this;
    const hl = this.lidheight;
    let s = this.splitlid;

    if (this.outside) {
      x = this.adjustSize(x);
      y = this.adjustSize(y);
      h = this.adjustSize(h);
      s = this.adjustSize(s, false);
    }

    // boxes.py checks the split against the width though it splits the depth.
    if (s > x || s < 0.0) s = 0.0;

    // Box walls
    this.rectangularWall(x, h, s ? 'FFuF' : 'FFeF', { move: 'right', label: 'Front' });
    this.rectangularWall(y, h, 'Ffef', { move: 'up', label: 'Right' });
    this.rectangularWall(y, h, 'Ffef', { label: 'Left' });
    this.rectangularWall(x, h, 'FFuF', { move: 'left up', label: 'Back' });

    // Lid
    this.rectangularWall(x, hl, 'UFFF', { move: 'right', label: 'Lid back' });
    if (s) {
      this.rectangularWall(s, hl, 'eeFf', { move: 'right', label: 'Lid front R' });
      this.rectangularWall(y - s, hl, 'efFe', { move: 'up', label: 'Lid R' });
      this.rectangularWall(y - s, hl, 'eeFf', { label: 'Lid L' });
      this.rectangularWall(s, hl, 'efFe', { move: 'left', label: 'Lid front L' });
      this.rectangularWall(x, hl, 'UFFF', { move: 'left up', label: 'Lid front' });
    } else {
      this.rectangularWall(y, hl, 'efFf', { move: 'up', label: 'Lid R' });
      this.rectangularWall(y, hl, 'efFf', { label: 'Lid L' });
      this.rectangularWall(x, hl, 'eFFF', { move: 'left up', label: 'Lid front' });
    }

    this.rectangularWall(x, y, 'ffff', { move: 'right only' });
    this.rectangularWall(x, y, 'ffff', { label: 'Bottom' });
    if (s) {
      this.rectangularWall(x, s, 'ffef', { move: 'left up', label: 'Top front' });
      this.rectangularWall(x, y - s, 'efff', { move: 'up', label: 'Top' });
    } else {
      this.rectangularWall(x, y, 'ffff', { move: 'left up', label: 'Top' });
    }
    const u = this.edges['u'] as CabinetHingeEdge;
    u.parts('up');
    if (s) u.parts('up');
  }
}

export const hingeBox: GeneratorDef = {
  meta: {
    id: 'hingebox',
    name: 'Hinge Box',
    group: 'Box',
    summary: 'Box with a lid on cabinet hinges',
    description:
      'Needs metal pins as hinge axles; pieces of nail do fine. Cut them to length ' +
      'first, as they are captured once the hinges are assembled. Assemble the box ' +
      'and the lid separately, insert the axles into the hinges, then fix the ' +
      'hinges inside the box and connect them to the lid.',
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
      help: 'When on, the sizes above are the finished exterior. When off, they are the usable interior.',
    },
    { key: 'lidheight', kind: 'length', label: 'Lid height', unit: 'mm', default: 20, min: 5, max: 500, step: 1, group: 'top' },
    {
      key: 'splitlid',
      kind: 'length',
      label: 'Lid split',
      unit: 'mm',
      default: 0,
      min: 0,
      max: 500,
      step: 1,
      group: 'top',
      help: 'Cuts the lid in two this far from the front, with the front part hinged at the front and the rest at the back. 0 keeps one lid, hinged at the back.',
    },
    ...cabinetHingeParams(() => true),
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new HingeBox(
      n(v, 'x', 100),
      n(v, 'y', 100),
      n(v, 'h', 100),
      b(v, 'outside', true),
      n(v, 'lidheight', 20),
      n(v, 'splitlid', 0),
      config,
    ),
};
