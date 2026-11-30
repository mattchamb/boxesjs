/**
 * U-box — ported from boxes.py `boxes/generators/ubox.py` (class `UBox`).
 *
 * A box whose front, bottom and back are one flex-cut panel bent round two
 * rounded bottom corners, closed by two U-shaped sides. The top takes any of
 * the shared top edges.
 */
import { Boxes, type BoxesConfig, type EdgeSpec } from '../boxes';
import type { FlexEdge } from '../edges/flex';
import type { HingeSettings } from '../edges/hinge';
import { FLEX_PARAMS, HANDLE_PARAMS, LID_PARAMS, MOUNTING_PARAMS, MOUNTING_SIDE_PARAM, STACKABLE_PARAMS, cabinetHingeParams, clickParams, hingeParams, slideOnLidParams } from '../params/common';
import type { ParamValues } from '../params/schema';
import { TOP_EDGE_CHOICES, addTopEdgeSettings, drawLid, topEdges } from '../topedge';
import { n, s, type GeneratorDef } from './types';

interface UBoxOptions {
  x: number;
  y: number;
  h: number;
  radius: number;
  topEdge: string;
}

class UBox extends Boxes {
  constructor(private o: UBoxOptions, config: Partial<BoxesConfig>) {
    super(config);
  }

  /** A side: finger joints round the bottom corners, the top edge across the top. */
  private U(y: number, h: number, r: number, edge: EdgeSpec, move: string, label = ''): void {
    const e = this.getEdge(edge);
    const f = this.getEdge('f');
    const w = f.spacing();
    const tw = y + 2 * w;
    const th = h + w + e.spacing();
    if (this.move(tw, th, move, true, label)) return;

    this.moveTo(w + r, w);
    f.call(y - 2 * r);
    this.corner(90, r);
    f.call(h - r);
    this.edgeCorner('f', e);
    e.call(y);
    this.edgeCorner(e, 'f');
    f.call(h - r);
    this.corner(90, r);

    this.move(tw, th, move, false, label);
  }

  /** The bent wall: front, bottom and back in one, flex-cut at the corners. */
  private Uwall(y: number, h: number, x: number, r: number, edges: [EdgeSpec, EdgeSpec], move: string, label = ''): void {
    const e = edges.map((c) => this.getEdge(c));
    const F = this.getEdge('F');
    const w = F.spacing();
    const cl = (r * Math.PI) / 2;

    const tw = 2 * h + y - 4 * (cl - r) + e[0]!.spacing() + e[1]!.spacing();
    const th = x + 2 * w;
    if (this.move(tw, th, move, true, label)) return;

    this.moveTo(e[0]!.spacing());

    // boxes.py compares the edge *objects* with the hinge edges, so this holds
    // only where topEdges passed the top edge through unchanged: a `k` back.
    const hinged = edges[0] === 'i' || edges[0] === 'k';

    // The first pass draws the flex cuts; the second, along the other side,
    // only the plain edge the cuts end at.
    const bend = (flex: 'X' | 'E', l: number): void => {
      if (flex === 'X') (this.getEdge('X') as FlexEdge).call(l, { h: th });
      else this.getEdge('E').call(l);
    };

    (['X', 'E'] as const).forEach((flex, nr) => {
      F.call(h - r);
      if (y - 2 * r > 0.1 * this.thickness) {
        bend(flex, cl);
        F.call(y - 2 * r);
        bend(flex, cl);
      } else {
        bend(flex, 2 * cl + y - 2 * r);
      }
      F.call(h - r);
      if (hinged) {
        // Hinged lids, mimicking ignore_widths.
        this.edgeCorner('e', e[nr]!);
        e[nr]!.call(x + F.startWidth() + F.endWidth());
        this.edgeCorner(e[nr]!, 'e');
      } else {
        this.edgeCorner('F', e[nr]!);
        e[nr]!.call(x);
        this.edgeCorner(e[nr]!, 'F');
      }
    });

    this.move(tw, th, move, false, label);
  }

  render(): void {
    const { x, y, h, topEdge } = this.o;
    const r = Math.min(this.o.radius, y / 2.0, h);

    // Unconditionally, as boxes.py does; `k` shares these settings.
    (this.edges['i']!.settings as HingeSettings).style = 'flush_inset';

    const [t1, t2, t3, t4] = topEdges(this, topEdge);

    this.U(y, h, r, t1, 'right', 'Left');
    this.U(y, h, r, t3, 'up', 'Right');
    this.U(y, h, r, t3, 'left only');
    this.Uwall(y, h, x, r, [t2, t4], 'up', 'Wall');

    drawLid(this, x, y, topEdge);
    // Turned to keep a chest lid aligned with the U, as boxes.py notes.
    this.lid(y, x, topEdge);
  }
}

export const uBox: GeneratorDef = {
  meta: {
    id: 'ubox',
    name: 'U-Box',
    group: 'Box',
    summary: 'A box bent round two rounded bottom corners, with any top',
    description:
      'Front, bottom and back are a single flex-cut panel bent round the two bottom ' +
      'corners, held between two U-shaped sides. The top edge can be left open or ' +
      'closed with any of the usual tops and lids.',
  },
  paramDefaults: addTopEdgeSettings(),
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Depth', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions' },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 100, min: 10, max: 1000, step: 1, group: 'dimensions' },
    {
      key: 'radius',
      kind: 'length',
      label: 'Corner radius',
      unit: 'mm',
      default: 30,
      min: 0,
      max: 500,
      step: 1,
      group: 'dimensions',
      help: 'Radius of the bottom corners. Limited to half the depth and to the height.',
    },
    {
      key: 'top_edge',
      kind: 'edge',
      label: 'Top edge',
      choices: TOP_EDGE_CHOICES,
      default: 'e',
      group: 'top',
      help: 'Straight leaves the box open. Finger joints add a closed top.',
    },
    ...FLEX_PARAMS,
    ...HANDLE_PARAMS,
    // The bent wall and a chest lid share the flex settings, offered once above.
    ...LID_PARAMS.filter((spec) => !spec.key.startsWith('flex_')),
    ...hingeParams(),
    ...cabinetHingeParams(),
    ...slideOnLidParams(),
    ...clickParams(),
    ...STACKABLE_PARAMS,
    ...MOUNTING_PARAMS,
    MOUNTING_SIDE_PARAM,
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new UBox(
      {
        x: n(v, 'x', 100),
        y: n(v, 'y', 100),
        h: n(v, 'h', 100),
        radius: n(v, 'radius', 30),
        topEdge: s(v, 'top_edge', 'e'),
      },
      config,
    ),
};
