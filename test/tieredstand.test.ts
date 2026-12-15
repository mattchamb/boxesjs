/**
 * The Tiered Stand is this port's own, so there is no boxes.py golden. These
 * tests pin what it is for: each tier is the one below less its ledges, and
 * the slots in a top are exactly where the walls of the tier above stand.
 */
import { describe, expect, it } from 'vitest';
import { minLedge, tierLayout } from '~/lib/generators/tieredstand';
import { buildDrawing } from '~/lib/preview';
import type { ParamValues } from '~/lib/params/schema';

const T = 3;
const draw = (v: ParamValues) => buildDrawing('tieredstand', { burn: 0, thickness: T, ...v });

/**
 * The rectangle the holes in a part cover, from the part's own box: distance
 * in from its left, from the low-y and high-y sides of the drawing, and size.
 * The outline is the one path as wide as the part.
 */
function holeSpan(v: ParamValues, name: string) {
  const p = draw(v).parts.find((q) => q.name === name);
  if (!p) throw new Error(`no ${name}`);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const path of p.paths) {
    const px = path.cmds.flatMap((c) => ('x' in c ? [c.x] : []));
    if (Math.max(...px) - Math.min(...px) > p.bbox.width - 1) continue;
    xs.push(...px);
    ys.push(...path.cmds.flatMap((c) => ('y' in c ? [c.y] : [])));
  }
  if (xs.length === 0) return null;
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return {
    left: r(Math.min(...xs) - p.bbox.x),
    w: r(Math.max(...xs) - Math.min(...xs)),
    lowY: r(Math.min(...ys) - p.bbox.y),
    highY: r(p.bbox.y + p.bbox.height - Math.max(...ys)),
    d: r(Math.max(...ys) - Math.min(...ys)),
  };
}

const base = { x: 300, y: 200, heights: [100, 70, 40], stepX: 30, stepY: 30 };

describe('tierLayout', () => {
  it('steps in on both sides when centred', () => {
    const { tiers } = tierLayout({ ...base, alignX: 'centre', alignY: 'centre' }, T);
    expect(tiers.map((t) => [t.w, t.d, t.left, t.front])).toEqual([
      [300, 200, 0, 0],
      [240, 140, 30, 30],
      [180, 80, 30, 30],
    ]);
  });

  it('keeps the minimum ledge on an aligned side', () => {
    const { tiers } = tierLayout({ ...base, alignX: 'right', alignY: 'back' }, T);
    expect(tiers[1]).toMatchObject({ w: 300 - 30 - minLedge(T), d: 200 - 30 - minLedge(T), left: 30, front: 30 });
    const left = tierLayout({ ...base, alignX: 'left', alignY: 'back' }, T).tiers[1]!;
    expect(left.left).toBe(minLedge(T));
  });

  it('widens a step too narrow for the slots', () => {
    const { tiers } = tierLayout({ ...base, stepX: 0, stepY: 1, alignX: 'centre', alignY: 'centre' }, T);
    expect(tiers[1]).toMatchObject({ left: minLedge(T), front: minLedge(T) });
  });

  it('stops before a tier with no room inside', () => {
    // 200 deep in 30 mm steps: 140, 80, 20, and then nothing.
    const r = tierLayout({ ...base, heights: [50, 50, 50, 50, 50], alignX: 'centre', alignY: 'centre' }, T);
    expect(r.tiers.map((t) => t.d)).toEqual([200, 140, 80, 20]);
    expect(r.truncated).toBe(true);
  });
});

describe('Tiered Stand', () => {
  it('draws a top and four walls per tier', () => {
    const names = draw({}).parts.map((p) => p.name);
    for (const i of [1, 2, 3]) {
      for (const part of ['top', 'front', 'back', 'left', 'right']) expect(names).toContain(`Tier ${i} ${part}`);
    }
    expect(names).toHaveLength(15);
  });

  it('is the size asked for, outside or in', () => {
    const outside = draw({}).parts.find((p) => p.name === 'Tier 1 front')!.bbox;
    expect([outside.width, outside.height]).toEqual([300, 100]);
    const inside = draw({ outside: false }).parts.find((p) => p.name === 'Tier 1 front')!.bbox;
    expect(inside.width).toBeCloseTo(306, 9);
    expect(inside.height).toBeCloseTo(103, 9);
  });

  it('stands the base on plain edges and every other tier on tabs', () => {
    const h = (name: string) => draw({}).parts.find((p) => p.name === name)!.bbox.height;
    expect(h('Tier 1 left')).toBe(100);
    // The tabs drop through the top below, which is one thickness.
    expect(h('Tier 2 left')).toBe(70 + T);
    expect(h('Tier 3 left')).toBe(40 + T);
  });

  it("slots each top exactly under the next tier's walls", () => {
    // The outermost edges of the slots are the outside faces of the walls
    // standing in them, so they span the upper tier's whole footprint.
    expect(holeSpan({}, 'Tier 1 top')).toEqual({ left: 30, w: 240, lowY: 30, highY: 30, d: 140 });
    expect(holeSpan({}, 'Tier 2 top')).toEqual({ left: 30, w: 180, lowY: 30, highY: 30, d: 80 });
    expect(holeSpan({}, 'Tier 3 top')).toBeNull();
    // The drawing's y runs downwards, so the back of a top is its low-y side.
    expect(holeSpan({ align_x: 'left', align_y: 'back', step_y: 40 }, 'Tier 1 top')).toEqual({
      left: minLedge(T),
      w: 300 - 30 - minLedge(T),
      lowY: minLedge(T),
      highY: 40,
      d: 200 - 40 - minLedge(T),
    });
  });

  it('slots the top tier for one more only when asked', () => {
    expect(holeSpan({ spare_slots: true }, 'Tier 3 top')).toEqual({ left: 30, w: 120, lowY: 30, highY: 30, d: 20 });
  });

  it('warns rather than drawing what will not fit', () => {
    const narrow = draw({ step_x: 2 });
    expect(narrow.warnings.map((w) => w.param)).toContain('step_x');
    const tall = draw({ heights: '50*6' });
    expect(tall.warnings.map((w) => w.param)).toContain('heights');
    expect(tall.parts.filter((p) => p.name.endsWith('top'))).toHaveLength(4);
    expect(draw({ spare_slots: true, y: 140 }).warnings.map((w) => w.param)).toContain('spare_slots');
  });
});
