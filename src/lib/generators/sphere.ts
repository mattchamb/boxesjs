/**
 * Sphere — ported from boxes.py `boxes/generators/sphere.py`.
 *
 * Not really a sphere but a hosohedron: a ring of lens-shaped gores, as on a
 * globe, each bent from pole to pole and glued to its neighbours by tabs along
 * both sides. A round hole at the top (or a hook for a cable, for a lamp) and
 * a polygonal one at the bottom.
 *
 * The gore is worked out as points along its sine-shaped side and the tabs'
 * parallel offset curve, which `coordinatesToPolyline` turns into turtle
 * moves, so the outline still gets the turtle's kerf compensation.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { Vec } from '../geom/vectors';
import type { ParamValues } from '../params/schema';
import { b, n, type GeneratorDef } from './types';

/** `math.degrees` multiplies by this; dividing by π/180 can differ in the last bit. */
const RAD2DEG = 180 / Math.PI;

/** A turn round a radius, passed through to `polyline` as `(degrees, radius)`. */
interface Curve {
  kind: 'curve';
  degrees: number;
  radius: number;
}
/** Turn to an absolute heading, measured like the points' own angles. */
interface TurnToDirection {
  kind: 'turn';
  degrees: number;
}
/** boxes.py's mixed list: points, curves (each followed by a `0` length) and turns. */
type Item = Vec | Curve | TurnToDirection | 0;

const curve = (degrees: number, radius: number): Curve => ({ kind: 'curve', degrees, radius });
const turnTo = (degrees: number): TurnToDirection => ({ kind: 'turn', degrees });

/**
 * `numpy.linspace(start, stop, num)`, step for step: the i-th value is
 * `i * step + start` and the last is `stop` exactly. Computing it any other
 * way moves the tab points by an ulp, which is enough to flip an angle that
 * sits on ±180° in `coordinatesToPolyline`.
 */
function linspace(start: number, stop: number, num: number): number[] {
  const div = num - 1;
  const delta = stop - start;
  const out: number[] = [];
  if (div > 0) {
    const step = delta / div;
    for (let i = 0; i < num; i++) out.push((step === 0 ? (i / div) * delta : i * step) + start);
    out[num - 1] = stop;
  } else {
    for (let i = 0; i < num; i++) out.push(i * delta + start);
  }
  return out;
}

/** Python's float `%`: the result takes the divisor's sign. */
function pyMod(a: number, m: number): number {
  let r = a % m;
  if (r !== 0 && r < 0 !== m < 0) r += m;
  return r;
}

const isCurve = (p: Item): p is Curve => typeof p === 'object' && 'kind' in p && p.kind === 'curve';
const isTurn = (p: Item): p is TurnToDirection => typeof p === 'object' && 'kind' in p && p.kind === 'turn';

interface SphereOptions {
  sphereRadius: number;
  amountGores: number;
  topHoleRadius: number;
  bottomHoleRadius: number;
  scoringLines: boolean;
  cableHook: number;
  cableHookRadius: number;
  tabs: number;
  cornerTab: number;
  tabWidth: number;
}

class Sphere extends Boxes {
  private resolution = 0;
  private goreHeight = 0;
  private bellyLens = 0;
  private halfBellyLens = 0;
  private xRightGoreTop = 0;
  private uGoreTop = 0;
  private uGoreBottom = 0;
  private xRightGoreBottom = 0;
  private uTabPoints: number[] = [];

  constructor(private o: SphereOptions, config: Partial<BoxesConfig>) {
    super(config);
  }

  private calculateXOfGore(u: number): number {
    return Math.sin(u / this.o.sphereRadius) * this.halfBellyLens;
  }

  /** The heading the turtle should end on, for the right side or its mirror on the left. */
  private finalTurn(uStop: number, isRight: boolean): TurnToDirection {
    if (isRight) return turnTo(this.calculateTangentAngle(uStop) * RAD2DEG);
    // boxes.py adds degrees to a radian angle here. Nothing reaches it:
    // `assemble` asks for a final turn on the right side only.
    const unmirroredTangentAngle = this.calculateTangentAngle(uStop);
    const heading = 90 - unmirroredTangentAngle + 180;
    return turnTo(heading * RAD2DEG);
  }

  private coordinatesPartOfGore(uStart: number, uStop: number, isRight: boolean, includeFinalTurn = false): Item[] {
    const direction = isRight ? 1 : -1;
    const points: Item[] = [];
    for (const u of linspace(uStart, uStop, this.resolution + 1)) {
      points.push([direction * this.calculateXOfGore(u), u]);
    }
    if (includeFinalTurn) points.push(this.finalTurn(uStop, isRight));
    return points;
  }

  /** The tab's outer edge: the gore's side offset along its normal (a parallel curve). */
  private coordinatesPartOfOffset(
    uStart: number,
    uStop: number,
    normalDistance: number,
    isRight: boolean,
    includeFinalTurn = false,
  ): Item[] {
    const direction = isRight ? 1 : -1;
    const points: Item[] = [];
    for (const u of linspace(uStart, uStop, this.resolution + 1)) {
      const uOffset = u + normalDistance * Math.sin(this.calculateNormalAngle(u));
      const xOffset = direction * (this.calculateXOfGore(u) + normalDistance * Math.cos(this.calculateNormalAngle(u)));
      points.push([xOffset, uOffset]);
    }
    if (includeFinalTurn) points.push(this.finalTurn(uStop, isRight));
    return points;
  }

  /** Etched fold line along the base of a tab; `@holeCol` upstream. */
  private scoringLines(uStart: number, uStop: number, isRight: boolean): void {
    const points = this.coordinatesPartOfGore(uStart, uStop, isRight) as Vec[];
    this.withHoleColor(undefined, () => this.drawPoints(points, 0, false));
  }

  private calculateNormalAngle(u: number): number {
    return this.calculateTangentAngle(u) - (90 * Math.PI) / 180;
  }

  private calculateTangentAngle(u: number): number {
    return Math.atan2(
      this.goreHeight,
      Math.cos(Math.PI * (u / this.goreHeight)) * Math.PI * this.halfBellyLens,
    );
  }

  /** So the offset can be drawn up to the same height as the gore point it belongs to. */
  private normalCompensation(u: number): number {
    return Math.sin(this.calculateNormalAngle(u)) * this.o.tabWidth;
  }

  private calculateXofTopAndGoreIntersection(): number {
    const { topHoleRadius: r, sphereRadius: R } = this.o;
    return Math.sqrt((this.halfBellyLens ** 2 * r ** 2) / (this.halfBellyLens ** 2 + R ** 2));
  }

  private calculateXofOffsetGore(u: number): number {
    return this.calculateXOfGore(u) + Math.cos(this.calculateNormalAngle(u)) * this.o.tabWidth;
  }

  private calculateUpperUOfGore(x: number): number {
    return (Math.PI - Math.asin(x / this.halfBellyLens)) * this.o.sphereRadius;
  }

  private calculateUOfBottomHole(): number {
    const theta = Math.asin(this.o.bottomHoleRadius / this.o.sphereRadius);
    return (theta / Math.PI) * this.goreHeight;
  }

  private calculateLengthGoreTab(): number {
    const N = this.resolution;
    const [u0, u1] = this.uTabPoints as [number, number];
    let length = 0;
    let x1 = this.calculateXOfGore(u0);
    for (const u of linspace(u0, u1, N + 1)) {
      const x2 = this.calculateXOfGore(u);
      const dx = x2 - x1;
      const du = (u0 - u1) / N;
      length += Math.sqrt(du ** 2 + dx ** 2);
      x1 = x2;
    }
    return length;
  }

  private coordinatesTopHole(xStart: number, xStop: number): Item[] {
    const N = this.resolution;
    const { topHoleRadius: r, sphereRadius: R } = this.o;
    const points: Item[] = [];
    for (let i = 0; i < N + 1; i++) {
      const x = ((xStop - xStart) / N) * i + xStart;
      const u = (Math.PI - Math.asin(Math.sqrt(r ** 2 - x ** 2) / R)) * R;
      points.push([x, u]);
    }
    return points;
  }

  private coordinatesCableHook(): Item[] {
    const skewfactor = 0.8;
    const topWidth = 2 * this.xRightGoreTop;
    const delta = (topWidth * (1 - skewfactor)) / 2;
    const outercurveRadius = (topWidth * skewfactor) / 2;
    const hr = this.o.cableHookRadius;
    const tipRadius = (outercurveRadius * 2 - hr * 2) / 4;

    return [
      [this.xRightGoreTop - delta, this.uGoreTop + topWidth],
      turnTo(90),
      curve(180, outercurveRadius),
      0,
      curve(180, tipRadius),
      0,
      curve(-180, hr),
      0,
      curve(-90, outercurveRadius),
      0,
      [-this.xRightGoreTop + delta + (tipRadius * 2 + hr * 2 - outercurveRadius), this.uGoreTop + topWidth - outercurveRadius],
    ];
  }

  /**
   * Points to turtle moves: each point becomes a turn and a straight run, a
   * curve is passed through, and a point straight after a curve only marks
   * where the curve ended. Ported literally, including that a turn does not
   * clear the after-a-curve flag.
   */
  private coordinatesToPolyline(points: Item[]): Array<number | [number, number]> {
    const polyPoints: Array<number | [number, number]> = [0];
    let previousWasCurve = false;
    let previousAngle = 0;
    let i = 1;

    while (i < points.length) {
      const p = points[i]!;
      if (isCurve(p)) {
        polyPoints.push([p.degrees, p.radius], points[i + 1] as number);
        previousAngle += p.degrees;
        previousWasCurve = true;
        i += 2;
      } else if (isTurn(p)) {
        const relativeAngle = pyMod(p.degrees - previousAngle + 180, 360) - 180;
        polyPoints.push(relativeAngle, 0);
        previousAngle = p.degrees;
        i += 1;
      } else {
        if (previousWasCurve) {
          previousWasCurve = false;
          i += 1;
          continue;
        }
        const [x, y] = p as Vec;
        const [px, py] = points[i - 1] as Vec;
        const absoluteAngle = Math.atan2(y - py, x - px) * RAD2DEG;
        const relativeAngle = pyMod(absoluteAngle - previousAngle + 180, 360) - 180;
        const distance = Math.hypot(x - px, y - py);

        if (distance > 0.0001) {
          polyPoints.push(relativeAngle, distance);
          previousWasCurve = false;
          previousAngle = absoluteAngle;
        }
        i += 1;
      }
    }
    return polyPoints;
  }

  // A tab is a half turn out round the material, the run along the offset
  // curve, and a half turn back.
  private coordinatesTabStart(): Item[] {
    const t = this.thickness;
    return [curve(-180, t / 2), 0, curve(180, (this.o.tabWidth - t) / 2), 0];
  }

  private coordinatesTabEnd(): Item[] {
    const t = this.thickness;
    return [curve(180, (this.o.tabWidth - t) / 2), 0, curve(-180, t / 2), 0];
  }

  /** Tab boundaries, evenly spaced in u rather than along the gore's side, as upstream. */
  private divideGore(numberOfTabs: number, tinyTabLength: number): number[] {
    return linspace(this.uGoreBottom + tinyTabLength, this.uGoreTop - tinyTabLength, numberOfTabs + 1);
  }

  private assemble(hook = false): Item[] {
    const tp = this.uTabPoints;
    const tw = this.o.tabWidth;
    const c: Item[] = [];
    c.push(...this.coordinatesPartOfGore(this.uGoreBottom, tp[0]!, true, true));

    for (let i = 0; i < tp.length - 1; i += 2) {
      c.push(...this.coordinatesTabStart());
      c.push(...this.coordinatesPartOfOffset(tp[i]!, tp[i + 1]!, tw, true, true));
      c.push(...this.coordinatesTabEnd());
      c.push(...this.coordinatesPartOfGore(tp[i + 1]!, tp[i + 2]!, true, true));
    }

    const lastTabPoint = tp[tp.length - 1]!;
    const upperCornerU = lastTabPoint + this.normalCompensation(lastTabPoint);

    c.push(...this.coordinatesTabStart());
    if (upperCornerU < this.uGoreTop) {
      // Not quite straight, since the compensation is taken at the top rather
      // than a little lower; so upstream.
      c.push(
        ...this.coordinatesPartOfOffset(lastTabPoint, this.uGoreTop - this.normalCompensation(this.uGoreTop), tw, true),
      );
    } else {
      c.push([this.calculateXofOffsetGore(lastTabPoint), upperCornerU]);
    }
    c.push([this.xRightGoreTop, this.uGoreTop]);

    if (hook) c.push(...this.coordinatesCableHook());
    else c.push(...this.coordinatesTopHole(this.xRightGoreTop, -this.xRightGoreTop));

    // Left half, top down.
    c.push(...this.coordinatesPartOfGore(this.uGoreTop, lastTabPoint, false));

    for (let i = tp.length - 1; i > 0; i -= 2) {
      c.push(...this.coordinatesTabStart());
      c.push(...this.coordinatesPartOfOffset(tp[i]!, tp[i - 1]!, tw, false));
      c.push(...this.coordinatesTabEnd());
      c.push(...this.coordinatesPartOfGore(tp[i - 1]!, tp[i - 2]!, false));
    }

    const firstTabPoint = tp[0]!;
    const lowerCornerU = firstTabPoint + this.normalCompensation(firstTabPoint);

    c.push(...this.coordinatesTabStart());
    if (lowerCornerU > this.uGoreBottom) {
      c.push(
        ...this.coordinatesPartOfOffset(firstTabPoint, this.uGoreBottom - this.normalCompensation(this.uGoreBottom), tw, false),
      );
    } else {
      c.push([-this.calculateXofOffsetGore(firstTabPoint), lowerCornerU]);
    }
    c.push([-this.xRightGoreBottom, this.uGoreBottom]);
    c.push([this.xRightGoreBottom, this.uGoreBottom]);

    return c;
  }

  /**
   * boxes.py raises `ValueError` for each of these and draws nothing. The
   * port warns on the field instead, and likewise draws nothing.
   */
  private invalid(): boolean {
    const o = this.o;
    const checks: [boolean, string, string][] = [
      [o.tabs % 2 === 1, 'The number of tabs has to be even.', 'tabs'],
      [o.tabWidth <= this.thickness, 'The tab width has to be larger than the material thickness.', 'tab_width'],
      [o.amountGores < 3, 'There have to be at least 3 gores.', 'amount_gores'],
      [o.topHoleRadius < 0, 'The top hole radius cannot be negative.', 'top_hole_radius'],
      [o.topHoleRadius > o.sphereRadius, 'The top hole cannot be larger than the sphere.', 'top_hole_radius'],
      [o.bottomHoleRadius < 0, 'The bottom hole radius cannot be negative.', 'bottom_hole_radius'],
      [o.bottomHoleRadius > o.sphereRadius, 'The bottom hole cannot be larger than the sphere.', 'bottom_hole_radius'],
      [o.cornerTab < 0, 'The corner tab cannot be negative.', 'corner_tab'],
      [o.sphereRadius < 0, 'The sphere radius cannot be negative.', 'sphere_radius'],
      [this.thickness / 2 < this.burn, 'The material has to be at least twice as thick as the kerf.', 'burn'],
      [o.cableHook > o.amountGores, 'There cannot be more hooks than gores.', 'cable_hook'],
    ];
    for (const [bad, message, param] of checks) {
      if (bad) {
        this.warn(message, param);
        return true;
      }
    }
    return false;
  }

  render(): void {
    const o = this.o;
    if (this.invalid()) return;

    // Arbitrary upstream: a resolution proportional to the size.
    this.resolution = Math.trunc(o.sphereRadius / 10);
    if (this.resolution < 1) {
      // boxes.py divides by the resolution and raises ZeroDivisionError.
      this.warn('The sphere radius has to be at least 10 mm.', 'sphere_radius');
      return;
    }
    // The gore's midline is the meridian on the sphere: half a circumference.
    this.goreHeight = Math.PI * o.sphereRadius;
    this.bellyLens = 2 * Math.tan((2 * Math.PI) / (2 * o.amountGores)) * o.sphereRadius;
    this.halfBellyLens = this.bellyLens / 2;
    this.xRightGoreTop = this.calculateXofTopAndGoreIntersection();

    // Checked whether or not there is a hook, as upstream.
    if (o.cableHookRadius + 1 > 0.8 * this.xRightGoreTop) {
      this.warn('The cable hook is too big for this size of top hole.', 'cable_hook_radius');
      return;
    }

    this.uGoreTop = this.calculateUpperUOfGore(this.xRightGoreTop);
    this.uGoreBottom = this.calculateUOfBottomHole();
    this.xRightGoreBottom = this.calculateXOfGore(this.uGoreBottom);
    this.uTabPoints = this.divideGore(o.tabs, o.cornerTab);

    if (this.calculateLengthGoreTab() < o.tabWidth - this.thickness) {
      this.warn('Too many tabs for the length of the gore.', 'tabs');
      return;
    }

    this.moveTo(-this.halfBellyLens, 30);
    const moveX = this.bellyLens + o.tabWidth * 2 + 30;

    let drawHook = o.cableHook;
    for (let g = 0; g < o.amountGores; g++) {
      const polyPoints = this.coordinatesToPolyline(this.assemble(drawHook > 0));

      this.ctx.save();
      this.moveTo(0, -this.burn);
      this.polyline(...polyPoints);
      this.ctx.restore();

      if (o.scoringLines) {
        const tp = this.uTabPoints;
        this.ctx.save();
        this.moveTo(-this.calculateXOfGore(this.uGoreBottom), -this.uGoreBottom);
        for (let i = 0; i < tp.length - 1; i += 2) this.scoringLines(tp[i]!, tp[i + 1]!, true);
        this.scoringLines(tp[tp.length - 1]!, this.uGoreTop, true);
        for (let i = tp.length - 1; i > 0; i -= 2) this.scoringLines(tp[i]!, tp[i - 1]!, false);
        this.scoringLines(tp[0]!, this.uGoreBottom, false);
        this.ctx.restore();
      }

      drawHook -= 1;
      this.moveTo(moveX, 0);
    }
    // boxes.py draws the gores without a move, so they share one unnamed part.
    this.ctx.nameCurrentPart('gores');
  }
}

export const sphere: GeneratorDef = {
  meta: {
    id: 'sphere',
    name: 'Sphere',
    group: 'Misc',
    summary: 'A globe of glued gores, for a lamp shade or an ornament',
    description:
      'Not quite a sphere: a ring of lens-shaped gores, as on a globe, each bent from pole to ' +
      'pole and glued to the next by tabs down its sides. Cut it from card or thin sheet. The top ' +
      'is a round hole, or a hook for hanging it from a lamp cable; the bottom is open.',
  },
  // The gores are bent and their tabs folded, so boxes.py starts from 1 mm
  // material rather than 3.
  paramDefaults: { thickness: 1.0 },
  params: [
    {
      key: 'sphere_radius',
      kind: 'length',
      label: 'Sphere radius',
      unit: 'mm',
      default: 100,
      min: 10,
      max: 500,
      step: 1,
      group: 'dimensions',
      help: 'Radius of the assembled sphere.',
    },
    {
      key: 'amount_gores',
      kind: 'number',
      label: 'Gores',
      default: 6,
      min: 3,
      max: 24,
      step: 1,
      integer: true,
      group: 'dimensions',
      help: 'How many parts make up the sphere.',
    },
    {
      key: 'top_hole_radius',
      kind: 'length',
      label: 'Top hole radius',
      unit: 'mm',
      default: 30,
      min: 0,
      max: 200,
      step: 1,
      group: 'dimensions',
      help: 'The round hole at the top.',
    },
    {
      key: 'bottom_hole_radius',
      kind: 'length',
      label: 'Bottom hole radius',
      unit: 'mm',
      default: 80,
      min: 0,
      max: 200,
      step: 1,
      group: 'dimensions',
      help: 'The polygonal opening at the bottom.',
    },
    {
      key: 'cable_hook',
      kind: 'number',
      label: 'Gores with a cable hook',
      default: 0,
      min: 0,
      max: 24,
      step: 1,
      integer: true,
      group: 'dimensions',
      help: 'Hooks at the top to hang the sphere on a cable, as for a lamp. This many gores get one.',
    },
    {
      key: 'cable_hook_radius',
      kind: 'length',
      label: 'Cable radius',
      unit: 'mm',
      default: 3,
      min: 0.5,
      max: 20,
      step: 0.5,
      group: 'dimensions',
      help: 'Radius of the cable the hooks take.',
    },
    {
      // Replaces the shared holding-tab option, as boxes.py does: here it is
      // the tab count, and nothing draws holding tabs.
      key: 'tabs',
      kind: 'number',
      label: 'Tabs per side',
      default: 6,
      min: 2,
      max: 20,
      step: 2,
      integer: true,
      group: 'joints',
      help: 'Glue tabs along each side of a gore. Has to be even.',
    },
    {
      key: 'tab_width',
      kind: 'length',
      label: 'Tab width',
      unit: 'mm',
      default: 5,
      min: 1.5,
      max: 30,
      step: 0.5,
      group: 'joints',
      help: 'How far the tabs reach out from the gore.',
    },
    {
      key: 'corner_tab',
      kind: 'length',
      label: 'Corner tab length',
      unit: 'mm',
      default: 10,
      min: 0,
      max: 50,
      step: 0.5,
      group: 'joints',
      help: 'Length of the tabs at the top and bottom corners. As small as the material allows gives a cleaner result.',
    },
    {
      key: 'scoring_lines',
      kind: 'bool',
      label: 'Fold lines',
      default: false,
      group: 'joints',
      help: 'Etch a line along the base of each tab, to fold it more easily.',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new Sphere(
      {
        sphereRadius: n(v, 'sphere_radius', 100),
        amountGores: n(v, 'amount_gores', 6),
        topHoleRadius: n(v, 'top_hole_radius', 30),
        bottomHoleRadius: n(v, 'bottom_hole_radius', 80),
        scoringLines: b(v, 'scoring_lines', false),
        cableHook: n(v, 'cable_hook', 0),
        cableHookRadius: n(v, 'cable_hook_radius', 3),
        tabs: n(v, 'tabs', 6),
        cornerTab: n(v, 'corner_tab', 10),
        tabWidth: n(v, 'tab_width', 5),
      },
      config,
    ),
};
