/**
 * Engraving frame — ported from boxes.py `boxes/generators/engravingframe.py`
 * (class `EngravingFrame`).
 *
 * A picture frame for an engraved plate: a front frame (and an optional cover
 * plate glued over it to hide the joints), a back plate, and sides and a
 * bottom that hold the plate between them, open at the top so it slides in.
 * An optional back support lets it stand.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { ANNOTATIONS } from '../geom/colors';
import type { ParamValues } from '../params/schema';
import { b, n, type GeneratorDef } from './types';

interface EngravingFrameOptions {
  EngravingWidth: number;
  EngravingHeight: number;
  EngravingThickness: number;
  Margin: number;
  FrameThickness: number;
  FrameOuterCornersRadius: number;
  FrameInnerCornersRadius: number;
  AddCoveringFrontPlate: boolean;
  AddDummyFingers: boolean;
  BackSupportAngle: number;
}

class EngravingFrame extends Boxes {
  /** Back support angle in radians. */
  private a = 0;
  /** The shorter side of the slot the plate sits in. */
  private L = 0;
  /** Height of the back support's vertical plate. */
  private H = 0;

  constructor(
    private o: EngravingFrameOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private backplate(move: string, label: string): void {
    const { EngravingWidth: W, EngravingHeight: H, Margin: M } = this.o;
    const t = this.thickness;
    if (this.move(W + M + t * 6, H + M + t * 6, move, true)) return;

    // plate
    this.moveTo(t);
    this.polyline(t, 90, t, -90);
    this.getEdge('F').call(W + t * 2 + M);
    this.polyline(0, -90, t, 90, t, 90, t, -90, t, 90, t, 90, t, -90);
    this.getEdge('F').call(H + t * 2 + M);
    this.polyline(
      0, -90, t, 90, t, 90, t, -90, t, 90, t, 90,
      t, -90, W + t * 2 + M, -90, t, 90, t, 90,
      t, -90, t, 90, t, 90, t, -90,
    );
    this.getEdge('F').call(H + t * 2 + M);
    this.polyline(0, -90, t, 90, t, 90, t, -90, t, 90);

    this.move(W + M + t * 6, H + M + t * 6, move, false, label);
  }

  private frameplate(isCoverPlate: boolean, move: string, label: string): void {
    const { EngravingWidth: W, EngravingHeight: H, Margin: M, FrameThickness: F } = this.o;
    const R = this.o.FrameOuterCornersRadius;
    const t = this.thickness;
    if (this.move(W + F * 2, H + F * 2, move, true)) return;

    // central hole
    this.rectangularHole(F + W / 2, F + H / 2, W, H, this.o.FrameInnerCornersRadius);

    // finger holes
    if (!isCoverPlate) {
      this.fingerHolesAt(F - t - M / 2, F - M / 2 - t * 1.5, W + t * 2 + M, 0);
      this.fingerHolesAt(F - M / 2 - t * 1.5, F - t - M / 2, H + t * 2 + M, 90);
      this.fingerHolesAt(F + W + M / 2 + t * 1.5, F - t - M / 2, H + t * 2 + M, 90);
      if (this.o.AddDummyFingers) {
        this.fingerHolesAt(F - t - M / 2, F + H + M / 2 + t * 1.5, W + t * 2 + M, 0);
      }
    }

    // plate
    this.moveTo(R);
    this.polyline(
      W + F * 2 - R * 2, [90, R],
      H + F * 2 - R * 2, [90, R],
      W + F * 2 - R * 2, [90, R],
      H + F * 2 - R * 2, [90, R],
    );

    this.move(W + F * 2, H + F * 2, move, false, label);
  }

  private engravingPlate(move: string, label: string): void {
    const { EngravingWidth: W, EngravingHeight: H } = this.o;
    const t = this.thickness;
    if (this.move(W + t * 2, H + t * 2, move, true)) return;

    // engraving area
    this.rectangularHole(t, t, W, H, 0, false, false, ANNOTATIONS);

    // plate
    this.moveTo(t);
    this.polyline(W, [90, t], H, [90, t], W, [90, t], H, [90, t]);

    this.move(W + t * 2, H + t * 2, move, false, label);
  }

  private supportFoot(move: string, label: string): void {
    const t = this.thickness;
    const run = this.H * Math.tan(this.a);
    if (this.move(run + t * 4, t * 5, move, true)) return;
    this.fingerHolesAt(t * 0, t * 2.5, run + t * 2, 0);

    this.polyline(run + t * 4, [90, t], t * 3, [90, t], run + t * 4, [90, t], t * 3, [90, t]);

    this.move(run + t * 4, t * 5, move, false, label);
  }

  private supportHorizontalPlate(move: string, label: string): void {
    const t = this.thickness;
    const M = this.o.Margin;
    const run = this.L * Math.tan(this.a);
    if (this.move(run + t * 2 + M, t * 3, move, true)) return;

    this.rectangularHole(t * 1.5, t * 1.5, t + M, t + M);

    this.polyline(
      run + t * 2 + M, 90, t + this.burn / 2, 90,
      run / 2, -90, t - this.burn, -90, run / 2, 90,
      t + this.burn / 2, 90, run + t * 2 + M, 90,
      t * 3, 90,
    );

    this.move(run + t * 2 + M, t * 3, move, false, label);
  }

  private supportVerticalPlate(move: string, label: string): void {
    const t = this.thickness;
    const { a, L, H } = this;
    const angle = this.o.BackSupportAngle;
    if (this.move(H / Math.cos(a), H * Math.tan(a) + t * 2, move, true)) return;

    this.polyline(
      L + this.burn / 2, 90, (L * Math.tan(a)) / 2, -90, t - this.burn, -90, (L * Math.tan(a)) / 2, 90,
      t + H * Math.tan(a) * Math.sin(a) + this.burn / 2, 90 + angle,
    );
    this.getEdge('f').call(H * Math.tan(a) + t * 2);
    this.polyline(
      0, 90, t * 3 + this.burn / 2, 90, t, -90, t - this.burn, -90, t, 90,
      H - t * 7 + this.burn, 90, t, -90, t - this.burn, -90, t, 90, t + this.burn / 2,
      [90, t], t, 90 - angle,
    );

    this.move(H / Math.cos(a), H * Math.tan(a) + t * 2, move, false, label);
  }

  private supportVerticalSpacer(length: number, move: string, label: string): void {
    const t = this.thickness;
    const M = this.o.Margin;
    if (this.move(length + M + t * 6, t * 2, move, true)) return;

    this.polyline(
      length + M + t * 6, [180, t], t + this.burn / 2, 90, t, -90,
      t - this.burn, -90, t, 90, length + M + t * 2 + this.burn, 90,
      t, -90, t - this.burn, -90, t, 90, t + this.burn / 2,
      [180, t],
    );

    this.move(length + M + t * 6, t * 2, move, false, label);
  }

  render(): void {
    const o = this.o;
    const t = this.thickness;
    this.a = (o.BackSupportAngle * Math.PI) / 180;
    this.L = Math.min(o.EngravingWidth + t * 3, o.EngravingHeight + t * 3);
    this.H = (2 * t + this.L) / Math.cos(this.a);

    // optional cover plate
    if (o.AddCoveringFrontPlate) {
      this.frameplate(true, 'up', 'frame cover');
    }

    // front plate
    this.frameplate(false, 'up', 'frame plate');
    if (o.AddDummyFingers) {
      this.rectangularWall(o.EngravingWidth + t * 2, 0, 'eefe', { move: 'up', label: 'dummy fingers' });
    }

    // back plate
    this.backplate('up', 'back plate');

    // side plates
    const sideLength = o.EngravingHeight + t * 2 + o.Margin;
    const slot = o.EngravingThickness + o.Margin;
    this.rectangularWall(sideLength, slot, 'fEfE', { move: 'up', label: 'side' });
    this.rectangularWall(sideLength, slot, 'fEfE', { move: 'mirror up', label: 'side' });

    // bottom plate
    this.rectangularWall(o.EngravingWidth + t * 2 + o.Margin, slot, 'fefe', { move: 'up', label: 'bottom' });

    // engraving plate
    this.engravingPlate('up', 'engraving plate');

    if (o.BackSupportAngle > 0) {
      // back support feet
      this.supportFoot('up', 'foot');
      this.supportFoot('up', 'foot');

      // back support horizontal plates
      this.supportHorizontalPlate('up', 'support horizontal');
      this.supportHorizontalPlate('up', 'support horizontal');

      // back support vertical plates
      this.supportVerticalPlate('up', 'support vertical');
      this.supportVerticalPlate('up', 'support vertical');

      // horizontal spacers
      this.supportVerticalSpacer(o.EngravingWidth, 'up', 'spacer width');
      this.supportVerticalSpacer(o.EngravingWidth, 'up', 'spacer width');
      this.supportVerticalSpacer(o.EngravingHeight, 'up', 'spacer height');
      this.supportVerticalSpacer(o.EngravingHeight, 'up', 'spacer height');
    }
  }
}

export const engravingFrame: GeneratorDef = {
  meta: {
    id: 'engravingframe',
    name: 'Engraving Frame',
    group: 'Box',
    summary: 'Frame for an engraved plate, standing or hanging',
    description:
      'The plate slides in from the top between the sides and the bottom, ' +
      'behind a front frame. Works standing or hanging, in portrait or ' +
      'landscape. The cover plate is glued over the front frame to hide the ' +
      'finger joints.',
  },
  params: [
    { key: 'EngravingWidth', kind: 'length', label: 'Engraving width', unit: 'mm', default: 100, min: 20, max: 600, step: 1, group: 'dimensions', help: 'Of the visible part of the engraving.' },
    { key: 'EngravingHeight', kind: 'length', label: 'Engraving height', unit: 'mm', default: 100, min: 20, max: 600, step: 1, group: 'dimensions', help: 'Of the visible part of the engraving.' },
    { key: 'EngravingThickness', kind: 'length', label: 'Engraving thickness', unit: 'mm', default: 5, min: 0.5, max: 30, step: 0.1, group: 'dimensions', help: 'Of the plate, plus any acrylic window in front of it.' },
    { key: 'Margin', kind: 'length', label: 'Margin', unit: 'mm', default: 1, min: 0, max: 10, step: 0.1, group: 'dimensions', help: 'Play for sliding the plate in.' },
    { key: 'FrameThickness', kind: 'length', label: 'Frame width', unit: 'mm', default: 20, min: 10, max: 100, step: 1, group: 'dimensions' },
    { key: 'FrameOuterCornersRadius', kind: 'length', label: 'Outer corner radius', unit: 'mm', default: 5, min: 0, max: 50, step: 0.5, group: 'dimensions' },
    { key: 'FrameInnerCornersRadius', kind: 'length', label: 'Inner corner radius', unit: 'mm', default: 5, min: 0, max: 50, step: 0.5, group: 'dimensions' },
    { key: 'AddCoveringFrontPlate', kind: 'bool', label: 'Cover plate', default: true, group: 'dimensions', help: 'Glued over the front frame, hiding the finger joints.' },
    { key: 'AddDummyFingers', kind: 'bool', label: 'Dummy fingers', default: false, group: 'dimensions', help: 'Finger slots and a strip of plugs along the top of the front frame too, so it looks the same all round without a cover plate.' },
    { key: 'BackSupportAngle', kind: 'number', label: 'Back support angle', unit: '°', default: 10, min: 0, max: 45, step: 1, group: 'dimensions', help: 'How far the frame leans back when standing; 0 leaves the support out, for hanging.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new EngravingFrame(
      {
        EngravingWidth: n(v, 'EngravingWidth', 100),
        EngravingHeight: n(v, 'EngravingHeight', 100),
        EngravingThickness: n(v, 'EngravingThickness', 5),
        Margin: n(v, 'Margin', 1),
        FrameThickness: n(v, 'FrameThickness', 20),
        FrameOuterCornersRadius: n(v, 'FrameOuterCornersRadius', 5),
        FrameInnerCornersRadius: n(v, 'FrameInnerCornersRadius', 5),
        AddCoveringFrontPlate: b(v, 'AddCoveringFrontPlate', true),
        AddDummyFingers: b(v, 'AddDummyFingers', false),
        BackSupportAngle: n(v, 'BackSupportAngle', 10),
      },
      config,
    ),
};
