/**
 * Standalone parts, ported from boxes.py `boxes/parts.py`.
 *
 * In boxes.py `Parts` is a thin proxy: it defines a handful of part shapes and
 * forwards everything else to the `Boxes` instance it hangs off as
 * `self.parts`. Keeping that shape means generator code translates line for
 * line. `roundKnob` is not ported: upstream it sits inside a string literal,
 * so boxes.py has no such method to call.
 */
import type { Boxes } from './boxes';

const DEG = Math.PI / 180;

/**
 * The arc that leaves a circle of radius `r` at `outgoingAngle` and meets it
 * again `spanningAngle` further round, as `[angle, radius]` for `corner`.
 */
export function arcOnCircle(spanningAngle: number, outgoingAngle: number, r = 1.0): [number, number] {
  const angle = spanningAngle + 2 * outgoingAngle;
  const radius = (r * Math.sin(0.5 * spanningAngle * DEG)) / Math.sin((180 - outgoingAngle - 0.5 * spanningAngle) * DEG);
  return [angle, Math.abs(radius)];
}

/** boxes.py's knob callbacks take no index, so these take a plain function. */
export interface KnobOptions {
  hole?: number;
  callback?: (() => void) | null;
  move?: string | null;
}

export class Parts {
  constructor(private boxes: Boxes) {}

  /**
   * Simple disc.
   *
   * `dwidth` flattens the right-hand side to the given ratio of the diameter,
   * so 1.0 is a full circle. boxes.py calls the callback with no index, so this
   * takes a plain function rather than the usual per-side callback array.
   */
  disc(
    diameter: number,
    opts: {
      hole?: number;
      dwidth?: number;
      callback?: (() => void) | null;
      move?: string | null;
      label?: string;
    } = {},
  ): void {
    const { hole = 0, dwidth = 1.0, callback, move, label = '' } = opts;
    const b = this.boxes;

    const size = diameter;
    const r = diameter / 2.0;

    if (b.move(size * dwidth, size, move, true, label)) return;

    b.moveTo(size / 2, size / 2);

    if (hole) b.hole(0, 0, hole / 2);

    b.cc(callback, 0, 0, 0);
    if (dwidth === 1.0) {
      b.moveTo(r + b.burn, 0, 90);
      b.corner(360, r, 6);
    } else {
      const w = (2.0 * dwidth - 1) * r;
      const a = Math.acos(w / r) / DEG;
      b.moveTo(0, 0, -a);
      b.moveTo(r, 0, -90);
      b.corner(-360 + 2 * a, r);
      b.corner(-a);
      b.edge(2 * r * Math.sin(a * DEG));
    }
    b.move(size * dwidth, size, move, false, label);
  }

  /**
   * Disc with a wavy edge, to be easier to grip. `n` waves, each leaving the
   * circle at up to `angle`. Fewer than two waves draws nothing and does not
   * move, as in boxes.py.
   */
  wavyKnob(diameter: number, opts: KnobOptions & { n?: number; angle?: number } = {}): void {
    const { n = 20, angle = 45, hole = 0, callback, move } = opts;
    const b = this.boxes;

    if (n < 2) return;

    const size = diameter + (Math.PI * diameter) / n;

    if (b.move(size, size, move, true)) return;

    b.moveTo(size / 2, size / 2);
    b.cc(callback, 0, 0, 0);

    if (hole) b.hole(0, 0, hole / 2);

    b.moveTo(diameter / 2, 0, 90 - angle);
    const [a, r] = arcOnCircle(360 / n / 2, angle, diameter / 2);
    const [a2, r2] = arcOnCircle(360 / n / 2, -angle, diameter / 2);

    for (let i = 0; i < n; i++) {
      b.corner(a, r, i % Math.max(1, Math.floor((n + 1) / 6)) === 0 ? 1 : 0);
      b.corner(a2, r2);
    }

    b.move(size, size, move);
  }

  /**
   * Knob with `n` concave dents, to be easier to grip. `rounded` is the share
   * of the circumference left convex; the dents meet it at `angle`.
   */
  concaveKnob(
    diameter: number,
    opts: KnobOptions & { n?: number; rounded?: number; angle?: number } = {},
  ): void {
    const { n = 3, rounded = 0.2, angle = 70, hole = 0, callback, move } = opts;
    const b = this.boxes;
    const size = diameter;

    if (n < 2) return;

    if (b.move(size, size, move, true)) return;

    b.moveTo(size / 2, size / 2);

    if (hole) b.hole(0, 0, hole / 2);

    b.cc(callback, 0, 0, 0);
    b.moveTo(diameter / 2, 0, 90 + angle);
    let [a, r] = arcOnCircle((360 / n) * (1 - rounded), -angle, diameter / 2);

    // A dent that would be a straight line cannot be drawn as an arc.
    if (Math.abs(a) < 0.01) [a, r] = arcOnCircle((360 / n) * (1 - rounded), -angle - 0.01, diameter / 2);

    for (let i = 0; i < n; i++) {
      b.corner(a, r);
      b.corner(angle);
      b.corner((360 / n) * rounded, diameter / 2, i % Math.max(1, Math.floor((n + 1) / 6)) === 0 ? 1 : 0);
      b.corner(angle);
    }

    b.move(size, size, move);
  }
}
