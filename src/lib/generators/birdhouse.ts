/**
 * Bird house — ported from boxes.py `boxes/generators/birdhouse.py`
 * (class `BirdHouse`).
 *
 * Two gable ends with a square-pitched roof line, two side walls, a floor and
 * a two-part roof that overhangs on all sides. Every wall has a large rounded
 * opening.
 */
import { Boxes, type BoxesConfig, type Callback } from '../boxes';
import type { FingerJointSettings } from '../edges/fingerjoint';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

interface BirdHouseOptions {
  x: number;
  y: number;
  h: number;
  roofOverhang: number;
}

class BirdHouse extends Boxes {
  constructor(
    private o: BirdHouseOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  /** A gable end: a pentagon whose two roof legs meet at 90°. */
  private side(x: number, h: number, edgeChars = 'hfeffef', callback: Callback = null, move?: string): void {
    const angles = [90, 0, 45, 90, 45, 0, 90];
    const roof = (2 ** 0.5 * x) / 2;
    const t = this.thickness;
    const lengths = [x, h, t, roof, roof, t, h];

    const edges = Array.from(edgeChars).map((e) => this.getEdge(e));
    edges.push(edges[0]!); // wrap around

    const tw = x + edges[1]!.spacing() + edges[edges.length - 2]!.spacing();
    const th = h + x / 2 + t + edges[0]!.spacing() + Math.max(edges[3]!.spacing(), edges[4]!.spacing());

    if (this.move(tw, th, move, true)) return;

    this.moveTo(edges[edges.length - 2]!.spacing());
    for (let i = 0; i < 7; i++) {
      this.cc(callback, i, 0, this.burn + edges[i]!.startWidth());
      edges[i]!.call(lengths[i]!);
      this.edgeCorner(edges[i]!, edges[i + 1]!, angles[i]!);
    }

    this.move(tw, th, move, false, 'gable');
  }

  private roof(x: number, h: number, overhang: number, edgeChars: string, move: string, label: string): void {
    const t = this.thickness;
    const [e0, e1, e2, e3] = Array.from(edgeChars).map((e) => this.getEdge(e));

    const tw = x + 2 * t + 2 * overhang + e1!.spacing() + e3!.spacing();
    const th = h + 2 * t + overhang + e0!.spacing() + e2!.spacing();

    if (this.move(tw, th, move, true)) return;

    this.moveTo(overhang + e3!.spacing(), e0!.margin());
    e0!.call(x + 2 * t);
    this.corner(90, overhang);
    e1!.call(h + 2 * t);
    this.edgeCorner(e1!, e2!);
    this.fingerHolesAt(overhang + 0.5 * t, e2!.startWidth(), h, 90);
    this.fingerHolesAt(x + overhang + 1.5 * t, e2!.startWidth(), h, 90);
    e2!.call(x + 2 * t + 2 * overhang);
    this.edgeCorner(e2!, e3!);
    e3!.call(h + 2 * t);
    this.corner(90, overhang);

    this.move(tw, th, move, false, label);
  }

  private sideHole(width: number): void {
    this.rectangularHole(width / 2, this.o.h / 2, 0.75 * width, 0.75 * this.o.h, this.thickness);
  }

  render(): void {
    const { x, y, h } = this.o;

    const roof = (2 ** 0.5 * x) / 2;
    const overhang = roof * this.o.roofOverhang;

    const cbx = [() => this.sideHole(x)];
    const cby = [() => this.sideHole(y)];

    this.side(x, h, 'hfeffef', cbx, 'right');
    this.side(x, h, 'hfeffef', cbx, 'right');
    this.rectangularWall(y, h, 'hFeF', { callback: cby, move: 'right', label: 'side' });
    this.rectangularWall(y, h, 'hFeF', { callback: cby, move: 'right', label: 'side' });
    this.rectangularWall(x, y, 'ffff', { move: 'right', label: 'floor' });
    // boxes.py widens the shared edge width to the overhang here. Only `h`
    // edges read it and none is drawn after this, so it changes nothing; it is
    // kept so the settings match upstream's should that ever change.
    (this.getEdge('h').settings as FingerJointSettings).setValues(this.thickness, false, { edge_width: overhang });
    this.roof(y, roof, overhang, 'eefe', 'right', 'roof');
    this.roof(y, roof, overhang, 'eeFe', 'right', 'roof');
  }
}

export const birdHouse: GeneratorDef = {
  meta: {
    id: 'birdhouse',
    name: 'Bird House',
    group: 'Misc',
    summary: 'Simple gabled bird house with an overhanging roof',
  },
  // boxes.py's own default: big fingers suit the large, plain panels.
  paramDefaults: { fj_finger: 10, fj_space: 10 },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 200, min: 50, max: 600, step: 1, group: 'dimensions', help: 'Across the gable ends.' },
    { key: 'y', kind: 'length', label: 'Depth', unit: 'mm', default: 200, min: 50, max: 600, step: 1, group: 'dimensions', help: 'Along the ridge.' },
    { key: 'h', kind: 'length', label: 'Wall height', unit: 'mm', default: 200, min: 50, max: 600, step: 1, group: 'dimensions', help: 'Up to the eaves.' },
    { key: 'roof_overhang', kind: 'number', label: 'Roof overhang', default: 0.4, min: 0, max: 1, step: 0.05, group: 'top', help: 'As a fraction of the roof length.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new BirdHouse(
      { x: n(v, 'x', 200), y: n(v, 'y', 200), h: n(v, 'h', 200), roofOverhang: n(v, 'roof_overhang', 0.4) },
      config,
    ),
};
