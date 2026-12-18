/**
 * The Spiral Chuck is this port's own, so there is no boxes.py golden. What
 * matters is mechanical: every jaw sits at the same radius whatever the cam's
 * angle, the bolt head fits its slot all the way along, the spiral holds
 * itself and is wound so the wheel's spin tightens it, the sliding parts fit
 * their pockets, and the holes that line the stack up are where each other
 * are. These check that on the geometry and on the cut parts themselves.
 */
import { describe, expect, it } from 'vitest';
import { insideRing, polylines, ringCrossesItself, ringsCross, type Pt } from '~/lib/geom/crossings';
import {
  BOLTS,
  DOWEL,
  boltRadius,
  chuckGeometry,
  spiralPoint,
  spiralSlotOutline,
  type SpiralChuckOptions,
} from '~/lib/generators/spiralchuck';
import { buildDrawing } from '~/lib/preview';
import type { ParamValues } from '~/lib/params/schema';

const T = 6;
const BASE: SpiralChuckOptions = {
  wheel: 'standard',
  pinSpacing: 254,
  pinDiameter: 9.5,
  pinHeight: 8,
  diameter: 0,
  grip: 'both',
  gripMin: 60,
  insideMin: 80,
  gripMax: 0,
  spin: 'ccw',
  jaws: 3,
  jawKind: 'lasercut',
  jawHeight: 40,
  jawLength: 20,
  bolt: 'M5',
  play: 0.25,
  leadAngle: 10,
  rim: 15,
  scallops: true,
  slotWidth: 12,
  locks: 2,
  baseThickness: 9,
  hubKind: 'cut',
  hubClearance: 0.3,
};
const geom = (o: Partial<SpiralChuckOptions> = {}, t = T) => chuckGeometry({ ...BASE, ...o }, t);
const draw = (v: ParamValues) => buildDrawing('spiralchuck', { burn: 0, thickness: T, ...v });
type Part = ReturnType<typeof draw>['parts'][number];

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Distance from `p` to the nearest point of a closed polyline. */
function toRing(p: Pt, ring: Pt[]): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, dist(p, [a[0] + u * dx, a[1] + u * dy]));
  }
  return best;
}

const rings = (p: Part, layer: string) => p.paths.filter((q) => q.layer === layer).flatMap((q) => polylines(q.cmds));

/**
 * A mapping from the chuck's frame (centred, y up) into a disc part's place
 * in the drawing (y down). The part's box also covers its label, so this
 * centres on the outline — or, for the cam, whose scallops can clip one side
 * of it, on the centre hole of radius `holeR`.
 */
function frame(p: Part, holeR?: number): (x: number, y: number) => Pt {
  const width = (r: Pt[]) => Math.max(...r.map((q) => q[0])) - Math.min(...r.map((q) => q[0]));
  const outline = holeR ? rings(p, 'inner').find((r) => Math.abs(width(r) - 2 * holeR) < 0.01)! : rings(p, 'cut').flat();
  const xs = outline.map((q) => q[0]);
  const ys = outline.map((q) => q[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return (x, y) => [cx + x, cy - y];
}

const SETUPS: [string, Partial<SpiralChuckOptions>][] = [
  ['anticlockwise, both grips', {}],
  ['clockwise, both grips', { spin: 'cw' }],
  ['anticlockwise, inside grip', { grip: 'inside' }],
  ['clockwise, outside grip', { spin: 'cw', grip: 'outside' }],
];
const FOUR: [string, Partial<SpiralChuckOptions>] = ['four jaws, outside grip', { jaws: 4, grip: 'outside' }];

describe('the mechanism', () => {
  it.each([...SETUPS, FOUR])('moves every jaw together, by the same radius (%s)', (_, o) => {
    const g = geom(o);
    for (let i = 0; i <= 50; i++) {
      const delta = (g.sweep * i) / 50;
      const r = boltRadius(g, delta);
      g.jawAngles.forEach((psi, j) => {
        // Turned back against its hand by delta, the arm's point at φ =
        // delta is on jaw j's guide line.
        const [x, y] = spiralPoint(g, j, delta);
        expect(Math.hypot(x, y)).toBeCloseTo(r, 9);
        expect(Math.cos(Math.atan2(y, x) - g.hand * delta - psi)).toBeCloseTo(1, 9);
      });
    }
    expect(boltRadius(g, 0)).toBeCloseTo(g.rbMin, 9);
    expect(boltRadius(g, g.sweep)).toBeCloseTo(g.rbMax, 9);
  });

  it.each(SETUPS)('tightens when the cam is turned the way the wheel spins (%s)', (_, o) => {
    const g = geom(o);
    const spin = o.spin === 'cw' ? -1 : 1;
    // Turning the cam the way of its hand closes the jaws; an inside grip
    // (cut for it, or the "both" cam turned over) tightens as they open.
    const closes = g.hand;
    expect(o.grip === 'inside' ? -closes : closes).toBe(spin);
  });

  it('keeps the same lead angle everywhere, under what friction holds', () => {
    const g = geom();
    for (const phi of [0, g.sweep / 3, g.sweep]) {
      const p = spiralPoint(g, 0, phi);
      const q = spiralPoint(g, 0, phi + 1e-6);
      const radial = Math.hypot(q[0], q[1]) - Math.hypot(p[0], p[1]);
      expect(Math.asin(radial / dist(p, q))).toBeCloseTo(Math.atan(g.k), 5);
    }
    expect(g.k).toBeLessThan(0.2);
  });

  it('grips from outside on the inner faces and from inside on the outer', () => {
    const g = geom();
    expect(g.inside[0] - g.outside[0]).toBeCloseTo(2 * BASE.jawLength, 9);
    expect(g.inside[1] - g.outside[1]).toBeCloseTo(2 * BASE.jawLength, 9);
    // Both grips: the smaller of the two asks sets how far in the jaws close.
    expect(g.inside[0]).toBeCloseTo(80, 9);
    expect(g.outside[0]).toBeLessThanOrEqual(60);
    expect(g.issues).toEqual([]);
  });

  it('reaches a mug rim from inside, and says how small a rim it cannot', () => {
    expect(geom({ grip: 'inside', insideMin: 76 }).issues).toEqual([]);
    const g = geom({ grip: 'inside', insideMin: 50 });
    expect(g.inside[0]).toBeGreaterThan(50);
    expect(g.issues.map((i) => i.param)).toContain('inside_min');
  });

  it('grips the range asked for, and says when it cannot', () => {
    const g = geom({ grip: 'outside', gripMax: 200 });
    expect(g.outside[0]).toBeCloseTo(60, 9);
    expect(g.outside[1]).toBeCloseTo(200, 9);
    expect(g.issues).toEqual([]);
    const big = geom({ gripMax: 400 });
    expect(big.outside[1]).toBeLessThan(400);
    expect(big.issues.map((i) => i.param)).toContain('grip_max');
  });

  it('fits the sliding parts to their pockets, with the clearance asked for', () => {
    const g = geom();
    expect(g.slot.width - g.key.width).toBeCloseTo(2 * BASE.play, 9);
    expect(g.channel.width - g.shoe.width).toBeCloseTo(2 * BASE.play, 9);
    expect(g.camSlotWidth - BOLTS.M5.headD).toBeCloseTo(2 * BASE.play, 9);
    expect(g.camHoleR - g.hub.r).toBeCloseTo(BASE.play, 9);
    // The shoe overhangs the slot, so it holds the jaw down.
    expect(g.shoe.width).toBeGreaterThan(g.slot.width + 10);
    // Key and shoe stay inside their pockets over the whole travel.
    expect(g.rbMin - g.key.length / 2).toBeGreaterThanOrEqual(g.slot.r0);
    expect(g.rbMax + g.key.length / 2).toBeLessThanOrEqual(g.slot.r1);
    expect(g.rbMin - g.shoe.length / 2).toBeGreaterThanOrEqual(g.channel.r0);
    expect(g.rbMax + g.shoe.length / 2).toBeLessThanOrEqual(g.channel.r1);
    // The channels clear the hub, the slots the dowels, and both the rim.
    expect(g.channel.r0).toBeGreaterThan(g.hub.r);
    expect(g.slot.r0).toBeGreaterThan(g.hub.dowelR + DOWEL / 2);
    expect(g.channel.r1).toBeLessThan(g.rTop);
  });

  it('puts the lock screws over solid cam, between the jaws', () => {
    const g = geom();
    expect(g.locks.angles).toHaveLength(2);
    const nut = BOLTS.M5.nutAF / Math.sqrt(3);
    expect(g.locks.r - nut).toBeGreaterThan(g.rbMax + g.camSlotWidth / 2);
    expect(g.locks.r + nut).toBeLessThan(g.rTop);
    for (const a of g.locks.angles) {
      for (const psi of g.jawAngles) expect(Math.cos(a - psi)).toBeLessThan(0.9);
    }
  });
});

describe('the spiral slots', () => {
  it.each([...SETUPS, ['Aspire', { wheel: 'aspire' }] as [string, Partial<SpiralChuckOptions>], FOUR])(
    "are the bolt head's width all along, and never meet (%s)",
    (_, o) => {
      const g = geom(o);
      const h = g.camSlotWidth / 2;
      const slots = g.jawAngles.map((_, j) => spiralSlotOutline(g, j, 0));
      for (let j = 0; j < slots.length; j++) {
        expect(ringCrossesItself(slots[j]!)).toBe(false);
        for (let i = 0; i <= 40; i++) {
          const c = spiralPoint(g, j, (g.sweep * i) / 40);
          expect(insideRing(c, slots[j]!)).toBe(true);
          expect(toRing(c, slots[j]!)).toBeCloseTo(h, 2);
        }
        for (let m = j + 1; m < slots.length; m++) expect(ringsCross(slots[j]!, slots[m]!)).toBe(false);
      }
      expect(g.armWeb).toBeGreaterThan(2);
      expect(g.issues).toEqual([]);
    },
  );

  it('are cut a kerf narrower, so they come out the right width', () => {
    const g = geom();
    const ring = spiralSlotOutline(g, 0, 0.1);
    expect(toRing(spiralPoint(g, 0, g.sweep / 2), ring)).toBeCloseTo(g.camSlotWidth / 2 - 0.1, 2);
  });

  it.each([
    ['anticlockwise', {}],
    ['clockwise', { spin: 'cw' }],
  ] as [string, Partial<SpiralChuckOptions>][])('carry the bolt head wherever the cam is turned, on the cut cam (%s)', (_, o) => {
    const cam = draw(o as ParamValues).parts.find((p) => p.name === 'cam')!;
    const holes = rings(cam, 'inner');
    const g = geom(o);
    const at = frame(cam, g.camHoleR);
    const head = BOLTS.M5.headD / 2;
    for (let i = 0; i <= 24; i++) {
      const delta = (g.sweep * i) / 24;
      g.jawAngles.forEach((_, j) => {
        const p = at(...spiralPoint(g, j, delta));
        const slot = holes.find((r) => insideRing(p, r));
        expect(slot, `jaw ${j + 1} at ${i}/24`).toBeDefined();
        expect(toRing(p, slot!)).toBeGreaterThanOrEqual(head + BASE.play - 0.01);
      });
    }
  });
});

describe('the stack', () => {
  const d = draw({});
  const part = (name: string) => d.parts.find((p) => p.name === name)!;
  const g = geom();
  /** Whether each point, in the chuck's frame, is inside some hole in the part. */
  const holed = (p: Part, pts: [number, number][]) => {
    const holes = rings(p, 'inner');
    const at = frame(p);
    return pts.map(([x, y]) => holes.some((r) => insideRing(at(x, y), r)));
  };
  const dowels = g.hub.dowelAngles.map((a): [number, number] => [g.hub.dowelR * Math.cos(a), g.hub.dowelR * Math.sin(a)]);
  const locks = g.locks.angles.map((a): [number, number] => [g.locks.r * Math.cos(a), g.locks.r * Math.sin(a)]);

  it('has the dowel holes and the centre bolt hole in the same place through every layer', () => {
    for (const name of ['base', 'hub', 'guide channels', 'guide slots']) {
      expect(holed(part(name), [[0, 0], ...dowels]), name).toEqual([true, true, true, true]);
    }
  });

  it('holds the centre nut where the bolt pulls it up against something fixed', () => {
    const nut = BOLTS.M5.nutAF;
    /** Largest and smallest distance from the centre to the hole round it. */
    const centreHole = (p: Part) => {
      const at = frame(p);
      const c = at(0, 0);
      const ring = rings(p, 'inner').find((r) => insideRing(c, r))!;
      // Nearest is across the flats, so to an edge; furthest is a corner.
      return [toRing(c, ring), Math.max(...ring.map((q) => dist(q, c)))];
    };
    // Cut hub: the nut in the base's top layer, a hexagon a little over its
    // size, with the hub's hole above too small for it to pass.
    const [baseIn, baseOut] = centreHole(part('base'));
    expect(baseIn).toBeCloseTo((nut + 0.2) / 2, 2);
    expect(baseOut).toBeCloseTo((nut + 0.2) / Math.sqrt(3), 2);
    expect(centreHole(part('hub'))[1]).toBeLessThan(nut / 2);
    // Two base layers: only the top one holds it.
    const two = draw({ pin_height: 12 }).parts;
    expect(centreHole(two.find((p) => p.name === 'base 1')!)[1]).toBeLessThan(nut / 2);
    expect(centreHole(two.find((p) => p.name === 'base 2')!)[1]).toBeCloseTo((nut + 0.2) / Math.sqrt(3), 2);
    // Printed hub: it holds the nut under its own roof, so the base just
    // leaves room for the bolt.
    const printed = draw({ hub: 'printed' });
    expect(centreHole(printed.parts.find((p) => p.name === 'base')!)[1]).toBeLessThan(nut / 2);
    expect(printed.notes?.find((n) => n.param === 'hub')?.message).toContain('2.0 mm roof');
  });

  it('has the lock screws through the slot plate and their nuts in the channel plate', () => {
    expect(holed(part('guide channels'), locks)).toEqual([true, true]);
    expect(holed(part('guide slots'), locks)).toEqual([true, true]);
    const none = draw({ locks: 0 }).parts.find((p) => p.name === 'guide slots')!;
    expect(holed(none, locks)).toEqual([false, false]);
  });

  it('etches the way to tighten as the way the wheel spins', () => {
    // At the bottom of the plate, anticlockwise runs left to right.
    const arc = (v: ParamValues) => {
      const p = draw(v).parts.find((q) => q.name === 'guide slots')!;
      const longest = rings(p, 'engrave').sort((a, b) => b.length - a.length)[0]!;
      return longest[longest.length - 1]![0] - longest[0]![0];
    };
    expect(arc({})).toBeGreaterThan(0);
    expect(arc({ spin: 'cw' })).toBeLessThan(0);
  });
});

describe('warnings', () => {
  it('warns that a steep spiral will not hold', () => {
    expect(geom({ leadAngle: 15 }).issues.map((i) => i.param)).toContain('lead_angle');
  });

  it('stops when the spiral slots would run into each other', () => {
    expect(geom({ leadAngle: 3 }).fatal).toBe(true);
    const d = draw({ lead_angle: 3 });
    expect(d.warnings.some((w) => w.param === 'lead_angle')).toBe(true);
    expect(d.parts).toEqual([]);
  });

  it('warns when the bolt head is taller than the cam leaves room for', () => {
    expect(geom({ bolt: 'M6' }).issues.map((i) => i.param)).toContain('bolt');
    expect(geom({ bolt: 'M5' }, 4.8).issues.map((i) => i.param)).toContain('bolt');
    expect(geom({ bolt: 'M4' }, 4.8).issues).toEqual([]);
  });
});

describe('parts', () => {
  it('stacks enough base discs to clear the pins, with holes only where they reach', () => {
    expect(geom({ pinHeight: 12 }).baseLayers).toBe(2);
    expect(geom({ pinHeight: 12 }).pinnedLayers).toBe(2);
    expect(geom({ pinHeight: 8 }).baseLayers).toBe(1);
  });

  it('leaves the jaws out when they are printed', () => {
    const names = draw({ jaw_type: 'printed' }).parts.map((p) => p.name);
    expect(names.filter((n) => n.endsWith('shoe'))).toHaveLength(3);
    expect(names.some((n) => n.includes('layer') || n.endsWith('key'))).toBe(false);
  });

  it('leaves the hub to print, a clearance taller than the cam, when asked', () => {
    const d = draw({ hub: 'printed', hub_clearance: 0.4 });
    expect(d.parts.map((p) => p.name)).not.toContain('hub');
    expect(d.notes?.find((n) => n.param === 'hub')?.message).toContain('6.40 mm tall');
    expect(draw({}).parts.map((p) => p.name)).toContain('hub');
  });

  it('labels the cam with the grip its face up is for', () => {
    const label = (v: ParamValues) =>
      draw(v)
        .parts.find((p) => p.name === 'cam')!
        .texts.map((t) => t.text)
        .join(' ');
    expect(label({})).toContain('outside grip');
    expect(label({ grip: 'inside' })).toContain('inside grip');
  });

  it('fits the Aspire preset on the Aspire', () => {
    const g = geom({ wheel: 'aspire' });
    expect(2 * g.R).toBe(250);
    expect(g.pinSpacing).toBeCloseTo(152.4, 9);
    expect(g.issues).toEqual([]);
  });
});
