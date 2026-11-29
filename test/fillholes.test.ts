/**
 * `fillHoles`' random pattern. boxes.py scatters it with an unseeded
 * `random.randrange`, so there is no golden for it; these hold the port's
 * seeded scatter to what the algorithm promises instead.
 */
import { describe, expect, it } from 'vitest';
import { Boxes } from '~/lib/boxes';
import { toBoxesConfig } from '~/lib/params/common';
import { defaultsFor, getGenerator } from '~/lib/generators/registry';
import { renderBox } from '~/lib/render';
import { polygonRegion, ringDistance, type Pt } from '~/lib/geom/polygon';

type Hole = [number, number, number];

const EPS = 1e-9;

/** The holes a generator's `fillHoles` draws, in the border's own frame. */
function randomHoles(generator: string, params: Record<string, number | string>): Hole[] {
  const values = { ...defaultsFor(generator), fillHoles_fill_pattern: 'random', ...params };
  const box = getGenerator(generator).create(values, toBoxesConfig(values));
  const holes: Hole[] = [];
  const draw = Boxes.prototype.regularPolygonHole;
  box.regularPolygonHole = function (this: Boxes, x: number, y: number, r = 0, ...rest) {
    holes.push([x, y, r]);
    draw.call(this, x, y, r, ...rest);
  };
  renderBox(box);
  return holes;
}

function holePatternBorder(shape: string, x: number, y: number): Pt[] {
  if (shape === 'ellipse') {
    const out: Pt[] = [];
    for (let a = 0; a < 360; a += 18) out.push([x * (0.5 + Math.sin((a * Math.PI) / 180) / 2), y * (0.5 + Math.cos((a * Math.PI) / 180) / 2)]);
    return out;
  }
  return [
    [0, 0],
    [x, 0],
    [x, y],
    [0, y],
  ];
}

function fillTestBorder(x: number, y: number): Pt[] {
  return (
    [
      [5, 10], [245, 10], [225, 150], [235, 150], [255, 10], [290, 10],
      [270, 190], [45, 190], [45, 50], [35, 50], [35, 190], [5, 190],
    ] as const
  ).map(([a, b]) => [(a / 320) * x, (b / 220) * y]);
}

const CASES: { name: string; generator: string; params: Record<string, number | string>; border: Pt[] }[] = [
  { name: 'rectangle', generator: 'holepattern', params: {}, border: holePatternBorder('rectangle', 100, 100) },
  {
    name: 'ellipse, larger holes',
    generator: 'holepattern',
    params: { shape: 'ellipse', x: 150, y: 90, fillHoles_hole_max_radius: 8, fillHoles_space_between_holes: 2 },
    border: holePatternBorder('ellipse', 150, 90),
  },
  {
    name: 'concave test outline',
    generator: 'filltest',
    params: { fillHoles_hole_max_radius: 10, fillHoles_hole_min_radius: 2, fillHoles_space_to_border: 3 },
    border: fillTestBorder(320, 220),
  },
];

describe.each(CASES)('random fill: $name', ({ generator, params, border }) => {
  const values = { ...defaultsFor(generator), ...params };
  const rMin = Number(values['fillHoles_hole_min_radius']);
  const rMax = Number(values['fillHoles_hole_max_radius']);
  const hspace = Number(values['fillHoles_space_between_holes']);
  const bspace = Number(values['fillHoles_space_to_border']);
  const holes = randomHoles(generator, params);

  it('draws holes, the same ones every time', () => {
    expect(holes.length).toBeGreaterThan(10);
    expect(randomHoles(generator, params)).toEqual(holes);
  });

  it('keeps each hole inside the border by the border space', () => {
    const region = polygonRegion(border);
    for (const [x, y, r] of holes) {
      expect(region.covers([x, y])).toBe(true);
      expect(ringDistance(border, [x, y]) - r).toBeGreaterThanOrEqual(bspace - EPS);
    }
  });

  it('sizes holes between the smallest and largest radius', () => {
    for (const [, , r] of holes) {
      expect(r).toBeGreaterThanOrEqual(rMin - EPS);
      expect(r).toBeLessThanOrEqual(rMax + EPS);
    }
  });

  it('keeps holes apart by the hole spacing', () => {
    for (let i = 0; i < holes.length; i++) {
      for (let j = i + 1; j < holes.length; j++) {
        const [x1, y1, r1] = holes[i]!;
        const [x2, y2, r2] = holes[j]!;
        expect(Math.hypot(x1 - x2, y1 - y2) - r1 - r2).toBeGreaterThanOrEqual(hspace - EPS);
      }
    }
  });
});
