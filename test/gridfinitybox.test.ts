/**
 * The Gridfinity Box is this port's own, so there is no boxes.py golden. These
 * tests pin what it is for: the outside fits the grid, and every cell has a
 * pair of pin holes on each diagonal, centred on the cell and the set distance
 * apart.
 */
import { describe, expect, it } from 'vitest';
import { compartments, dividerCentres, gridfinityPinCentres, hasFoot } from '~/lib/generators/gridfinitybox';
import { gridfinityHeight } from '~/lib/generators/gridfinitytraylayout';
import { buildDrawing } from '~/lib/preview';
import type { ParamValues } from '~/lib/params/schema';

const draw = (v: ParamValues) => buildDrawing('gridfinitybox', v);
const part = (v: ParamValues, name: string) => {
  const p = draw(v).parts.find((q) => q.name === name);
  if (!p) throw new Error(`no ${name}`);
  return p;
};

describe('gridfinityPinCentres', () => {
  it('puts a pair on each diagonal of every cell, centred on the grid, the offset from centre', () => {
    for (const [nx, ny, margin, t, off] of [
      [1, 1, 0.75, 3, 12],
      [3, 2, 0.5, 6, 10],
      [4, 4, 0, 4, 15],
    ] as const) {
      const cells = gridfinityPinCentres(nx, ny, margin, t, off);
      expect(cells).toHaveLength(nx * ny);
      cells.forEach((cell, k) => {
        expect(cell).toHaveLength(4);
        const i = k % nx;
        const j = Math.floor(k / nx);
        const [p, q, r, s] = cell;
        for (const [a, b] of [
          [p!, q!],
          [r!, s!],
        ]) {
          // Grid coordinates: the floor's inner corner is a wall and half the margin in.
          const cx = (a![0] + b![0]) / 2 + t + margin / 2;
          const cy = (a![1] + b![1]) / 2 + t + margin / 2;
          expect(cx).toBeCloseTo(21 + 42 * i, 9);
          expect(cy).toBeCloseTo(21 + 42 * j, 9);
          expect(Math.hypot(b![0] - a![0], b![1] - a![1])).toBeCloseTo(2 * off, 9);
        }
        // The two diagonals cross at right angles.
        const dot = (q![0] - p![0]) * (s![0] - r![0]) + (q![1] - p![1]) * (s![1] - r![1]);
        expect(dot).toBeCloseTo(0, 9);
      });
    }
  });
});

describe('hasFoot', () => {
  const count = (nx: number, ny: number, feet: 'every' | 'outer' | 'corners') => {
    let c = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (hasFoot(i, j, nx, ny, feet)) c++;
    return c;
  };

  it('stands on every cell, the outer ring, or the corners', () => {
    expect(count(4, 3, 'every')).toBe(12);
    expect(count(4, 3, 'outer')).toBe(10);
    expect(count(4, 3, 'corners')).toBe(4);
    // A row of cells has only its two ends as corners, and every cell is outer.
    expect(count(3, 1, 'corners')).toBe(2);
    expect(count(3, 1, 'outer')).toBe(3);
    expect(count(1, 1, 'corners')).toBe(1);
  });
});

describe('compartments', () => {
  it('splits the inside evenly, a thickness between each, dividers centred between', () => {
    const w = compartments(100, 3, 3);
    expect(w).toHaveLength(3);
    expect(w.reduce((a, v) => a + v, 0) + 2 * 3).toBeCloseTo(100, 9);
    const c = dividerCentres(w, 3);
    expect(c).toHaveLength(2);
    expect(c[0]).toBeCloseTo(w[0]! + 1.5, 9);
    expect(c[0]! + c[1]!).toBeCloseTo(100, 9);
    expect(dividerCentres(compartments(100, 1, 3), 3)).toEqual([]);
  });
});

describe('gridfinityHeight', () => {
  it('reads mm, and units less the foot', () => {
    expect(gridfinityHeight('50', 4.75, false)).toBe(50);
    expect(gridfinityHeight('6u', 4.75, false)).toBeCloseTo(37.25, 9);
    expect(gridfinityHeight('50.5', 4.75, false)).toBeNull();
    expect(gridfinityHeight('xu', 4.75, false)).toBeNull();
  });
});

describe('Gridfinity Box', () => {
  it('fits the grid outside', () => {
    for (const [nx, ny, t] of [
      [1, 1, 3],
      [3, 2, 3],
      [4, 2, 6],
    ] as const) {
      const v = { nx, ny, thickness: t, margin: 0.75, burn: 0 };
      // Every wall's fingers reach the outside face of the walls across it.
      expect(part(v, 'Front').bbox.width).toBeCloseTo(42 * nx - 0.75, 6);
      expect(part(v, 'Left').bbox.width).toBeCloseTo(42 * ny - 0.75, 6);
    }
  });

  it('stands as tall as asked, floor included', () => {
    const t = 3;
    expect(part({ h: '40', thickness: t, burn: 0 }, 'Front').bbox.height).toBeCloseTo(40, 6);
    expect(part({ h: '6u', thickness: t, burn: 0 }, 'Front').bbox.height).toBeCloseTo(6 * 7 - 4.75, 6);
  });

  it('cuts four pin holes per cell, or none', () => {
    const holes = (v: ParamValues) => part(v, 'Bottom').paths.filter((p) => p.closed).length - 1;
    expect(holes({ nx: 3, ny: 2 })).toBe(24);
    expect(holes({ nx: 1, ny: 1 })).toBe(4);
    expect(holes({ nx: 3, ny: 2, pin_holes: false })).toBe(0);
    expect(holes({ nx: 4, ny: 3, feet_under: 'corners' })).toBe(16);
    expect(holes({ nx: 4, ny: 3, feet_under: 'outer' })).toBe(40);
  });

  it('cuts finger scoops into the front, or front and back, of a plain top', () => {
    const v = { h: '40', thickness: 3, burn: 0, scoops: 'front' };
    const none = { ...v, scoops: 'none' };
    const same = (a: ParamValues, b: ParamValues, name: string) =>
      JSON.stringify(part(a, name).paths) === JSON.stringify(part(b, name).paths);
    expect(same(v, none, 'Front')).toBe(false);
    expect(same(v, none, 'Back')).toBe(true);
    expect(same({ ...v, scoops: 'front-and-back' }, none, 'Back')).toBe(false);
    // The scoop is cut into the wall, not added to it.
    expect(part(v, 'Front').bbox.height).toBeCloseTo(part(none, 'Front').bbox.height, 6);
    // Any other top edge is left whole.
    expect(same({ ...v, top_edge: 'S' }, { ...none, top_edge: 'S' }, 'Front')).toBe(true);
  });

  it('divides into compartments, with holes for every divider joint', () => {
    const v = { nx: 3, ny: 2, div_x: 3, div_y: 2, pin_holes: false };
    const names = draw(v).parts.map((p) => p.name);
    expect(names.filter((n) => n.startsWith('Divider along'))).toHaveLength(2);
    expect(names.filter((n) => n.startsWith('Divider across'))).toHaveLength(1);
    expect(draw(v).warnings).toEqual([]);
    const holes = (name: string, w: ParamValues) => part(w, name).paths.filter((p) => p.closed).length - 1;
    // The walls gain finger holes where the dividers meet them; the floor
    // gains them under every divider, broken where the dividers cross.
    for (const name of ['Front', 'Back', 'Left', 'Right', 'Bottom']) {
      expect(holes(name, v)).toBeGreaterThan(holes(name, { ...v, div_x: 1, div_y: 1 }));
    }
    expect(draw({ nx: 3, ny: 2, div_x: 1, div_y: 1 }).parts.some((p) => p.name.startsWith('Divider'))).toBe(false);
  });

  it('warns when dividers cross pin holes or fill the box', () => {
    // Three compartments over two cells put the dividers over the inner pins.
    expect(draw({ nx: 2, div_x: 3 }).warnings.some((w) => w.param === 'div_x')).toBe(true);
    expect(draw({ ny: 2, div_y: 3 }).warnings.some((w) => w.param === 'div_y')).toBe(true);
    // Dividers on the cell boundaries keep clear of them.
    expect(draw({ nx: 2, ny: 2, div_x: 2, div_y: 2 }).warnings).toEqual([]);
    expect(draw({ nx: 1, div_x: 12, thickness: 6 }).warnings.some((w) => w.param === 'div_x')).toBe(true);
  });

  it('warns on bad heights and pins that crowd the edge or each other', () => {
    expect(draw({}).warnings).toEqual([]);
    expect(draw({ h: 'tall' }).warnings.some((w) => w.param === 'h')).toBe(true);
    expect(draw({ pin_offset: 25 }).warnings.some((w) => w.param === 'pin_offset')).toBe(true);
    expect(draw({ pin_offset: 2 }).warnings.some((w) => w.param === 'pin_offset')).toBe(true);
  });
});
