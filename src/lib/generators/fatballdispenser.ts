/**
 * Fat ball dispenser — ported from boxes.py
 * `boxes/generators/fatballdispenser.py` (class `FatBallDispenser`).
 *
 * A bird feeder in two parts: a cage of poles between a polygonal floor and
 * ceiling, and a pyramid roof that slides over the cage and locks onto it.
 * Every edge meeting at an angle other than 90° gets an etched line showing
 * how far to sand the chamfer.
 *
 * boxes.py labels none of these parts. The port names each one without
 * drawing a label, so a labelled sheet is the size boxes.py makes it.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { ETCHING } from '../geom/colors';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

interface Options {
  sides: number;
  poleDiameter: number;
  ballDiameter: number;
  balconyWidth: number;
  balconyHeight: number;
  drainHoleDiameter: number;
  poleClearance: number;
  slideClearance: number;
  spacerWidth: number;
  poleClearanceFactor: number;
  roofOverhang: number;
  roofHeight: number;
  roofHoleDiameter: number;
  roofMaintenanceClearance: number;
  roofSupportFraction: number;
}

type Vec3 = [number, number, number];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scalar = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec3): number => Math.sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2);
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

class FatBallDispenser extends Boxes {
  constructor(
    private o: Options,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private name(label: string): void {
    this.ctx.nameCurrentPart(label);
  }

  /** The angle (degrees) between two neighbouring roof tiles. */
  private calcTileAngle(radius: number, height: number): number {
    const arCenter = (360 / this.o.sides) * DEG;
    const base = radius * Math.sin(arCenter / 2) * 2;
    const baseHeight = radius * Math.cos(arCenter / 2);

    const pc: Vec3 = [-base / 2, baseHeight, 0];
    const pb: Vec3 = [-base, 0, 0];
    const co: Vec3 = [0, 0, height];
    const pq: Vec3 = [base * Math.cos(arCenter), base * Math.sin(arCenter), 0];

    const po = add(pc, co);
    const n1 = cross(pq, po);
    const n2 = cross(po, pb);

    const cosE = scalar(n1, n2) / (norm(n1) * norm(n2));
    return Math.acos(cosE) / DEG;
  }

  /** Pole holes, the central hole and (on the ceiling) the bracket's etched outline. */
  private poleCallback(poleInset: number, poleDiameter: number, rCeiling: number, label: string): (n: number) => void {
    const sides = this.o.sides;
    return (number: number) => {
      if (number === 0) {
        this.name(label);
        if (rCeiling > 0) this.hole(0, 0, this.o.ballDiameter / 2);
        else if (this.o.drainHoleDiameter > 0) this.hole(0, 0, this.o.drainHoleDiameter / 2);
      } else {
        const rads = ((180 - 360 / sides) / 2) * DEG;
        this.hole(poleInset * Math.cos(rads), poleInset * Math.sin(rads), poleDiameter / 2.0);
      }

      const half = Math.floor(sides / 2) + 1;
      if (rCeiling > 0 && number >= 1 && number <= half) {
        const aCenter = 360.0 / sides;
        const aBase = (180 - 360 / sides) / 2;
        const clearance = this.o.poleClearanceFactor * this.o.poleClearance;
        const rClearance = clearance / Math.sin(aBase * DEG);
        const r = rCeiling - rClearance;
        const baseLength = 2 * r * Math.sin((aCenter / 2) * DEG);

        const dy = rClearance * Math.sin(aBase * DEG);
        let dx = rClearance * Math.cos(aBase * DEG);
        const dxOutside = dy / Math.tan(aCenter * DEG);

        let length = baseLength;
        if (number === 1) {
          length += dxOutside + dx;
          dx = -dxOutside;
        } else if (number === half) {
          length += dxOutside + dx;
        }

        this.ctx.stroke();
        this.savedContext(() => {
          this.setSourceColor(ETCHING);
          this.moveTo(dx, dy);
          this.ctx.lineTo(length, 0);
          this.ctx.stroke();
        });
      }
    };
  }

  /** The roof plate's maintenance hole and the etched outline of what sits on it. */
  private roofCallback(rPolygon: number, rHole: number, label: string): (n: number) => void {
    return (number: number) => {
      if (number !== 0) return;
      this.name(label);
      this.hole(0, 0, rHole);

      this.ctx.stroke();
      this.savedContext(() => {
        this.setSourceColor(ETCHING);
        this.regularPolygonAt(0, 0, this.o.sides, { r: rPolygon });
        this.ctx.stroke();
      });
    };
  }

  /**
   * A balcony wall. The floor plate's sides are its polygon's, so the finger
   * joint is padded either side by an `e` to line up with the plate.
   */
  private balconyWall(x: number, y: number, fingerPadding: number, move: string): void {
    const edges = Array.from('efeeee').map((e) => this.getEdge(e));
    const ee = [...edges, ...edges];
    const overallwidth = x + ee[ee.length - 1]!.spacing() + ee[3]!.spacing();
    const overallheight = y + ee[1]!.spacing() + ee[4]!.spacing();

    if (this.move(overallwidth, overallheight, move, true)) return;

    this.moveTo(0, ee[1]!.margin());
    const lengths = [fingerPadding, x, fingerPadding, y, x + 2 * fingerPadding, y];
    lengths.forEach((l, i) => {
      const e1 = ee[i]!;
      const e2 = ee[i + 1]!;
      e1.call(l);
      if (i >= 2) this.edgeCorner(e1, e2, 90);
    });

    const aInner = 90 - 360.0 / this.o.sides;
    const inset = this.thickness * Math.tan(aInner * DEG);
    this.ctx.stroke();
    this.savedContext(() => {
      this.setSourceColor(ETCHING);
      this.moveTo(inset, 0);
      this.ctx.lineTo(0, this.o.balconyHeight);
      this.moveTo(x + 2 * fingerPadding - 2 * inset, 0);
      this.ctx.lineTo(0, this.o.balconyHeight);
      this.ctx.stroke();
    });
    this.name('balcony wall');
    this.move(overallwidth, overallheight, move);
  }

  private roofTile(rRoof: number, move: string): void {
    const sides = this.o.sides;
    const aBase = (180 - 360 / sides) / 2.0;
    const arBase = aBase * DEG;
    const hRoof = this.o.roofHeight;
    const lRoof = 2 * rRoof * Math.cos(arBase);
    const rRoofHole = this.o.roofHoleDiameter / 2;
    const hRoofFloor = rRoof * Math.sin(arBase);
    const hRoofTile = Math.sqrt(hRoofFloor ** 2 + hRoof ** 2);

    const arRoof = Math.atan(hRoof / hRoofFloor);
    const arTileBase = Math.atan(hRoofTile / (lRoof / 2));
    const aTileBase = arTileBase / DEG;

    const e = this.getEdge('e');
    const overallwidth = lRoof + 2 * e.spacing();
    const overallheight = hRoofTile + 2 * e.spacing();
    const lSide = Math.sqrt((0.5 * lRoof) ** 2 + hRoofTile ** 2) - rRoofHole;

    if (this.move(overallwidth, overallheight, move, true)) return;

    this.moveTo(0, e.margin());
    e.call(lRoof);
    this.edgeCorner(e, e, 180 - aTileBase);
    e.call(lSide);
    this.corner(90);
    this.corner(-(180 - 2 * aTileBase), rRoofHole);
    this.corner(90);
    e.call(lSide);
    this.edgeCorner(e, e, 180 - aTileBase);

    // Sanding line along the base.
    const dx = (this.thickness * Math.tan(arRoof)) / Math.tan(arTileBase);
    {
      const dy = this.thickness * Math.tan(arRoof);
      this.ctx.stroke();
      this.savedContext(() => {
        this.setSourceColor(ETCHING);
        this.moveTo(dx, dy);
        this.ctx.lineTo(lRoof - 2 * dx, 0);
        this.ctx.stroke();
      });
    }

    // Sanding lines along the sides.
    const aFace = this.calcTileAngle(rRoof, this.o.roofHeight) / 2.0;
    const lGrinding = this.thickness * Math.tan(aFace * DEG);

    let dy = (hRoofTile / lRoof) * dx;
    dy *= 2;
    if (rRoofHole > 0) dy = Math.max(dy, rRoofHole);

    const dxBottom = lGrinding / Math.sin(arBase);
    // boxes.py divides by the hole radius here and fails with no hole; the
    // limit as it shrinks to zero, which IEEE division gives, runs the line
    // to the tip, as meant.
    const dxTop = lRoof / 2 - (lRoof / 2 - dxBottom) / (hRoofTile / rRoofHole);

    this.savedContext(() => {
      this.setSourceColor(ETCHING);
      this.moveTo(dxBottom, 0);
      this.ctx.lineTo(dxTop, hRoofTile - dy);
      this.moveTo(lRoof - 2 * dxBottom, 0);
      this.ctx.lineTo(-dxTop, hRoofTile - dy);
      this.ctx.stroke();
    });

    this.name('roof tile');
    this.move(overallwidth, overallheight, move);
  }

  /** The spacer and the bracket of the lock: a U of polygon sides. */
  private lockPart(rInnerIn: number, rOuterIn: number, move: string, label: string): void {
    const sides = this.o.sides;
    const numberOfEdges = 2 * (2 + Math.floor(sides / 2));
    const e = this.getEdge('e');

    const aCenter = 360 / sides;
    const aBase = (180 - 360 / sides) / 2;

    const [rInner, , lInner] = this.regularPolygon(sides, rInnerIn);
    const [rOuter, , lOuter] = this.regularPolygon(sides, rOuterIn);

    const overallwidth = 1.5 * rOuter;
    const overallheight = 3 ** 0.5 * rOuter;

    if (this.move(overallwidth, overallheight, move, true)) return;

    const secondHalf = numberOfEdges / 2;
    for (let i = 0; i < numberOfEdges; i++) {
      let length: number;
      if (i === secondHalf - 1 || i === numberOfEdges - 1) length = rOuter - rInner;
      else if (i < secondHalf) length = lOuter;
      else length = lInner;

      let angle: number;
      if (i === secondHalf - 2) angle = 180 - aBase;
      else if (i === secondHalf - 1) angle = aBase;
      else if (i === numberOfEdges - 2) angle = aBase;
      else if (i === numberOfEdges - 1) angle = 180 - aBase;
      else if (i < secondHalf) angle = aCenter;
      else angle = -aCenter;

      e.call(length);
      this.edgeCorner(e, e, angle);
    }

    this.name(label);
    this.move(overallwidth, overallheight, move);
  }

  render(): void {
    const o = this.o;
    const sides = o.sides;
    const rBall = o.ballDiameter / 2;
    const dPole = o.poleDiameter;
    const rPole = dPole / 2;
    const wBalcony = o.balconyWidth;
    const hBalcony = o.balconyHeight;

    const arBase = ((180 - 360 / sides) / 2) * DEG;
    const rClearance = o.poleClearance / Math.sin(arBase);

    const rPoles = rBall + Math.max(rPole, rClearance) + rPole;
    const rFloor = rPoles + rPole + Math.max(wBalcony, rClearance, rPole);
    const rCeiling = rPoles + rPole + Math.max(rClearance, rPole);
    const rRoof = rFloor + o.roofOverhang;
    const lRoof = 2 * rRoof * Math.cos(arBase);
    const t = this.thickness;

    const floorOutset = t / Math.tan((90.0 - 180 / sides) * DEG);
    const lFloor = 2 * rFloor * Math.sin((360.0 / sides / 2) * DEG);

    const hRoofFloor = rRoof * Math.sin(arBase);
    const arRoof = Math.atan(o.roofHeight / hRoofFloor);

    const rSupport = o.roofSupportFraction * rRoof;

    this.regularPolygonWall(sides, {
      r: rCeiling,
      edges: 'e',
      callback: this.poleCallback(rCeiling - rPoles, dPole, rCeiling, 'ceiling'),
      move: 'up',
    });

    this.regularPolygonWall(sides, {
      r: rRoof,
      edges: 'e',
      callback: this.roofCallback(rCeiling, rCeiling - o.roofMaintenanceClearance, 'roof bottom plate'),
      move: 'up',
    });

    if (hBalcony > 0) {
      this.regularPolygonWall(sides, {
        r: rFloor,
        edges: 'F',
        callback: this.poleCallback(rFloor - rPoles, dPole, 0, 'floor'),
        move: 'up',
      });
      for (let i = 0; i < sides; i++) this.balconyWall(lFloor, hBalcony, floorOutset, 'up');
    } else {
      this.regularPolygonWall(sides, {
        r: rFloor,
        edges: 'e',
        callback: this.poleCallback(rFloor - rPoles, dPole, 0, 'floor'),
        move: 'up',
      });
    }

    if (o.roofHoleDiameter > 0) {
      const [, hPoly] = this.regularPolygon(sides, rSupport);
      // boxes.py takes atan of an angle here; kept for parity.
      const newHeight = hPoly - this.thickness / Math.atan(arRoof);
      const rPolygon = (rSupport * newHeight) / hPoly;
      this.regularPolygonWall(sides, {
        r: rSupport,
        edges: 'e',
        callback: this.roofCallback(rPolygon, o.roofHoleDiameter / 2, 'roof support'),
        move: 'up',
      });
    }

    this.lockPart(rCeiling + o.slideClearance, rCeiling + o.slideClearance + o.spacerWidth, 'up', 'spacer');

    const rInner = rCeiling - rClearance * o.poleClearanceFactor;
    const rOuter = rCeiling + o.slideClearance + o.spacerWidth;
    this.lockPart(rInner, rOuter, 'right', 'bracket');

    for (let i = 0; i < sides; i++) {
      this.roofTile(rRoof, 'up');
      this.moveTo(i % 2 ? 0.5 * lRoof : 1.5 * lRoof + 2 * this.spacing, 0, -180);
    }
  }
}

const len = (
  key: string,
  label: string,
  def: number,
  max: number,
  extra: { min?: number; step?: number; help?: string } = {},
) => ({
  key,
  kind: 'length' as const,
  label,
  unit: 'mm',
  default: def,
  min: extra.min ?? 0,
  max,
  step: extra.step ?? 0.5,
  group: 'dimensions' as const,
  ...(extra.help ? { help: extra.help } : {}),
});

export const fatBallDispenser: GeneratorDef = {
  meta: {
    id: 'fatballdispenser',
    name: 'Fat Ball Dispenser',
    group: 'Misc',
    summary: 'Bird feeder for fat balls, with a roof that keeps off rain and snow',
    description:
      'A cage of wooden rods between a polygonal floor and ceiling, under a pyramid roof that slides ' +
      'over the cage and locks onto it, so the roof can hang from a hook while the cage is lifted off ' +
      'to refill. The poles are cut from round rod and are not part of the drawing. Every edge that ' +
      'meets its neighbour at an angle other than 90° has an etched line showing how far to sand the ' +
      'chamfer. Only the defaults have been built, in 4 mm plywood with a spacer of two 3 mm layers.',
  },
  params: [
    { key: 'sides', kind: 'number', label: 'Sides', default: 6, min: 3, max: 12, step: 1, group: 'dimensions' },
    len('pole_diameter', 'Pole diameter', 8, 30, { min: 1 }),
    len('ball_diameter', 'Fat ball diameter', 75, 200, {
      min: 20,
      help: 'Give a few millimetres extra so the balls fit loosely.',
    }),
    len('balcony_width', 'Balcony width', 15, 100, { help: 'Floor left outside the poles.' }),
    len('balcony_height', 'Balcony height', 20, 100, { help: 'Zero leaves the balcony walls off.' }),
    len('drain_hole_diameter', 'Drain hole diameter', 5, 50, { help: 'Hole in the floor for rainwater. Zero leaves it out.' }),
    len('pole_clearance', 'Pole clearance', 9, 50, {
      min: 1,
      help: 'Least distance from a pole to the refill hole in the ceiling.',
    }),
    len('slide_clearance', 'Slide clearance', 1, 10, {
      step: 0.1,
      help: 'Gap between the parts of the lock that slide into each other.',
    }),
    len('spacer_width', 'Spacer width', 15, 100, { min: 1 }),
    {
      key: 'pole_clearance_factor',
      kind: 'number',
      label: 'Lock overlap',
      default: 0.9,
      min: 0,
      max: 1,
      step: 0.05,
      group: 'dimensions',
      help: 'How much of the pole clearance the bracket reaches into.',
    },
    len('roof_overhang', 'Roof overhang', 20, 200, { help: 'How much wider than the floor the roof is.' }),
    len('roof_height', 'Roof height', 50, 300, { min: 5 }),
    len('roof_hole_diameter', 'Hanger hole diameter', 5, 30, {
      help: 'Hole at the roof tip for a hook. Zero leaves it and the roof support out.',
    }),
    len('roof_maintenance_clearance', 'Roof access margin', 20, 100, {
      help: 'How far the hole in the roof bottom plate stays inside the ceiling.',
    }),
    {
      key: 'roof_support_fraction',
      kind: 'number',
      label: 'Roof support size',
      default: 0.3,
      min: 0.1,
      max: 0.9,
      step: 0.05,
      group: 'dimensions',
      help: 'Radius of the roof support, as a fraction of the roof radius.',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new FatBallDispenser(
      {
        sides: Math.trunc(n(v, 'sides', 6)),
        poleDiameter: n(v, 'pole_diameter', 8),
        ballDiameter: n(v, 'ball_diameter', 75),
        balconyWidth: n(v, 'balcony_width', 15),
        balconyHeight: n(v, 'balcony_height', 20),
        drainHoleDiameter: n(v, 'drain_hole_diameter', 5),
        poleClearance: n(v, 'pole_clearance', 9),
        slideClearance: n(v, 'slide_clearance', 1),
        spacerWidth: n(v, 'spacer_width', 15),
        poleClearanceFactor: n(v, 'pole_clearance_factor', 0.9),
        roofOverhang: n(v, 'roof_overhang', 20),
        roofHeight: n(v, 'roof_height', 50),
        roofHoleDiameter: n(v, 'roof_hole_diameter', 5),
        roofMaintenanceClearance: n(v, 'roof_maintenance_clearance', 20),
        roofSupportFraction: n(v, 'roof_support_fraction', 0.3),
      },
      config,
    ),
};
