/**
 * The Kallax Insert is this port's own, so there is no boxes.py golden. These
 * tests pin what it is for: the carcass is the opening less the clearance all
 * round, the shelves fill it in the proportions given, and the fixings land
 * where they are asked for.
 */
import { describe, expect, it } from 'vitest';
import { kallaxLayout } from '~/lib/generators/kallaxinsert';
import { buildDrawing } from '~/lib/preview';
import type { ParamValues } from '~/lib/params/schema';

const draw = (v: ParamValues) => buildDrawing('kallaxinsert', { burn: 0, ...v });
const part = (v: ParamValues, name: string) => {
  const p = draw(v).parts.find((q) => q.name === name);
  if (!p) throw new Error(`no ${name}`);
  return p;
};
const names = (v: ParamValues) => draw(v).parts.map((p) => p.name);

/**
 * Centres of the round holes of diameter `d` in a part. A circle is drawn as
 * béziers whose ends are spread evenly round it, so their mean is the centre.
 */
function circles(v: ParamValues, name: string, d: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (const path of part(v, name).paths) {
    const ends = path.cmds.filter((c) => c.c === 'C');
    if (!path.closed || ends.length < 4 || ends.length !== path.cmds.length - 1) continue;
    const x = ends.reduce((a, c) => a + c.x, 0) / ends.length;
    const y = ends.reduce((a, c) => a + c.y, 0) / ends.length;
    if (ends.every((c) => Math.abs(Math.hypot(c.x - x, c.y - y) - d / 2) < 1e-6)) out.push({ x, y });
  }
  return out;
}

describe('kallaxLayout', () => {
  it('takes the clearance off every side and fills the rest in proportion', () => {
    const l = kallaxLayout({ openingW: 330, openingH: 330, clearance: 1.5, sh: [2, 1], sy: [1, 1, 2] });
    expect(l.outerW).toBe(327);
    expect(l.outerH).toBe(327);
    expect(l.sh).toEqual([218, 109]);
    expect(l.sy).toEqual([81.75, 81.75, 163.5]);
  });
});

describe('Kallax Insert', () => {
  it('is the opening less the clearance, and as deep as asked', () => {
    for (const [w, h, c, depth, t] of [
      [330, 330, 1.5, 380, 3],
      [250, 300, 1, 200, 6],
    ] as const) {
      const v = { opening_w: w, opening_h: h, clearance: c, depth, thickness: t };
      expect(part(v, 'back').bbox.width).toBeCloseTo(w - 2 * c, 6);
      expect(part(v, 'back').bbox.height).toBeCloseTo(h - 2 * c, 6);
      expect(part(v, 'left').bbox.width).toBeCloseTo(depth, 6);
      expect(part(v, 'left').bbox.height).toBeCloseTo(h - 2 * c, 6);
    }
  });

  it('has a shelf between each level and a divider between each bay', () => {
    const n = names({ sh: '1*4', sy: '1*3' });
    expect(n.filter((p) => p.startsWith('inner horizontal'))).toHaveLength(3);
    expect(n.filter((p) => p.startsWith('inner vertical'))).toHaveLength(2);
    expect(names({ top_closed: false })).not.toContain('top');
    expect(draw({}).warnings).toEqual([]);
  });

  it('puts a frame on the front, overlapping by the flange, within the same depth', () => {
    const t = 3;
    const v = { flange: 10, thickness: t };
    expect(names({})).not.toContain('front frame');
    expect(part(v, 'front frame').bbox.width).toBeCloseTo(327 + 20, 6);
    expect(part(v, 'front frame').bbox.height).toBeCloseTo(327 + 20, 6);
    // The frame's thickness comes out of the carcass, not added to it.
    expect(part(v, 'left').bbox.width).toBeCloseTo(380, 6);
    expect(part(v, 'inner horizontal 1').bbox.width).toBeCloseTo(380 - t, 6);
  });

  it('cuts two screw holes per side, inset from each end, at the height asked', () => {
    for (const flange of [0, 10]) {
      const v = { screw_holes: true, screw_d: 4, screw_height: 50, screw_inset: 40, flange };
      for (const name of ['left', 'right']) {
        const b = part(v, name).bbox;
        const c = circles(v, name, 4).sort((p, q) => p.x - q.x);
        expect(c).toHaveLength(2);
        expect(c[0]!.x - b.x).toBeCloseTo(40, 6);
        expect(b.x + b.width - c[1]!.x).toBeCloseTo(40, 6);
        for (const p of c) expect(Math.min(p.y - b.y, b.y + b.height - p.y)).toBeCloseTo(50, 6);
      }
    }
    expect(circles({}, 'left', 4)).toEqual([]);
  });

  it('warns about tight levels, bad clearance and misplaced screw holes', () => {
    const params = (v: ParamValues) => draw(v).warnings.map((w) => w.param);
    expect(params({ sh: '1*30' })).toContain('sh');
    expect(params({ sy: '1*30' })).toContain('sy');
    expect(params({ clearance: -1 })).toContain('clearance');
    // Default three levels: the first shelf is about a third of the way up.
    expect(params({ screw_holes: true, screw_height: 110 })).toContain('screw_height');
    expect(params({ screw_holes: true, screw_height: 1 })).toContain('screw_height');
    expect(params({ screw_holes: true, screw_inset: 2 })).toContain('screw_inset');
    expect(params({ screw_holes: true })).toEqual([]);
  });
});
