/**
 * Galton Board — this port's own; boxes.py has no counterpart.
 *
 * Balls run from a hopper through a triangle of pegs into bins and pile up in
 * a bell curve. The board is a flat channel a little deeper than one ball:
 *
 * - The back panel carries everything. Every wall and bin divider is a strip
 *   as wide as the channel is deep, with fingers on its back edge only.
 * - The front is rigid clear sheet, clamped on by bolts outside the walls. It
 *   has no joints, so it can be any thickness, and comes off to free a jam.
 *   Strips as deep as the walls stand either side of the bolts.
 * - A wooden frame over it, with windows the shape of the channel, spreads the
 *   bolts' load and holds down sheet thin enough to cut by hand. Few lasers
 *   in a hobby workshop cut clear plastic, so by default the front is only
 *   described, not drawn.
 * - The pegs fill a trapeze wider than the neck the balls fall from, so on a
 *   run they do not reach the walls. The walls follow it up, a clear lane
 *   outside the pegs, then a roof leads in to the neck, and above that they
 *   open out into the hopper. The slopes are what lets a sealed board reload:
 *   upside down, they funnel the balls back, along that lane.
 *
 * `galtonGeometry` works in the board's own frame: x = 0 on the centre line,
 * y = 0 on the floor of the bins, y up. Rows and slopes are those of an
 * equilateral lattice, so every gap between neighbouring pegs is the same.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { ETCHING } from '../geom/colors';
import type { ParamValues } from '../params/schema';
import { b, n, s, type GeneratorDef } from './types';

export type Reload = 'flip' | 'open';
export type PegKind = 'round' | 'square';
export type CurveFace = 'front' | 'back' | 'none';
export type BoltSize = 'M3' | 'M4';

export interface GaltonOptions {
  reload: Reload;
  ball: number;
  balls: number;
  rows: number;
  pegKind: PegKind;
  /** Diameter of round pegs. Square ones are as thick as the sheet. */
  pegDiameter: number;
  /** Added to the peg holes' size. */
  pegFit: number;
  /** Round pegs reach through the front as well. */
  pegFront: boolean;
  curve: CurveFace;
  stand: boolean;
  /** How far the stand leans the board back, in degrees. */
  lean: number;
  frontThickness: number;
  /** A hand-cut front is left out of the drawing. */
  frontCut: 'hand' | 'laser';
  frame: boolean;
  /** Bars across the pegs in the frame. */
  crossbars: number;
  bolt: BoltSize;
  /** Neck width, in balls. */
  neck: number;
  /** Pegs in the top row beyond those that span the neck, on each side. */
  spare: number;
  /** A peg in the hopper, this many neck widths above it, to break up jams; 0 for none. */
  antijam: number;
  /** Size the bins for one or two standard deviations over the fullest bin's mean. */
  binMargin: 1 | 2;
  /** 0 for automatic, for each of these. */
  pitch: number;
  depth: number;
  binHeight: number;
}

export const BOLTS: Record<BoltSize, { d: number; headD: number; nutH: number }> = {
  M3: { d: 3, headD: 5.5, nutH: 2.4 },
  M4: { d: 4, headD: 7, nutH: 3.2 },
};
const BOLT_LENGTHS = [10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 60];

const RAD = Math.PI / 180;
const SIN60 = Math.sqrt(3) / 2;
const TAN60 = Math.sqrt(3);
/** Share of the hopper balls really fill, loosely poured in one layer. */
const PACKING = 0.7;
/**
 * Gaps between pegs and bin widths that work, in balls. Balls pour from the
 * neck together, and in any gap under two balls wide a pair can lean on each
 * other and hold up all the rest, so both are over two. Wider than the most,
 * balls miss pegs, and three abreast start to wedge in a bin.
 */
const GAP = { min: 2.1, max: 2.6 };
const BIN = { min: 2.1, max: 2.5 };
/** Bins that take one ball at a time are too narrow for a pair to wedge. */
const SINGLE = { min: 1.15, max: 1.6 };
/** The least of a peg that must stand in a ball's way straight down, in balls, or it misses every row. */
const BITE = 0.1;
/** How far inside those ranges the automatic pitch keeps, in balls. */
const SLACK = 0.05;
/**
 * Clearance between the outer pegs and the walls round them, in balls. It must
 * let two balls by, like the gaps: turned over to reload, balls roll down the
 * shoulders together, and a pair would wedge between them and a closer peg.
 */
const LANE = 2.2;
/** The least room each side of the anti-jam peg, in balls: with less, it jams the neck itself. */
const ANTIJAM_ROOM = 3;
/**
 * Slope of the roof from the shoulders in to the neck. Steep enough for balls
 * to roll down it when the board is turned over, but no more: the steeper it
 * is, the further they fall from the neck to the first pegs.
 */
const ROOF = 35 * RAD;
/** Clearance above and below the open board's gate. */
const GATE_PLAY = 0.5;

export type Pt = readonly [number, number];

/**
 * A strip standing on the back panel. `a` to `b` is the face the balls touch;
 * the strip's thickness lies to the left of that direction when `side` is 1,
 * to the right when −1.
 */
export interface Wall {
  name: string;
  a: Pt;
  b: Pt;
  side: 1 | -1;
}

export interface GaltonGeometry {
  /** Size of a peg across its widest. */
  pegD: number;
  pitch: number;
  rowHeight: number;
  /** Clear width between neighbouring pegs, and inside a bin. */
  pegGap: number;
  binWidth: number;
  depth: number;
  /** Inside width of the board. */
  width: number;
  binHeight: number;
  /** Pegs in the top row, and bins: one more than the last row's pegs. */
  topRow: number;
  bins: number;
  /** Spread of the ideal curve, as a standard deviation in bins. */
  spread: number;
  balls: number;
  /** The fullest bin's share of the balls. */
  peak: number;
  /** The peg in the hopper that breaks up jams. */
  antijam: Pt | null;
  /** How much each further ball raises the pile in a bin. */
  perBall: number;
  pegs: Pt[];
  walls: Wall[];
  neck: { y: number; width: number };
  /** Top of the hopper, and the area it has for balls. */
  top: number;
  hopperArea: number;
  /** The frame's openings, anticlockwise; none without a frame. */
  windows: Pt[][];
  /** The panels' outline. */
  panel: { x0: number; y0: number; x1: number; y1: number };
  bolts: Pt[];
  boltLength: number;
  pegLength: number;
  gate: { top: number; x0: number; x1: number } | null;
  stand: {
    slotWidth: number;
    slotDepth: number;
    raise: number;
    footDepth: number;
    /** A foot's outline, anticlockwise, front at x = 0. */
    foot: Pt[];
    /** The rails' finger holes in a foot: a column at x, from y0 up. */
    backRail: { x: number; y0: number; length: number };
    frontRail: { x: number; y0: number; length: number } | null;
    /** Where the board's bottom sits in a foot, and its direction up. */
    seat: { front: Pt; back: Pt; up: Pt };
    /** Between the feet. */
    span: number;
    tray: { x: number; y: number; h: number } | null;
  };
  issues: { message: string; param: string }[];
  /** Nothing sensible to draw. */
  fatal: boolean;
}

/** Whether the pegs reach through the front: only worth it if a laser cuts the holes. */
const pegsThrough = (o: GaltonOptions) => o.pegFront && o.pegKind === 'round' && o.frontCut === 'laser';

/** The standard normal distribution's cumulative probability (Abramowitz and Stegun 7.1.26). */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const k = 1 / (1 + 0.3275911 * x);
  const erf = 1 - k * (0.254829592 + k * (-0.284496736 + k * (1.421413741 + k * (-1.453152027 + k * 1.061405429)))) * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/** Chance of each bin, left to right, after `rows` fair left-or-right turns. */
export function binomial(rows: number): number[] {
  let p = [1];
  for (let r = 0; r < rows; r++) p = Array.from({ length: p.length + 1 }, (_, i) => ((p[i - 1] ?? 0) + (p[i] ?? 0)) / 2);
  return p;
}

/**
 * Height each ball adds in a bin `w` wide. In a narrow bin they stack in a
 * zigzag, each resting on the last and the opposite wall; once there is room
 * for rows, it is the area they fill.
 */
export function heightPerBall(ball: number, w: number): number {
  const across = w - ball;
  if (across <= 0) return ball;
  if (across <= SIN60 * ball) return Math.sqrt(ball * ball - across * across);
  return (Math.PI * ball * ball) / 4 / (0.75 * w);
}

export function galtonGeometry(o: GaltonOptions, t: number): GaltonGeometry {
  const issues: GaltonGeometry['issues'] = [];
  let fatal = false;
  const fail = (message: string, param: string) => {
    issues.push({ message, param });
    fatal = true;
  };
  const rows = Math.max(1, Math.round(o.rows));
  const balls = Math.max(1, Math.round(o.balls));
  const d = o.ball;
  const bolt = BOLTS[o.bolt];

  // A square peg stands on its corner, so it is its diagonal across.
  const pegD = o.pegKind === 'square' ? t * Math.SQRT2 : o.pegDiameter;
  // One pitch spaces both the pegs and the dividers under the last row, so it
  // must suit both. Every other row's pegs line up, half a pitch from the
  // next row's: too far apart for their size, and a ball falls between the
  // columns without touching any. That, or gaps too wide, spoils the curve
  // but jams nothing, so it only warns.
  // The auto pitch is the closest that works, for the smallest board, but a
  // little inside the ranges, for dowel, sheet and kerf that are not quite
  // what they say.
  const lo = Math.max(pegD + GAP.min * d, t + BIN.min * d);
  const widest = Math.min(pegD + GAP.max * d, 2 * pegD + (2 - BITE) * d);
  const hi = t + BIN.max * d;
  const slack = SLACK * d;
  // Round pegs this close to the dividers' thickness leave room for that.
  const from = Math.max(
    1,
    t - (GAP.max - BIN.min - SLACK) * d,
    (t + (BIN.min - 2 + BITE + SLACK) * d) / 2,
    (GAP.min - 2 + BITE + SLACK) * d,
  );
  const to = t + (BIN.max - GAP.min - 2 * SLACK) * d;
  // Rounded inwards, so both ends are inside it.
  const pegsThatWork = `Use round pegs ${(Math.ceil(from * 10 - 1e-6) / 10).toFixed(1)} to ${(Math.floor(to * 10 + 1e-6) / 10).toFixed(1)} mm across.`;
  const pegParam = o.pegKind === 'square' ? 'peg_type' : 'peg_diameter';
  const pegsAre = o.pegKind === 'square' ? `Square pegs from this sheet, ${pegD.toFixed(1)} mm across,` : `${pegD} mm pegs`;
  let pitch: number;
  let mismatched = false;
  if (o.pitch > 0) pitch = o.pitch;
  else if (lo > hi) {
    // No pitch gives both: draw nothing rather than a board that jams, and
    // say only what would fix it.
    mismatched = true;
    pitch = lo;
    fail(
      `${pegsAre} with ${t} mm dividers leave no spacing where balls pass both the pegs and the bins without jamming. ${pegsThatWork}`,
      pegParam,
    );
  } else if (hi - lo < 2 * slack) {
    pitch = (lo + hi) / 2;
    issues.push({
      message: `${pegsAre} only just work with ${t} mm dividers: a little off in the dowel, the sheet or the cut could let balls jam. ${pegsThatWork}`,
      param: pegParam,
    });
  } else pitch = lo + slack;
  if (!(o.pitch > 0) && !fatal && pitch > widest + 1e-6) {
    issues.push({
      message: `${pegsAre} are thin for ${d} mm balls and ${t} mm dividers: some balls will fall between them, so the curve will be less even. ${pegsThatWork}`,
      param: pegParam,
    });
  }
  const pegGap = pitch - pegD;
  const binWidth = pitch - t;
  if (!mismatched && Math.min(pegGap, binWidth) < 1.1 * d) {
    fail(
      `A ${d} mm ball needs at least ${(Math.ceil(lo * 10 - 1e-6) / 10).toFixed(1)} mm of peg spacing to pass the pegs and drop into the bins without jamming.`,
      'pitch',
    );
  } else if (o.pitch > 0) {
    // Chosen by hand: say which range it is outside, if any.
    const balls = (v: number) => (v / d).toFixed(2);
    // Typed to a tenth or so, so a hair under a limit is on it.
    const eps = 1e-6;
    if (binWidth > BIN.max * d + eps) {
      issues.push({ message: `Bins ${balls(binWidth)} balls wide, over ${BIN.max}, let three balls wedge side by side.`, param: 'pitch' });
    } else if (binWidth < SINGLE.min * d - eps) {
      issues.push({ message: `Bins ${balls(binWidth)} balls wide, under ${SINGLE.min}, are tight enough to jam.`, param: 'pitch' });
    } else if (binWidth > SINGLE.max * d + eps && binWidth < BIN.min * d - eps) {
      issues.push({ message: `Bins ${balls(binWidth)} balls wide, between ${SINGLE.max} and ${BIN.min}, let two balls wedge side by side.`, param: 'pitch' });
    }
    if (pitch > widest + eps) {
      issues.push({ message: `Gaps ${balls(pegGap)} balls wide are too wide for these pegs: balls miss them.`, param: 'pitch' });
    } else if (pegGap < GAP.min * d - eps) {
      issues.push({ message: `Gaps ${balls(pegGap)} balls wide, under ${GAP.min}, let two balls wedge between the pegs and hold up the rest.`, param: 'pitch' });
    }
  }
  const depth = o.depth > 0 ? o.depth : 1.25 * d;
  if (depth < d + 0.2) fail(`The channel must be deeper than the ${d} mm balls.`, 'depth');
  else if (depth > 1.6 * d) {
    issues.push({ message: 'In a channel this deep, balls can wedge two abreast. Keep it under 1.6 balls.', param: 'depth' });
  } else if (depth < 1.1 * d - 1e-6) {
    issues.push({ message: `A channel this shallow pinches the balls if the front bows or the sheet is uneven. Make it at least ${(Math.ceil(11 * d - 1e-6) / 10).toFixed(1)} mm.`, param: 'depth' });
  }
  const rowHeight = pitch * SIN60;

  const neckWidth = Math.max(o.neck * d, 1.1 * d);
  // With a peg above it to break up the arches that jam it, a neck can be
  // narrower: in experiments such an obstacle cuts jamming many times over.
  const jams = o.antijam > 0 ? 3.5 : 5;
  if (o.neck < jams) {
    issues.push({ message: `A neck under about ${jams} balls wide is likely to jam${o.antijam > 0 ? '' : ', unless there is an anti-jam peg above it'}.`, param: 'neck' });
  }
  // The outer pegs move out by half a pitch a row, as fast as a ball can turn
  // that way, so spare pegs beyond the neck keep the balls off the walls.
  const spare = Math.max(0, Math.round(o.spare));
  const topRow = Math.ceil(1 + neckWidth / pitch - 1e-9) + 2 * spare;
  const bins = rows + topRow;
  const width = bins * pitch - t;

  // How far the curve spreads, in bins: the rows' turns, and where in the
  // neck each ball started, taken as anywhere across it.
  const spread = Math.sqrt(rows / 4 + (neckWidth / pitch) ** 2 / 12);
  // The fullest bin is the middle one, or with an even number the two either
  // side of the middle.
  const middle = bins % 2 ? 0 : 0.5;
  const peak = normalCdf((middle + 0.5) / spread) - normalCdf((middle - 0.5) / spread);
  // Bins tall enough for the fullest one, but for an unlucky run.
  const perBall = heightPerBall(d, binWidth);
  const mean = balls * peak;
  const pile = (count: number) => d + perBall * Math.max(0, count - 1);
  const likely = pile(Math.min(balls, mean + o.binMargin * Math.sqrt(mean * (1 - peak))));
  const binHeight = o.binHeight > 0 ? o.binHeight : Math.ceil(likely);
  if (binHeight < likely - 1e-6) {
    issues.push({
      message: `The middle bins are likely to overflow: ${balls} balls want about ${Math.ceil(likely)} mm.`,
      param: 'bin_height',
    });
  }

  // Each divider stands under a peg of the last row, with an empty row between
  // them: any closer and balls jam between the pegs and the dividers' tops.
  const yLast = binHeight + pegD / 2 + 0.4 * d + rowHeight;
  const yFirst = yLast + (rows - 1) * rowHeight;
  const pegs: Pt[] = [];
  for (let r = 0; r < rows; r++) {
    const n = topRow + r;
    for (let i = 0; i < n; i++) pegs.push([(i - (n - 1) / 2) * pitch, yFirst - r * rowHeight]);
  }
  // The shoulder and the roof both pass this far from the top row's outer peg,
  // which is at xOuter. They meet at (xRoof, yRoof).
  const clearance = pegD / 2 + LANE * d;
  const xOuter = ((topRow - 1) / 2) * pitch;
  const yNeck = yFirst + clearance / Math.cos(ROOF) + (xOuter - neckWidth / 2) * Math.tan(ROOF);
  const out = clearance / SIN60;
  const past = (out - clearance / (TAN60 * Math.cos(ROOF))) / (1 - Math.tan(ROOF) / TAN60);
  const xRoof = xOuter + past;
  const yRoof = yFirst + (out - past) * TAN60;
  // Where the shoulder meets the side wall, near the last row.
  const ySide = yFirst - (width / 2 - xOuter - out) * TAN60;
  if (!fatal && width / 2 - (((bins - 2) / 2) * pitch + pegD / 2) < 1.1 * d) {
    fail('There is no room for a ball between the last peg and the side.', 'pitch');
  }
  // The hopper opens at the same slope until it has the area, or meets the
  // sides and carries on straight.
  const area = (balls * Math.PI * d * d) / 4 / PACKING;
  const flareMax = (width / 2 - neckWidth / 2) * TAN60;
  const flareArea = (h: number) => neckWidth * h + (h * h) / TAN60;
  let flare = (TAN60 / 2) * (Math.sqrt(neckWidth * neckWidth + (4 * area) / TAN60) - neckWidth) + d;
  let straight = 0;
  if (flare > flareMax - t) {
    flare = flareMax;
    straight = Math.max(2 * t, (area - flareArea(flareMax)) / width + d);
  }
  flare = Math.max(flare, 2 * t);
  // Tall enough for the anti-jam peg, with room above it for a ball.
  const above = o.antijam * neckWidth;
  const headroom = o.antijam > 0 ? above + pegD / 2 + 1.5 * d : 0;
  if (straight > 0 || headroom > flareMax) straight = Math.max(straight, headroom - flare);
  else flare = Math.max(flare, headroom);
  const top = yNeck + flare + straight;
  const xFlare = neckWidth / 2 + flare / TAN60;

  // A peg in the hopper over the neck, clear of the walls' nearest points:
  // the neck's corners, the slopes, or the sides above them.
  let antijam: Pt | null = null;
  if (o.antijam > 0) {
    const slope = above * SIN60 < neckWidth / 4 ? Math.hypot(neckWidth / 2, above) : (neckWidth / 2) * SIN60 + above / 2;
    const room = Math.min(slope, width / 2) - pegD / 2;
    if (room < ANTIJAM_ROOM * d) {
      issues.push({ message: 'The anti-jam peg is too close to the neck: put it higher, or it only makes a new place to jam.', param: 'antijam' });
    } else antijam = [0, yNeck + above];
  }

  const walls: Wall[] = [];
  for (const [sx, where] of [[-1, 'left'], [1, 'right']] as const) {
    const pair = (name: string, a: Pt, to: Pt) =>
      walls.push({ name: `${where} ${name}`, a: [sx * a[0], a[1]], b: [sx * to[0], to[1]], side: sx === 1 ? -1 : 1 });
    pair('side', [width / 2, 0], [width / 2, ySide]);
    pair('shoulder', [width / 2, ySide], [xRoof, yRoof]);
    pair('roof', [xRoof, yRoof], [neckWidth / 2, yNeck]);
    // At the neck the walls turn away from the channel, so the hopper wall's
    // thickness would run into the roof's end: start it where it just clears.
    const cut = t * Math.sin(60 * RAD + ROOF);
    pair('hopper wall', [neckWidth / 2 + cut / 2, yNeck + cut * SIN60], [xFlare, yNeck + flare]);
    if (straight > 0) pair('upper side', [width / 2, yNeck + flare], [width / 2, top]);
  }
  for (let i = 1; i < bins; i++) {
    const x = (i - bins / 2) * pitch + t / 2;
    walls.push({ name: `divider ${i}`, a: [x, 0], b: [x, binHeight], side: 1 });
  }

  // Panels: a flange outside the side walls for the bolts and the feet. The
  // bolts must have something to clamp on both sides, or they bend the panels
  // together and crack the front: a rim runs outside them, and above the
  // shoulders, where the side walls turn inward, a rail carries on up inside.
  const web = Math.max(5, t);
  const channel = bolt.d + 6;
  const xBolt = width / 2 + t + channel / 2;
  const xRim = width / 2 + t + channel;
  const half = xRim + t + web;
  // The shoulder's and the hopper's thickness each reach the line 2t past their faces.
  const rail0 = ySide + 2 * t;
  const rail1 = Math.min(top, yNeck + flareMax - 2 * t);
  for (const [sx, where] of [[-1, 'left'], [1, 'right']] as const) {
    const side = sx === 1 ? -1 : 1;
    walls.push({ name: `${where} rim`, a: [sx * xRim, 0], b: [sx * xRim, top], side });
    if (rail1 - rail0 > 3 * t) {
      walls.push({ name: `${where} rail`, a: [(sx * width) / 2, rail0], b: [(sx * width) / 2, rail1], side });
    }
  }
  let y0: number;
  let y1: number;
  let gate: GaltonGeometry['gate'] = null;
  if (o.reload === 'flip') {
    walls.push({ name: 'floor', a: [-width / 2 - t, 0], b: [width / 2 + t, 0], side: -1 });
    walls.push({ name: 'lid', a: [-xFlare - t, top], b: [xFlare + t, top], side: 1 });
    y0 = -t - web;
    y1 = top + t + web;
  } else {
    // The floor is a gate that slides out sideways. It rests on two ledges
    // outside the bins, so nothing is in the way of the balls.
    gate = { top: -2 * GATE_PLAY, x0: -half + 2, x1: half };
    const ledge = gate.top - t;
    walls.push({ name: 'left ledge', a: [-half + 2, ledge], b: [-width / 2, ledge], side: -1 });
    walls.push({ name: 'right ledge', a: [width / 2, ledge], b: [half - 2, ledge], side: -1 });
    y0 = ledge - t - web;
    y1 = top + web;
  }
  const height = y1 - y0;
  if (Math.max(height, 2 * half) > MAX_SIZE) {
    fail(
      `This board would be ${(2 * half / 1000).toFixed(1)} × ${(height / 1000).toFixed(1)} m. Use fewer or smaller balls, or fewer rows.`,
      height > 2 * half ? 'balls' : 'rows',
    );
  }

  // Bolts down both flanges, clear of the stand's slot at the bottom and,
  // for a board that is stood on its head, the top.
  const slotDepth = Math.min(40, Math.max(15, 0.07 * height));
  const clear = bolt.headD / 2 + 2;
  const low = y0 + slotDepth + clear;
  const high = y1 - (o.reload === 'flip' ? slotDepth : 4) - clear;
  const gaps = Math.max(1, Math.ceil((high - low) / 150));
  const bolts: Pt[] = [];
  for (let i = 0; i <= gaps; i++) {
    const y = low + ((high - low) * i) / gaps;
    bolts.push([-xBolt, y], [xBolt, y]);
  }
  // And a pair in the waist, where the panels would otherwise be held only at
  // their edges, when there is room between the slopes and the flange.
  // The bolt sits as far from the roof as from the hopper wall.
  const reach = (t + bolt.d / 2 + 3) / Math.sin(60 * RAD + ROOF);
  const waist = neckWidth / 2 + reach * (Math.cos(ROOF) + 0.5);
  const yWaist = yNeck + reach * (SIN60 - Math.sin(ROOF));
  // The slopes are close by on the neck's side; a post closes the triangle.
  const xPost = waist + channel / 2;
  const post0 = Math.max(yWaist - 15, yNeck - (xPost - neckWidth / 2) * Math.tan(ROOF) + t / Math.cos(ROOF) + 1);
  const post1 = Math.min(yWaist + 15, yNeck + (xPost - neckWidth / 2) * TAN60 - 2 * t - 1);
  if (xPost + t + 2 < width / 2 && post1 - post0 > 3 * t) {
    for (const [sx, where] of [[-1, 'left'], [1, 'right']] as const) {
      bolts.push([sx * waist, yWaist]);
      walls.push({ name: `${where} post`, a: [sx * xPost, post0], b: [sx * xPost, post1], side: sx === 1 ? -1 : 1 });
    }
  }

  // The frame's windows have the walls' faces for edges, cut across by bars.
  // A bar lies along a row of pegs, where it hides the least of the balls.
  const windows: Pt[][] = [];
  if (o.frame) {
    const bar = Math.max(8, 2 * t);
    const room = Math.max(0, Math.floor(((rows - 1) * rowHeight) / (3 * bar)));
    const wanted = Math.max(0, Math.round(o.crossbars));
    const bars = Math.min(wanted, room);
    if (bars < wanted) {
      issues.push({ message: `There is only room for ${bars} across the pegs.`, param: 'crossbars' });
    }
    const face: Pt[] = [[width / 2, 0], [width / 2, ySide], [xRoof, yRoof], [neckWidth / 2, yNeck], [xFlare, yNeck + flare]];
    if (straight > 0) face.push([width / 2, top]);
    const at = (y: number): number => {
      const i = Math.max(1, face.findIndex((p) => p[1] >= y));
      const [a, c] = [face[i - 1]!, face[i]!];
      return a[0] + ((c[0] - a[0]) * (y - a[1])) / (c[1] - a[1]);
    };
    let from = 0;
    for (let i = 1; i <= bars + 1; i++) {
      const y = yLast + Math.round(((rows - 1) * i) / (bars + 1)) * rowHeight;
      const to = i > bars ? top : y - bar / 2;
      const right: Pt[] = [[at(from), from], ...face.filter((p) => p[1] > from && p[1] < to), [at(to), to]];
      windows.push([...right, ...right.map(([px, py]) => [-px, py] as const).reverse()]);
      from = y + bar / 2;
    }
  } else if (o.frontThickness < width / 160) {
    issues.push({
      message: `A front this thin is likely to bow on a board this wide. Use at least ${(Math.ceil(width / 16) / 10).toFixed(1)} mm, or add the frame.`,
      param: 'front_thickness',
    });
  }

  const inner = t + depth + o.frontThickness;
  const stack = inner + (o.frame ? t : 0);
  const need = stack + bolt.nutH + 1;
  const boltLength = BOLT_LENGTHS.find((l) => l >= need) ?? Math.ceil(need / 10) * 10;
  const through = pegsThrough(o);

  const slotWidth = stack + 0.6;
  const span = 2 * xBolt - t;
  // The feet's slot leans back, so the board rests against its back panel and
  // the balls roll on that, not on the clear front. Relative to the middle of
  // the slot's bottom: `up` along it and `across` it, towards the back.
  const lean = Math.max(0, o.lean) * RAD;
  const up: Pt = [Math.sin(lean), Math.cos(lean)];
  const across: Pt = [Math.cos(lean), -Math.sin(lean)];
  const w = slotWidth;
  const rise = slotDepth * Math.cos(lean);
  const frontBottom: Pt = [(-w / 2) * across[0], (-w / 2) * across[1]];
  const backBottom: Pt = [(w / 2) * across[0], (w / 2) * across[1]];
  const along = (p: Pt) => (rise - p[1]) / up[1];
  const frontTop = frontBottom[0] + along(frontBottom) * up[0];
  const backTop = backBottom[0] + along(backBottom) * up[0];
  const shoulder = 2 * RAIL_GAP + t;
  const [towerFront, towerBack] = [frontTop - shoulder, backTop + shoulder];
  // Centre the board's weight over the feet: leaning, it sits behind the slot.
  const behind = (height / 2) * Math.sin(lean);
  const footDepth = Math.ceil(Math.max(80, 0.35 * height, 2 * (behind - towerFront + 20), 2 * (towerBack - behind + 20)));
  const bx = footDepth / 2 - behind;
  const backRailX = bx + towerBack - RAIL_GAP - t / 2;
  let tray: GaltonGeometry['stand']['tray'] = null;
  if (o.reload === 'open') {
    // From the rail behind the board to the front of the feet.
    const x = span - 2 - 2 * t;
    const y = backRailX - t / 2 - 1 - 2 * t;
    const volume = (balls * Math.PI * d ** 3) / 6 / 0.6;
    tray = { x, y, h: Math.ceil(Math.max(20, 3 * d, (1.5 * volume) / (x * y) + d)) };
  }
  const raise = tray ? tray.h + t + 5 : 25;
  const footTop = raise + rise;
  const railFoot = 4;
  const end = 12;
  const at = (p: Pt): Pt => [bx + p[0], raise + p[1]];
  const foot: Pt[] = [
    [0, 0], [footDepth, 0], [footDepth, end],
    [bx + towerBack, footTop], [bx + backTop, footTop], at(backBottom),
    at(frontBottom), [bx + frontTop, footTop], [bx + towerFront, footTop],
    [0, end],
  ];

  return {
    pegD,
    pitch,
    rowHeight,
    pegGap,
    binWidth,
    depth,
    width,
    binHeight,
    topRow,
    bins,
    spread,
    balls,
    peak,
    antijam,
    perBall,
    pegs,
    walls,
    neck: { y: yNeck, width: neckWidth },
    top,
    hopperArea: flareArea(flare) + straight * width,
    windows,
    panel: { x0: -half, y0, x1: half, y1 },
    bolts,
    boltLength,
    pegLength: through ? inner : t + depth - 0.3,
    gate,
    stand: {
      slotWidth,
      slotDepth,
      raise,
      footDepth,
      foot,
      backRail: { x: backRailX, y0: railFoot, length: footTop - 2 * railFoot },
      // Below the board, so it does not hide the bins.
      frontRail: tray ? null : { x: bx + towerFront + RAIL_GAP + t / 2, y0: railFoot, length: raise - railFoot - 2 },
      seat: { front: at(frontBottom), back: at(backBottom), up },
      span,
      tray,
    },
    issues,
    fatal,
  };
}

const MIN_BALLS = 10;
const MAX_BALLS = 2000;
/** Length of the gate's pull tab. */
const TAB = 15;
/** Largest panel side worth drawing. */
const MAX_SIZE = 3000;
/** Between the stand's slot and the rails each side of it. */
const RAIL_GAP = 8;

/** The most balls, from MIN_BALLS, whose board is no taller than `height`. */
export function fitBalls(o: GaltonOptions, t: number, height: number): { balls: number; fits: boolean; height: number } {
  const tall = (balls: number) => {
    const g = galtonGeometry({ ...o, balls }, t);
    return g.panel.y1 - g.panel.y0;
  };
  if (tall(MIN_BALLS) > height) return { balls: MIN_BALLS, fits: false, height: tall(MIN_BALLS) };
  let [lo, hi] = [MIN_BALLS, MAX_BALLS + 1];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (tall(mid) <= height) lo = mid;
    else hi = mid;
  }
  return { balls: lo, fits: true, height: tall(lo) };
}

export const wallLength = (w: Wall) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);

/** The corners of a wall's end-on outline, the ball's side first. */
export function wallBody(w: Wall, t: number): [Pt, Pt, Pt, Pt] {
  const l = wallLength(w);
  const nx = (-(w.b[1] - w.a[1]) / l) * w.side * t;
  const ny = ((w.b[0] - w.a[0]) / l) * w.side * t;
  return [w.a, w.b, [w.b[0] + nx, w.b[1] + ny], [w.a[0] + nx, w.a[1] + ny]];
}

/**
 * The curve to aim for: the normal curve with the rows' and the neck's spread, at the
 * height the balls would pile to in each bin.
 */
export function idealCurve(g: GaltonGeometry): Pt[] {
  const balls = g.balls;
  const sd = g.spread;
  const steps = 120;
  const x1 = g.width / 2;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const x = -x1 + (2 * x1 * i) / steps;
    const share = Math.exp(-((x / g.pitch) ** 2) / (2 * sd * sd)) / (sd * Math.sqrt(2 * Math.PI));
    return [x, Math.min(g.binHeight, balls * share * g.perBall)] as const;
  });
}

export class GaltonBoard extends Boxes {
  /**
   * @param maxHeight Board height to fit as many balls into as it takes, in
   *   place of `o.balls`; 0 to use those.
   */
  constructor(
    private o: GaltonOptions,
    config: Partial<BoxesConfig>,
    private maxHeight = 0,
  ) {
    super(config);
  }

  render(): void {
    const o = this.o;
    const t = this.thickness;
    let g = galtonGeometry(o, t);
    if (this.maxHeight > 0 && !g.fatal) {
      const fit = fitBalls(o, t, this.maxHeight);
      g = galtonGeometry({ ...o, balls: fit.balls }, t);
      if (fit.fits) this.note(`${fit.balls} balls fit.`, 'max_height');
      else this.warn(`Even ${fit.balls} balls make the board ${Math.ceil(fit.height)} mm tall. Use fewer rows or a snugger bin height.`, 'max_height');
    }
    for (const i of g.issues) this.warn(i.message, i.param);
    if (g.fatal) return;
    this.describe(g);

    this.panel(g, 'back');
    if (o.frontCut === 'laser') this.panel(g, 'front');
    if (o.frame) this.panel(g, 'frame');

    const longest = Math.max(...g.walls.map(wallLength), g.gate ? g.gate.x1 - g.gate.x0 + TAB : 0);
    this.column(longest, () => {
      for (const w of g.walls) {
        this.rectangularWall(wallLength(w), g.depth, 'feee', { move: 'up', label: w.name });
      }
      if (g.gate) this.gatePart(g);
    });
    if (o.stand) this.standParts(g);
    if (o.pegKind === 'square') this.squarePegs(g);
  }

  private describe(g: GaltonGeometry): void {
    const o = this.o;
    // Nudged, so 12.15 that is really 12.1499… still rounds up.
    const mm = (v: number) => String(Math.round(v * 10 + 1e-6) / 10);
    const { x0, x1, y0, y1 } = g.panel;
    this.note(`${g.balls} balls. The board is ${mm(x1 - x0)} × ${mm(y1 - y0)} mm, with ${g.pegs.length + (g.antijam ? 1 : 0)} pegs and ${g.bins} bins.`, 'rows');
    if (o.frontCut === 'hand') {
      this.note(
        `Cut the clear sheet ${mm(x1 - x0)} × ${mm(y1 - y0)} mm, and drill ${mm(BOLTS[o.bolt].d + 0.4)} mm holes for the bolts using the ${o.frame ? 'frame' : 'back'} as a guide.`,
        'front_cut',
      );
      if (o.curve === 'front') {
        this.warn('A front cut by hand cannot be engraved, so the curve is left off. Put it on the back.', 'curve');
      }
    }
    if (o.pegKind === 'round') this.note(`${g.pegs.length + (g.antijam ? 1 : 0)} pegs, each ${mm(g.pegLength)} mm long.`, 'peg_diameter');
    this.note(`${g.bolts.length} bolts, ${g.boltLength} mm long, with nuts.`, 'bolt');
    if (!(o.pitch > 0)) this.note(`${mm(g.pitch)} mm.`, 'pitch');
    if (!(o.depth > 0)) this.note(`${mm(g.depth)} mm.`, 'depth');
    if (!(o.binHeight > 0)) this.note(`${mm(g.binHeight)} mm.`, 'bin_height');
  }

  /** Draw `parts` as a column, and step past it to the right. */
  private column(width: number, parts: () => void): void {
    this.ctx.save();
    parts();
    this.ctx.restore();
    this.rectangularWall(width, 10, 'eeee', { move: 'right only' });
  }

  private panel(g: GaltonGeometry, which: 'back' | 'front' | 'frame'): void {
    const o = this.o;
    const t = this.thickness;
    const { x0, y0, x1, y1 } = g.panel;
    this.rectangularWall(x1 - x0, y1 - y0, 'eeee', {
      callback: [
        () => {
          this.moveTo(-x0, -y0);
          for (const [x, y] of g.bolts) this.hole(x, y, (BOLTS[o.bolt].d + 0.4) / 2);
          if (which === 'back') {
            for (const w of g.walls) this.wallHoles(w);
            for (const p of g.pegs) this.pegHole(p);
            if (g.antijam) this.pegHole(g.antijam);
          } else if (which === 'frame') {
            this.withHoleColor(undefined, () => {
              for (const w of g.windows) this.drawPoints(w.map(([x, y]): [number, number] => [x, y]), -1);
            });
          } else if (pegsThrough(o)) {
            // Loose, or lining them all up at once would be hopeless.
            for (const [x, y] of g.antijam ? [...g.pegs, g.antijam] : g.pegs) this.hole(x, y, (o.pegDiameter + o.pegFit + 0.4) / 2);
          }
          if (o.curve === which) this.curve(g);
        },
      ],
      move: 'right',
      label: which,
    });
  }

  private wallHoles(w: Wall): void {
    const [a, , , d] = wallBody(w, this.thickness);
    const angle = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]) / RAD;
    this.fingerHolesAt((a[0] + d[0]) / 2, (a[1] + d[1]) / 2, wallLength(w), angle);
  }

  private pegHole([x, y]: Pt): void {
    const o = this.o;
    if (o.pegKind === 'round') {
      this.hole(x, y, (o.pegDiameter + o.pegFit) / 2);
      return;
    }
    this.withRestore(() => {
      this.moveTo(x, y, 45);
      const side = this.thickness + o.pegFit;
      this.rectangularHole(0, 0, side, side);
    });
  }

  /** The area under the curve, down to the floor: closed, so it can be engraved as a fill. */
  private curve(g: GaltonGeometry): void {
    const pts = idealCurve(g);
    const ring: Pt[] = [[pts[0]![0], 0], ...pts, [pts[pts.length - 1]![0], 0]];
    // No kerf: it is a mark, not a cut.
    this.withHoleColor(ETCHING, () => this.drawPoints(ring.map(([x, y]): [number, number] => [x, y]), 0));
  }

  /** A strip that slides between the panels, with a tab too wide to follow. */
  private gatePart(g: GaltonGeometry): void {
    const length = g.gate!.x1 - g.gate!.x0;
    const w = g.depth - GATE_PLAY;
    const ear = this.thickness;
    const tab = TAB;
    if (this.move(length + tab, w + 2 * ear, 'up', true, 'gate')) return;
    this.moveTo(0, ear);
    this.polyline(length, -90, ear, 90, tab, 90, w + 2 * ear, 90, tab, 90, ear, -90, length, 90, w, 90);
    this.move(length + tab, w + 2 * ear, 'up', false, 'gate');
  }

  /**
   * Two feet with a slot the board drops into, joined by a rail behind it
   * and, with nothing to slide in underneath, one in front.
   */
  private standParts(g: GaltonGeometry): void {
    const t = this.thickness;
    const st = g.stand;
    const height = Math.max(...st.foot.map((p) => p[1]));

    this.column(Math.max(st.footDepth, st.span + 2 * t), () => {
      for (const which of ['left', 'right']) {
        // Both feet are alike, and both face forward.
        const label = `${which} foot`;
        if (this.move(st.footDepth, height, 'up', true, label)) continue;
        this.drawPoints(st.foot.map(([x, y]): [number, number] => [x, y]));
        for (const rail of [st.backRail, st.frontRail]) {
          if (rail) this.fingerHolesAt(rail.x, rail.y0, rail.length, 90);
        }
        if (this.o.lean > 0) this.text('front', 4, 6, 0, 'middle left', 4, ETCHING);
        this.move(st.footDepth, height, 'up', false, label);
      }
      this.rectangularWall(st.span, st.backRail.length, 'efef', { move: 'up', label: 'back rail' });
      if (st.frontRail) this.rectangularWall(st.span, st.frontRail.length, 'efef', { move: 'up', label: 'front rail' });
    });
    if (st.tray) {
      const { x, y, h } = st.tray;
      this.column(Math.max(x, y) + 2 * t, () => {
        for (const side of ['front', 'back']) this.rectangularWall(x, h, 'FFeF', { move: 'up', label: `tray ${side}` });
        for (const side of ['left', 'right']) this.rectangularWall(y, h, 'Ffef', { move: 'up', label: `tray ${side}` });
        this.rectangularWall(x, y, 'ffff', { move: 'up', label: 'tray bottom' });
      });
    }
  }

  /** One for each hole, named but not labelled: they are smaller than text. */
  private squarePegs(g: GaltonGeometry): void {
    const t = this.thickness;
    const count = g.pegs.length + (g.antijam ? 1 : 0);
    const perRow = Math.max(1, Math.ceil(Math.sqrt((count * g.pegLength) / t)));
    this.ctx.save();
    for (let i = 0; i < count; i += perRow) {
      this.ctx.save();
      for (let j = i; j < Math.min(count, i + perRow); j++) {
        this.rectangularWall(t, g.pegLength, 'eeee', {
          callback: [() => this.ctx.nameCurrentPart(`peg ${j + 1}`)],
          move: 'right',
        });
      }
      this.ctx.restore();
      this.rectangularWall(t, g.pegLength, 'eeee', { move: 'up only' });
    }
    this.ctx.restore();
  }
}

const pick = <T extends string>(v: string, all: readonly T[]): T => (all.includes(v as T) ? (v as T) : all[0]!);

export const galtonBoard: GeneratorDef = {
  meta: {
    id: 'galtonboard',
    name: 'Galton Board',
    group: 'Misc',
    summary: 'Balls bounce through pegs and pile up in a bell curve',
    description:
      'Each ball turns left or right at every row of pegs, and together they pile up in a bell curve. ' +
      'Give it the balls you have and the number of rows; the spacing, bins and hopper are sized to suit. ' +
      'The front is clear sheet, cut by hand from 1 mm polycarbonate or PETG, or on a CO₂ laser from acrylic. ' +
      'It is held only by bolts, under a wooden frame, so it comes off to free a jam. Never put PVC in a laser. Glue the walls into the back before fitting the pegs. Keep the board upright, ' +
      'and give it a tap if the balls stick at the neck. Real balls bounce and skip ' +
      'pegs, so expect a curve a little wider than the engraved one.',
  },
  params: [
    {
      key: 'reload',
      kind: 'enum',
      label: 'Reload',
      default: 'flip',
      group: 'dimensions',
      choices: [
        { value: 'flip', label: 'Turn it over', help: 'Sealed. Turn it upside down to refill the hopper, then back to run it.' },
        { value: 'open', label: 'Pour in', help: 'Open at the top. A gate under the bins slides out to empty them.' },
      ],
    },
    { key: 'ball_diameter', kind: 'length', label: 'Ball diameter', unit: 'mm', default: 6, min: 2, max: 40, step: 0.1, group: 'dimensions', help: 'Airgun BBs are 4.5 or 6 mm, marbles about 16 mm. Everything scales with this.' },
    { key: 'max_height', kind: 'length', label: 'Height limit', unit: 'mm', default: 0, min: 0, max: 2000, step: 1, group: 'dimensions', help: 'Fit as many balls as a board this tall holds, such as your laser bed’s depth. 0 to give the number of balls instead.' },
    { key: 'balls', kind: 'number', label: 'Number of balls', default: 100, min: 10, max: 2000, step: 10, integer: true, group: 'dimensions', showIf: (v) => !(Number(v.max_height) > 0), help: 'Sizes the hopper and the bins. More balls make a smoother curve and a taller board.' },
    {
      key: 'bin_margin',
      kind: 'enum',
      label: 'Bin height',
      default: 'roomy',
      group: 'dimensions',
      choices: [
        { value: 'roomy', label: 'Roomy', help: 'In simulated runs, the fullest bin overflowed on only a few runs in a hundred.' },
        { value: 'snug', label: 'Snug', help: 'Shorter, for more balls in the same height. In simulated runs the fullest bin overflowed on about one run in five, piling balls up into the last pegs.' },
      ],
    },
    { key: 'rows', kind: 'number', label: 'Rows of pegs', default: 12, min: 2, max: 40, step: 1, integer: true, group: 'dimensions', help: 'Each row is one left-or-right turn. The top row is wider than the neck, so there are more bins than rows.' },
    {
      key: 'curve',
      kind: 'enum',
      label: 'Engrave ideal curve',
      default: 'back',
      group: 'dimensions',
      help: 'A closed shape, from the curve down to the floor of the bins. Set the engrave layer to Fill in LightBurn to shade it, or leave it as a line for the outline.',
      choices: [
        { value: 'back', label: 'On the back', help: 'Inside, behind the balls.' },
        { value: 'front', label: 'On the front', help: 'Needs a front cut on the laser.' },
        { value: 'none', label: 'No' },
      ],
    },
    { key: 'stand', kind: 'bool', label: 'Stand', default: true, group: 'dimensions', help: 'Two feet the board lifts out of. With a gate, a tray slides in underneath.' },
    { key: 'lean', kind: 'number', label: 'Lean back', unit: '°', default: 10, min: 0, max: 20, step: 1, group: 'dimensions', showIf: (v) => v.stand !== false, help: 'Tilts the board back, so the balls roll against the back panel rather than the clear front.' },
    {
      key: 'front_cut',
      kind: 'enum',
      label: 'Clear front',
      default: 'hand',
      group: 'material',
      choices: [
        { value: 'hand', label: 'Cut by hand', help: 'Left out of the drawing. Polycarbonate or PETG cuts with strong scissors or a knife.' },
        { value: 'laser', label: 'Cut on the laser', help: 'For acrylic on a CO₂ laser. Diode lasers shine through clear sheet.' },
      ],
    },
    { key: 'front_thickness', kind: 'length', label: 'Front thickness', unit: 'mm', default: 1, min: 0.5, max: 12, step: 0.1, group: 'material', help: 'Of the clear sheet. Sizes the stand and the bolts.' },
    { key: 'front_frame', kind: 'bool', label: 'Wooden front frame', default: true, group: 'joints', help: 'Clamps the clear sheet flat, with windows over the hopper, pegs and bins. Thin sheet needs it.' },
    { key: 'crossbars', kind: 'number', label: 'Crossbars', default: 1, min: 0, max: 4, step: 1, integer: true, group: 'joints', showIf: (v) => v.front_frame !== false, help: 'Across the pegs, to stop the clear sheet bowing out.' },
    {
      key: 'peg_type',
      kind: 'enum',
      label: 'Pegs',
      default: 'round',
      group: 'joints',
      choices: [
        { value: 'round', label: 'Pins or dowels', help: 'Bought, and pressed or glued into round holes.' },
        { value: 'square', label: 'Laser-cut', help: 'Square, from the same sheet, set corner up. They bounce less evenly, and are too fat for thick sheet and small balls.' },
      ],
    },
    { key: 'peg_diameter', kind: 'length', label: 'Peg diameter', unit: 'mm', default: 3, min: 1, max: 20, step: 0.1, group: 'joints', showIf: (v) => v.peg_type !== 'square', help: 'About the thickness of the sheet works best, since the pegs and the dividers share one spacing.' },
    { key: 'peg_front', kind: 'bool', label: 'Pegs through the front', default: false, group: 'joints', showIf: (v) => v.peg_type !== 'square' && v.front_cut === 'laser', help: 'Holds both ends, for long or thin pegs. The front has to be threaded over all of them.' },
    {
      key: 'bolt',
      kind: 'enum',
      label: 'Bolts',
      default: 'M3',
      group: 'joints',
      choices: [
        { value: 'M3', label: 'M3' },
        { value: 'M4', label: 'M4' },
      ],
    },
    { key: 'neck', kind: 'number', label: 'Neck width', unit: '× ball', default: 4.5, min: 1.5, max: 12, step: 0.1, group: 'advanced', help: 'Narrower jams more. Wider widens the curve a little, and makes the top row of pegs, and so the board, wider.' },
    { key: 'spare_pegs', kind: 'number', label: 'Spare pegs each side', default: 2, min: 1, max: 6, step: 1, integer: true, group: 'advanced', help: 'Pegs in the top row beyond the neck, to keep the balls away from the walls. Each adds two bins to the width.' },
    { key: 'antijam', kind: 'number', label: 'Anti-jam peg height', unit: '× neck', default: 1, min: 0, max: 4, step: 0.1, group: 'advanced', help: 'A peg this far above the neck breaks up the arches of balls that jam it. If balls still stick, try it higher or lower. 0 for none.' },
    { key: 'pitch', kind: 'length', label: 'Peg spacing', unit: 'mm', default: 0, min: 0, max: 100, step: 0.1, group: 'advanced', help: 'Centre to centre, and so the bins too. 0 picks one that suits the pegs, the dividers and the balls.' },
    { key: 'depth', kind: 'length', label: 'Channel depth', unit: 'mm', default: 0, min: 0, max: 60, step: 0.1, group: 'advanced', help: 'Between the panels. 0 for 1¼ balls, which keeps them in one layer.' },
    { key: 'bin_height', kind: 'length', label: 'Bin height', unit: 'mm', default: 0, min: 0, max: 2000, step: 1, group: 'advanced', help: '0 to size them as chosen above.' },
    { key: 'peg_fit', kind: 'length', label: 'Peg hole allowance', unit: 'mm', default: 0, min: -0.5, max: 0.5, step: 0.05, group: 'advanced', help: 'Added to the peg holes. Cut a test hole, and lower this if the pegs are loose.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new GaltonBoard(
      {
        reload: pick(s(v, 'reload'), ['flip', 'open']),
        ball: n(v, 'ball_diameter', 6),
        balls: n(v, 'balls', 100),
        rows: n(v, 'rows', 12),
        pegKind: pick(s(v, 'peg_type'), ['round', 'square']),
        pegDiameter: n(v, 'peg_diameter', 3),
        pegFit: n(v, 'peg_fit', 0),
        pegFront: b(v, 'peg_front', false),
        curve: pick(s(v, 'curve'), ['back', 'front', 'none']),
        stand: b(v, 'stand', true),
        lean: n(v, 'lean', 10),
        frontThickness: n(v, 'front_thickness', 1),
        frontCut: pick(s(v, 'front_cut'), ['hand', 'laser']),
        frame: b(v, 'front_frame', true),
        crossbars: n(v, 'crossbars', 1),
        bolt: pick(s(v, 'bolt'), ['M3', 'M4']),
        neck: n(v, 'neck', 4.5),
        spare: n(v, 'spare_pegs', 2),
        antijam: n(v, 'antijam', 1),
        binMargin: s(v, 'bin_margin', 'roomy') === 'snug' ? 1 : 2,
        pitch: n(v, 'pitch', 0),
        depth: n(v, 'depth', 0),
        binHeight: n(v, 'bin_height', 0),
      },
      config,
      n(v, 'max_height', 0),
    ),
};
