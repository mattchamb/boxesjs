/**
 * The Galton Board is this port's own, so there is no boxes.py golden. What
 * matters is mechanical: a ball fits everywhere it must go and nowhere else,
 * the walls meet without running into each other, the hopper and bins hold
 * the balls, and the strips' fingers match the holes in the back.
 */
import { describe, expect, it } from 'vitest';
import { insideRing, polylines, ringsCross, type Pt } from '~/lib/geom/crossings';
import {
  binomial,
  galtonGeometry,
  idealCurve,
  wallBody,
  wallLength,
  type GaltonOptions,
} from '~/lib/generators/galtonboard';
import { buildDrawing } from '~/lib/preview';
import type { ParamValues } from '~/lib/params/schema';
import { overlappingPairs } from './helpers/generators';

const BASE: GaltonOptions = {
  reload: 'flip', ball: 6, balls: 100, rows: 12, pegKind: 'round', pegDiameter: 3, pegFit: 0, pegFront: false,
  curve: 'back', stand: true, frontThickness: 1, frontCut: 'hand', frame: true, crossbars: 1, bolt: 'M3', neck: 4, pitch: 0, depth: 0, binHeight: 0,
};
const SETUPS: [string, Partial<GaltonOptions>, number][] = [
  ['defaults', {}, 3],
  ['poured in', { reload: 'open' }, 3],
  ['square pegs', { pegKind: 'square' }, 3],
  ['marbles in 6 mm', { ball: 16, balls: 60, rows: 8, pegDiameter: 6, bolt: 'M4' }, 6],
  ['thin pegs, thick sheet', { pegDiameter: 2, balls: 50 }, 6],
  ['thick pegs, thin sheet', { pegDiameter: 6 }, 2],
  ['many balls', { balls: 1000 }, 3],
  ['few balls', { balls: 10 }, 3],
  ['few rows', { rows: 4 }, 3],
  ['many rows, BBs', { rows: 24, ball: 4.5, balls: 400 }, 3],
  ['narrow neck', { neck: 2 }, 3],
  ['wide neck', { neck: 7 }, 3],
];

const seg = (p: readonly number[], a: readonly number[], b: readonly number[]) => {
  const dx = b[0]! - a[0]!;
  const dy = b[1]! - a[1]!;
  const u = Math.max(0, Math.min(1, ((p[0]! - a[0]!) * dx + (p[1]! - a[1]!) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0]! - a[0]! - u * dx, p[1]! - a[1]! - u * dy);
};
type Quad = readonly (readonly [number, number])[];
const toBody = (p: readonly number[], q: Quad) => Math.min(...q.map((a, i) => seg(p, a, q[(i + 1) % 4]!)));
/** Overlap of two convex quads along their best separating axis; ≤ 0 if apart or touching. */
function overlap(p: Quad, q: Quad): number {
  let least = Infinity;
  for (const r of [p, q]) {
    for (let i = 0; i < 4; i++) {
      const [a, c] = [r[i]!, r[(i + 1) % 4]!];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const on = (k: Quad) => k.map((v) => (-(c[1] - a[1]) * v[0] + (c[0] - a[0]) * v[1]) / l);
      const [x, y] = [on(p), on(q)];
      least = Math.min(least, Math.min(Math.max(...x), Math.max(...y)) - Math.max(Math.min(...x), Math.min(...y)));
    }
  }
  return least;
}

describe.each(SETUPS)('%s', (_, o, t) => {
  const opts = { ...BASE, ...o };
  const g = galtonGeometry(opts, t);
  const d = opts.ball;
  const bodies = g.walls.map((w) => ({ name: w.name, q: wallBody(w, t) }));

  it('can be drawn', () => expect(g.fatal).toBe(false));

  it('lets a ball between any two pegs, and past the walls', () => {
    const r = g.pegD / 2;
    g.pegs.forEach((p, i) => {
      for (const q of g.pegs.slice(i + 1)) expect(Math.hypot(p[0] - q[0], p[1] - q[1]) - 2 * r).toBeGreaterThan(1.09 * d);
      for (const w of bodies) {
        if (w.name.startsWith('divider')) continue;
        expect(toBody(p, w.q) - r, w.name).toBeGreaterThan(d);
      }
    });
    expect(g.binWidth).toBeGreaterThan(1.09 * d);
    expect(g.depth).toBeGreaterThan(d);
  });

  it('stands a divider under each peg of the last row, too close for a ball', () => {
    const last = g.pegs.slice(-opts.rows);
    const dividers = bodies.filter((w) => w.name.startsWith('divider'));
    expect(dividers).toHaveLength(opts.rows);
    last.forEach((p, i) => {
      const xs = dividers[i]!.q.map((v) => v[0]);
      expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(p[0], 9);
      const gap = toBody(p, dividers[i]!.q) - g.pegD / 2;
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThan(d);
    });
  });

  it('has walls that meet without overlapping, and inside the panels', () => {
    bodies.forEach((a, i) => {
      for (const c of bodies.slice(i + 1)) expect(overlap(a.q, c.q), `${a.name} / ${c.name}`).toBeLessThan(1e-9);
      for (const [x, y] of a.q) {
        expect(x).toBeGreaterThan(g.panel.x0);
        expect(x).toBeLessThan(g.panel.x1);
        expect(y).toBeGreaterThan(g.panel.y0);
        expect(y).toBeLessThan(g.panel.y1);
      }
    });
  });

  it('leaves no way out between one wall and the next', () => {
    const side = g.walls.filter((w) => w.name.startsWith('right') && !/(ledge|rim|rail|post)$/.test(w.name));
    for (let i = 1; i < side.length; i++) {
      const [p, q] = [wallBody(side[i - 1]!, t), wallBody(side[i]!, t)];
      const gap = Math.min(...p.map((v) => toBody(v, q)), ...q.map((v) => toBody(v, p)));
      expect(gap, side[i]!.name).toBeLessThan(0.01);
    }
  });

  it('holds all the balls in the hopper, and the fullest bin', () => {
    expect(g.hopperArea).toBeGreaterThan((opts.balls * Math.PI * d * d) / 4 / 0.7);
    expect(g.binHeight).toBeGreaterThan(opts.balls * Math.max(...binomial(opts.rows)) * g.perBall);
  });

  it('keeps the bolts clear of the walls, the pegs and the stand', () => {
    for (const p of g.bolts) {
      for (const w of bodies) expect(toBody(p, w.q), w.name).toBeGreaterThan(opts.bolt === 'M3' ? 3 : 3.5);
      expect(p[1] - g.panel.y0).toBeGreaterThan(g.stand.slotDepth + 2);
    }
  });
});

describe.each(SETUPS)('clamping: %s', (_, o, t) => {
  it('gives every bolt walls close by on two sides', () => {
    const g = galtonGeometry({ ...BASE, ...o }, t);
    const bodies = g.walls.map((w) => wallBody(w, t));
    for (const p of g.bolts) {
      // Directions from the bolt to the nearest point of each wall in reach.
      const near: number[][] = [];
      for (const q of bodies) {
        q.forEach((a, i) => {
          const c = q[(i + 1) % 4]!;
          const [dx, dy] = [c[0] - a[0], c[1] - a[1]];
          const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
          const v = [a[0] + u * dx - p[0], a[1] + u * dy - p[1]];
          const l = Math.hypot(v[0]!, v[1]!);
          if (l < 9) near.push([v[0]! / l, v[1]! / l]);
        });
      }
      // Two of them at least 90° apart: the bolt is between, not outside.
      const spread = Math.min(1, ...near.flatMap((a) => near.map((c) => a[0]! * c[0]! + a[1]! * c[1]!)));
      expect(spread, `bolt at ${p}`).toBeLessThan(0);
    }
  });
});

const draw = (v: ParamValues) => buildDrawing('galtonboard', { burn: 0, labels: false, ...v });
type Part = ReturnType<typeof draw>['parts'][number];
const rings = (p: Part, layer: string): Pt[][] => p.paths.filter((q) => q.layer === layer).flatMap((q) => polylines(q.cmds));
const DRAWN: [string, ParamValues][] = [
  ['defaults', {}],
  ['poured in', { reload: 'open' }],
  ['square pegs', { peg_type: 'square' }],
  ['marbles', { ball_diameter: 16, balls: 60, rows: 8, thickness: 6, peg_diameter: 6, peg_front: true, front_cut: 'laser', front_thickness: 3 }],
];

describe.each(DRAWN)('the cut parts: %s', (_, v) => {
  const drawing = draw(v);
  const t = (v.thickness as number) ?? 3;
  const part = (name: string) => drawing.parts.find((p) => p.name === name)!;

  it('do not overlap on the sheet', () => {
    expect(overlappingPairs(drawing.parts, 'galtonboard')).toEqual([]);
    expect(drawing.warnings).toEqual([]);
  });

  it('have no holes that run into each other or off the panel', () => {
    for (const name of ['back', 'front', 'frame']) {
      if (name === 'front' && v.front_cut !== 'laser') continue;
      const holes = rings(part(name), 'inner');
      const edge = rings(part(name), 'cut');
      holes.forEach((a, i) => {
        for (const c of holes.slice(i + 1)) expect(ringsCross(a, c)).toBe(false);
        for (const e of edge) expect(ringsCross(a, e)).toBe(false);
      });
    }
  });

  it('have one slot in the back for every finger', () => {
    const g = galtonGeometry(
      {
        ...BASE,
        reload: v.reload === 'open' ? 'open' : 'flip',
        pegKind: v.peg_type === 'square' ? 'square' : 'round',
        ball: (v.ball_diameter as number) ?? 6,
        balls: (v.balls as number) ?? 100,
        rows: (v.rows as number) ?? 12,
        pegDiameter: (v.peg_diameter as number) ?? 3,
      },
      t,
    );
    let fingers = 0;
    for (const w of g.walls) {
      const ring = rings(part(w.name), 'cut').flat();
      const low = Math.max(...ring.map((p) => p[1]));
      // Two corners to a finger, each the end of one line and start of the next.
      const xs = new Set(ring.filter((p) => Math.abs(p[1] - low) < 1e-6).map((p) => p[0].toFixed(3)));
      expect(xs.size, w.name).toBeGreaterThanOrEqual(2);
      fingers += xs.size / 2;
      const all = ring.map((p) => p[0]);
      expect(Math.max(...all) - Math.min(...all)).toBeCloseTo(wallLength(w), 2);
    }
    expect(rings(part('back'), 'inner')).toHaveLength(fingers + g.pegs.length + g.bolts.length);
  });
});

describe.each(SETUPS)('the frame: %s', (_, o, t) => {
  const g = galtonGeometry({ ...BASE, ...o }, t);

  it('shows the channel and covers the walls and bolts', () => {
    const inside = (p: readonly number[], w: readonly (readonly [number, number])[]) =>
      insideRing([p[0]!, p[1]!], w.map(([x, y]): Pt => [x, y]));
    for (const w of g.windows) {
      for (const p of g.bolts) {
        expect(inside(p, w)).toBe(false);
        expect(Math.min(...w.map((a, i) => seg(p, a, w[(i + 1) % w.length]!)))).toBeGreaterThan(3);
      }
      for (const wall of g.walls) {
        if (wall.name.startsWith('divider')) continue;
        const q = wallBody(wall, t);
        expect(inside([(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2], w), wall.name).toBe(false);
      }
    }
    // A bar hides one row of pegs; every other peg is in a window.
    expect(g.windows).toHaveLength(2);
    const hidden = g.pegs.filter((p) => !g.windows.some((w) => inside(p, w)));
    expect(new Set(hidden.map((p) => p[1].toFixed(6))).size).toBe(1);
  });

  it('makes room for itself in the stand and the bolts', () => {
    const bare = galtonGeometry({ ...BASE, ...o, frame: false }, t);
    expect(g.stand.slotWidth - bare.stand.slotWidth).toBeCloseTo(t, 9);
    expect(bare.windows).toEqual([]);
    expect(g.boltLength).toBeGreaterThan(2 * t + g.depth + 1 + 2.4);
  });
});

describe('options', () => {
  it('draws the clear front only for the laser, and the frame when asked', () => {
    const panels = (v: ParamValues) => draw(v).parts.map((p) => p.name).filter((n) => ['back', 'front', 'frame'].includes(n));
    expect(panels({})).toEqual(['back', 'frame']);
    expect(panels({ front_cut: 'laser' })).toEqual(['back', 'front', 'frame']);
    expect(panels({ front_frame: false, front_thickness: 2 })).toEqual(['back']);
  });

  it('cuts the windows on the waste side of the line', () => {
    const width = (burn: number) => {
      const xs = rings(draw({ burn }).parts.find((p) => p.name === 'frame')!, 'inner').map((q) => {
        const all = q.map((p) => p[0]);
        return Math.max(...all) - Math.min(...all);
      });
      return Math.max(...xs);
    };
    expect(width(0) - width(0.1)).toBeCloseTo(0.2, 2);
  });

  it('drills the pegs through the front only when the laser does it', () => {
    const holes = (v: ParamValues) => rings(draw({ peg_front: true, ...v }).parts.find((p) => p.name === 'front')!, 'inner').length;
    expect(holes({ front_cut: 'laser' }) - holes({ front_cut: 'laser', peg_front: false })).toBe(78);
    expect(galtonGeometry({ ...BASE, pegFront: true }, 3).pegLength).toBe(galtonGeometry(BASE, 3).pegLength);
  });

  it('cuts one square peg for each hole, and none for round ones', () => {
    const pegs = (v: ParamValues) => draw(v).parts.filter((p) => /^peg \d/.test(p.name)).length;
    expect(pegs({ peg_type: 'square', rows: 6 })).toBe(21);
    expect(pegs({})).toBe(0);
  });

  it('engraves the curve on the chosen face, within the bins', () => {
    const engraved = (v: ParamValues) => draw(v).parts.filter((p) => p.paths.some((q) => q.layer === 'engrave')).map((p) => p.name);
    expect(engraved({})).toEqual(['back']);
    expect(engraved({ curve: 'front', front_cut: 'laser' })).toEqual(['front']);
    expect(engraved({ curve: 'front' })).toEqual([]);
    expect(draw({ curve: 'front' }).warnings.map((w) => w.param)).toEqual(['curve']);
    expect(engraved({ curve: 'none' })).toEqual([]);
    const g = galtonGeometry(BASE, 3);
    const top = Math.max(...idealCurve(g, 12, 100).map((p) => p[1]));
    expect(top / (100 * binomial(12)[6]! * g.perBall)).toBeCloseTo(1, 1);
  });

  it('has a gate and tray only when poured in', () => {
    const names = (v: ParamValues) => draw(v).parts.map((p) => p.name);
    expect(names({})).toEqual(expect.arrayContaining(['floor', 'lid', 'front rail']));
    expect(names({})).not.toContain('gate');
    const open = names({ reload: 'open' });
    expect(open).toEqual(expect.arrayContaining(['gate', 'tray bottom', 'left ledge', 'right ledge']));
    for (const name of ['floor', 'lid', 'front rail']) expect(open).not.toContain(name);
    expect(names({ stand: false }).filter((n) => /foot|(front|back) rail/.test(n))).toEqual([]);
  });

  it('warns on settings that cannot work', () => {
    const on = (v: ParamValues) => draw(v).warnings.map((w) => w.param);
    expect(on({ pitch: 8 })).toContain('pitch');
    expect(on({ depth: 5 })).toContain('depth');
    expect(on({ depth: 11 })).toContain('depth');
    expect(on({ bin_height: 50 })).toContain('bin_height');
    expect(on({ neck: 2 })).toContain('neck');
    expect(on({ rows: 2, neck: 10 })).toContain('neck');
    expect(on({ front_frame: false, front_thickness: 0.5 })).toContain('front_thickness');
    expect(on({ crossbars: 4, rows: 4 })).toContain('crossbars');
    expect(on({ ball_diameter: 40, balls: 2000 })).toContain('balls');
  });
});
