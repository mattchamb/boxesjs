/**
 * Geometry parity with the original boxes.py.
 *
 * This is the test that matters. If a coordinate drifts here, the kerf
 * compensation or the finger arithmetic is wrong, and wrong there means parts
 * that will not press-fit — a failure you would only discover after cutting.
 */
import { describe, expect, it } from 'vitest';
import { renderBox } from '~/lib/render';
import { toBoxesConfig } from '~/lib/params/common';
import { defaultsFor, getGenerator } from '~/lib/generators/registry';
import { comparePaths, loadGolden, pathDataLength } from './helpers/golden';
import { GOLDEN_CASES } from './golden.cases';

describe.each(GOLDEN_CASES)('$name matches boxes.py', ({ name, generator, params }) => {
  // Start from the generator's own defaults, exactly as the UI does.
  const values = { ...defaultsFor(generator), reference: 0, labels: false, ...params };
  const drawing = renderBox(getGenerator(generator).create(values, toBoxesConfig(values)));
  const golden = loadGolden(name);
  const actual = drawing.parts.flatMap((p) => p.paths.map((x) => x.d));

  it('produces the same sheet size', () => {
    expect(drawing.stats.widthMm).toBeCloseTo(golden.width, 2);
    expect(drawing.stats.heightMm).toBeCloseTo(golden.height, 2);
  });

  it('places text where boxes.py does', () => {
    // Text is not path data, so the coordinate check never sees it. boxes.py
    // writes each matrix to three decimals; match each of its texts to one of
    // ours with the same string and the same matrix to that precision. This
    // checks where text goes, not what it says or which texts there are: the
    // port also emits empty strings, and labels some parts boxes.py leaves
    // bare.
    const ours = drawing.parts.flatMap((p) => p.texts.map((t) => ({ text: t.text, matrix: t.matrix.toSVGMatrix() })));
    const unmatched = [...ours];
    for (const g of golden.texts) {
      const at = (t: (typeof ours)[number]) => t.matrix.every((v, k) => Math.abs(v - g.matrix[k]!) < 2e-3);
      // Some part labels are worded or cased differently here, so a text at
      // the same place under another name still counts.
      let i = unmatched.findIndex((t) => t.text === g.text && at(t));
      if (i < 0) i = unmatched.findIndex(at);
      const near = ours.find((t) => t.text.toLowerCase() === g.text.toLowerCase());
      expect(i, `"${g.text}" at [${g.matrix.join(' ')}]; ours ${near ? `at [${near.matrix.map((v) => v.toFixed(3)).join(' ')}]` : 'missing'}`).toBeGreaterThanOrEqual(0);
      unmatched.splice(i, 1);
    }
  });

  it('produces the same number of paths', () => {
    expect(actual.length).toBe(golden.paths.length);
  });

  it('produces the same coordinates', () => {
    for (let i = 0; i < Math.min(actual.length, golden.paths.length); i++) {
      const mismatch = comparePaths(golden.paths[i]!, actual[i]!);
      expect(
        mismatch,
        mismatch
          ? `path ${i} token ${mismatch.index}: expected ${mismatch.expected}, got ${mismatch.actual}`
          : '',
      ).toBeNull();
    }
  });

  it('produces the same total cut length', () => {
    const expectedLength = golden.paths.reduce((a, d) => a + pathDataLength(d), 0);
    const actualLength = actual.reduce((a, d) => a + pathDataLength(d), 0);
    expect(actualLength).toBeCloseTo(expectedLength, 1);
  });
});
