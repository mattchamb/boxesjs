/**
 * The few shapely operations boxes.py's `fillHoles` calls, for simple
 * polygons, convex or concave.
 *
 * `fillHoles` places holes from where horizontal lines cross a polygon shrunk
 * by `Polygon.buffer(-d, join_style=2)`, so those crossings are coordinates
 * on the sheet. Shapely hands the buffer to GEOS, and the port follows GEOS
 * (3.13, the version shapely 2.1 bundles) rather than the ideal inward offset:
 * the raw offset curve is built the way `OffsetSegmentGenerator` builds it,
 * mitre joins capped at shapely's default limit of 5, closing segments at
 * inside turns too short to meet, and the input simplifier GEOS runs first.
 * GEOS then nodes that curve and keeps the faces of depth one or more, which
 * is its winding number (taken positive on the polygon's inside); this module
 * reads the same faces off each horizontal line instead of building them,
 * since a horizontal line is all `fillHoles` ever asks about.
 *
 * Point buffers are GEOS's too: a 64-gon (`quad_segs` 16) inscribed in the
 * circle, so a "circle" inside a polygon may poke out between its vertices.
 */

export type Pt = readonly [number, number];

const PI_OVER_2 = Math.PI / 2;
const PI_TIMES_2 = Math.PI * 2;

// GEOS's BufferParameters defaults, as shapely passes them.
const QUADRANT_SEGMENTS = 16;
const MITRE_LIMIT = 5.0;

// OffsetSegmentGenerator / OffsetCurveBuilder constants.
const CURVE_VERTEX_SNAP_DISTANCE_FACTOR = 1.0e-4;
const OFFSET_SEGMENT_SEPARATION_FACTOR = 1.0e-3;
const INSIDE_TURN_VERTEX_SNAP_DISTANCE_FACTOR = 1.0e-3;
const SIMPLIFY_FACTOR = 100.0;
const NUM_PTS_TO_CHECK = 10;
// BufferCurveSetBuilder's inverted-ring heuristic.
const MAX_INVERTED_RING_SIZE = 9;
const INVERTED_CURVE_VERTEX_FACTOR = 4;
const NEARNESS_FACTOR = 0.99;

const LEFT = 1;
const RIGHT = 2;
const CLOCKWISE = -1;
const COUNTERCLOCKWISE = 1;

const eq = (a: Pt, b: Pt): boolean => a[0] === b[0] && a[1] === b[1];
const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** GEOS `Orientation::index`: which side of p→q the point r lies, 1 for left. */
function orientation(p: Pt, q: Pt, r: Pt): number {
  const det = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return det > 0 ? 1 : det < 0 ? -1 : 0;
}

/** GEOS `Distance::pointToSegment`, kept to its arithmetic: hole radii come from it. */
export function pointToSegment(p: Pt, a: Pt, b: Pt): number {
  if (a[0] === b[0] && a[1] === b[1]) return dist(p, a);
  const len2 = (b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]);
  const r = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len2;
  if (r <= 0.0) return dist(p, a);
  if (r >= 1.0) return dist(p, b);
  const s = ((a[1] - p[1]) * (b[0] - a[0]) - (a[0] - p[0]) * (b[1] - a[1])) / len2;
  return Math.abs(s) * Math.sqrt(len2);
}

/** Distance from `p` to a closed ring's outline: shapely's `polygon.exterior.distance(Point)`. */
export function ringDistance(ring: readonly Pt[], p: Pt): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    best = Math.min(best, pointToSegment(p, ring[i]!, ring[(i + 1) % ring.length]!));
  }
  return best;
}

/** `(min_x, min_y, max_x, max_y)`, shapely's `bounds`. */
export function bounds(pts: readonly Pt[]): [number, number, number, number] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}

/**
 * Line through p1, p2 meets line through q1, q2; null when parallel. GEOS
 * `Intersection::intersection`, which works relative to the middle of the
 * segments' common envelope. That matters beyond precision: a horizontal
 * segment's crossing comes out exactly on it, so it passes the envelope test
 * that follows instead of falling back to an endpoint.
 */
function lineIntersection(p1: Pt, p2: Pt, q1: Pt, q2: Pt): Pt | null {
  const intMinX = Math.max(Math.min(p1[0], p2[0]), Math.min(q1[0], q2[0]));
  const intMaxX = Math.min(Math.max(p1[0], p2[0]), Math.max(q1[0], q2[0]));
  const intMinY = Math.max(Math.min(p1[1], p2[1]), Math.min(q1[1], q2[1]));
  const intMaxY = Math.min(Math.max(p1[1], p2[1]), Math.max(q1[1], q2[1]));
  const midx = (intMinX + intMaxX) / 2.0;
  const midy = (intMinY + intMaxY) / 2.0;
  const p1x = p1[0] - midx;
  const p1y = p1[1] - midy;
  const p2x = p2[0] - midx;
  const p2y = p2[1] - midy;
  const q1x = q1[0] - midx;
  const q1y = q1[1] - midy;
  const q2x = q2[0] - midx;
  const q2y = q2[1] - midy;
  const px = p1y - p2y;
  const py = p2x - p1x;
  const pw = p1x * p2y - p2x * p1y;
  const qx = q1y - q2y;
  const qy = q2x - q1x;
  const qw = q1x * q2y - q2x * q1y;
  const x = py * qw - qy * pw;
  const y = qx * pw - px * qw;
  const w = px * qy - qx * py;
  const xi = x / w;
  const yi = y / w;
  return Number.isFinite(xi) && Number.isFinite(yi) ? [xi + midx, yi + midy] : null;
}

const inEnv = (a: Pt, b: Pt, p: Pt): boolean =>
  p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0]) && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1]);

function nearestEndpoint(p1: Pt, p2: Pt, q1: Pt, q2: Pt): Pt {
  let best = p1;
  let d = pointToSegment(p1, q1, q2);
  for (const [p, a, b] of [[p2, q1, q2], [q1, p1, p2], [q2, p1, p2]] as const) {
    const dd = pointToSegment(p, a, b);
    if (dd < d) {
      d = dd;
      best = p;
    }
  }
  return best;
}

/** GEOS `LineIntersector::computeIntersection` on two segments: the first intersection point, if any. */
function segmentIntersection(p1: Pt, p2: Pt, q1: Pt, q2: Pt): Pt | null {
  const envP = [Math.min(p1[0], p2[0]), Math.min(p1[1], p2[1]), Math.max(p1[0], p2[0]), Math.max(p1[1], p2[1])];
  const envQ = [Math.min(q1[0], q2[0]), Math.min(q1[1], q2[1]), Math.max(q1[0], q2[0]), Math.max(q1[1], q2[1])];
  if (envP[0]! > envQ[2]! || envQ[0]! > envP[2]! || envP[1]! > envQ[3]! || envQ[1]! > envP[3]!) return null;
  const pq1 = orientation(p1, p2, q1);
  const pq2 = orientation(p1, p2, q2);
  if ((pq1 > 0 && pq2 > 0) || (pq1 < 0 && pq2 < 0)) return null;
  const qp1 = orientation(q1, q2, p1);
  const qp2 = orientation(q1, q2, p2);
  if ((qp1 > 0 && qp2 > 0) || (qp1 < 0 && qp2 < 0)) return null;
  if (pq1 === 0 && pq2 === 0 && qp1 === 0 && qp2 === 0) {
    const q1inP = inEnv(p1, p2, q1);
    const q2inP = inEnv(p1, p2, q2);
    const p1inQ = inEnv(q1, q2, p1);
    const p2inQ = inEnv(q1, q2, p2);
    if (q1inP && q2inP) return q1;
    if (p1inQ && p2inQ) return p1;
    if (q1inP && (p1inQ || p2inQ)) return q1;
    if (q2inP && (p1inQ || p2inQ)) return q2;
    return null;
  }
  if (pq1 === 0 || pq2 === 0 || qp1 === 0 || qp2 === 0) {
    if (eq(p1, q1) || eq(p1, q2)) return p1;
    if (eq(p2, q1) || eq(p2, q2)) return p2;
    if (pq1 === 0) return q1;
    if (pq2 === 0) return q2;
    if (qp1 === 0) return p1;
    return p2;
  }
  let pt = lineIntersection(p1, p2, q1, q2) ?? nearestEndpoint(p1, p2, q1, q2);
  if (!(inEnv(p1, p2, pt) && inEnv(q1, q2, pt))) pt = nearestEndpoint(p1, p2, q1, q2);
  return pt;
}

/** GEOS `Angle::sinCosSnap`: drop the rounding noise that would leave 6e-17 where 0 is meant. */
function sinCosSnap(ang: number): [number, number] {
  let s = Math.sin(ang);
  let c = Math.cos(ang);
  if (Math.abs(c) < 5e-16) c = 0;
  if (Math.abs(s) < 5e-16) s = 0;
  return [s, c];
}

const normalizeAngle = (a: number): number => {
  while (a > Math.PI) a -= PI_TIMES_2;
  while (a <= -Math.PI) a += PI_TIMES_2;
  return a;
};
const angleOf = (p0: Pt, p1: Pt): number => Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);

function angleBetweenOriented(tip1: Pt, tail: Pt, tip2: Pt): number {
  const a1 = angleOf(tail, tip1);
  const a2 = angleOf(tail, tip2);
  const ang = a2 - a1;
  if (ang <= -Math.PI) return ang + PI_TIMES_2;
  if (ang > Math.PI) return ang - PI_TIMES_2;
  return ang;
}

/** GEOS `Intersection::intersectionLineSegment`. */
function lineSegmentIntersection(l1: Pt, l2: Pt, s1: Pt, s2: Pt): Pt | null {
  const o1 = orientation(l1, l2, s1);
  if (o1 === 0) return s1;
  const o2 = orientation(l1, l2, s2);
  if (o2 === 0) return s2;
  if ((o1 > 0 && o2 > 0) || (o1 < 0 && o2 < 0)) return null;
  const pt = lineIntersection(l1, l2, s1, s2);
  if (pt) return pt;
  const perp = (p: Pt) => Math.abs((l2[0] - l1[0]) * (p[1] - l1[1]) - (l2[1] - l1[1]) * (p[0] - l1[0])) / dist(l1, l2);
  return perp(s1) < perp(s2) ? s1 : s2;
}

/** GEOS `BufferInputLineSimplifier`, including its quirk of sampling from the first vertex. */
function simplify(line: readonly Pt[], distanceTol: number): Pt[] {
  const tol = Math.abs(distanceTol);
  const angleOrientation = distanceTol < 0 ? CLOCKWISE : COUNTERCLOCKWISE;
  const deleted = line.map(() => false);
  const next = (i: number) => {
    let j = i + 1;
    while (j < line.length && deleted[j]) j++;
    return j;
  };
  const shallow = (p0: Pt, p1: Pt, p2: Pt) => pointToSegment(p1, p0, p2) < tol;
  const deletable = (i0: number, i1: number, i2: number) => {
    const p0 = line[i0]!;
    const p1 = line[i1]!;
    const p2 = line[i2]!;
    if (orientation(p0, p1, p2) !== angleOrientation) return false;
    if (!shallow(p0, p1, p2)) return false;
    const inc = Math.max(1, Math.floor((i2 - i0) / NUM_PTS_TO_CHECK));
    for (let i = i0; i < i2; i += inc) if (!shallow(p0, p1, line[i]!)) return false;
    return true;
  };
  let changed: boolean;
  do {
    changed = false;
    let index = 1;
    let mid = next(index);
    let last = next(mid);
    while (last < line.length) {
      let midDeleted = false;
      if (deletable(index, mid, last)) {
        deleted[mid] = true;
        midDeleted = true;
        changed = true;
      }
      index = midDeleted ? last : mid;
      mid = next(index);
      last = next(mid);
    }
  } while (changed);
  return line.filter((_, i) => !deleted[i]);
}

/** GEOS `OffsetSegmentGenerator` for a ring with mitre joins: the raw offset curve. */
class OffsetCurve {
  pts: Pt[] = [];
  private s0: Pt = [0, 0];
  private s1: Pt = [0, 0];
  private s2: Pt = [0, 0];
  private offset0: [Pt, Pt] = [[0, 0], [0, 0]];
  private offset1: [Pt, Pt] = [[0, 0], [0, 0]];
  private side = LEFT;
  private readonly minVertexDistance: number;
  // closingSegLengthFactor is 1 for anything but round joins.
  private readonly closingFactor = 1;

  constructor(private readonly distance: number) {
    this.minVertexDistance = distance * CURVE_VERTEX_SNAP_DISTANCE_FACTOR;
  }

  private add(p: Pt): void {
    const last = this.pts[this.pts.length - 1];
    if (last && dist(p, last) < this.minVertexDistance) return;
    this.pts.push(p);
  }

  closeRing(): void {
    if (this.pts.length < 1) return;
    if (eq(this.pts[0]!, this.pts[this.pts.length - 1]!)) return;
    this.pts.push(this.pts[0]!);
  }

  private offsetSegment(a: Pt, b: Pt): [Pt, Pt] {
    const sign = this.side === LEFT ? 1 : -1;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.sqrt(dx * dx + dy * dy);
    const ux = (sign * this.distance * dx) / len;
    const uy = (sign * this.distance * dy) / len;
    return [
      [a[0] - uy, a[1] + ux],
      [b[0] - uy, b[1] + ux],
    ];
  }

  initSideSegments(s1: Pt, s2: Pt, side: number): void {
    this.s1 = s1;
    this.s2 = s2;
    this.side = side;
    this.offset1 = this.offsetSegment(s1, s2);
  }

  addNextSegment(p: Pt, addStartPoint: boolean): void {
    if (eq(this.s2, p)) return;
    this.s0 = this.s1;
    this.s1 = this.s2;
    this.s2 = p;
    this.offset0 = this.offsetSegment(this.s0, this.s1);
    this.offset1 = this.offsetSegment(this.s1, this.s2);
    const o = orientation(this.s0, this.s1, this.s2);
    const outsideTurn = (o === CLOCKWISE && this.side === LEFT) || (o === COUNTERCLOCKWISE && this.side === RIGHT);
    if (o === 0) this.addCollinear(addStartPoint);
    else if (outsideTurn) this.addOutsideTurn();
    else this.addInsideTurn();
  }

  private addCollinear(addStartPoint: boolean): void {
    // Only a reversal (two intersection points) adds anything; a straight
    // continuation is covered by the next segment's own points.
    const a = this.s0;
    const b = this.s1;
    const c = this.s2;
    const reverses = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0;
    if (reverses) {
      if (addStartPoint) this.add(this.offset0[1]);
      this.add(this.offset1[0]);
    }
  }

  private addOutsideTurn(): void {
    if (dist(this.offset0[1], this.offset1[0]) < this.distance * OFFSET_SEGMENT_SEPARATION_FACTOR) {
      this.add(this.offset0[1]);
      return;
    }
    this.addMitreJoin(this.s1, this.offset0, this.offset1, this.distance);
  }

  private addInsideTurn(): void {
    const [a0, a1] = this.offset0;
    const [b0, b1] = this.offset1;
    const pt = segmentIntersection(a0, a1, b0, b1);
    if (pt) {
      this.add(pt);
      return;
    }
    // The offsets do not meet: the angle is sharp or the segments short. GEOS
    // runs a closing segment back towards the vertex, which its noding then
    // cuts away with the rest of the inverted loop.
    if (dist(a1, b0) < this.distance * INSIDE_TURN_VERTEX_SNAP_DISTANCE_FACTOR) {
      this.add(a1);
      return;
    }
    const f = this.closingFactor;
    const s1 = this.s1;
    this.add(a1);
    this.add([(f * a1[0] + s1[0]) / (f + 1), (f * a1[1] + s1[1]) / (f + 1)]);
    this.add([(f * b0[0] + s1[0]) / (f + 1), (f * b0[1] + s1[1]) / (f + 1)]);
    this.add(b0);
  }

  private addMitreJoin(corner: Pt, o0: [Pt, Pt], o1: [Pt, Pt], d: number): void {
    const limit = MITRE_LIMIT * d;
    const ip = lineIntersection(o0[0], o0[1], o1[0], o1[1]);
    if (ip && dist(ip, corner) <= limit) {
      this.add(ip);
      return;
    }
    const bevelDist = pointToSegment(corner, o0[1], o1[0]);
    if (bevelDist >= limit) {
      this.add(o0[1]);
      this.add(o1[0]);
      return;
    }
    // Limited mitre: cut the spike square to the bisector at the limit.
    const angInterior = angleBetweenOriented(this.s0, corner, this.s2);
    const dir0 = angleOf(corner, this.s0);
    const dirBisector = normalizeAngle(dir0 + angInterior / 2);
    const dirBisectorOut = normalizeAngle(dirBisector + Math.PI);
    const project = (p: Pt, len: number, dir: number): Pt => {
      const [s, c] = sinCosSnap(dir);
      return [p[0] + len * c, p[1] + len * s];
    };
    const mid = project(corner, limit, dirBisectorOut);
    const dirBevel = normalizeAngle(dirBisectorOut + PI_OVER_2);
    const bevel0 = project(mid, d, dirBevel);
    const bevel1 = project(mid, d, dirBevel + Math.PI);
    const i0 = lineSegmentIntersection(o0[0], o0[1], bevel0, bevel1);
    const i1 = lineSegmentIntersection(o1[0], o1[1], bevel0, bevel1);
    if (i0 && i1) {
      this.add(i0);
      this.add(i1);
      return;
    }
    this.add(o0[1]);
    this.add(o1[0]);
  }
}

/** GEOS `Area::ofRingSigned` is positive for clockwise rings; this is the other sign. */
function signedArea(ring: readonly Pt[]): number {
  if (ring.length < 3) return 0;
  const x0 = ring[0]![0];
  let sum = 0;
  for (let i = 1; i < ring.length - 1; i++) {
    const x = ring[i]![0] - x0;
    sum += x * (ring[i - 1]![1] - ring[i + 1]![1]);
  }
  return -sum / 2;
}

function triangleErodedCompletely(ring: readonly Pt[], d: number): boolean {
  const [p0, p1, p2] = ring as [Pt, Pt, Pt];
  const len0 = dist(p1, p2);
  const len1 = dist(p0, p2);
  const len2 = dist(p0, p1);
  const circum = len0 + len1 + len2;
  const centre: Pt = [
    (len0 * p0[0] + len1 * p1[0] + len2 * p2[0]) / circum,
    (len0 * p0[1] + len1 * p1[1] + len2 * p2[1]) / circum,
  ];
  return pointToSegment(centre, p0, p1) < Math.abs(d);
}

/** A closed ring of `points` (first point not repeated), as shapely's `Polygon(points)` holds it. */
function closedRing(points: readonly Pt[]): Pt[] {
  const ring = [...points];
  if (ring.length && !eq(ring[0]!, ring[ring.length - 1]!)) ring.push(ring[0]!);
  return ring;
}

/**
 * A region bounded by closed curves, inside wherever the curves' winding
 * number times `sign` is at least one. For a plain polygon that is its
 * inside; for an eroded one it is GEOS's buffer with the inverted loops left
 * out.
 */
export class Region {
  constructor(
    readonly curves: readonly (readonly Pt[])[],
    readonly sign: number,
  ) {}

  get isEmpty(): boolean {
    return this.curves.length === 0;
  }

  /** Leftmost x any curve reaches; at or left of the region's own bound. */
  get minX(): number {
    let m = Infinity;
    for (const c of this.curves) for (const p of c) m = Math.min(m, p[0]);
    return m;
  }

  /** Inside x-ranges along the horizontal line at `y`, left to right, touching ranges merged. */
  intervals(y: number): [number, number][] {
    const xs: { x: number; dir: number }[] = [];
    for (const c of this.curves) {
      for (let i = 0; i + 1 < c.length; i++) {
        const a = c[i]!;
        const b = c[i + 1]!;
        if (a[1] > y === b[1] > y) continue;
        const x = a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
        xs.push({ x, dir: b[1] > a[1] ? 1 : -1 });
      }
    }
    xs.sort((p, q) => p.x - q.x);
    const out: [number, number][] = [];
    let w = 0;
    let start = 0;
    let i = 0;
    while (i < xs.length) {
      // Crossings at one x happen together; inside-ness changes only after all of them.
      const x = xs[i]!.x;
      const was = w * this.sign >= 1;
      // An upward crossing on the left is a clockwise turn round the point.
      while (i < xs.length && xs[i]!.x === x) w -= xs[i++]!.dir;
      const is = w * this.sign >= 1;
      if (!was && is) start = x;
      else if (was && !is) out.push([start, x]);
    }
    return out;
  }

  /**
   * shapely's `split(LineString([(x0, y), (x1, y)]), polygon)`: the line cut
   * wherever it crosses the outline, as `[start, end]` pieces left to right.
   */
  splitLine(x0: number, x1: number, y: number): [number, number][] {
    const cuts: number[] = [];
    for (const [a, b] of this.intervals(y)) {
      if (a > x0 && a < x1) cuts.push(a);
      if (b > x0 && b < x1) cuts.push(b);
    }
    const pieces: [number, number][] = [];
    let s = x0;
    for (const c of cuts) {
      if (c > s) pieces.push([s, c]);
      s = Math.max(s, c);
    }
    pieces.push([s, x1]);
    return pieces;
  }

  /** shapely's `polygon.contains(LineString([(x0, y), (x1, y)]))`. */
  containsLine(x0: number, x1: number, y: number): boolean {
    if (!(x1 > x0)) return false;
    return this.intervals(y).some(([a, b]) => a <= x0 && x1 <= b);
  }

  /** Whether `p` is inside or on the outline. */
  covers(p: Pt): boolean {
    for (const c of this.curves) {
      for (let i = 0; i + 1 < c.length; i++) if (pointToSegment(p, c[i]!, c[i + 1]!) === 0) return true;
    }
    return this.intervals(p[1]).some(([a, b]) => a <= p[0] && p[0] <= b);
  }
}

/** shapely's `Polygon(points)` as a region, for a simple polygon. */
export function polygonRegion(points: readonly Pt[]): Region {
  const ring = closedRing(points);
  return new Region([ring], signedArea(ring) > 0 ? 1 : -1);
}

/**
 * shapely's `Polygon(points).buffer(-d, join_style=2)`: the
 * polygon shrunk by `d` (grown, for `d < 0`) with mitred corners, as GEOS
 * computes it.
 */
export function erodeMitre(points: readonly Pt[], d: number): Region {
  // fillHoles erodes by its border space less a hair, which at a border
  // space of 0 is a buffer outwards: GEOS offsets to the other side.
  if (d === 0) return polygonRegion(points);
  const grow = d < 0;
  d = Math.abs(d);
  const raw = closedRing(points);
  if (raw.length < 4) return new Region([], 1);
  if (grow) {
    // Never eroded away.
  } else if (raw.length === 4) {
    if (triangleErodedCompletely(raw, d)) return new Region([], 1);
  } else {
    const [x0, y0, x1, y1] = bounds(raw);
    if (2 * d > Math.min(x1 - x0, y1 - y0)) return new Region([], 1);
  }

  const ring = raw.filter((p, i) => i === 0 || !eq(p, raw[i - 1]!));
  if (ring.length < 3) return new Region([], 1);

  // A negative buffer offsets to the right of a clockwise shell; a
  // counter-clockwise one is walked as it is, offset to its left.
  const ccw = ring.length >= 4 && signedArea(ring) > 0;
  const side = ccw !== grow ? LEFT : RIGHT;
  if (ring.length <= 2) return new Region([], 1);

  const tol = (side === RIGHT ? -1 : 1) * (d / SIMPLIFY_FACTOR);
  const simp = simplify(ring, tol);
  const gen = new OffsetCurve(d);
  const n = simp.length - 1;
  gen.initSideSegments(simp[n - 1]!, simp[0]!, side);
  for (let i = 1; i <= n; i++) gen.addNextSegment(simp[i]!, i !== 1);
  gen.closeRing();
  const curve = gen.pts;

  if (!grow && curveInverted(ring, d, curve)) return new Region([], 1);
  return new Region([curve], ccw ? 1 : -1);
}

/** GEOS skips a small ring's curve once it has turned inside out, and with it the whole buffer. */
function curveInverted(ring: readonly Pt[], d: number, curve: readonly Pt[]): boolean {
  if (ring.length <= 3 || ring.length >= MAX_INVERTED_RING_SIZE) return false;
  if (curve.length > INVERTED_CURVE_VERTEX_FACTOR * ring.length) return false;
  const tol = NEARNESS_FACTOR * d;
  const toRing = (p: Pt) => {
    let m = Infinity;
    for (let i = 0; i + 1 < ring.length; i++) m = Math.min(m, pointToSegment(p, ring[i]!, ring[i + 1]!));
    return m;
  };
  for (let i = 0; i < curve.length; i++) {
    const v = curve[i]!;
    if (toRing(v) > tol) return false;
    const w = curve[i < curve.length - 1 ? i + 1 : 0]!;
    if (toRing([(v[0] + w[0]) / 2, (v[1] + w[1]) / 2]) > tol) return false;
  }
  return true;
}

/**
 * A seeded stand-in for Python's `random`, for `fillHoles`' random pattern:
 * boxes.py draws a new pattern on every run, and the port draws the same one
 * for the same settings, so a preview matches its export. Mulberry32.
 */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** shapely's `Point(x, y).buffer(r)`: GEOS's 64-gon, clockwise from (x + r, y). */
export function pointBuffer(x: number, y: number, r: number): Pt[] {
  const quantum = PI_OVER_2 / QUADRANT_SEGMENTS;
  const nSegs = Math.trunc(PI_TIMES_2 / quantum + 0.5);
  const inc = PI_TIMES_2 / nSegs;
  const pts: Pt[] = [[x + r, y]];
  for (let i = 0; i < nSegs; i++) {
    const [s, c] = sinCosSnap(-i * inc);
    const p: Pt = [x + r * c, y + r * s];
    if (dist(p, pts[pts.length - 1]!) >= r * CURVE_VERTEX_SNAP_DISTANCE_FACTOR) pts.push(p);
  }
  return pts;
}

/**
 * shapely's `polygon.contains(other)` for a simple polygon and a convex one:
 * every vertex of `inner` inside or on `outer`, no vertex of `outer` inside
 * `inner`, and no edges crossing.
 */
export function containsConvex(outer: readonly Pt[], inner: readonly Pt[]): boolean {
  const region = polygonRegion(outer);
  if (!inner.every((p) => region.covers(p))) return false;
  const innerRegion = polygonRegion(inner);
  const innerRing = closedRing(inner);
  const onInner = (p: Pt) => {
    for (let i = 0; i + 1 < innerRing.length; i++) if (pointToSegment(p, innerRing[i]!, innerRing[i + 1]!) === 0) return true;
    return false;
  };
  if (outer.some((p) => innerRegion.covers(p) && !onInner(p))) return false;
  const outerRing = closedRing(outer);
  for (let i = 0; i + 1 < outerRing.length; i++) {
    for (let j = 0; j + 1 < innerRing.length; j++) {
      const a = outerRing[i]!;
      const b = outerRing[i + 1]!;
      const c = innerRing[j]!;
      const e = innerRing[j + 1]!;
      const o1 = orientation(a, b, c);
      const o2 = orientation(a, b, e);
      const o3 = orientation(c, e, a);
      const o4 = orientation(c, e, b);
      if (o1 * o2 < 0 && o3 * o4 < 0) return false;
    }
  }
  return true;
}
