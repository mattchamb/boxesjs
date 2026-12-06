/**
 * The Gridfinity Box is this port's own, so there is no boxes.py golden. These
 * tests pin what it is for: the outside fits the grid, and every cell has a
 * pair of pin holes on each diagonal, centred on the cell and the set distance
 * apart.
 */
import { describe, expect, it } from 'vitest';
import { gridfinityPinCentres } from '~/lib/generators/gridfinitybox';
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
  });

  it('warns on bad heights and pins that crowd the edge or each other', () => {
    expect(draw({}).warnings).toEqual([]);
    expect(draw({ h: 'tall' }).warnings.some((w) => w.param === 'h')).toBe(true);
    expect(draw({ pin_offset: 25 }).warnings.some((w) => w.param === 'pin_offset')).toBe(true);
    expect(draw({ pin_offset: 2 }).warnings.some((w) => w.param === 'pin_offset')).toBe(true);
  });
});
