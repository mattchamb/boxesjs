/**
 * The Podium is this port's own, so there is no boxes.py golden. Its one
 * unusual joint is where a divider meets the stepped front: the lower part of
 * its edge goes into holes, the upper part into the notches of the step. These
 * tests check that the two halves together are exactly where the divider's
 * fingers are, and that each block comes out the size asked for.
 */
import { describe, expect, it } from 'vitest';
import { blockLines, fitSize, places, textExtent } from '~/lib/generators/podium';
import { toSVG } from '~/lib/export/svg';
import { buildDrawing } from '~/lib/preview';
import type { ParamValues } from '~/lib/params/schema';

const T = 3;
const draw = (v: ParamValues) => buildDrawing('podium', { burn: 0, thickness: T, fj_play: 0, ...v });
type Part = ReturnType<typeof draw>['parts'][number];

const part = (v: ParamValues, name: string): Part => {
  const p = draw(v).parts.find((q) => q.name === name);
  if (!p) throw new Error(`no ${name}`);
  return p;
};
const r = (n: number) => Math.round(n * 1e6) / 1e6;
const pts = (path: Part['paths'][number]) => path.cmds.flatMap((c) => ('x' in c ? [{ x: c.x, y: c.y }] : []));
const isOutline = (p: Part, path: Part['paths'][number]) => {
  const xs = pts(path).map((q) => q.x);
  return Math.max(...xs) - Math.min(...xs) > p.bbox.width - 1e-6;
};
/** Consecutive pairs of sorted values, as intervals. */
const pairs = (v: number[]) => {
  const s = [...new Set(v.map(r))].sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < s.length; i += 2) out.push([s[i]!, s[i + 1]!]);
  return out;
};

/**
 * Where a divider's fingers are on its right-hand edge, as heights above its
 * bottom. The drawing's y runs downwards, so the bottom is the box's far side.
 */
function dividerFingers(p: Part): [number, number][] {
  const bottom = p.bbox.y + p.bbox.height;
  const right = p.bbox.x + p.bbox.width;
  const outline = p.paths.find((q) => isOutline(p, q))!;
  return pairs(pts(outline).filter((q) => Math.abs(q.x - right) < 1e-6).map((q) => bottom - q.y));
}

/**
 * The openings in the front for divider `i` (1-based): the holes in its
 * column, and the notches cut into the step above them, as heights.
 */
function frontOpenings(v: ParamValues, i: number, sx: number[], heights: number[]): [number, number][] {
  const p = part(v, 'front');
  const bottom = p.bbox.y + p.bbox.height;
  const x0 = p.bbox.x + T + sx.slice(0, i).reduce((a, w) => a + w, 0) + (i - 1) * T;
  const short = Math.min(heights[i - 1]!, heights[i]!);
  const tall = Math.max(heights[i - 1]!, heights[i]!);
  const out: [number, number][] = [];
  for (const path of p.paths) {
    if (isOutline(p, path)) continue;
    const q = pts(path);
    if (q.every((c) => c.x > x0 - 1e-6 && c.x < x0 + T + 1e-6)) {
      const hs = q.map((c) => bottom - c.y);
      out.push([r(Math.min(...hs)), r(Math.max(...hs))]);
    }
  }
  // The step's leg is on the shorter block's side of the column, so its
  // notches reach across to the other side.
  const tallRight = heights[i]! > heights[i - 1]!;
  const notchX = tallRight ? x0 + T : x0;
  const outline = p.paths.find((q) => isOutline(p, q))!;
  const notches = pts(outline)
    .filter((c) => Math.abs(c.x - notchX) < 1e-6)
    .map((c) => bottom - c.y)
    .filter((h) => h > short - 1e-6 && h < tall - T + 1e-6);
  out.push(...pairs(notches));
  return out.sort((a, b) => a[0] - b[0]);
}

describe('places', () => {
  it('ranks by height, sharing a place on a tie', () => {
    expect(places([70, 100, 50])).toEqual([2, 1, 3]);
    expect(places([50, 80, 80, 30])).toEqual([3, 1, 1, 4]);
  });
});

describe('Podium', () => {
  // Outside measurements with 120 mm blocks: 348 mm inside, 116 mm each.
  const inner = (sx: number[]) => {
    const total = sx.reduce((a, b) => a + b, 0);
    return sx.map((w) => (w * (total - (sx.length + 1) * T)) / total);
  };

  for (const [name, v, sx, heights] of [
    ['a 2-1-3 podium', {}, [120, 120, 120], [70, 100, 50]],
    ['rising to the right, uneven widths', { sx: '80:120:160', heights: '40:90:150' }, [80, 120, 160], [40, 90, 150]],
    ['falling to the right', { sx: '100*2', heights: '120:30' }, [100, 100], [120, 30]],
  ] as const) {
    describe(name, () => {
      it('is the size asked for', () => {
        const front = part(v, 'front').bbox;
        expect(front.width).toBeCloseTo(sx.reduce((a, b) => a + b, 0), 9);
        expect(front.height).toBeCloseTo(Math.max(...heights), 9);
        expect(part(v, 'left end').bbox.height).toBeCloseTo(heights[0]!, 9);
        expect(part(v, 'right end').bbox.height).toBeCloseTo(heights[heights.length - 1]!, 9);
        inner([...sx]).forEach((w, i) => expect(part(v, `top ${i + 1}`).bbox.width).toBeCloseTo(w + 2 * T, 9));
      });

      it("puts every finger of each divider's front edge into the front", () => {
        for (let i = 1; i < sx.length; i++) {
          const fingers = dividerFingers(part(v, `divider ${i}`));
          expect(fingers.length).toBeGreaterThan(1);
          expect(frontOpenings(v, i, inner([...sx]), [...heights])).toEqual(fingers);
        }
      });

      it('makes each divider as tall as the taller block, slotted for the shorter top', () => {
        for (let i = 1; i < sx.length; i++) {
          const p = part(v, `divider ${i}`);
          const short = Math.min(heights[i - 1]!, heights[i]!);
          expect(p.bbox.height).toBeCloseTo(Math.max(heights[i - 1]!, heights[i]!), 9);
          const bottom = p.bbox.y + p.bbox.height;
          const holes = p.paths.filter((q) => !isOutline(p, q)).flatMap((q) => pts(q).map((c) => bottom - c.y));
          expect(r(Math.min(...holes))).toBe(short - T);
          expect(r(Math.max(...holes))).toBe(short);
        }
      });
    });
  }

  describe('engraving', () => {
    const texts = (v: ParamValues, name = 'front') =>
      part(v, name).texts.filter((t) => t.text !== name);

    it('engraves the places on the front only, unless told otherwise', () => {
      expect(texts({}).map((t) => t.text)).toEqual(['2', '1', '3']);
      expect(texts({}, 'back')).toEqual([]);
      expect(texts({ engrave: 'none' })).toEqual([]);
    });

    it('takes one line per block, | breaking a block, a blank line leaving it plain', () => {
      expect(blockLines({ mode: 'text', text: 'Silver\n\nBronze|2026' }, [70, 100, 50])).toEqual([
        ['Silver'],
        [],
        ['Bronze', '2026'],
      ]);
      expect(blockLines({ mode: 'text', text: '|A||B|' }, [1])).toEqual([['A', '', 'B']]);
      expect(blockLines({ mode: 'places', text: 'ignored' }, [70, 100, 50])).toEqual([['2'], ['1'], ['3']]);
    });

    it('centres the text on the face below the notches', () => {
      // A block's capitals span CAP below each line's anchor, and the text
      // hangs down from it, so the middle of the whole block of lines is
      // the middle of the face.
      const v = { engrave: 'text', engrave_text: 'A\nOne|Two|Three\nB' };
      const front = part(v, 'front');
      const bottom = front.bbox.y + front.bbox.height;
      const middle = texts(v).filter((t) => ['One', 'Two', 'Three'].includes(t.text));
      expect(middle).toHaveLength(3);
      const fs = middle[0]!.params.fs;
      const anchors = middle.map((t) => bottom - t.matrix.f);
      const span = [Math.min(...anchors) - 0.72 * fs, Math.max(...anchors)];
      expect((span[0]! + span[1]!) / 2).toBeCloseTo((100 - T) / 2, 9);
    });

    it('fits by the longest line, and by height when lines are short', () => {
      const face = { typeface: 'sans-serif', bold: false } as const;
      const one = fitSize(['8'], 116, 97, face);
      expect(one).toBeCloseTo((0.5 * 97) / 0.72, 9);
      const long = fitSize(['Grandmother'], 116, 97, face);
      expect(textExtent(['Grandmother'], long, face).w).toBeCloseTo(0.8 * 116, 9);
      expect(fitSize(['Grandmother'], 116, 97, { ...face, bold: true })).toBeLessThan(long);
    });

    it('warns when a fixed size will not fit, and on extra lines', () => {
      expect(draw({ engrave: 'text', engrave_text: 'Grandmother', text_size: 40 }).warnings.map((w) => w.param)).toContain('text_size');
      expect(draw({ text_size: 20 }).warnings).toEqual([]);
      expect(draw({ engrave: 'text', engrave_text: 'a\nb\nc\nd' }).warnings.map((w) => w.param)).toContain('engrave_text');
    });

    it('carries the typeface to the export, and leaves part labels alone', () => {
      const svg = toSVG(draw({ typeface: 'serif', bold: true, italic: true, labels: true }));
      expect(svg).toMatch(/font-family="Times New Roman, serif" font-weight="bold" font-style="italic"[^>]*>1</);
      expect(svg).toMatch(/font-family="Arial"[^>]*>front</);
    });
  });

  it('refuses neighbours too close in height, and mismatched lists', () => {
    expect(draw({ heights: '70:74:50' }).warnings.map((w) => w.param)).toContain('heights');
    expect(draw({ heights: '70:100' }).warnings.map((w) => w.param)).toContain('heights');
    expect(draw({ heights: '70:74:50' }).parts).toHaveLength(0);
  });
});
