/**
 * Stevenson screen box — ported from boxes.py
 * `boxes/generators/stevensonscreenbox.py` (class `StevensonScreenBox`).
 *
 * A louvred box for a small weather station: the front and back are rows of
 * slats angled like a Stevenson screen, so air passes and sun and rain do not.
 * The roof slopes towards the front; each side carries finger holes for the
 * slats, the bottom and a pair of brackets inside.
 *
 * boxes.py builds this with numpy, but only for `sin`, `cos` and `radians`.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { ETCHING } from '../geom/colors';
import type { ParamValues } from '../params/schema';
import { n, s, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

/**
 * `StevensonScreenSettings`' class defaults. The generator registers them as
 * `--slat_angle`, `--slat_overlap` and `--slat_depth`, but then reads the
 * class dictionaries `absolute_params` / `relative_params` rather than the
 * parsed values, so whatever is passed, boxes.py draws with these. They are
 * not offered here, since changing them would change nothing.
 */
const SLAT_ANGLE = 45.0;
const SLAT_OVERLAP = 0.1;
/** In multiples of thickness. */
const SLAT_DEPTH = 7.0;

const ROOF_TOPS = ['finger joints', 'glued'] as const;
type RoofTop = (typeof ROOF_TOPS)[number];

interface SlatGeometry {
  reducedDepth: number;
  pitch: number;
  n: number;
  h: number;
}

/**
 * Python's float `//`, which is computed from `fmod` and can differ from
 * `Math.floor(a / b)` when the quotient rounds up to a whole number.
 */
function pyFloorDiv(a: number, b: number): number {
  let mod = a % b;
  let div = (a - mod) / b;
  if (mod && (b < 0) !== (mod < 0)) {
    mod += b;
    div -= 1.0;
  }
  if (!div) return 0 * Math.sign(a / b);
  let floordiv = Math.floor(div);
  if (div - floordiv > 0.5) floordiv += 1.0;
  return floordiv;
}

interface StevensonScreenBoxOptions {
  x: number;
  y: number;
  h: number;
  bottomWidth: number;
  topSlope: number;
  roofTop: RoofTop;
}

class StevensonScreenBox extends Boxes {
  constructor(
    private o: StevensonScreenBoxOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private get frontH(): number {
    return this.o.h + this.o.x * Math.sin(this.o.topSlope * DEG);
  }

  private calculateSlatGeometry(maxH: number): SlatGeometry {
    const t = this.thickness;
    const angle = SLAT_ANGLE * DEG;
    const depth = SLAT_DEPTH * t;

    // The bounding box of a slat at its angle...
    const bboxH = t * Math.cos(angle) + depth * Math.sin(angle);
    const bboxW = t * Math.sin(angle) + depth * Math.cos(angle);

    // ...sets the pitch, once shrunk by the overlap.
    const pitch = bboxH * (1 - SLAT_OVERLAP);
    const n = pyFloorDiv(maxH - bboxH, pitch) + 1;

    return {
      reducedDepth: bboxW,
      n: Math.trunc(n),
      pitch,
      // Height on the outside, including the gap at the top.
      h: n * pitch,
    };
  }

  /** Holes mounting the slats to a side, with the slats' fronts at x = 0. `@restore` upstream. */
  private slatFingerHoles(slats: SlatGeometry): void {
    this.withRestore(() => {
      const t = this.thickness;
      const depth = SLAT_DEPTH * t;
      for (let i = 0; i < slats.n; i++) {
        this.savedContext(() => {
          this.moveTo(t, i * slats.pitch, SLAT_ANGLE);
          this.fingerHolesAt(0, t / 2, depth, 0);
        });
      }
    });
  }

  /** Etched fold line along a glued roof's overhang. `@restore` upstream. */
  private roofCB = (): void => {
    this.withRestore(() => {
      this.ctx.stroke();
      this.setSourceColor(ETCHING);
      this.moveTo(this.thickness, this.thickness, 90);
      this.edge(this.o.x / Math.cos(this.o.topSlope * DEG));
      this.ctx.stroke();
    });
  };

  render(): void {
    const { x, y, h, bottomWidth, topSlope } = this.o;
    const t = this.thickness;
    const slope = topSlope * DEG;
    const h1 = this.frontH;

    // Vertical walls at the top of the screen take up any slack. They are
    // inset by 1.5 t, so finger holes can hold them.
    const minVertical = t * 2;
    const frontH = h1 - Math.sin(slope) * 2 * t - t;
    const backH = h;
    const frontSlats = this.calculateSlatGeometry(frontH - minVertical);
    const backSlats = this.calculateSlatGeometry(backH - minVertical);

    const sideCB = (): void => {
      this.fingerHolesAt((x - bottomWidth) / 2, 2.5 * t, bottomWidth, 0);
      this.fingerHolesAt(x / 2, 3 * t, 3 * t, 90);
      this.slatFingerHoles(backSlats);
      this.moveTo(x, 0);
      this.ctx.scale(-1, 1);
      this.slatFingerHoles(frontSlats);
    };

    const sideTopCB = (): void => {
      const l = frontH - frontSlats.h;
      this.fingerHolesAt(Math.sin(slope) * l + t, 0, l, 90);
      this.fingerHolesAt(x / Math.cos(slope) - t, 0, backH - backSlats.h, 90);
    };

    this.savedContext(() => {
      const sideEdges = this.o.roofTop === 'finger joints' ? 'eefe' : 'eeee';
      this.trapezoidWall(x, h, h1, sideEdges, { move: 'up', label: 'left', callback: [sideCB, null, sideTopCB] });
      this.trapezoidWall(x, h, h1, sideEdges, { move: 'mirror up', label: 'right', callback: [sideCB, null, sideTopCB] });

      const bottomHoles = (): void => {
        this.rectangularHole(bottomWidth / 2, 1.5 * t, 1.1 * t, 1.1 * t);
        this.hole(1.5 * t, 1.5 * t, 0, 2);
        this.hole(bottomWidth - 1.5 * t, 1.5 * t, 0, 2);
      };
      this.rectangularWall(bottomWidth, y, 'eeee', {
        callback: [bottomHoles, null, bottomHoles, null],
        move: 'up',
        label: 'bottom',
      });

      // boxes.py leaves the brackets and clips unlabelled; every part needs a name here.
      for (let i = 0; i < 2; i++) {
        this.polygonWall(
          [bottomWidth, 90, 1.5 * t, [90, 1.5 * t], bottomWidth - 3 * t, [90, 1.5 * t], 1.5 * t, 90],
          {
            edge: 'feee',
            callback: [
              () => {
                this.rectangularHole(bottomWidth / 2, 1.5 * t, t, t);
                this.hole(1.5 * t, 1.5 * t, 0, 3);
                this.hole(bottomWidth - 1.5 * t, 1.5 * t, 0, 3);
              },
            ],
            move: 'up',
            label: 'bracket',
          },
        );
      }
      for (let i = 0; i < 2; i++) {
        this.polygonWall(
          [3 * t, 90, t, 45, 2 * 2 ** 0.5 * t, 45, t, 90, t, -90, 1.5 * t, [180, 0.5 * t], 1.5 * t, -90, t, 90],
          { edge: 'f' + 'e'.repeat(10), move: 'right', label: 'clip' },
        );
      }
    });

    this.rectangularWall(x, y, 'fefe', { move: 'right only', label: 'invisible' });

    this.savedContext(() => {
      const slatD = SLAT_DEPTH * t;
      for (let i = 0; i < frontSlats.n; i++) {
        this.rectangularWall(y, slatD, 'efef', { move: 'up', label: 'front slat' });
      }
      for (let i = 0; i < backSlats.n; i++) {
        this.rectangularWall(y, slatD, 'efef', { move: 'up', label: 'back slat' });
      }

      // The tops of the front and back, above the slats.
      this.rectangularWall(y, frontH - frontSlats.h, 'efef', { move: 'up', label: 'front' });
      this.rectangularWall(y, backH - backSlats.h, 'efef', { move: 'up', label: 'back' });

      if (this.o.roofTop === 'finger joints') {
        this.flangedWall(y, x / Math.cos(slope), 'eFeF', { flanges: [t, t, t, t], r: t, move: 'up', label: 'top' });
      } else {
        this.flangedWall(y, x / Math.cos(slope), 'eEeE', {
          flanges: [t, t, t, t],
          r: t,
          callback: [this.roofCB, null, this.roofCB],
          move: 'up',
          label: 'top',
        });
      }
    });
  }
}

export const stevensonScreenBox: GeneratorDef = {
  meta: {
    id: 'stevensonscreenbox',
    name: 'Stevenson Screen Box',
    group: 'Box',
    summary: 'A louvred box to shelter a small weather station',
    description:
      'A box with Stevenson screens front and back: rows of angled slats that ' +
      'let air through while keeping sun and rain off the sensors inside. The ' +
      'roof slopes down towards the front, and a bottom on brackets carries ' +
      'the station.',
  },
  params: [
    { key: 'x', kind: 'length', label: 'Depth', unit: 'mm', default: 100, min: 40, max: 500, step: 1, group: 'dimensions', help: 'Front to back, inside.' },
    { key: 'y', kind: 'length', label: 'Width', unit: 'mm', default: 100, min: 20, max: 500, step: 1, group: 'dimensions', help: 'Length of the slats.' },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 100, min: 40, max: 500, step: 1, group: 'dimensions', help: 'At the back, where the roof is lowest.' },
    {
      key: 'bottom_width',
      kind: 'length',
      label: 'Bottom width',
      unit: 'mm',
      default: 50,
      min: 10,
      max: 500,
      step: 1,
      group: 'dimensions',
      help: 'Front to back. The bottom sits centred between the screens.',
    },
    { key: 'top_slope', kind: 'number', label: 'Roof slope', unit: '°', default: 6, min: 0, max: 30, step: 0.5, group: 'top' },
    {
      key: 'roof_top',
      kind: 'enum',
      label: 'Roof',
      default: 'finger joints',
      choices: [
        { value: 'finger joints', label: 'Finger joints' },
        { value: 'glued', label: 'Glued', help: 'The roof sits on the sides, with its overlap etched.' },
      ],
      group: 'top',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new StevensonScreenBox(
      {
        x: n(v, 'x', 100),
        y: n(v, 'y', 100),
        h: n(v, 'h', 100),
        bottomWidth: n(v, 'bottom_width', 50),
        topSlope: n(v, 'top_slope', 6),
        roofTop: s(v, 'roof_top', 'finger joints') as RoofTop,
      },
      config,
    ),
};
