/**
 * Shadowbox — ported from boxes.py `boxes/generators/shadowbox.py`
 * (class `Shadowbox`, a `_TopEdge` subclass).
 *
 * The frame for a lightbox of stacked paper cutouts: a pair of thin frames per
 * paper layer, dovetailed together at the corners, a mitred faceplate, the
 * case sides, a holder for an LED strip and a back.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { DOVETAIL_PARAMS } from '../params/common';
import type { ParamSpec, ParamValues } from '../params/schema';
import { drawLid } from '../topedge';
import { b, n, s, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

/** boxes.py's `ArgparseEdgeType("eEfFh")`; every one of them is ported. */
const BACK_EDGES = 'eEfFh';

interface ShadowboxOptions {
  x: number;
  y: number;
  layers: number;
  framewidth: number;
  frameheight: number;
  extraheight: number;
  casejoinery: boolean;
  backEdge: string;
}

class Shadowbox extends Boxes {
  constructor(
    private o: ShadowboxOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const { x, y, extraheight, frameheight, framewidth, casejoinery, layers, backEdge } = this.o;
    const t = this.thickness;
    const height = layers * t + extraheight;

    // Inner frames: two per layer, the horizontal bars dovetailed into the
    // vertical ones.
    for (let i = 0; i < 2 * layers; i++) {
      this.polygonWall(
        [x, 90, frameheight, 90, framewidth, 0, x - framewidth * 2, 0, framewidth, 90, frameheight, 90],
        { edge: 'eeDeDe', move: 'up', label: 'frame bar' },
      );
    }
    for (let i = 0; i < 2 * layers; i++) {
      this.rectangularWall(y - frameheight * 2, framewidth, 'eded', { move: 'up', label: 'frame side' });
    }

    // Faceplate: four mitred strips, finger-jointed to the case sides only
    // when `casejoinery` is on.
    const hypotenuse = Math.sqrt((frameheight + t) ** 2 + (framewidth + t) ** 2);
    const angle = Math.acos((framewidth + t) / hypotenuse) / DEG;
    const edgetypes = casejoinery ? 'eFeeee' : 'eeeeee';

    const vframePoly = [
      t, 0, y, 0, t, 90 + angle,
      hypotenuse, 90 - angle,
      y - frameheight * 2, 90 - angle,
      hypotenuse, 90 + angle,
    ];
    const hframePoly = [
      t, 0, x, 0, t, 180 - angle,
      hypotenuse, angle,
      x - framewidth * 2, angle,
      hypotenuse, 180 - angle,
    ];

    this.polygonWall(vframePoly, { edge: edgetypes, move: 'up', label: 'faceplate side' });
    this.polygonWall(vframePoly, { edge: edgetypes, move: 'up', label: 'faceplate side' });
    this.polygonWall(hframePoly, { edge: edgetypes, move: 'up', label: 'faceplate bar' });
    this.polygonWall(hframePoly, { edge: edgetypes, move: 'up', label: 'faceplate bar' });

    // Case sides.
    const topEdge = casejoinery ? 'f' : 'e';
    this.rectangularWall(x, height, `${backEdge}f${topEdge}f`, { move: 'up', label: 'case bottom' });
    this.rectangularWall(x, height, `${backEdge}f${topEdge}f`, { move: 'up', label: 'case top' });
    this.rectangularWall(y, height, `${backEdge}F${topEdge}F`, { move: 'up', label: 'case side' });
    this.rectangularWall(y, height, `${backEdge}F${topEdge}F`, { move: 'up', label: 'case side' });

    // LED strip holder.
    this.rectangularWall(x - 2 * t, 10, 'efef', { move: 'up', label: 'LED holder' });
    this.rectangularWall(x - 2 * t, 10, 'efef', { move: 'up', label: 'LED holder' });
    this.rectangularWall(y - 2 * t, 10, 'eFeF', { move: 'up', label: 'LED holder' });
    this.rectangularWall(y - 2 * t, 10, 'eFeF', { move: 'up', label: 'LED holder' });

    // The back is the box's lid, in `_TopEdge` terms.
    drawLid(this, x, y, backEdge);
  }
}

// The frames always use dovetails, whatever the back edge is, so the
// dovetail tuning is always shown.
const dovetailParams: ParamSpec[] = DOVETAIL_PARAMS.map((spec) => {
  const { showIf: _showIf, ...rest } = spec;
  return rest as ParamSpec;
});

export const shadowbox: GeneratorDef = {
  meta: {
    id: 'shadowbox',
    name: 'Shadowbox',
    group: 'Misc',
    summary: 'The frame and spacers for a backlit paper-cutout shadowbox',
    description:
      'The frame needed to build a shadowbox, or lightbox, from layers of paper ' +
      'cutouts. Each paper layer sits between two thin dovetailed frames; a ' +
      'mitred faceplate covers the front, and a holder inside the case takes an ' +
      'LED strip to light it from behind.',
  },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 200, min: 50, max: 1000, step: 1, group: 'dimensions', help: 'Inside width of the case, the size of the paper layers.' },
    { key: 'y', kind: 'length', label: 'Height', unit: 'mm', default: 260, min: 50, max: 1000, step: 1, group: 'dimensions', help: 'Inside height of the case.' },
    {
      key: 'layers',
      kind: 'number',
      label: 'Paper layers',
      default: 7,
      min: 1,
      max: 30,
      step: 1,
      integer: true,
      group: 'dimensions',
      help: "The number of paper layers; don't forget the blank back layer.",
    },
    { key: 'framewidth', kind: 'length', label: 'Frame width', unit: 'mm', default: 10, min: 3, max: 100, step: 0.5, group: 'dimensions', help: 'Width of the side bars of the paper layer frames.' },
    { key: 'frameheight', kind: 'length', label: 'Frame height', unit: 'mm', default: 10, min: 3, max: 100, step: 0.5, group: 'dimensions', help: 'Width of the top and bottom bars of the paper layer frames.' },
    {
      key: 'extraheight',
      kind: 'length',
      label: 'Extra depth',
      unit: 'mm',
      default: 20,
      min: 0,
      max: 200,
      step: 1,
      group: 'dimensions',
      help: 'Added to the frames: the paper itself, play between frames, the LED strip, battery and wiring.',
    },
    {
      key: 'casejoinery',
      kind: 'bool',
      label: 'Join sides to faceplate',
      default: true,
      group: 'joints',
      help: 'Finger joints between the case sides and the faceplate. Turn off to join fancy wood by hand.',
    },
    {
      key: 'back_edge',
      kind: 'edge',
      label: 'Back edge',
      choices: BACK_EDGES,
      default: 'e',
      group: 'top',
      help: 'How the back attaches to the case. Straight leaves it open.',
    },
    ...dovetailParams,
  ],
  paramDefaults: { dt_angle: 10, dt_depth: 1.5, dt_radius: 0.1, dt_size: 1 },
  create: (v: ParamValues, config: BoxesConfig) =>
    new Shadowbox(
      {
        x: n(v, 'x', 200),
        y: n(v, 'y', 260),
        layers: Math.round(n(v, 'layers', 7)),
        framewidth: n(v, 'framewidth', 10),
        frameheight: n(v, 'frameheight', 10),
        extraheight: n(v, 'extraheight', 20),
        casejoinery: b(v, 'casejoinery', true),
        backEdge: s(v, 'back_edge', 'e'),
      },
      config,
    ),
};
