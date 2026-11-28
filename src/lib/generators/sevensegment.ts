/**
 * Seven-segment digits — ported from boxes.py
 * `boxes/generators/sevensegment.py` (class `SevenSegmentPattern`) and
 * `boxes/generators/sevensegmentclock.py` (class `SevenSegmentClock`).
 *
 * The seven segments of a digit cut as holes, the finger holes for the walls
 * that separate them, and those walls. Meant for an LED strip wound on its
 * side through every segment in an S. The clock is four such digits and a
 * colon in a box, and subclasses the pattern for its drawing methods, as in
 * boxes.py.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamValues } from '../params/schema';
import { b, n, type GeneratorDef } from './types';

const SQRT2 = 2 ** 0.5;

interface SevenSegmentOptions {
  digit: number;
  h: number;
}

export class SevenSegmentPattern extends Boxes {
  constructor(
    protected o: SevenSegmentOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  /** One segment: a long hexagon `l` long and `w` across, along the x axis. */
  protected segment(l: number, w: number): void {
    this.withRestore(() =>
      this.withHoleColor(undefined, () => {
        const w2 = w * SQRT2;
        this.moveTo(0, 0, 45);
        this.polyline(w2, -45, l - 2 * w, -45, w2, -90, w2, -45, l - 2 * w, -45, w2, -90);
      }),
    );
  }

  /** The seven segment holes of a digit `x` high. */
  protected sevenSegments(x: number): void {
    this.withRestore(() => {
      const l = 0.4 * x;
      const w = 0.05 * x;
      const d = 0.05 * x;

      for (const px of [w / 2 + d / 2, w / 2 + l + 1.5 * d]) {
        for (const py of [w + d / 2, w + l + 1.5 * d]) {
          this.savedContext(() => {
            this.moveTo(px, py, 90);
            this.segment(l, w);
          });
        }
      }
      for (let i = 0; i < 3; i++) {
        this.savedContext(() => {
          this.moveTo(w / 2 + d, w + i * (l + d));
          this.segment(l, w);
        });
      }
    });
  }

  /**
   * Finger holes for the separators of a digit `x` high, drawn as two
   * point-symmetric halves. No `@restore` in boxes.py: the two half-turns
   * cancel, so the cursor ends where it started.
   */
  protected sevenSegmentHoles(x: number): void {
    const t = this.thickness;
    const l = 0.4 * x;
    const w = 0.05 * x;
    const d = 0.05 * x;
    const width = l + 2 * w + d;

    for (let i = 0; i < 2; i++) {
      this.fingerHolesAt((t / 4) * SQRT2, x / 2 + w - (t / 4) * SQRT2, SQRT2 * (width - t) - t / 2, -45);
      this.fingerHolesAt(t, t, SQRT2 * ((0.55 * x) / 2 - t) - t / 2, 45);
      this.fingerHolesAt(
        width / 2 + t / SQRT2 / 2,
        width / 2 + t / SQRT2 / 2,
        SQRT2 * (l / 2 + d / 2) - 1.5 * t,
        45,
      );
      this.fingerHolesAt(-t / 2, x / 2 + 0.25 * t, x / 2 - 0.25 * t, 90);
      this.fingerHolesAt(-t / 2, 0, x / 2 - 0.25 * t, 90);
      this.fingerHolesAt(-t, -t / 2, l + 2 * w + d + 2 * t, 0);
      this.moveTo(width, x, 180);
    }
  }

  /** The separator walls for `n` digits `x` high, a column of each length. */
  protected sevenSegmentSeparators(x: number, h: number, n = 1): void {
    const t = this.thickness;
    const l = 0.4 * x;
    const w = 0.05 * x;
    const d = 0.05 * x;
    const width = l + 2 * w + d;
    for (const length of [
      SQRT2 * (width - t) - t / 2,
      (SQRT2 * x) / 4 - t,
      SQRT2 * (l / 2 + d / 2) - 1.5 * t,
      x / 2 - 0.25 * t,
      x / 2 - 0.25 * t,
      l + 2 * w + d + 2 * t,
    ]) {
      this.partsMatrix(2 * n, 1, 'right', (move) =>
        this.rectangularWall(length, h, 'feee', { move, label: 'separator' }),
      );
    }
  }

  render(): void {
    const { digit, h } = this.o;
    const t = this.thickness;

    // boxes.py draws both patterns without a move, onto one part; they are
    // two separate things to copy, so each gets a part of its own here.
    this.sevenSegments(digit);
    this.ctx.stroke();
    this.ctx.nameCurrentPart('segments');
    this.ctx.newPart('separator holes');
    this.moveTo(0.55 * digit + this.spacing + t, t);
    this.sevenSegmentHoles(digit);
    this.ctx.stroke();
    this.moveTo(0.55 * digit + this.spacing + t, -t);
    this.sevenSegmentSeparators(digit, h);
  }
}

interface SevenSegmentClockOptions {
  height: number;
  h: number;
  outside: boolean;
}

class SevenSegmentClock extends SevenSegmentPattern {
  private height: number;
  private depth: number;

  constructor(
    private c: SevenSegmentClockOptions,
    config: Partial<BoxesConfig>,
  ) {
    super({ digit: 0.8 * c.height, h: c.h }, config);
    this.height = c.height;
    this.depth = c.h;
  }

  /** Four digits of segment holes, with the colon's two dots between the pairs. */
  private frontCB = (): void => {
    const x = this.height;
    this.hole(1.27 * x, 0.4 * x, 0.05 * x);
    this.hole(1.27 * x, 0.6 * x, 0.05 * x);
    this.moveTo(0.1 * x, 0.1 * x);
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        this.sevenSegments(0.8 * x);
        this.moveTo(0.6 * x);
      }
      this.moveTo(0.1 * x);
    }
  };

  private backCB = (): void => {
    const x = this.height;
    this.moveTo(0.1 * x, 0.1 * x);
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        this.sevenSegmentHoles(0.8 * x);
        this.moveTo(0.6 * x);
      }
      this.moveTo(0.1 * x);
    }
  };

  override render(): void {
    let height = this.height;
    let h = this.depth;

    if (this.c.outside) {
      height = this.height = this.adjustSize(height);
      h = this.depth = this.adjustSize(h);
    }

    const y = (3 * 0.6 + 0.1 + 0.2) * height + 0.55 * 0.8 * height;

    this.rectangularWall(height, h, 'FFFF', { move: 'right', label: 'side' });
    this.rectangularWall(y, h, 'FfFf', { move: 'up', label: 'top' });
    this.rectangularWall(y, h, 'FfFf', { label: 'bottom' });
    this.rectangularWall(height, h, 'FFFF', { move: 'left up', label: 'side' });

    this.savedContext(() => {
      this.rectangularWall(y, height, 'ffff', { callback: [this.frontCB], move: 'right', label: 'front' });
      this.rectangularWall(y, height, 'ffff', { callback: [this.backCB], move: 'right', label: 'back' });
    });
    this.rectangularWall(y, height, 'ffff', { move: 'up only' });
    this.sevenSegmentSeparators(0.8 * height, h, 4);
  }
}

export const sevenSegmentPattern: GeneratorDef = {
  meta: {
    id: 'sevensegment',
    name: 'Seven Segment Pattern',
    group: 'Misc',
    summary: 'Hole pattern and separator walls for a seven-segment digit',
    description:
      'The seven segments of a digit as holes, the finger holes for the walls ' +
      'between them, and the walls, to copy into another design. Made for an ' +
      'LED strip wound on its side through all the segments in an S; for a ' +
      'large digit, short pieces of strip joined by wires work too.',
  },
  params: [
    { key: 'digit', kind: 'length', label: 'Digit height', unit: 'mm', default: 100, min: 30, max: 500, step: 1, group: 'dimensions', help: 'Without the walls.' },
    { key: 'h', kind: 'length', label: 'Separator height', unit: 'mm', default: 20, min: 5, max: 200, step: 1, group: 'dimensions', help: 'Of the walls between the segments.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new SevenSegmentPattern({ digit: n(v, 'digit', 100), h: n(v, 'h', 20) }, config),
};

export const sevenSegmentClock: GeneratorDef = {
  meta: {
    id: 'sevensegmentclock',
    name: 'Seven Segment Clock',
    group: 'Misc',
    summary: 'Four-digit LED clock face in a box',
    description:
      'Four seven-segment digits and a colon in a box. An LED strip winds on ' +
      'its side through all the segments of each digit in an S, then on to ' +
      'the next. A diffuser over or under the segment holes, even paper, ' +
      'evens out the light.',
  },
  params: [
    { key: 'height', kind: 'length', label: 'Height', unit: 'mm', default: 100, min: 30, max: 500, step: 1, group: 'dimensions', help: 'Of the front panel; sets the size of the digits.' },
    { key: 'h', kind: 'length', label: 'Depth', unit: 'mm', default: 20, min: 5, max: 200, step: 1, group: 'dimensions' },
    { key: 'outside', kind: 'bool', label: 'Outside measurements', default: false, group: 'dimensions' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new SevenSegmentClock(
      { height: n(v, 'height', 100), h: n(v, 'h', 20), outside: b(v, 'outside', false) },
      config,
    ),
};
