/**
 * A sample of every edge type — boxes.py `alledges.py` (class `AllEdges`).
 * Each edge is drawn as a strip with its character and description beside it.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import {
  FLEX_PARAMS,
  HANDLE_EDGE_PARAMS,
  STACKABLE_PARAMS,
  clickParams,
  hingeParams,
  slideOnLidParams,
} from '../params/common';
import type { ParamSpec, ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

/**
 * This port's own edges, which boxes.py does not have (see edges/wedgedtenon.ts).
 * They are left out so the sheet is boxes.py's, edge for edge.
 */
const PORT_ONLY = 'wW';

/** Every edge is on the sheet, so its settings always apply. */
const always = (specs: ParamSpec[]): ParamSpec[] =>
  specs.map(({ showIf: _shown, ...spec }) => spec as ParamSpec);

class AllEdges extends Boxes {
  constructor(
    private x: number,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const { x } = this;
    const t = this.thickness;

    const chars = Object.keys(this.edges).filter((c) => !PORT_ONLY.includes(c));
    // boxes.py sorts each letter's lower case before its upper case, then
    // reverses, so the sheet reads from z at the bottom up to a.
    const key = (c: string) => c.toLowerCase() + (c !== c.toLowerCase() ? c : '');
    chars.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
    chars.reverse();

    this.moveTo(0, 10 * t);

    for (const c of chars) {
      const e = this.edges[c]!;
      this.savedContext(() => {
        this.move(0, 0, '', true);
        this.moveTo(x, 0, 90);
        this.edge(t + e.startWidth());
        this.corner(90);
        e.call(x, { h: 4 * t });
        this.corner(90);
        this.edge(t + e.endWidth());
        // boxes.py labels the strips only with the text beside them. Named
        // before the closing move, which opens the next part.
        this.ctx.nameCurrentPart(`edge ${c}`);
        this.move(0, 0, '');
      });

      this.moveTo(0, 3 * t + e.spacing());
      this.text(`${c} - ${e.description}`);
      this.moveTo(0, 12 * t);
    }
  }
}

export const allEdges: GeneratorDef = {
  meta: {
    id: 'alledges',
    name: 'All Edges',
    group: 'Misc',
    summary: 'A sample strip of every edge type, each with its name',
    description:
      'A reference sheet: one strip per edge character, labelled with the character and what it is. ' +
      'Cut it to see what each edge looks like in your material before choosing one for a box.',
  },
  params: [
    { key: 'x', kind: 'length', label: 'Strip length', unit: 'mm', default: 100, min: 30, max: 500, step: 1, group: 'dimensions' },
    ...always(STACKABLE_PARAMS),
    ...hingeParams(() => true),
    ...slideOnLidParams(() => true),
    ...clickParams(() => true),
    ...FLEX_PARAMS,
    ...always(HANDLE_EDGE_PARAMS),
  ],
  create: (v: ParamValues, config: BoxesConfig) => new AllEdges(n(v, 'x', 100), config),
};
