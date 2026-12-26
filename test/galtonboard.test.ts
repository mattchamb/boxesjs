/**
 * The Galton Board is this port's own, so there is no boxes.py golden. What
 * matters is mechanical: a ball fits everywhere it must go and nowhere else,
 * the walls meet without running into each other, the hopper and bins hold
 * the balls, and the strips' fingers match the holes in the back.
 */
import { describe, expect, it } from 'vitest';
import { insideRing, polylines, ringCrossesItself, ringsCross, type Pt } from '~/lib/geom/crossings';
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
  curve: 'back', stand: true, lean: 10, frontThickness: 1, frontCut: 'hand', frame: true, crossbars: 1, bolt: 'M3', neck: 4.5, spare: 2, antijam: 1, binMargin: 2, pitch: 0, depth: 0, binHeight: 0,
};
const SETUPS: [string, Partial<GaltonOptions>, number][] = [
  ['defaults', {}, 3],
  ['poured in', { reload: 'open' }, 3],
  ['square pegs', { pegKind: 'square' }, 3],
  ['marbles in 6 mm', { ball: 16, balls: 60, rows: 8, pegDiameter: 6, bolt: 'M4' }, 6],
  ['thin pegs, thick sheet', { pegDiameter: 4, balls: 50 }, 6],
  ['thick pegs, thin sheet', { pegDiameter: 3.5 }, 2],
  ['4.5 mm BBs, 4.8 mm MDF, 5 mm dowel', { ball: 4.5, pegDiameter: 5 }, 4.8],
  ['many balls', { balls: 1000 }, 3],
  ['few balls', { balls: 10 }, 3],
  ['few rows', { rows: 4 }, 3],
  ['many rows, BBs', { rows: 24, ball: 4.5, balls: 400 }, 3],
  ['narrowest neck without a warning', { neck: 3.5 }, 3],
  ['no anti-jam peg, wide neck', { antijam: 0, neck: 6 }, 3],
  ['snug bins', { binMargin: 1 }, 3],
  ['wide neck', { neck: 11 }, 3],
  ['one spare peg', { spare: 1 }, 3],
  ['many spare pegs', { spare: 6 }, 3],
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

  it('draws with nothing to warn about', () => expect(g.issues).toEqual([]));

  it('lets a ball between any two pegs, and keeps the gaps and bins in range', () => {
    const r = g.pegD / 2;
    g.pegs.forEach((p, i) => {
      for (const q of g.pegs.slice(i + 1)) expect(Math.hypot(p[0] - q[0], p[1] - q[1]) - 2 * r).toBeGreaterThan(2 * d);
    });
    expect(g.pegGap / d).toBeGreaterThanOrEqual(2.1 - 1e-9);
    expect(g.pegGap / d).toBeLessThanOrEqual(2.6 + 1e-9);
    expect(g.binWidth / d).toBeGreaterThanOrEqual(2.1 - 1e-9);
    expect(g.binWidth / d).toBeLessThanOrEqual(2.5 + 1e-9);
    // Straight down between two columns of pegs, there is a peg in the way.
    expect(g.pitch / 2 - g.pegD).toBeLessThan(d);
    expect(g.depth).toBeGreaterThan(d);
  });

  it('lets two balls between the pegs and every wall round them', () => {
    // Turned over, balls on a wall must roll past every peg, not wedge in pairs behind one.
    for (const p of g.pegs) {
      for (const w of bodies) expect(toBody(p, w.q) - g.pegD / 2, w.name).toBeGreaterThan(2 * d);
    }
  });

  it('slopes every wall round the pegs steeply enough to roll down when turned over', () => {
    for (const w of g.walls.filter((w) => /shoulder|roof/.test(w.name))) {
      const angle = Math.atan2(Math.abs(w.b[1] - w.a[1]), Math.abs(w.b[0] - w.a[0])) / (Math.PI / 180);
      expect(angle, w.name).toBeGreaterThan(30);
    }
  });

  it('has a top row wider than the neck by the spare pegs', () => {
    const top = g.pegs.filter((p) => p[1] === g.pegs[0]![1]);
    expect(top).toHaveLength(g.topRow);
    const beyond = top[top.length - 1]![0] - g.neck.width / 2;
    expect(beyond).toBeGreaterThanOrEqual(opts.spare * g.pitch - 1e-9);
    expect(beyond).toBeLessThan((opts.spare + 0.5) * g.pitch);
    expect(g.bins).toBe(opts.rows + g.topRow);
  });

  it('stands a divider under each peg of the last row, an empty row below it', () => {
    const last = g.pegs.filter((p) => p[1] === g.pegs[g.pegs.length - 1]![1]);
    const dividers = bodies.filter((w) => w.name.startsWith('divider'));
    expect(dividers).toHaveLength(g.bins - 1);
    expect(last).toHaveLength(g.bins - 1);
    last.forEach((p, i) => {
      const xs = dividers[i]!.q.map((v) => v[0]);
      expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(p[0], 9);
      expect(toBody(p, dividers[i]!.q) - g.pegD / 2).toBeGreaterThan(g.rowHeight);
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
    expect(g.binHeight).toBeGreaterThan(opts.balls * g.peak * g.perBall);
    // The curve is a little wider than the rows alone make it, so its fullest
    // bin holds a little less than theirs.
    expect(g.peak).toBeLessThan(Math.max(...binomial(opts.rows)));
    expect(g.peak).toBeGreaterThan(0.7 * Math.max(...binomial(opts.rows)));
  });

  it('makes the hopper tall enough for the anti-jam peg', () => {
    const high = galtonGeometry({ ...opts, antijam: 4 }, t);
    expect(high.issues).toEqual([]);
    expect(high.top - high.antijam![1]).toBeGreaterThanOrEqual(high.pegD / 2 + d);
  });

  it('puts the anti-jam peg over the neck, with room each side to pass', () => {
    if (!opts.antijam) return expect(g.antijam).toBeNull();
    const [x, y] = g.antijam!;
    expect(x).toBe(0);
    expect(y - g.neck.y).toBeCloseTo(opts.antijam * g.neck.width, 9);
    for (const w of bodies.filter((b) => b.name.endsWith('hopper wall'))) {
      expect(toBody(g.antijam!, w.q) - g.pegD / 2, w.name).toBeGreaterThanOrEqual(3 * d - 1e-9);
    }
    expect(y).toBeLessThan(g.top - g.pegD / 2 - d);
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
    expect(rings(part('back'), 'inner')).toHaveLength(fingers + g.pegs.length + (g.antijam ? 1 : 0) + g.bolts.length);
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

describe.each([
  ['upright', { lean: 0 }],
  ['leaning back', {}],
  ['leaning far back', { lean: 20 }],
  ['leaning back, poured in', { reload: 'open' }],
  ['leaning back, marbles', { ball: 16, balls: 60, rows: 8, pegDiameter: 6 }],
] as [string, Partial<GaltonOptions>][])('the stand, %s', (_, o) => {
  const opts = { ...BASE, ...o };
  const t = opts.ball > 10 ? 6 : 3;
  const g = galtonGeometry(opts, t);
  const st = g.stand;
  type P = readonly [number, number];
  const quad = (a: P, b: P, c: P, d: P) => [a, b, c, d] as const;
  // The board in a foot: as thick as the slot, as tall as the panels.
  const tall = g.panel.y1 - g.panel.y0;
  const { front, back, up } = st.seat;
  const board = quad(front, back, [back[0] + tall * up[0], back[1] + tall * up[1]], [front[0] + tall * up[0], front[1] + tall * up[1]]);
  const column = (r: { x: number; y0: number; length: number }) =>
    quad([r.x - t / 2, r.y0], [r.x + t / 2, r.y0], [r.x + t / 2, r.y0 + r.length], [r.x - t / 2, r.y0 + r.length]);

  it('leans the slot back by the angle asked, as wide as the board is thick', () => {
    const angle = Math.atan2(up[0], up[1]) / (Math.PI / 180);
    expect(angle).toBeCloseTo(opts.lean, 9);
    expect(Math.hypot(back[0] - front[0], back[1] - front[1])).toBeCloseTo(st.slotWidth, 9);
    // Leaning back, the back is towards larger x.
    if (opts.lean > 0) expect(up[0]).toBeGreaterThan(0);
  });

  it('keeps the rails clear of the board, and inside the foot', () => {
    for (const rail of [st.backRail, st.frontRail]) {
      if (!rail) continue;
      expect(overlap(column(rail) as Quad, board as Quad)).toBeLessThan(0);
      for (const [x, y] of column(rail)) expect(insideRing([x, y], st.foot.map(([a, b]): Pt => [a, b]))).toBe(true);
    }
    expect(st.backRail.x).toBeGreaterThan(Math.max(...board.slice(0, 2).map((p) => p[0])));
    // In front of the board and below its bottom, so it does not hide the bins.
    expect(!st.frontRail || st.frontRail.y0 + st.frontRail.length < front[1]).toBe(true);
  });

  it('stands the board with its weight over the middle of the feet', () => {
    const middle = [(front[0] + back[0]) / 2 + (tall / 2) * up[0], 0];
    expect(middle[0]! / st.footDepth).toBeCloseTo(0.5, 9);
    expect(ringCrossesItself(st.foot.map(([a, b]): Pt => [a, b]))).toBe(false);
  });

  it('leaves the board resting on the slot, with the tray clear below', () => {
    expect(Math.min(front[1], back[1])).toBeGreaterThan(st.tray ? st.tray.h + t : 0);
  });
});

describe('fitting a height', () => {
  const fit = (v: ParamValues) => draw({ thickness: 4.8, ball_diameter: 4.5, peg_diameter: 5, rows: 9, max_height: 390, ...v });
  const sizes = (v: ParamValues) => {
    const d = fit(v);
    const back = d.parts.find((p) => p.name === 'back')!;
    return { note: d.notes?.find((n) => n.param === 'max_height')?.message ?? '', height: back.bbox.height };
  };

  it('fits the most balls that keep the board within it', () => {
    const { note, height } = sizes({});
    const balls = Number(note.match(/^(\d+) balls fit/)![1]);
    expect(height).toBeLessThanOrEqual(390);
    const opts = { ...BASE, ball: 4.5, pegDiameter: 5, rows: 9 };
    const tall = (n: number) => {
      const g = galtonGeometry({ ...opts, balls: n }, 4.8);
      return g.panel.y1 - g.panel.y0;
    };
    expect(tall(balls)).toBeLessThanOrEqual(390);
    expect(tall(balls + 1)).toBeGreaterThan(390);
    expect(balls).toBeGreaterThan(145);
  });

  it('fits more with snug bins, and ignores the number of balls', () => {
    const count = (v: ParamValues) => Number(sizes(v).note.match(/^(\d+)/)![1]);
    expect(count({ bin_margin: 'snug' })).toBeGreaterThan(count({}) + 10);
    expect(count({ balls: 20 })).toBe(count({}));
  });
});

describe('pegs, sheet and balls', () => {
  const SLACK = 0.05;
  // Everything the owner has to hand.
  const cases = [3, 4.8, 6].flatMap((t) => [4.5, 6].flatMap((ball) => [4.5, 6, 8, 10].map((peg) => [t, ball, peg] as const)));

  it.each(cases)('%s mm sheet, %s mm balls, %s mm pegs: a good board, a close one, or one clear message', (t, ball, peg) => {
    const g = galtonGeometry({ ...BASE, ball, pegDiameter: peg }, t);
    if (g.fatal) {
      // Only the message that fixes it, not a spacing that would jam the bins.
      expect(g.issues).toHaveLength(1);
      expect(g.issues[0]!.param).toBe('peg_diameter');
      expect(g.issues[0]!.message).toMatch(/Use round pegs [\d.]+ to [\d.]+ mm across/);
      return;
    }
    const [gap, bin] = [g.pegGap / ball, g.binWidth / ball];
    const close = g.issues.filter((i) => /only just work/.test(i.message));
    expect(g.issues.length).toBe(close.length);
    const margin = close.length ? 0 : SLACK - 1e-9;
    expect(gap).toBeGreaterThanOrEqual(2.1 + margin - 1e-9);
    expect(gap).toBeLessThanOrEqual(2.6 - margin + 1e-9);
    expect(bin).toBeGreaterThanOrEqual(2.1 + margin - 1e-9);
    expect(bin).toBeLessThanOrEqual(2.5 - margin + 1e-9);
  });

  it('never picks a gap or a bin where two balls can wedge, whatever the sheet, balls and pegs', () => {
    let drawn = 0;
    for (const t of [2, 3, 4.8, 6, 9]) {
      for (const ball of [3, 4.5, 6, 10, 16, 25]) {
        for (let peg = 1; peg <= 20; peg += 0.5) {
          const g = galtonGeometry({ ...BASE, ball, pegDiameter: peg, rows: 6, balls: 40 }, t);
          if (g.fatal) continue;
          drawn++;
          const what = `${t} mm sheet, ${ball} mm balls, ${peg} mm pegs`;
          expect(Math.min(g.pegGap, g.binWidth) / ball, what).toBeGreaterThan(2.09);
          if (!g.issues.some((i) => /thin for/.test(i.message))) expect(g.pitch / 2 - g.pegD, what).toBeLessThan(ball);
        }
      }
    }
    expect(drawn).toBeGreaterThan(100);
  });

  it('warns about every spacing chosen by hand where two balls can wedge', () => {
    // Pegs thinner and thicker than the sheet, so the gaps and bins differ.
    for (const peg of [3, 4.8, 6]) {
      for (let pitch = 10; pitch <= 20; pitch += 0.1) {
        const g = galtonGeometry({ ...BASE, ball: 4.5, pegDiameter: peg, pitch }, 4.8);
        const [gap, bin] = [g.pegGap / 4.5, g.binWidth / 4.5];
        const messages = g.issues.map((i) => i.message).join(' ');
        const what = `${peg} mm pegs, ${pitch.toFixed(1)} mm apart`;
        if (gap < 2) expect(g.fatal || /two balls wedge between the pegs/.test(messages), what).toBe(true);
        if (bin > 1.61 && bin < 2) expect(g.fatal || /Bins .* two balls wedge/.test(messages), what).toBe(true);
      }
    }
  });

  it('draws nothing for square pegs in thick sheet with small balls, as tested, and says why', () => {
    const g = galtonGeometry({ ...BASE, ball: 4.5, pegKind: 'square' }, 4.8);
    expect(g.fatal).toBe(true);
    expect(g.issues.map((i) => i.param)).toEqual(['peg_type']);
    expect(g.issues[0]!.message).toMatch(/round pegs 3\.0 to 6\.1 mm/);
  });

  it('suggests a round peg size that works', () => {
    const g = galtonGeometry({ ...BASE, ball: 4.5, pegDiameter: 10 }, 4.8);
    const [from, to] = g.issues[0]!.message.match(/([\d.]+) to ([\d.]+) mm/)!.slice(1).map(Number);
    for (const peg of [from! + 0.05, (from! + to!) / 2, to! - 0.05]) {
      expect(galtonGeometry({ ...BASE, ball: 4.5, pegDiameter: peg }, 4.8).issues).toEqual([]);
    }
  });

  it('warns about spacing chosen by hand that is outside the ranges', () => {
    const on = (pitch: number) => galtonGeometry({ ...BASE, ball: 4.5, pegDiameter: 4.5, pitch }, 4.8).issues.map((i) => i.message);
    expect(on(14.6)).toEqual([]);
    // Bins that take one ball at a time are fine, but the gaps are not.
    expect(on(11.55)).toEqual([expect.stringMatching(/Gaps .* under 2.1/)]);
    expect(on(13)).toEqual([expect.stringMatching(/Bins .* between 1.6 and 2.1/), expect.stringMatching(/Gaps .* under 2.1/)]);
    expect(on(17)).toEqual([expect.stringMatching(/Bins .* over 2.5/), expect.stringMatching(/balls miss them/)]);
    expect(on(9.85)).toEqual([expect.stringMatching(/Bins .* under 1.15/), expect.stringMatching(/Gaps .* under 2.1/)]);
  });

  it('warns about pegs so thin that balls fall between their columns, but still draws', () => {
    const g = galtonGeometry({ ...BASE, pegDiameter: 1 }, 3);
    expect(g.fatal).toBe(false);
    expect(g.issues.map((i) => i.message)).toEqual([expect.stringMatching(/thin for .* Use round pegs 2\.3 to/)]);
    expect(galtonGeometry({ ...BASE, pegDiameter: 1, pitch: 15.6 }, 3).issues.map((i) => i.message)).toEqual([expect.stringMatching(/balls miss them/)]);
  });

  it('draws the default board in every common thickness of sheet', () => {
    for (const thickness of [2, 3, 3.2, 4, 4.8, 5, 6, 7]) {
      const d = draw({ thickness });
      expect(d.parts.map((p) => p.name), `${thickness} mm`).toContain('back');
      expect(d.warnings.length, `${thickness} mm`).toBeLessThanOrEqual(1);
    }
  });

  it('shows the spacing to the nearest tenth, rounding halves up', () => {
    // 6 mm pegs and 4.5 mm balls in 4.8 mm sheet: 6 + 1.55 × 4.5 = 12.15 mm, held as 12.1499….
    const d = draw({ thickness: 4.8, ball_diameter: 4.5, peg_diameter: 6, pitch: 4.5 + 7.65 });
    expect(d.notes?.find((n) => n.param === 'pitch')).toBeUndefined();
    const auto = draw({ thickness: 6, ball_diameter: 4.5, peg_diameter: 4.5 });
    const pitch = galtonGeometry({ ...BASE, ball: 4.5, pegDiameter: 4.5 }, 6).pitch;
    expect(auto.notes?.find((n) => n.param === 'pitch')?.message).toBe(`${(Math.round(pitch * 10 + 1e-6) / 10).toString()} mm.`);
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
    expect(holes({ front_cut: 'laser' }) - holes({ front_cut: 'laser', peg_front: false })).toBe(galtonGeometry(BASE, 3).pegs.length + 1);
    expect(galtonGeometry({ ...BASE, pegFront: true }, 3).pegLength).toBe(galtonGeometry(BASE, 3).pegLength);
  });

  it('cuts one square peg for each hole, and none for round ones', () => {
    const pegs = (v: ParamValues) => draw(v).parts.filter((p) => /^peg \d/.test(p.name)).length;
    expect(pegs({ peg_type: 'square', rows: 6 })).toBe(galtonGeometry({ ...BASE, pegKind: 'square', rows: 6 }, 3).pegs.length + 1);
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
    const top = Math.max(...idealCurve(g).map((p) => p[1]));
    expect(top / ((100 * g.perBall) / (g.spread * Math.sqrt(2 * Math.PI)))).toBeCloseTo(1, 3);
    // Wider than the rows alone spread it, for where in the neck each ball started.
    expect(g.spread).toBeGreaterThan(Math.sqrt(12) / 2);
    expect(g.spread).toBeLessThan(1.2 * (Math.sqrt(12) / 2));
  });

  it('engraves the area under the curve as one closed shape on the floor of the bins', () => {
    const curves = rings(draw({}).parts.find((p) => p.name === 'back')!, 'engrave');
    expect(curves).toHaveLength(1);
    const ring = curves[0]!;
    const last = ring[ring.length - 1]!;
    // What the LightBurn writer takes as closed, which a fill needs.
    expect(Math.hypot(last[0] - ring[0]![0], last[1] - ring[0]![1])).toBeLessThan(1e-3);
    expect(ringCrossesItself(ring)).toBe(false);
    const g = galtonGeometry(BASE, 3);
    const size = (k: 0 | 1) => Math.max(...ring.map((p) => p[k])) - Math.min(...ring.map((p) => p[k]));
    expect(size(0)).toBeCloseTo(g.width, 2);
    expect(size(1)).toBeCloseTo(Math.max(...idealCurve(g).map((p) => p[1])), 2);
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
    expect(on({ depth: 6.4 })).toContain('depth');
    expect(on({ depth: 6.6 })).not.toContain('depth');
    expect(on({ bin_height: 50 })).toContain('bin_height');
    expect(on({ neck: 3 })).toContain('neck');
    expect(on({ neck: 4, antijam: 0 })).toContain('neck');
    expect(on({ neck: 4 })).not.toContain('neck');
    expect(on({ antijam: 0.05 })).toContain('antijam');
    expect(on({ antijam: 0.3 })).toContain('antijam');
    expect(on({ max_height: 100 })).toContain('max_height');
    expect(on({ pitch: 15 })).toContain('pitch');
    expect(on({ pitch: 13.5, peg_diameter: 4.5 })).toContain('pitch');
    expect(on({ front_frame: false, front_thickness: 0.5 })).toContain('front_thickness');
    expect(on({ crossbars: 4, rows: 4 })).toContain('crossbars');
    expect(on({ ball_diameter: 40, balls: 2000 })).toContain('balls');
  });
});
