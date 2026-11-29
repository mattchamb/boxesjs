/**
 * Pirate Chest, ported from boxes.py `boxes/generators/piratechest.py`.
 *
 * A box with a barrel-vault lid: half a regular polygon, built from `n` flat
 * panels joined at the polygon's angle, on a chest hinge cut into the side
 * walls (`edges/chesthinge.ts`). The lid's ends are the half polygons.
 */
import { Boxes, type BoxesConfig, type EdgeSpec } from '../boxes';
import { CompoundEdge } from '../edges/base';
import type { FingerJointSettings } from '../edges/fingerjoint';
import type { ParamValues } from '../params/schema';
import { b, n, type GeneratorDef } from './types';

class PirateChest extends Boxes {
  constructor(
    private x: number,
    private y: number,
    private h: number,
    private outside: boolean,
    private sides: number,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    let { x, y, h } = this;
    if (this.outside) {
      x = this.adjustSize(x);
      y = this.adjustSize(y);
      h = this.adjustSize(h, 'f', false);
    }
    const n = this.sides;

    if (n < 3) {
      this.warn('The lid needs at least 3 sides.', 'n');
      return;
    }

    const hy = this.getEdge('O').startWidth();
    h -= hy;
    if (h < 0) {
      this.warn('The box is too low to allow for the hinge.', 'h');
      return;
    }

    // The lid panels meet at the polygon's angle, so they get their own copy
    // of the finger-joint settings, registered as g and G. H is bound too and
    // unused.
    const fingerJointSettings = (this.getEdge('f').settings as FingerJointSettings).clone();
    fingerJointSettings.setValues(this.thickness, true, { angle: 180 / (n - 1) });
    fingerJointSettings.edgeObjects(this, 'gGH');

    this.ctx.save();

    this.rectangularWall(x, y, 'FFFF', { move: 'up', label: 'Bottom' });
    const [frontlid, toplids, backlid] = this.topside(y, n, 'P', 'only');

    this.rectangularWall(x, backlid, 'qFgF', { move: 'up', label: 'lid back' });
    for (let i = 0; i < n - 2; i++) {
      this.rectangularWall(x, toplids, 'GFgF', { move: 'up', label: 'lid top' });
    }
    this.rectangularWall(x, frontlid, 'GFeF', { move: 'up', label: 'lid front' });

    this.ctx.restore();
    this.rectangularWall(x, y, 'FFFF', { move: 'right only' });

    this.savedContext(() => {
      this.rectangularWall(x, h, 'fFQF', { ignoreWidths: [2, 5], move: 'right', label: 'front' });
      this.rectangularWall(y, h, 'ffof', { ignoreWidths: [5], move: 'right', label: 'right' });
      this.rectangularWall(0, h, 'eeep', { move: 'right only' });
    });
    this.rectangularWall(x, h, 'fFoF', { move: 'up only' });
    this.rectangularWall(x, 0, 'Peee', { move: 'up only' });

    const F = this.getEdge('F');
    const e = this.getEdge('e');
    const e1 = new CompoundEdge(this, [F, e], [h, hy]);
    const e2 = new CompoundEdge(this, [e, F], [hy, h]);
    const eBack: EdgeSpec[] = ['f', e1, 'e', e2];

    this.savedContext(() => {
      // The back stands as tall as the knuckles at its ends.
      this.rectangularWall(x, h + hy, eBack, { move: 'right', label: 'back' });
      this.rectangularWall(0, h, 'ePee', { move: 'right only' });
      this.rectangularWall(y, h, 'ffOf', { ignoreWidths: [2], move: 'right', label: 'left' });
    });
    this.rectangularWall(x, h, 'fFOF', { move: 'up only' });
    this.rectangularWall(x, 0, 'peee', { move: 'up only' });

    this.topside(y, n, 'p', 'right', 'lid left');
    this.topside(y, n, 'P', 'right', 'lid right');
  }

  /**
   * One end of the lid: half a polygon of `2(n-1)` sides standing on the
   * hinge edge. Returns the lengths of the front, middle and back lid panels,
   * which is all a `move: 'only'` call is for.
   */
  private topside(y: number, n: number, bottom: string, move: string, label = ''): [number, number, number] {
    const [radius, hp, side] = this.regularPolygon((n - 1) * 2, undefined, y / 2.0);
    const f = this.getEdge('f');
    const be = this.getEdge(bottom);

    const tx = y + 2 * f.spacing();
    const lidheight = n % 2 ? hp : radius;
    const ty = lidheight + f.spacing() + be.spacing();
    const result: [number, number, number] = [side / 2 + be.spacing(), side, side / 2];

    if (this.move(tx, ty, move, true)) return result;

    this.moveTo(f.margin(), be.margin());

    be.call(y);

    this.corner(90);
    f.call(bottom === 'p' ? side / 2 + be.spacing() : side / 2);

    this.corner(180 / (n - 1));
    for (let i = 0; i < n - 2; i++) {
      f.call(side);
      this.corner(180 / (n - 1));
    }

    f.call(bottom === 'P' ? side / 2 + be.spacing() : side / 2);

    this.corner(90);

    this.move(tx, ty, move, false, label);

    return result;
  }
}

export const pirateChest: GeneratorDef = {
  meta: {
    id: 'piratechest',
    name: 'Pirate Chest',
    group: 'Box',
    summary: 'Treasure chest with a rounded, hinged lid',
    description:
      'Do not assemble the sides before attaching the lid: the lid’s hinge has to go in ' +
      'first, as it cannot be put in place without taking a side off. The lid is a bit ' +
      'tricky to assemble, so keep track of how the parts fit together. The part labelled ' +
      '“lid back” sits in the hinges.',
  },
  // The lid panels are narrow, so smaller fingers fit more of them in.
  // boxes.py registers HingeSettings here, not ChestHingeSettings, so the
  // chest hinge keeps its defaults and has no options to offer.
  paramDefaults: { fj_finger: 1, fj_space: 1 },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 100, min: 20, max: 1000, step: 1, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Depth', unit: 'mm', default: 100, min: 20, max: 1000, step: 1, group: 'dimensions' },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 100, min: 20, max: 1000, step: 1, group: 'dimensions' },
    {
      key: 'outside',
      kind: 'bool',
      label: 'Outside measurements',
      default: true,
      group: 'dimensions',
      help: 'When on, the sizes above are the finished exterior, lid not included. When off, they are the usable interior.',
    },
    { key: 'n', kind: 'number', label: 'Lid panels', default: 5, min: 3, max: 12, step: 1, group: 'top', help: 'How many flat panels make up the curve of the lid.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new PirateChest(
      n(v, 'x', 100),
      n(v, 'y', 100),
      n(v, 'h', 100),
      b(v, 'outside', true),
      Math.floor(n(v, 'n', 5)),
      config,
    ),
};
