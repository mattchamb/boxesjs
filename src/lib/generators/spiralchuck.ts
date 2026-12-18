/**
 * Spiral chuck — this port's own; boxes.py has no counterpart.
 *
 * A self-centring trimming chuck for a potter's wheel: three (or four) jaws
 * that move in or out together when a disc is turned, gripping a pot from
 * outside or a rim from inside. It mounts on the wheel's bat pins. From the
 * bottom up:
 *
 * - **Base**: one or more discs with the bat-pin holes. Enough of them to be
 *   thicker than the pins stand proud, since the cam turns right above them.
 * - **Hub**: a small disc glued to the base. One centre bolt clamps the guide
 *   plates down onto it, and three dowels through hub and plates line
 *   everything up. The bolt's nut must bear upward on something fixed, or
 *   tightening would only clamp the plates to each other and they would lift
 *   off with it: a cut hub is a plain layer, so its nut sits in the base under
 *   it and bears on the hub; a printed one holds the nut in a pocket under a
 *   roof. It is the only thing joining the
 *   plates to the base, so the cam's rim is free to turn without end, and
 *   the plates lift off to turn the cam over. The hub's height is the cam's
 *   running clearance: cut from the cam's own sheet it has none, so it can be
 *   3D printed instead, to the cam's measured thickness plus a clearance.
 * - **Cam**: turns on the hub. One spiral slot per jaw, and a rim standing
 *   out past the plates, scalloped for fingers.
 * - **Guide plates**, fixed: a lower one with wide radial channels and an
 *   upper one with narrow radial slots, making a T-slot per jaw. Lock screws
 *   thread through captive nuts in the lower one and bear on the cam.
 *
 * Each jaw is held by one socket-cap bolt, coming up from below. Its head sits
 * in the cam's spiral slot and is the follower; its shank rises through a shoe
 * in the channel (which holds the jaw down) and the slot above, into a nyloc
 * nut captive in the jaw. Turning the cam moves where the slot crosses each
 * radial guide, so every jaw moves by the same amount. A jaw is a block with a
 * face at each end: the inner one grips a pot from outside, the outer one a
 * rim from inside. The whole jaw must stand inside a rim it grips from
 * inside — an upturned bowl's wall rises inward from its rim, so nothing can
 * reach over it — which is why the hub is kept small: it sets how close the
 * bolts come to the centre, and so the smallest rim.
 *
 * The spirals are logarithmic, r = r₀·e^(kφ). Their lead angle — between the
 * slot and the circle through it — is then the same everywhere, atan k. The
 * jaws lock themselves wherever tan(lead) is below the friction between bolt
 * head and slot wall: the pot pushing on a jaw cannot turn the cam. An
 * Archimedean spiral would be steepest at the small radii, so it would hold
 * worst on the smallest pots.
 *
 * Self-locking does not stop the cam being turned directly, and its own
 * inertia does that: when the wheel slows — each bite of the tool, and
 * braking — the cam runs on a little in the direction of spin. So the spiral
 * is wound to make that direction tighten the grip. Which hand that is
 * depends on the spin and on the grip: gripping from inside tightens as the
 * jaws open. Turning the cam over mirrors its spiral, so one cam serves both
 * grips. Speeding up pulls the other way, which is what the lock screws are
 * for.
 *
 * Geometry is worked out in closed form in `chuckGeometry`, which the tests
 * check directly; drawing only places it.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { ETCHING } from '../geom/colors';
import type { ParamValues } from '../params/schema';
import { b, n, s, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

export type WheelKind = 'standard' | 'aspire' | 'custom';
export type JawKind = 'lasercut' | 'printed';
export type HubKind = 'cut' | 'printed';
export type GripKind = 'outside' | 'inside' | 'both';
export type Spin = 'ccw' | 'cw';
export type BoltSize = 'M4' | 'M5' | 'M6';

/** Bat-pin layout and the chuck's usual diameter for each wheel. */
export const WHEELS: Record<Exclude<WheelKind, 'custom'>, { pinSpacing: number; pinDiameter: number; diameter: number }> = {
  // 3/8″ pins on 10″ centres: Brent, Shimpo VL, Skutt and most others.
  standard: { pinSpacing: 254, pinDiameter: 9.525, diameter: 330 },
  // Aspire bats are 9¾″ with their own pin spacing: 6″ by one retailer's
  // figure. Not yet measured on a real wheel.
  aspire: { pinSpacing: 152.4, pinDiameter: 9.525, diameter: 250 },
};

/**
 * ISO 4762 socket-cap head, DIN 985 nyloc and ISO 4032 plain nut sizes. The
 * head is the cam follower, so its diameter sets the spiral slot's width and
 * its height must fit inside the cam.
 */
export const BOLTS: Record<BoltSize, { d: number; headD: number; headK: number; nutAF: number; nutH: number; plainH: number }> = {
  M4: { d: 4, headD: 7, headK: 4, nutAF: 7, nutH: 5, plainH: 3.2 },
  M5: { d: 5, headD: 8.5, headK: 5, nutAF: 8, nutH: 5, plainH: 4 },
  M6: { d: 6, headD: 10, headK: 6, nutAF: 10, nutH: 6, plainH: 5 },
};

const BOLT_LENGTHS = [10, 12, 16, 20, 25, 30, 35, 40, 45, 50];
const boltLength = (need: number) => BOLT_LENGTHS.find((l) => l >= need) ?? Math.ceil(need / 5) * 5;

/** The alignment dowels through hub and plates: 4 mm, a common size. */
export const DOWEL = 4;

export interface SpiralChuckOptions {
  wheel: WheelKind;
  /** Custom wheel only: centre to centre, and pin diameter. */
  pinSpacing: number;
  pinDiameter: number;
  /** Bat pins' height above the wheel head. */
  pinHeight: number;
  /** Chuck diameter; 0 for the wheel's usual size. */
  diameter: number;
  grip: GripKind;
  /** Smallest pot gripped from outside, smallest rim from inside. */
  gripMin: number;
  insideMin: number;
  /** Largest pot (or rim, gripping only from inside); 0 for as large as fits. */
  gripMax: number;
  spin: Spin;
  jaws: number;
  jawKind: JawKind;
  jawHeight: number;
  /** Face to face, along the radius; the bolt is midway. */
  jawLength: number;
  bolt: BoltSize;
  /** Running clearance per side, for everything that slides or turns. */
  play: number;
  /** Lead angle of the spirals, degrees. */
  leadAngle: number;
  /** How far the cam stands out past the guide plates. */
  rim: number;
  scallops: boolean;
  /** Width of the narrow guide slot the jaw's key rides in. */
  slotWidth: number;
  locks: number;
  baseThickness: number;
  hubKind: HubKind;
  /** Printed hub only: how much taller than the cam it is. */
  hubClearance: number;
}

/** A problem with the chosen values, and the field that would fix it. */
export interface ChuckIssue {
  param: string;
  message: string;
}

export interface ChuckGeometry {
  /** Outer radius of the base and cam, and of the guide plates. */
  R: number;
  rTop: number;
  pinSpacing: number;
  pinDiameter: number;
  /** Bolt radius with the jaws closed and fully open. */
  rbMin: number;
  rbMax: number;
  /** Diameters gripped, by the inner faces from outside and the outer faces from inside. */
  outside: [number, number];
  inside: [number, number];
  /** tan of the lead angle, and the cam turn from closed to open, radians. */
  k: number;
  sweep: number;
  /**
   * +1 if the spiral winds anticlockwise outward, as cut (face up), so the
   * cam turned anticlockwise closes the jaws; −1 the other way.
   */
  hand: 1 | -1;
  /** Polar angle of each jaw's radial guide, radians. */
  jawAngles: number[];
  /** Spiral slot width, and the web left between neighbouring arms. */
  camSlotWidth: number;
  /** Infinity when the arms do not overlap in angle, so never sit side by side. */
  armWeb: number;
  /** Narrow slot: width, inner and outer end radius. */
  slot: { width: number; r0: number; r1: number };
  /** Wide channel, likewise. */
  channel: { width: number; r0: number; r1: number };
  key: { length: number; width: number };
  shoe: { length: number; width: number };
  /** Jaw footprint, along the radius and across it. */
  jaw: { length: number; width: number; layers: number };
  /** Hub radius, and the circle and angles of its dowels. */
  hub: { r: number; dowelR: number; dowelAngles: number[] };
  camHoleR: number;
  /** Lock screws: radius and angles, none if there is no room or none asked for. */
  locks: { r: number; angles: number[] };
  /** Where the slot plate is etched with the way to tighten. */
  markAngle: number;
  scallop: { count: number; r: number } | null;
  baseLayers: number;
  /** Base layers, from the bottom, that the pins pass into. */
  pinnedLayers: number;
  /** Roof over the nut pocket in a printed hub. */
  hubRoof: number;
  /** Lengths for the jaw bolts, the centre bolt, the lock screws and the dowels. */
  lengths: { jaw: number; centre: number; lock: number; dowel: number };
  issues: ChuckIssue[];
  /** The spiral slots would cut into each other: nothing sensible to draw. */
  fatal: boolean;
}

/** Least material left between cuts that would otherwise meet. */
const WEB = 6;

/**
 * Smallest distance from a radial rectangle of half-width `h`, starting at
 * radius `r0`, to the bisector between it and its neighbour `2π/n` round.
 * Twice this is the web between neighbouring channels (or jaws).
 */
function bisectorClearance(r0: number, h: number, n: number): number {
  return r0 * Math.sin(Math.PI / n) - h * Math.cos(Math.PI / n);
}

export function chuckGeometry(o: SpiralChuckOptions, t: number): ChuckGeometry {
  const issues: ChuckIssue[] = [];
  const wheel = o.wheel === 'custom' ? null : WHEELS[o.wheel];
  const pinSpacing = wheel?.pinSpacing ?? o.pinSpacing;
  const pinDiameter = wheel?.pinDiameter ?? o.pinDiameter;
  const D = o.diameter > 0 ? o.diameter : (wheel?.diameter ?? pinSpacing + 76);
  const R = D / 2;
  const rTop = R - o.rim;
  const bolt = BOLTS[o.bolt];
  const N = Math.max(3, Math.min(4, Math.round(o.jaws)));
  const play = o.play;

  if (pinSpacing / 2 + pinDiameter / 2 + WEB > R) {
    issues.push({ param: 'diameter', message: `The bat pins are ${pinSpacing} mm apart, which does not fit inside a ${D} mm chuck.` });
  }

  // The key carries the jaw's bolt hole, so it is at least a bolt plus a web
  // either side wide; the shoe overlaps the slot either side to hold the jaw
  // down; the jaw covers the slot with room around its nut.
  const slotWidth = Math.max(o.slotWidth, bolt.d + 2 * play + 4);
  if (slotWidth > o.slotWidth) {
    issues.push({ param: 'slot_width', message: `The slot is widened to ${slotWidth.toFixed(1)} mm, to leave material in the key around an ${o.bolt} bolt.` });
  }
  const nutCorner = bolt.nutAF / Math.sqrt(3);
  const jawLength = Math.max(o.jawLength, 2 * (nutCorner + 2));
  if (jawLength > o.jawLength) {
    issues.push({ param: 'jaw_length', message: `The jaws are lengthened to ${jawLength.toFixed(1)} mm, to leave material around the nut.` });
  }
  const half = jawLength / 2;
  const key = { length: jawLength, width: slotWidth - 2 * play };
  const shoe = { length: jawLength + 4, width: slotWidth + 16 };
  const jaw = {
    length: jawLength,
    width: Math.max(slotWidth + 14, 2 * nutCorner + 8),
    layers: Math.max(1, Math.round(o.jawHeight / t)),
  };
  const slot = { width: slotWidth, r0: 0, r1: 0 };
  const channel = { width: shoe.width + 2 * play, r0: 0, r1: 0 };
  const camSlotWidth = bolt.headD + 2 * play;

  // The dowels stand round the centre bolt's nut: under the hub, or in a
  // printed hub's pocket.
  const dowelR = nutCorner + 2 + DOWEL / 2;
  const hubR = dowelR + DOWEL / 2 + 3;
  const camHoleR = hubR + play;
  // A printed hub's pocket is open underneath, under a roof the nut pulls up
  // against; 2 mm, less if the hub is too short for that and the nut.
  const hubRoof = Math.min(2, t + o.hubClearance - bolt.plainH - 0.3);
  if (o.hubKind === 'printed' && hubRoof < 1) {
    issues.push({ param: 'hub', message: `A printed hub ${(t + o.hubClearance).toFixed(1)} mm tall leaves no roof over an ${o.bolt} nut. Use smaller bolts or thicker material.` });
  }

  // How close the bolts can come: the channels must clear the hub (a printed
  // one stands proud of the cam, and the shoes would catch on it), the spiral
  // the cam's centre hole, and the slots the dowels.
  const rbFloor = Math.max(
    hubR + 1.5 + shoe.length / 2 + play,
    camHoleR + 4 + camSlotWidth / 2,
    dowelR + DOWEL / 2 + 2 + key.length / 2 + play,
  );
  const wantOut = o.gripMin / 2 + half;
  const wantIn = o.insideMin / 2 - half;
  const want = o.grip === 'outside' ? wantOut : o.grip === 'inside' ? wantIn : Math.min(wantOut, wantIn);
  const rbMin = Math.max(want, rbFloor);
  if (o.grip !== 'inside' && rbMin > wantOut + 1e-6) {
    issues.push({ param: 'grip_min', message: `The smallest pot the jaws close on is ${(2 * (rbMin - half)).toFixed(0)} mm.` });
  }
  if (o.grip !== 'outside' && rbMin > wantIn + 1e-6) {
    issues.push({
      param: 'inside_min',
      message: `The smallest rim the jaws grip from inside is ${(2 * (rbMin + half)).toFixed(0)} mm: the hub keeps the bolts ${rbMin.toFixed(1)} mm from the centre.`,
    });
  }

  // The channel must end a web inside the guide plates' rim.
  const rbFit = rTop - WEB - shoe.length / 2 - play;
  const fromMax = o.grip === 'inside' ? o.gripMax / 2 - half : o.gripMax / 2 + half;
  let rbMax = o.gripMax > 0 ? fromMax : rbFit;
  if (rbMax > rbFit) {
    const largest = o.grip === 'inside' ? 2 * (rbFit + half) : 2 * (rbFit - half);
    issues.push({ param: 'grip_max', message: `The largest that fits a ${D} mm chuck is ${largest.toFixed(0)} mm; it is used instead.` });
    rbMax = rbFit;
  }
  if (rbMax <= rbMin + 1) {
    issues.push({ param: 'grip_max', message: 'The largest grip must be well over the smallest.' });
    rbMax = rbMin + 1;
  }
  slot.r0 = rbMin - key.length / 2 - play;
  slot.r1 = rbMax + key.length / 2 + play;
  channel.r0 = rbMin - shoe.length / 2 - play;
  channel.r1 = rbMax + shoe.length / 2 + play;

  const k = Math.tan(o.leadAngle * DEG);
  const sweep = Math.log(rbMax / rbMin) / k;
  const pitch = (2 * Math.PI) / N;
  // Arms only sit side by side where one has wrapped past its neighbour's
  // start. There the outer is e^(k·pitch) times the inner, so the tightest
  // pair is at the inner arm's start. Measured square to the slots.
  const armWeb =
    sweep > pitch ? rbMin * (Math.exp(k * pitch) - 1) * Math.cos(Math.atan(k)) - camSlotWidth : Infinity;
  if (armWeb < 2) {
    issues.push({
      param: 'lead_angle',
      message:
        armWeb < 0
          ? 'The spiral slots run into each other. Use a steeper lead angle, a larger smallest grip or fewer jaws.'
          : `Only ${armWeb.toFixed(1)} mm is left between neighbouring spiral slots. Use a steeper lead angle or a larger smallest grip.`,
    });
  }
  if (o.leadAngle > 12) {
    issues.push({
      param: 'lead_angle',
      message: `At ${o.leadAngle}° the spiral may not hold: a pot pushing on the jaws can turn the cam back. Under about 11° it locks itself in wood or acrylic.`,
    });
  }

  if (2 * bisectorClearance(channel.r0, channel.width / 2, N) < WEB) {
    issues.push({ param: 'jaws', message: 'The guide channels meet at the centre. Use fewer jaws or a narrower slot.' });
  }
  if (bisectorClearance(rbMin - half, jaw.width / 2, N) < 1) {
    issues.push({ param: 'jaws', message: 'Closed right in, the jaws run into each other. Use fewer jaws or a narrower slot.' });
  }

  // The head hangs from the shoe, which is flush with the cam's top face.
  if (bolt.headK > t - 0.5) {
    issues.push({
      param: 'bolt',
      message: `An ${o.bolt} head is ${bolt.headK} mm tall, so in ${t} mm material it would rub on the base. Use smaller bolts or thicker material.`,
    });
  }

  const scallopR = Math.min(8, o.rim * 0.6);
  const scallop = o.scallops && scallopR > 2 ? { count: Math.max(6, Math.round((2 * Math.PI * R) / 45)), r: scallopR } : null;
  if (o.rim < 8) issues.push({ param: 'rim', message: 'With under 8 mm of rim the cam is hard to turn.' });

  // Lock screws stand between the jaws, over the solid ring of cam outside
  // the spirals and under the plates, so the tip never drops into a slot.
  const mids = Array.from({ length: N }, (_, j) => Math.PI / 2 + (j + 0.5) * pitch);
  const lockIn = rbMax + camSlotWidth / 2;
  const lockRoom = rTop - lockIn;
  const lockCount = Math.max(0, Math.min(2, Math.round(o.locks)));
  let locks = { r: (lockIn + rTop) / 2, angles: lockCount === 0 ? [] : lockCount === 1 ? [mids[0]!] : [mids[0]!, mids[N - 1]!] };
  if (lockCount > 0 && lockRoom < bolt.nutAF * 1.155 + 4) {
    issues.push({ param: 'locks', message: 'There is no room for lock screws outside the spirals. Use a smaller largest grip.' });
    locks = { r: 0, angles: [] };
  }

  const baseLayers = Math.max(1, Math.ceil((o.pinHeight + 0.5) / o.baseThickness));
  const pinnedLayers = Math.max(1, Math.ceil(o.pinHeight / o.baseThickness));

  const spinSign = o.spin === 'ccw' ? 1 : -1;
  // The cam runs on in the spin direction; that must close an outside grip
  // and open an inside one. Both grips: cut for outside, turn over for inside.
  const hand = (spinSign * (o.grip === 'inside' ? -1 : 1)) as 1 | -1;

  const jawAngles = Array.from({ length: N }, (_, j) => Math.PI / 2 + j * pitch);

  return {
    R,
    rTop,
    pinSpacing,
    pinDiameter,
    rbMin,
    rbMax,
    outside: [2 * (rbMin - half), 2 * (rbMax - half)],
    inside: [2 * (rbMin + half), 2 * (rbMax + half)],
    k,
    sweep,
    hand,
    jawAngles,
    camSlotWidth,
    armWeb,
    slot,
    channel,
    key,
    shoe,
    jaw,
    // Three dowels, 120° apart whatever the number of jaws, starting between
    // the first two so that with three jaws each is between a pair.
    hub: { r: hubR, dowelR, dowelAngles: [0, 1, 2].map((i) => mids[0]! + (i * 2 * Math.PI) / 3) },
    camHoleR,
    locks,
    markAngle: mids[1]!,
    hubRoof,
    scallop,
    baseLayers,
    pinnedLayers,
    lengths: {
      // Under the head: shoe and key, then the whole nyloc and a thread past it.
      jaw: boltLength(2 * t + bolt.nutH + 1),
      // Through both plates, and the hub or its roof, into the nut.
      centre: boltLength(2 * t + (o.hubKind === 'cut' ? t : hubRoof) + bolt.plainH + 1),
      // Through both plates, onto the cam.
      lock: boltLength(2 * t + 2),
      // Through the top base layer, the hub and both plates.
      dowel: Math.floor(o.baseThickness + 3 * t),
    },
    issues,
    fatal: armWeb < 0,
  };
}

/**
 * Centre line of arm `j` at spiral parameter φ, in the cam's frame (face up)
 * with the cam in its closed position. The arm starts on jaw j's guide and
 * winds outward the way `hand` says.
 */
export function spiralPoint(g: ChuckGeometry, j: number, phi: number): [number, number] {
  const r = g.rbMin * Math.exp(g.k * phi);
  const a = g.jawAngles[j]! + g.hand * phi;
  return [r * Math.cos(a), r * Math.sin(a)];
}

/**
 * Where each jaw's bolt sits when the cam has turned `delta` radians from
 * closed, against its hand: the crossing of its guide with its spiral.
 */
export function boltRadius(g: ChuckGeometry, delta: number): number {
  return g.rbMin * Math.exp(g.k * delta);
}

/**
 * Closed outline of one spiral slot, inset by `inset` (the kerf, for a hole).
 * Each side is a true normal offset of the centre line, and the ends are
 * semicircles, so the bolt head rides the same width all the way.
 */
export function spiralSlotOutline(g: ChuckGeometry, j: number, inset: number): [number, number][] {
  const h = g.camSlotWidth / 2 - inset;
  // Chords fall inside the curve, so the slot is narrower than drawn by their
  // sagitta. Half a degree, and 48 steps a cap, keep that under 3 µm.
  const steps = Math.max(48, Math.ceil(g.sweep / (0.5 * DEG)));
  const centre: { p: [number, number]; nx: number; ny: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const phi = (g.sweep * i) / steps;
    const p = spiralPoint(g, j, phi);
    const a = g.jawAngles[j]! + g.hand * phi;
    // d/dφ of r(cos a, sin a), with da/dφ = hand.
    let tx = g.k * Math.cos(a) - g.hand * Math.sin(a);
    let ty = g.k * Math.sin(a) + g.hand * Math.cos(a);
    const len = Math.hypot(tx, ty);
    tx /= len;
    ty /= len;
    centre.push({ p, nx: -ty, ny: tx });
  }
  const out: [number, number][] = [];
  for (const c of centre) out.push([c.p[0] + h * c.nx, c.p[1] + h * c.ny]);
  const capSteps = 48;
  const cap = (c: (typeof centre)[number], from: number) => {
    // Half a turn about the end point, from one side to the other: the
    // normal turned clockwise is the direction of travel, so this goes round
    // the far end (`from` = +1) or, mirrored, round the near one.
    const a0 = Math.atan2(c.ny, c.nx);
    for (let i = 1; i < capSteps; i++) {
      const a = a0 - (Math.PI * i) / capSteps;
      out.push([c.p[0] + from * h * Math.cos(a), c.p[1] + from * h * Math.sin(a)]);
    }
  };
  cap(centre[centre.length - 1]!, 1);
  for (const c of [...centre].reverse()) out.push([c.p[0] - h * c.nx, c.p[1] - h * c.ny]);
  cap(centre[0]!, -1);
  return out;
}

export class SpiralChuck extends Boxes {
  constructor(
    private o: SpiralChuckOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const t = this.thickness;
    const o = this.o;
    const g = chuckGeometry(o, t);
    for (const i of g.issues) this.warn(i.message, i.param);
    if (g.fatal) return;
    const bolt = BOLTS[o.bolt];
    const mm = (r: [number, number]) => `${r[0].toFixed(0)}–${r[1].toFixed(0)} mm`;

    const ranges =
      o.grip === 'outside'
        ? `Grips pots ${mm(g.outside)} across.`
        : o.grip === 'inside'
          ? `Grips rims ${mm(g.inside)} across, from inside.`
          : `Grips pots ${mm(g.outside)} across from outside, and rims ${mm(g.inside)} from inside.`;
    this.note(
      `${ranges} The cam turns ${(g.sweep / DEG).toFixed(0)}° end to end; turning it the way the wheel spins tightens.` +
        (o.grip === 'both' ? ' The cam is cut for gripping from outside: turn it over to grip from inside.' : ''),
      'grip',
    );
    this.note(
      `${g.jawAngles.length} × ${o.bolt}×${g.lengths.jaw} socket-cap bolts and ${o.bolt} nyloc nuts for the jaws; ` +
        `1 × ${o.bolt}×${g.lengths.centre} bolt and nut at the centre` +
        (g.locks.angles.length ? `; ${g.locks.angles.length} × ${o.bolt}×${g.lengths.lock} thumbscrews and nuts to lock the cam` : '') +
        `; 3 × ${DOWEL} mm dowels, ${g.lengths.dowel} mm long.` +
        // A single base layer's nut hole goes right through: the wheel head
        // closes it in use, but not when the chuck is lifted off.
        (o.hubKind === 'cut' && g.baseLayers === 1 ? ' Epoxy the centre nut into the base, or it drops out when the chuck is lifted off.' : ''),
      'bolt',
    );
    if (o.jawKind === 'printed') {
      this.note(
        `Printed jaw: a key ${g.key.width.toFixed(1)} mm wide, ${t} mm tall (the slot plate's thickness) and ` +
          `${g.key.length.toFixed(0)} mm long, centred on the bolt, under a body that sits on the slot plate. ` +
          `An ${o.bolt} bolt (${bolt.d} mm) comes up through the key into a captive nyloc nut ` +
          `(${bolt.nutAF} mm across flats, ${bolt.nutH} mm tall). The faces that grip are ${g.key.length / 2} mm ` +
          'either side of the bolt: the inner one from outside, the outer one from inside.',
        'jaw_type',
      );
    }
    if (o.hubKind === 'printed') {
      this.note(
        `Printed hub: a disc ${(2 * g.hub.r).toFixed(1)} mm across and ${(t + o.hubClearance).toFixed(2)} mm tall ` +
          `(the cam's ${t} mm plus ${o.hubClearance} mm; measure the cut cam and print to that plus the clearance). ` +
          `At its centre a hexagonal pocket from below for an ${o.bolt} nut (${bolt.nutAF} mm across flats), under a ` +
          `${g.hubRoof.toFixed(1)} mm roof with a ${(bolt.d + 0.5).toFixed(1)} mm hole for the bolt; and three ` +
          `${DOWEL} mm dowel holes on a ${(2 * g.hub.dowelR).toFixed(1)} mm circle, 120° apart, one pointing midway ` +
          'between two jaws. Print it solid, in PETG.',
        'hub',
      );
    }

    for (let i = 0; i < g.baseLayers; i++) {
      const top = i === g.baseLayers - 1;
      this.parts.disc(2 * g.R, {
        callback: () => this.baseHoles(g, i < g.pinnedLayers, top),
        move: 'right',
        label: g.baseLayers > 1 ? `base ${i + 1}` : 'base',
      });
    }
    this.camDisc(g);
    if (o.hubKind === 'cut') {
      this.parts.disc(2 * g.hub.r, {
        callback: () => {
          this.hole(0, 0, (bolt.d + 0.5) / 2);
          this.dowelHoles(g, DOWEL / 2);
        },
        move: 'right',
        label: 'hub',
      });
    }
    this.parts.disc(2 * g.rTop, { callback: () => this.guideHoles(g, 'channel'), move: 'right', label: 'guide channels' });
    this.parts.disc(2 * g.rTop, { callback: () => this.guideHoles(g, 'slot'), move: 'right', label: 'guide slots' });

    g.jawAngles.forEach((_, j) => this.jawColumn(g, j + 1));
  }

  private baseHoles(g: ChuckGeometry, pinned: boolean, top: boolean): void {
    if (pinned) {
      const d = g.pinDiameter + 2 * this.o.play;
      this.hole(-g.pinSpacing / 2, 0, d / 2);
      // The second hole is a short radial slot, so the chuck still drops on
      // when the pins are not exactly where the spacing says. It does not
      // centre it: the chuck sits off by half the error in the spacing.
      const slack = 2;
      this.rectangularHole(g.pinSpacing / 2 - slack / 2 - d / 2, 0, d + slack, d, d / 2, false, true);
    }
    // Under a cut hub, the top layer holds the centre nut, which the bolt
    // pulls up against the hub. Below that, and under a printed hub that
    // holds its own nut, room for the bolt's end however long it is.
    const bolt = BOLTS[this.o.bolt];
    if (top && this.o.hubKind === 'cut') this.nutHole(bolt.nutAF + 0.2, 0, 0);
    else this.hole(0, 0, (bolt.d + 1) / 2);
    // The dowels stand in the top layer, glued, and in the hub above it.
    if (top) this.dowelHoles(g, DOWEL / 2);
  }

  private dowelHoles(g: ChuckGeometry, r: number): void {
    for (const a of g.hub.dowelAngles) this.hole(g.hub.dowelR * Math.cos(a), g.hub.dowelR * Math.sin(a), r);
  }

  private guideHoles(g: ChuckGeometry, which: 'channel' | 'slot'): void {
    const bolt = BOLTS[this.o.bolt];
    const c = which === 'channel' ? g.channel : g.slot;
    // The key slides along its length, so the slot's ends can be round; the
    // channel's shoe is a rectangle, and so is its pocket.
    const r = which === 'slot' ? c.width / 2 : 0;
    for (const a of g.jawAngles) {
      this.withRestore(() => {
        this.moveTo(0, 0, a / DEG);
        this.rectangularHole(c.r0, 0, c.r1 - c.r0, c.width, r, false, true);
      });
    }
    this.hole(0, 0, (bolt.d + 0.5) / 2);
    // A running fit on the dowels, so the plates lift off to turn the cam over.
    this.dowelHoles(g, DOWEL / 2 + this.o.play / 2);
    for (const a of g.locks.angles) {
      const [x, y] = [g.locks.r * Math.cos(a), g.locks.r * Math.sin(a)];
      // The lock's nut sits in the lower plate, under the upper one, which
      // takes the screw's push back off the cam.
      if (which === 'channel') this.nutHole(bolt.nutAF + 0.2, x, y);
      else this.hole(x, y, (bolt.d + 0.5) / 2);
    }
    if (which === 'slot') this.tightenMark(g);
  }

  private camDisc(g: ChuckGeometry): void {
    const size = 2 * g.R;
    if (this.move(size, size, 'right', true, 'cam')) return;
    this.moveTo(size / 2, size / 2);

    this.hole(0, 0, g.camHoleR);
    g.jawAngles.forEach((_, j) => {
      const pts = spiralSlotOutline(g, j, this.burn);
      this.withHoleColor(undefined, () => {
        pts.forEach(([x, y], i) => (i === 0 ? this.ctx.moveTo(x, y) : this.ctx.lineTo(x, y)));
        this.ctx.lineTo(pts[0]![0], pts[0]![1]);
      });
    });
    this.faceMark(g);

    this.camOutline(g);
    this.move(size, size, 'right', false, 'cam');
  }

  /**
   * The cam's rim: a circle, with finger scallops when asked. Drawn with the
   * turtle so the kerf is handled like any other outline.
   */
  private camOutline(g: ChuckGeometry): void {
    const R = g.R;
    this.moveTo(R + this.burn, 0, 90);
    if (!g.scallop) {
      this.corner(360, R);
      return;
    }
    const { count, r: rs } = g.scallop;
    const half = 2 * Math.asin(rs / (2 * R));
    const pitch = (2 * Math.PI) / count;
    const outer = (pitch - 2 * half) / DEG;
    // Every scallop is the same, so work out the turns once, for the first.
    const c = pitch / 2;
    const C = [R * Math.cos(c), R * Math.sin(c)] as const;
    const P = [R * Math.cos(c - half), R * Math.sin(c - half)] as const;
    const Q = [R * Math.cos(c + half), R * Math.sin(c + half)] as const;
    const aP = Math.atan2(P[1] - C[1], P[0] - C[0]);
    const aQ = Math.atan2(Q[1] - C[1], Q[0] - C[0]);
    const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
    // Round the scallop with its centre on the right, so clockwise about it.
    const turnIn = wrap(aP - Math.PI / 2 - (c - half + Math.PI / 2)) / DEG;
    const sweep = (((aP - aQ) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const turnOut = wrap(c + half + Math.PI / 2 - (aQ - Math.PI / 2)) / DEG;
    this.corner(outer / 2, R);
    for (let i = 0; i < count; i++) {
      this.corner(turnIn);
      this.corner(-sweep / DEG, rs);
      this.corner(turnOut);
      this.corner(i === count - 1 ? outer / 2 : outer, R);
    }
  }

  /** Which grip the cam's etched face up is for, on the rim where it shows. */
  private faceMark(g: ChuckGeometry): void {
    const outer = g.R - (g.scallop?.r ?? 0);
    const band = outer - g.rTop;
    if (band < 4) return;
    const label = this.o.grip === 'inside' ? 'inside grip' : 'outside grip';
    this.text(label, 0, (g.rTop + outer) / 2, 0, 'middle center', Math.min(4.5, band * 0.65), ETCHING);
  }

  /**
   * An arrow on the slot plate the way the wheel spins, which is always the
   * way to turn the cam to tighten: the spiral's hand is chosen for it.
   */
  private tightenMark(g: ChuckGeometry): void {
    const r = g.rTop - 8;
    const a = g.markAngle;
    const d = this.o.spin === 'ccw' ? 1 : -1;
    const span = 40 / r;
    this.text('tighten', (r - 6) * Math.cos(a), (r - 6) * Math.sin(a), a / DEG + 90, 'middle center', 4, ETCHING);
    this.savedContext(() => {
      this.setSourceColor(ETCHING);
      const a0 = a - (d * span) / 2;
      const a1 = a + (d * span) / 2;
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const q = a0 + ((a1 - a0) * i) / steps;
        if (i === 0) this.ctx.moveTo(r * Math.cos(q), r * Math.sin(q));
        else this.ctx.lineTo(r * Math.cos(q), r * Math.sin(q));
      }
      const tip = [r * Math.cos(a1), r * Math.sin(a1)] as const;
      // Along the circle the way the arrow points, and out from the centre.
      const tx = -Math.sin(a1) * d;
      const ty = Math.cos(a1) * d;
      const head = 2.5;
      for (const side of [1, -1]) {
        this.ctx.moveTo(tip[0], tip[1]);
        this.ctx.lineTo(
          tip[0] - head * tx + side * head * 0.6 * Math.cos(a1),
          tip[1] - head * ty + side * head * 0.6 * Math.sin(a1),
        );
      }
      this.ctx.stroke();
    });
  }

  /**
   * One jaw's parts, as a column: the shoe that rides in the channel, then
   * for a laser-cut jaw its key and the layers glued up on it, the bolt in
   * the middle of each.
   */
  private jawColumn(g: ChuckGeometry, i: number): void {
    const bolt = BOLTS[this.o.bolt];
    const clear = (bolt.d + 0.5) / 2;
    const name = `jaw ${i}`;
    this.ctx.save();
    this.rectangularWall(g.shoe.length, g.shoe.width, 'eeee', {
      callback: [() => this.hole(g.shoe.length / 2, g.shoe.width / 2, clear)],
      move: 'up',
      label: `${name} shoe`,
    });
    if (this.o.jawKind === 'lasercut') {
      this.rectangularWall(g.key.length, g.key.width, 'eeee', {
        callback: [() => this.hole(g.key.length / 2, g.key.width / 2, clear)],
        move: 'up',
        label: `${name} key`,
      });
      const t = this.thickness;
      for (let l = 0; l < g.jaw.layers; l++) {
        // Layers the nut reaches into hold it from turning; those above
        // leave room for the bolt's end.
        const nut = l * t < bolt.nutH;
        this.rectangularWall(g.jaw.length, g.jaw.width, 'eeee', {
          callback: [
            () =>
              nut
                ? this.nutHole(bolt.nutAF + 0.2, g.jaw.length / 2, g.jaw.width / 2)
                : this.hole(g.jaw.length / 2, g.jaw.width / 2, clear + 0.5),
          ],
          move: 'up',
          label: `${name} layer ${l + 1}`,
        });
      }
    }
    this.ctx.restore();
    this.rectangularWall(Math.max(g.shoe.width, g.jaw.width, g.shoe.length), 10, 'eeee', { move: 'right only' });
  }
}

export const spiralChuck: GeneratorDef = {
  meta: {
    id: 'spiralchuck',
    name: 'Spiral Chuck',
    group: 'Misc',
    summary: "Self-centring trimming chuck for a potter's wheel",
    description:
      'Holds a pot upside down on the wheel for trimming, gripping it from outside or by the inside of its rim. ' +
      'It drops onto the bat pins, and turning the scalloped rim moves the jaws together, so the pot is centred ' +
      'as it is gripped. Turn the rim the way the wheel spins to tighten, then do up the lock screws. The cam is ' +
      'cut for one grip and spin; for the other, undo the centre bolt, lift the plates off their dowels and turn ' +
      'the cam over. Tighten each jaw bolt until the jaw slides without rocking. Seal wood parts against slip, ' +
      'and wax the cam.',
  },
  paramDefaults: { thickness: 6 },
  params: [
    {
      key: 'wheel',
      kind: 'enum',
      label: 'Wheel',
      default: 'standard',
      group: 'dimensions',
      choices: [
        { value: 'standard', label: 'Standard bat pins', help: '3/8″ pins on 10″ centres, as on most wheels. A 330 mm chuck.' },
        { value: 'aspire', label: 'Shimpo Aspire', help: 'Pins on 6″ centres. A 250 mm chuck.' },
        { value: 'custom', label: 'Custom', help: 'Give the pin spacing and size.' },
      ],
    },
    { key: 'pin_spacing', kind: 'length', label: 'Pin spacing', unit: 'mm', default: 254, min: 50, max: 500, step: 0.5, group: 'dimensions', showIf: (v) => v.wheel === 'custom', help: 'Centre to centre. Measure it carefully: the chuck sits off-centre by half any error.' },
    { key: 'pin_diameter', kind: 'length', label: 'Pin diameter', unit: 'mm', default: 9.5, min: 3, max: 25, step: 0.1, group: 'dimensions', showIf: (v) => v.wheel === 'custom' },
    { key: 'diameter', kind: 'length', label: 'Chuck diameter', unit: 'mm', default: 0, min: 0, max: 600, step: 1, group: 'dimensions', help: "0 for the wheel's usual size." },
    {
      key: 'spin',
      kind: 'enum',
      label: 'Wheel spins',
      default: 'ccw',
      group: 'dimensions',
      help: 'Seen from above, while trimming.',
      choices: [
        { value: 'ccw', label: 'Anticlockwise' },
        { value: 'cw', label: 'Clockwise' },
      ],
    },
    {
      key: 'grip',
      kind: 'enum',
      label: 'Grip',
      default: 'both',
      group: 'dimensions',
      choices: [
        { value: 'outside', label: 'From outside', help: 'Jaws close in on the pot.' },
        { value: 'inside', label: 'From inside', help: 'Jaws open out against the inside of the rim.' },
        { value: 'both', label: 'Both', help: 'The cam is cut for outside; turn it over for inside.' },
      ],
    },
    { key: 'grip_min', kind: 'length', label: 'Smallest pot', unit: 'mm', default: 60, min: 10, max: 400, step: 1, group: 'dimensions', showIf: (v) => v.grip !== 'inside', help: 'Diameter of the smallest pot the jaws close on from outside.' },
    { key: 'inside_min', kind: 'length', label: 'Smallest rim', unit: 'mm', default: 80, min: 20, max: 400, step: 1, group: 'dimensions', showIf: (v) => v.grip !== 'outside', help: 'Inside diameter of the smallest rim gripped from inside.' },
    { key: 'grip_max', kind: 'length', label: 'Largest pot', unit: 'mm', default: 0, min: 0, max: 600, step: 1, group: 'dimensions', help: '0 for as large as fits. Gripping from inside, the largest rim is this plus the jaw length.' },
    { key: 'jaw_height', kind: 'length', label: 'Jaw height', unit: 'mm', default: 40, min: 10, max: 150, step: 1, group: 'dimensions', showIf: (v) => v.jaw_type !== 'printed', help: 'Rounded to whole layers.' },
    { key: 'base_thickness', kind: 'length', label: 'Base thickness', unit: 'mm', default: 9, min: 2, max: 25, step: 0.1, group: 'material', help: 'Stock for the base; more than one disc is cut if the pins stand taller than it.' },
    {
      key: 'jaw_type',
      kind: 'enum',
      label: 'Jaws',
      default: 'lasercut',
      group: 'joints',
      choices: [
        { value: 'lasercut', label: 'Laser-cut', help: 'A glued stack of layers on a key.' },
        { value: 'printed', label: '3D printed', help: 'Only the shoes are cut; print jaws to the dimensions shown.' },
      ],
    },
    {
      key: 'hub',
      kind: 'enum',
      label: 'Hub',
      default: 'cut',
      group: 'joints',
      choices: [
        { value: 'cut', label: 'Laser-cut', help: "From the cam's sheet: no clearance, so it may need a shim." },
        { value: 'printed', label: '3D printed', help: 'Printed a little taller than the cam, for a set running clearance.' },
      ],
    },
    {
      key: 'hub_clearance',
      kind: 'length',
      label: 'Hub clearance',
      unit: 'mm',
      default: 0.3,
      min: 0,
      max: 2,
      step: 0.05,
      group: 'joints',
      showIf: (v) => v.hub === 'printed',
      help: 'How much taller than the cam the printed hub is.',
    },
    { key: 'jaws', kind: 'number', label: 'Number of jaws', default: 3, min: 3, max: 4, integer: true, group: 'joints' },
    {
      key: 'bolt',
      kind: 'enum',
      label: 'Bolts',
      default: 'M5',
      group: 'joints',
      help: 'For the jaws, the centre and the locks. Socket cap for the jaws: the head runs in the spiral, so it must be shorter than the cam is thick.',
      choices: [
        { value: 'M4', label: 'M4' },
        { value: 'M5', label: 'M5' },
        { value: 'M6', label: 'M6' },
      ],
    },
    { key: 'locks', kind: 'number', label: 'Lock screws', default: 2, min: 0, max: 2, integer: true, group: 'joints', help: 'Thumbscrews through the plates that clamp the cam once the pot is gripped.' },
    { key: 'play', kind: 'length', label: 'Sliding clearance', unit: 'mm', default: 0.25, min: 0, max: 2, step: 0.05, group: 'joints', help: 'Each side, wherever something slides or turns.' },
    { key: 'lead_angle', kind: 'number', label: 'Spiral lead angle', unit: '°', default: 10, min: 3, max: 20, step: 0.5, group: 'advanced', help: 'Steeper closes in less turn but holds less well; under about 11° the jaws lock themselves.' },
    { key: 'pin_height', kind: 'length', label: 'Bat pin height', unit: 'mm', default: 8, min: 0, max: 30, step: 0.5, group: 'advanced', help: 'How far the pins stand above the wheel head.' },
    { key: 'rim', kind: 'length', label: 'Cam rim', unit: 'mm', default: 15, min: 5, max: 50, step: 1, group: 'advanced', help: 'How far the cam stands out past the guide plates, to turn it by.' },
    { key: 'scallops', kind: 'bool', label: 'Scalloped rim', default: true, group: 'advanced' },
    { key: 'jaw_length', kind: 'length', label: 'Jaw length', unit: 'mm', default: 20, min: 10, max: 80, step: 0.5, group: 'advanced', help: 'Face to face along the radius, with the bolt midway. Shorter grips smaller rims from inside.' },
    { key: 'slot_width', kind: 'length', label: 'Guide slot width', unit: 'mm', default: 12, min: 5, max: 30, step: 0.5, group: 'advanced' },
  ],
  create: (v: ParamValues, config: BoxesConfig) => {
    const wheel = s(v, 'wheel', 'standard');
    const bolt = s(v, 'bolt', 'M5');
    const grip = s(v, 'grip', 'both');
    return new SpiralChuck(
      {
        wheel: (['standard', 'aspire', 'custom'].includes(wheel) ? wheel : 'standard') as WheelKind,
        pinSpacing: n(v, 'pin_spacing', 254),
        pinDiameter: n(v, 'pin_diameter', 9.5),
        pinHeight: n(v, 'pin_height', 8),
        diameter: n(v, 'diameter', 0),
        grip: (['outside', 'inside', 'both'].includes(grip) ? grip : 'both') as GripKind,
        gripMin: n(v, 'grip_min', 60),
        insideMin: n(v, 'inside_min', 80),
        gripMax: n(v, 'grip_max', 0),
        spin: s(v, 'spin', 'ccw') === 'cw' ? 'cw' : 'ccw',
        jaws: n(v, 'jaws', 3),
        jawKind: s(v, 'jaw_type', 'lasercut') === 'printed' ? 'printed' : 'lasercut',
        jawHeight: n(v, 'jaw_height', 40),
        jawLength: n(v, 'jaw_length', 20),
        bolt: (bolt in BOLTS ? bolt : 'M5') as BoltSize,
        play: n(v, 'play', 0.25),
        leadAngle: n(v, 'lead_angle', 10),
        rim: n(v, 'rim', 15),
        scallops: b(v, 'scallops', true),
        slotWidth: n(v, 'slot_width', 12),
        locks: n(v, 'locks', 2),
        baseThickness: n(v, 'base_thickness', 9),
        hubKind: s(v, 'hub', 'cut') === 'printed' ? 'printed' : 'cut',
        hubClearance: n(v, 'hub_clearance', 0.3),
      },
      config,
    );
  },
};
