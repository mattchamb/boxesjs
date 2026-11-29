/**
 * Photo frame — ported from boxes.py `boxes/generators/photoframe.py`
 * (class `PhotoFrame`).
 *
 * Three layers glued into a stack: a base with the photo's outline etched on
 * it, a middle layer of guides forming a pocket open at the top, and a front
 * with the viewing window. Matting and glass slide into the pocket after
 * glue-up. The matting border is the golden one unless given, or follows
 * from the glass when its size is given.
 *
 * boxes.py's middle layer can also be drawn in one piece, but the switch for
 * it is a class attribute that never reaches its argument parser, so the
 * split middle is the only one boxes.py draws. The port draws only that.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { ANNOTATIONS, Color, ETCHING } from '../geom/colors';
import { DOVETAIL_PARAMS, MOUNTING_PARAMS } from '../params/common';
import type { ParamValues } from '../params/schema';
import { b, n, type GeneratorDef } from './types';

/**
 * Python's `f"{x:.Nf}"`. JavaScript's toFixed rounds an exact tie up where
 * Python rounds it to even; the labels hit exact ties at whole millimetres.
 */
function pyFixed(x: number, digits: number): string {
  const scaled = x * 10 ** digits;
  if (Math.abs(scaled % 1) === 0.5) {
    const lo = Math.floor(scaled);
    const even = lo % 2 === 0 ? lo : lo + 1;
    return (even / 10 ** digits).toFixed(digits);
  }
  return x.toFixed(digits);
}
const f0 = (x: number) => pyFixed(x, 0);

interface DimensionInputs {
  x: number;
  y: number;
  goldenMat: boolean;
  mattingWParam: number;
  mattingHParam: number;
  mattingOverlap: number;
  glassW: number;
  glassH: number;
  frameW: number;
  frameOverlap: number;
  splitFront: boolean;
  guideFudge: number;
}

/**
 * boxes.py's `Dimensions` dataclass: every size in the frame, derived from the
 * inputs. Where boxes.py raises on inputs it cannot use, the port collects a
 * problem against the parameter to blame instead, so the form can say what
 * is wrong. `fatal` is set when boxes.py would draw nothing.
 */
class Dimensions {
  readonly problems: { message: string; param: string }[] = [];
  fatal = false;

  constructor(readonly i: DimensionInputs) {
    this.checkMattingParams();
    this.check();
  }

  get photoX() { return this.i.x; }
  get photoY() { return this.i.y; }
  get frameW() { return this.i.frameW; }
  get frameH() { return this.i.frameW; }
  get frameOverlap() { return this.i.frameOverlap; }
  get mattingOverlap() { return this.i.mattingOverlap; }
  get guideFudge() { return this.i.guideFudge; }
  get matHoleX() { return this.photoX - 2 * this.i.mattingOverlap; }
  get matHoleY() { return this.photoY - 2 * this.i.mattingOverlap; }

  /** The border giving a golden ratio of matting-plus-photo area to photo area. */
  get goldenMattingWidth() {
    const phi = (1 + Math.sqrt(5)) / 2;
    const a = 4;
    const x = this.matHoleX;
    const y = this.matHoleY;
    const b = 2 * (x + y);
    const c = -(phi - 1) * x * y;
    const disc = b ** 2 - 4 * a * c;
    return (-b + Math.sqrt(disc)) / (2 * a);
  }

  get fixedGlassSize() { return Boolean(this.i.glassW && this.i.glassH); }

  get mattingW() {
    if (this.fixedGlassSize) return (this.i.glassW - 2 * this.i.frameOverlap - this.matHoleX) / 2;
    if (this.i.goldenMat) return this.goldenMattingWidth;
    return this.i.mattingWParam;
  }

  get mattingH() {
    if (this.fixedGlassSize) return (this.i.glassH - 2 * this.i.frameOverlap - this.matHoleY) / 2;
    if (this.i.goldenMat) return this.goldenMattingWidth;
    return this.i.mattingHParam;
  }

  get matX() { return this.matHoleX + 2 * this.mattingW + 2 * this.i.frameOverlap; }
  get matY() { return this.matHoleY + 2 * this.mattingH + 2 * this.i.frameOverlap; }
  get visibleMatRatio() { return (this.windowX * this.windowY) / (this.matHoleX * this.matHoleY); }
  get pocketX() { return this.matX + this.i.guideFudge; }
  get pocketY() { return this.baseY - this.guideH; }
  get guideW() { return (this.baseX - this.pocketX) / 2; }
  get guideH() { return (this.baseY - this.matY) / 2; }
  get windowX() { return this.matX - this.i.frameOverlap * 2; }
  get windowY() { return this.matY - this.i.frameOverlap * 2; }
  get baseX() { return this.windowX + 2 * this.i.frameW; }
  get baseY() { return this.windowY + 2 * this.frameH; }
  get centreX() { return this.baseX / 2; }
  get centreY() { return this.baseY / 2; }

  private checkMattingParams(): void {
    const whinge = 0.5;
    const { goldenMat, mattingWParam: mw, mattingHParam: mh } = this.i;
    // boxes.py raises on each of these conflicts. The sizes above already
    // settle them (glass first, then golden), so the port warns and draws
    // what those sizes give.
    if (goldenMat && this.fixedGlassSize) {
      this.problems.push({
        param: 'golden_mat',
        message: 'Golden matting and a fixed glass size cannot both be used; the matting is sized to the glass.',
      });
    }
    if (this.fixedGlassSize && (mw || mh)) {
      if (Math.abs(mw - this.mattingW) > whinge || Math.abs(mh - this.mattingH) > whinge) {
        this.problems.push({
          param: 'matting_w',
          message:
            `With a fixed glass size the matting borders follow from it (${pyFixed(this.mattingW, 1)}, ` +
            `${pyFixed(this.mattingH, 1)} mm); set them to zero.`,
        });
      }
    }
    if (goldenMat && (mw || mh)) {
      const g = this.goldenMattingWidth;
      if (Math.abs(mw - g) > whinge || Math.abs(mh - g) > whinge) {
        this.problems.push({
          param: 'matting_w',
          message: `Golden matting sets the borders (${pyFixed(g, 1)} mm); set them to zero or turn golden matting off.`,
        });
      }
    }
  }

  /** boxes.py rejects any negative input field or derived size. */
  private check(): void {
    const values: Record<string, number> = {
      x: this.i.x,
      y: this.i.y,
      matting_w_param: this.i.mattingWParam,
      matting_h_param: this.i.mattingHParam,
      matting_overlap: this.i.mattingOverlap,
      glass_w: this.i.glassW,
      glass_h: this.i.glassH,
      frame_w: this.i.frameW,
      frame_overlap: this.i.frameOverlap,
      guide_fudge: this.i.guideFudge,
      base_x: this.baseX,
      base_y: this.baseY,
      centre_x: this.centreX,
      centre_y: this.centreY,
      golden_matting_width: this.goldenMattingWidth,
      guide_h: this.guideH,
      guide_w: this.guideW,
      mat_hole_x: this.matHoleX,
      mat_hole_y: this.matHoleY,
      mat_x: this.matX,
      mat_y: this.matY,
      matting_h: this.mattingH,
      matting_w: this.mattingW,
      pocket_x: this.pocketX,
      pocket_y: this.pocketY,
      visible_mat_ratio: this.visibleMatRatio,
      window_x: this.windowX,
      window_y: this.windowY,
    };
    const issues = Object.entries(values)
      .filter(([, v]) => v < 0)
      .map(([k]) => k.replace(/_/g, ' '));
    if (issues.length) {
      this.fatal = true;
      this.problems.push({ param: 'x', message: `These sizes come out negative: ${issues.join(', ')}.` });
    }
  }
}

class PhotoFrame extends Boxes {
  private d!: Dimensions;

  constructor(
    private o: DimensionInputs,
    private mountingHoles: number,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    this.d = new Dimensions(this.o);
    for (const p of this.d.problems) this.warn(p.message, p.param);
    if (this.d.fatal) return;
    this.renderBase();
    this.middleSplit();
    if (this.d.i.splitFront) this.frontSplit();
    else this.frontUnsplit();
    this.renderMatting();
    this.renderPhoto();
  }

  private middleSplit(): void {
    const lyr = 'Middle';
    const d = this.d;
    const e = this.makeCompoundEdge(['D', 'e', 'D'], [d.guideW, d.baseX - 2 * d.guideW, d.guideW]);
    const move = 'up';
    this.rectangularWall(d.baseX, d.guideH, ['e', 'e', e, 'e'], { move, label: `${lyr} btm ${f0(d.baseX)}x${f0(d.guideH)}` });
    for (let i = 0; i < 2; i++) {
      this.rectangularWall(d.pocketY, d.guideW, 'edee', { move, label: `${lyr} side ${f0(d.guideW)}x${f0(d.pocketY)}` });
    }
  }

  private renderMatting(): void {
    const d = this.d;
    const label =
      `Matting ${f0(d.matX)}x${f0(d.matY)} - ${f0(d.matHoleX)}x${f0(d.matHoleY)} (ratio ${pyFixed(d.visibleMatRatio, 2)})\n` +
      `Borders ${f0(d.mattingW)}w ${f0(d.mattingH)}h\n` +
      `Overlaps photo ${f0(d.mattingOverlap)}, frame ${f0(d.frameOverlap)}`;
    this.rectangularWall(d.matX, d.matY, 'eeee', {
      callback: [() => this.rectangularHole(d.matX / 2, d.matY / 2, d.matHoleX, d.matHoleY, 0.0)],
      move: 'right',
      label,
    });
  }

  private frontUnsplit(): void {
    const d = this.d;
    const label =
      `Front ${f0(d.baseX)}x${f0(d.baseY)} - ${f0(d.windowX)}x${f0(d.windowY)}\n` +
      `Widths ${f0(d.frameW)}x ${f0(d.frameH)}y ${f0(d.frameOverlap)} overlap`;
    this.rectangularWall(d.baseX, d.baseY, 'eeee', {
      callback: [() => this.rectangularHole(d.centreX, d.centreY, d.windowX, d.windowY)],
      move: 'up',
      label,
    });
  }

  private frontSplit(): void {
    const lyr = 'Front';
    const d = this.d;
    const hypoH = Math.sqrt(2 * d.frameH ** 2);
    const hypoW = Math.sqrt(2 * d.frameW ** 2);

    const tops = [d.baseX, 90 + 45, hypoH, 90 - 45, d.baseX - 2 * d.frameH, 90 - 45, hypoH, null];
    const sides = [d.baseY, 90 + 45, hypoW, 90 - 45, d.baseY - 2 * d.frameW, 90 - 45, hypoW, null];

    for (const bit of ['top', 'btm']) {
      this.polygonWall(tops, { edge: 'eded', move: 'up', label: `${lyr} ${bit} ${f0(d.baseX)}x${f0(d.frameH)}` });
    }
    for (const bit of ['L', 'R']) {
      this.polygonWall(sides, { edge: 'eDeD', move: 'up', label: `${lyr} side ${bit} ${f0(d.frameW)}x${f0(d.baseY)}` });
    }
  }

  private renderBase(): void {
    const d = this.d;
    const label = `Base ${f0(d.baseX)}x${f0(d.baseY)} for photo ${f0(d.photoX)}x${f0(d.photoY)}`;
    this.rectangularWall(d.baseX, d.baseY, this.mountingHoles ? 'eeGe' : 'eeee', {
      callback: [() => this.photoRegistrationRectangle(), null, null, null],
      move: 'up',
      label,
    });
  }

  private photoRegistrationRectangle(): void {
    const d = this.d;
    this.setSourceColor(ETCHING);
    this.rectangularEtching(d.centreX, d.centreY, d.photoX, d.photoY);
    this.ctx.stroke();
  }

  /** `rectangularHole` without the kerf; boxes.py's copy of GridfinityTrayLayout's. */
  private rectangularEtching(x: number, y: number, dx: number, dy: number, r = 0.0, centerX = true, centerY = true): void {
    r = Math.min(r, dx / 2.0, dy / 2.0);
    const xStart = centerX ? x : x + dx / 2.0;
    const yStart = centerY ? y - dy / 2.0 : y;
    this.moveTo(xStart, yStart, 180);
    this.edge(dx / 2.0 - r);
    for (const l of [dy, dx, dy, dx / 2.0 + r]) {
      this.corner(-90, r);
      this.edge(l - 2 * r);
    }
  }

  private renderPhoto(): void {
    const d = this.d;
    this.setSourceColor(ANNOTATIONS);
    this.rectangularWall(d.photoX, d.photoY, 'eeee', { label: `Photo ${f0(d.photoX)}x${f0(d.photoY)}`, move: 'up' });
    this.setSourceColor(Color.BLACK);
  }
}

const len = (key: string, label: string, def: number, max: number, help?: string) => ({
  key,
  kind: 'length' as const,
  label,
  unit: 'mm',
  default: def,
  min: 0,
  max,
  step: 0.5,
  group: 'dimensions' as const,
  ...(help ? { help } : {}),
});

export const photoFrame: GeneratorDef = {
  meta: {
    id: 'photoframe',
    name: 'Photo Frame',
    group: 'Misc',
    summary: 'Three-layer photo frame with a slot to slide matting and glass in after glue-up',
    description:
      'Set the width and height to the artwork itself, inside any border. The matting hole is smaller ' +
      'than the photo by the overlap, so the photo cannot fall through. With no glass size given, the ' +
      'matting border is worked out so the matting and photo together have the golden ratio of areas ' +
      'to the photo alone; give the size of a piece of glass or acrylic you already have instead, and ' +
      'the matting is sized to fit it. The front can be split into four mitred strips joined by ' +
      'dovetails to save material, and the base can take keyhole mounting holes for hanging.',
  },
  // boxes.py's own: three keyholes sized for 8-gauge screws, and small dovetails.
  paramDefaults: { mount_num: 3, mount_d_head: 8.0, mount_d_shaft: 4.0, dt_size: 2.0, dt_depth: 1.0 },
  params: [
    { ...len('x', 'Photo width', 100, 1000, 'The artwork itself, not including any border.'), min: 20 },
    { ...len('y', 'Photo height', 150, 1000, 'The artwork itself, not including any border.'), min: 20 },
    {
      key: 'golden_mat',
      kind: 'bool',
      label: 'Golden matting',
      default: true,
      group: 'dimensions',
      help: 'Size the matting border by the golden ratio of areas. Turn off to give the border or the glass size.',
    },
    len('matting_w', 'Matting border at the sides', 0, 300),
    len('matting_h', 'Matting border at top and bottom', 0, 300),
    len('matting_overlap', 'Matting overlap of the photo', 2, 20, 'About 2 mm if the photo has a border, 5 mm if not.'),
    len('glass_w', 'Glass width', 0, 1000, 'Size of a pre-cut glass or acrylic. Zero to work it out from the photo.'),
    len('glass_h', 'Glass height', 0, 1000),
    { ...len('frame_w', 'Frame width', 20, 200, 'Width of the frame border around the matting.'), min: 10 },
    len('guide_fudge', 'Pocket clearance', 2, 20, 'Extra width in the pocket to help slide the matting and glass in.'),
    len('frame_overlap', 'Frame overlap', 5, 15, 'How far the front overlaps the matting and glass to hold them.'),
    {
      key: 'split_front',
      kind: 'bool',
      label: 'Split front',
      default: true,
      group: 'dimensions',
      help: 'Cut the front as four dovetailed strips to save material.',
    },
    ...DOVETAIL_PARAMS.map((spec) => ({ ...spec, showIf: undefined })),
    ...MOUNTING_PARAMS.map((spec) => ({
      ...spec,
      ...(spec.key === 'mount_num' ? { min: 0, help: 'Keyholes along the top of the base. Zero leaves them off.' } : {}),
      showIf: spec.key === 'mount_num' ? undefined : (v: ParamValues) => v['mount_num'] !== 0,
    })),
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new PhotoFrame(
      {
        x: n(v, 'x', 100),
        y: n(v, 'y', 150),
        goldenMat: b(v, 'golden_mat', true),
        mattingWParam: n(v, 'matting_w', 0),
        mattingHParam: n(v, 'matting_h', 0),
        mattingOverlap: n(v, 'matting_overlap', 2),
        glassW: n(v, 'glass_w', 0),
        glassH: n(v, 'glass_h', 0),
        frameW: n(v, 'frame_w', 20),
        frameOverlap: n(v, 'frame_overlap', 5),
        splitFront: b(v, 'split_front', true),
        guideFudge: n(v, 'guide_fudge', 2),
      },
      n(v, 'mount_num', 3),
      config,
    ),
};
