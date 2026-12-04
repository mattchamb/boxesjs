/**
 * The vent spreader is this port's own, so there is no boxes.py golden to
 * compare against. These tests pin what it must do instead: the sides close
 * on the outer profile the user asked for, the butt-jointed panels on top
 * neither run into each other nor stand past the back, the hose hole keeps
 * its margin, and the airflow warning means what it says.
 */
import { describe, expect, it } from 'vitest';
import { ventSpreaderLayout, type Message, type VentSpreaderLayout, type VentSpreaderOptions } from '~/lib/generators/ventspreader';
import { defaultsFor } from '~/lib/generators/registry';
import { buildDrawing } from '~/lib/preview';
import type { ParamValues } from '~/lib/params/schema';

const DEG = Math.PI / 180;

function opts(over: Partial<VentSpreaderOptions> = {}): VentSpreaderOptions {
  return { x: 600, h: 0, slotH: 20, slotLen: 60, angle: 20, hoseD: 100, ribs: 2, thickness: 3, openingMargin: 2, ...over };
}

function layout(over: Partial<VentSpreaderOptions> = {}): [VentSpreaderLayout, Message[]] {
  const warnings: Message[] = [];
  const lay = ventSpreaderLayout(opts(over), warnings);
  if (!lay) throw new Error(`no layout: ${JSON.stringify(warnings)}`);
  return [lay, warnings];
}

/** The side's corners, walking its legs from the bottom of the back. */
function vertices(lay: VentSpreaderLayout): [number, number][] {
  const pts: [number, number][] = [[0, 0]];
  let [u, v, a] = [0, 0, 0];
  for (let i = 0; i < lay.borders.length; i += 2) {
    u += lay.borders[i]! * Math.cos(a * DEG);
    v += lay.borders[i]! * Math.sin(a * DEG);
    a += lay.borders[i + 1]!;
    pts.push([u, v]);
  }
  return pts;
}

const near = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-9;

const SWEEP: Partial<VentSpreaderOptions>[] = [
  {},
  { thickness: 6 },
  { angle: 5 },
  { angle: 45, thickness: 4 },
  { angle: 60, slotH: 40 },
  { h: 200, slotLen: 120 },
];

describe('ventSpreaderLayout', () => {
  it('closes each side on the outer profile', () => {
    for (const over of SWEEP) {
      const [lay] = layout(over);
      const o = opts(over);
      const pts = vertices(lay);
      expect(near(pts[pts.length - 1]!, [0, 0])).toBe(true);
      for (const corner of [[lay.length, 0], [lay.length, o.slotH], [lay.length - o.slotLen, o.slotH], [0, lay.h1]] as [number, number][]) {
        expect(pts.some((p) => near(p, corner))).toBe(true);
      }
      // One `F` leg per panel edge it takes, each exactly that edge's length.
      const fLegs = Array.from(lay.edges).flatMap((e, i) => (e === 'F' ? [lay.borders[2 * i]!] : []));
      expect(fLegs).toEqual([lay.bottom, lay.slot, lay.slope, lay.back]);
    }
  });

  it('keeps the slope clear of the back and the slot top', () => {
    for (const over of SWEEP) {
      const [lay] = layout(over);
      const o = opts(over);
      const t = lay.t;
      const a = o.angle * DEG;
      // The slope's underside, along the length.
      const under = (u: number) => lay.h1 - u * Math.tan(a) - t / Math.cos(a);
      // The back's top is under it across the back's whole thickness.
      expect(lay.backTop).toBeLessThanOrEqual(Math.min(under(0), under(t)) + 1e-9);
      // The slope's upper end: outer corner on the side's slope leg, inner
      // corner not behind the back's outer face.
      const p3: [number, number] = [lay.length - o.slotLen, o.slotH];
      const s1: [number, number] = [p3[0] - lay.slope * Math.cos(a), p3[1] + lay.slope * Math.sin(a)];
      const inward: [number, number] = [-Math.sin(a), -Math.cos(a)];
      expect(s1[0] + t * inward[0]).toBeGreaterThanOrEqual(-1e-9);
      // Its lower end's inner corner stays out of the slot top.
      const low: [number, number] = [p3[0] + t * inward[0], p3[1] + t * inward[1]];
      expect(low[0] < p3[0] || low[1] > o.slotH - t).toBe(true);
      // The ribs' top corner, where the slot top ends, is clear of the
      // slope's lower end face, which leans back from p3 into the duct.
      const faceU = p3[0] - t * Math.tan(a);
      expect(p3[0]).toBeGreaterThan(faceU);
    }
  });

  it('makes the back just tall enough for the hose by default', () => {
    for (const over of SWEEP.filter((o) => !o.h)) {
      const [lay, warnings] = layout(over);
      const o = opts(over);
      const m = o.openingMargin * lay.t;
      expect(lay.hole[1] - o.hoseD / 2).toBeGreaterThanOrEqual(m - 1e-9);
      expect(lay.back - lay.hole[1] - o.hoseD / 2).toBeGreaterThanOrEqual(m - 1e-9);
      expect(warnings.filter((w) => w.param === 'h')).toEqual([]);
      // A millimetre lower, set by hand, and the hole is too close.
      const [, less] = layout({ ...over, h: lay.h1 - 1 });
      expect(less.map((w) => w.param)).toContain('h');
    }
  });

  it('warns on airflow exactly when the slot passes less than the hose', () => {
    for (const [x, slotH, ribs] of [[600, 20, 2], [500, 20, 2], [300, 12, 0], [900, 15, 6], [580, 20, 0]] as const) {
      const [lay, warnings] = layout({ x, slotH, ribs });
      const short = lay.slotArea < lay.hoseArea;
      expect(warnings.some((w) => w.param === 'x' && /less air/.test(w.message))).toBe(short);
      if (short) {
        // The width it asks for is enough.
        const asked = Number(/at least (\d+) mm wide/.exec(warnings.find((w) => /less air/.test(w.message))!.message)![1]);
        const [, after] = layout({ x: asked, slotH, ribs });
        expect(after.some((w) => /less air/.test(w.message))).toBe(false);
      }
    }
  });

  it('refuses a slot with no room inside', () => {
    const warnings: Message[] = [];
    expect(ventSpreaderLayout(opts({ slotH: 8 }), warnings)).toBeNull();
    expect(warnings.map((w) => w.param)).toEqual(['slot_h']);
  });

  it('spreads the ribs evenly across the inside', () => {
    const [lay] = layout({ ribs: 3 });
    const gaps = [0, ...lay.ribs, lay.wi].slice(1).map((r, i) => r - [0, ...lay.ribs][i]!);
    for (const g of gaps) expect(g).toBeCloseTo(lay.wi / 4, 9);
  });
});

describe('Vent Spreader drawing', () => {
  const draw = (values: ParamValues) => buildDrawing('ventspreader', { ...defaultsFor('ventspreader'), ...values });

  it('draws cleanly at its defaults', () => {
    const d = draw({});
    expect(d.warnings).toEqual([]);
    expect(d.parts.map((p) => p.name)).toEqual([
      'left side', 'right side', 'bottom', 'back', 'slope top', 'slot top', 'rib 1', 'rib 2', 'collar ring 1', 'collar ring 2',
    ]);
  });

  it('draws one rib and one collar ring per count', () => {
    for (const [ribs, collar_rings] of [[0, 0], [1, 3], [5, 1]]) {
      const names = draw({ ribs, collar_rings }).parts.map((p) => p.name);
      expect(names.filter((n) => n.startsWith('rib '))).toHaveLength(ribs);
      expect(names.filter((n) => n.startsWith('collar ring '))).toHaveLength(collar_rings);
    }
  });

  it('draws nothing, and says why, for a slot thinner than its walls', () => {
    const d = draw({ slot_h: 6 });
    expect(d.parts).toEqual([]);
    expect(d.warnings.map((w) => w.param)).toEqual(['slot_h']);
  });
});
