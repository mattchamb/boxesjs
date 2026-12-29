/**
 * The Card Display Case is this port's own, so there is no boxes.py golden. It
 * was first drawn by hand as two CAD models, a 5 × 4 case and a 3 × 3 test cut,
 * and the generator has to give both back. Beyond those two sizes, what
 * matters is that the parts still meet and the cards still fit.
 */
import { describe, expect, it } from 'vitest';
import { insideRing, polylines, ringCrossesItself, ringsCross, type Pt } from '~/lib/geom/crossings';
import {
  bedAngle, cardCaseGeometry, casesInSuitcase, ringArea, size, testOptions,
  type CardCaseOptions, type CasePart,
} from '~/lib/generators/cardcase';
import { defaultsFor, getGenerator, paramsFor } from '~/lib/generators/registry';
import { toLBRN2 } from '~/lib/export/lbrn2';
import { toSVG } from '~/lib/export/svg';
import { BUILTIN_MATERIALS, stockMaterial, type Material } from '~/lib/materials';
import { visibleParams } from '~/lib/params/schema';
import { buildDrawing, optimiseLayout } from '~/lib/preview';
import type { ParamValues } from '~/lib/params/schema';
import { overlappingPairs } from './helpers/generators';

const FULL: CardCaseOptions = {
  columns: 5, rows: 4, itemWidth: 77, itemHeight: 102, itemThickness: 2.4, lean: 20, height: 0,
  wall: 7, stand: 3, base: 4.75, lid: 4.5, slotFit: 0.1, shackleHole: 10.5, practiceLid: false, gauge: false,
};
const BED = [400, 415] as const;
const part = (g: { parts: CasePart[] }, name: string) => g.parts.find((q) => q.name === name)!;
const dims = (q: CasePart) => { const { w, h } = size(q.outline); return [w, h]; };
const has = (q: CasePart, x: number, y: number) =>
  expect(Math.min(...q.outline.map((k) => Math.hypot(k.x - x, k.y - y))), `${q.name} ${x},${y}`).toBeLessThan(0.02);

describe('the two CAD models', () => {
  const g = cardCaseGeometry(FULL);
  const t = cardCaseGeometry(testOptions(FULL, BED));

  it.each([
    // 4.5 mm narrower than there, with cheeks from the base's thinner sheet. So
    // are the lip, lid support, base and ledges.
    ['front', 443.5, 91, 299.5, 91.25],
    ['back', 443.5, 99.7, 299.5, 99.95],
    ['end', 400, 70, 304.5, 70],
    ['lip', 431.5, 14, 287.5, 14],
    ['lid support', 415.5, 10, 271.5, 10],
    ['odd shelf', 406, 90, 262, 90],
    ['even shelf', 406, 90, 262, 90],
    ['card stop', 406, 31, 262, 31],
    ['base', 416.5, 385, 272.5, 289.5],
    // Half as wide as there, to stick out less.
    ['ledge', 395.5, 5, 251.5, 5],
    ['end ledge', 384, 5, 288.5, 5],
    ['runner', 360, 30, 264.5, 30],
    // 3 mm longer than there, where the stand could slide.
    ['odd rib', 385.5, 60.3, 290, 60.3],
    ['even rib', 385.5, 60.3, 290, 60.3],
  ])('%s is the size it was', (name, w, h, tw, th) => {
    const [a, c] = [dims(part(g, name)), dims(part(t, name))];
    [[a[0], w], [a[1], h], [c[0], tw], [c[1], th]].forEach(([got, want]) => expect(got).toBeCloseTo(want!, 6));
  });

  it('spaces the cards and lid as they were, with half the ribs', () => {
    expect([g.colPitch, g.rowPitch, g.inner.width, g.inner.depth, g.floor]).toEqual([82, 95.5, 417.5, 386, 9.5]);
    expect(g.ribs).toEqual([-123, 123]);
    expect(t.ribs).toEqual([-41, 41]);
    expect([g.lid.width, g.lid.depth, t.lid.width, t.lid.depth]).toEqual([441.5, 385, 297.5, 289.5]);
    expect(g.itemOffset).toBeCloseTo(0.95, 2);
  });

  it('puts the holes where they were', () => {
    const holes = (q: CasePart) => q.holes.map((k) => (k.kind === 'round' ? [k.x, k.y, k.d] : [k.x, k.y, k.w, k.h]).map((x) => +x.toFixed(2)));
    expect(holes(part(g, 'front'))).toEqual(expect.arrayContaining([[-212.25, 17.5, 7.1, 15.1], [212.25, 52.5, 7.1, 15.1], [212.25, 35, 4.4]]));
    expect(holes(part(g, 'back'))).toEqual(expect.arrayContaining([[-118.59, 80.45, 10.5], [118.59, 80.45, 10.5]]));
    expect(holes(part(t, 'back'))).toEqual(expect.arrayContaining([[73.59, 80.7, 10.5]]));
    expect(holes(part(g, 'end'))).toEqual([[-150, 55, 6.5], [150, 24, 6.5], [148, 60, 8]]);
    expect(holes(part(t, 'end'))).toEqual([[-102.25, 55, 6.5], [102.25, 24, 6.5], [100.25, 60, 8]]);
    // Slots given there by the centres of their ends. The first was round there.
    expect(holes(part(g, 'cheek'))).toEqual([[148, 60, 6.6, 8.6], [-156.25, 55, 29.5, 16], [143.75, 25, 29.5, 16]]);
    const slot = [(31 - 1.03) / Math.cos(Math.PI / 9) - 2, (31 - 1.03 + 40 + 1.03) / Math.cos(Math.PI / 9) + 2];
    const post = part(g, 'odd shelf').holes[0]!;
    expect(post.y).toBeCloseTo((slot[0]! + slot[1]!) / 2, 1);
    expect(part(g, 'card stop').holes[0]).toMatchObject({ x: -123, y: 17, w: 3.2, h: 10.2 });
  });

  it('shapes the cheeks and ribs as they were', () => {
    const c = part(g, 'cheek');
    has(c, -178.5, 23.5); has(c, -164.5, 9.5); has(c, 180, 72);
    // Lower than there: it opened to 20°, with a hook 17 mm taller, and stood 255 mm high.
    expect(size(c.outline).y + size(c.outline).h).toBeCloseTo(204.2, 1);
    expect(size(c.outline).x + size(c.outline).w).toBeCloseTo(226.2, 1);
    const tan = Math.tan(Math.PI / 9);
    for (const r of [part(g, 'odd rib'), part(g, 'even rib')]) {
      has(r, 0, 7.5); has(r, 92.5, 31.5); has(r, 95.5, 21.5); has(r, 99.7, 9.5);
      has(r, 92.5, 7.5 + (92.5 - 1.03) * tan); has(r, 3 * 95.5 + 88, 13.5 + 86.97 * tan);
    }
    for (const [name, rows] of [['odd rib', [0, 2]], ['even rib', [1, 3]]] as const) {
      const posts = part(g, name).outline.filter((k) => Math.abs(k.y - 60.3) < 1e-6 && k.x < 370).map((k) => k.x).sort((a, c) => a - c);
      expect(posts).toEqual(rows.flatMap((i) => [i * 95.5 + 31, i * 95.5 + 71]));
    }
  });

  it('uses one shelf for every row, turned over in every other', () => {
    const slots = (name: string, flip: number) => part(g, name).holes.map((k) => ({ ...k, x: flip * k.x })).sort((a, c) => a.x - c.x);
    expect(slots('odd shelf', 1)).toEqual(slots('even shelf', -1));
  });

  it('fits four in the suitcase it was designed for', () => {
    expect(g.pack.long).toBe(443.5);
    // 42 there, with 7 mm cheeks.
    expect(g.pack.stack).toBe(39.75);
    // 411 there.
    expect(g.pack.short).toBeCloseTo(410.7, 6);
    expect(casesInSuitcase(g.pack, [700, 450, 250])).toBeGreaterThanOrEqual(4);
    expect(casesInSuitcase(g.pack, [440, 440, 250])).toBe(0);
  });

  it('cuts the test case square on a Falcon2 Pro, and the full walls diagonally', () => {
    for (const q of t.parts) expect([0, 90], q.name).toContain(bedAngle(q.outline, BED));
    expect(bedAngle(part(g, 'front').outline, BED)).toBeGreaterThan(0);
    expect(bedAngle(part(g, 'base').outline, BED)).toBeNull();
  });
});

const ITEMS: [string, Partial<CardCaseOptions>][] = [
  ['toploaders', {}],
  ['bare cards', { itemWidth: 64, itemHeight: 89, itemThickness: 0.5 }],
  ['sleeved cards', { itemWidth: 67, itemHeight: 93, itemThickness: 1 }],
  ['slabs', { itemWidth: 83, itemHeight: 137, itemThickness: 6.5 }],
  ['thick and square', { itemWidth: 150, itemHeight: 150, itemThickness: 15 }],
  ['steep', { lean: 25 }],
  ['shallow', { lean: 15 }],
  ['thin walls, thick stand', { wall: 5, stand: 5 }],
  ['thick base and lid', { wall: 8, base: 9, lid: 8 }],
];
const SIZES = [[2, 2], [3, 3], [4, 3], [5, 4], [8, 6]] as const;
const SETUPS = ITEMS.flatMap(([name, o]) => SIZES.map(([columns, rows]) => [`${name}, ${columns} × ${rows}`, { ...FULL, ...o, columns, rows }] as const));

describe.each(SETUPS)('%s', (_, o) => {
  const g = cardCaseGeometry(o);
  const [sin, cos] = [Math.sin((o.lean * Math.PI) / 180), Math.cos((o.lean * Math.PI) / 180)];
  /** A point over row i's shelf, along it and up from its underside: (y from the stand's front, z). */
  const over = (i: number, d: number, up: number) => [i * g.rowPitch + o.stand * sin + d * cos - up * sin, g.shelf.z + 2 * i + d * sin + up * cos] as const;

  it('can be drawn', () => expect(g.fatal).toBeNull());

  it('draws simple outlines, counter-clockwise, with every hole inside and apart', () => {
    for (const q of g.parts) {
      const ring = q.outline.map((k): Pt => [k.x, k.y]);
      expect(ringArea(q.outline), q.name).toBeGreaterThan(0);
      expect(ringCrossesItself([...ring, ring[0]!]), q.name).toBe(false);
      const boxes = q.holes.map((k) => (k.kind === 'round' ? [k.x, k.y, k.d / 2, k.d / 2] : [k.x, k.y, k.w / 2, k.h / 2]));
      boxes.forEach(([x, y, a, c], i) => {
        for (const [i1, j1] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          expect(insideRing([x! + i1 * a!, y! + j1 * c!], ring), `${q.name} hole ${i}`).toBe(true);
        }
        for (const [x2, y2, a2, c2] of boxes.slice(i + 1)) {
          expect(Math.max(Math.abs(x! - x2!) - a! - a2!, Math.abs(y! - y2!) - c! - c2!), `${q.name} hole ${i}`).toBeGreaterThan(1.5);
        }
      });
    }
  });

  it('closes over the cards', () => {
    expect(g.height - over(o.rows - 1, g.itemOffset + o.itemHeight, o.stand + o.itemThickness)[1]).toBeGreaterThanOrEqual(5);
  });

  it('keeps each row clear of the card stop behind and in front of it', () => {
    const stop = size(part(g, 'card stop').outline).h;
    // In front: the item's face stays behind the stop's back.
    expect(over(1, g.itemOffset, o.stand + o.itemThickness)[0]).toBeGreaterThan(g.rowPitch);
    // Behind: its underside passes over the stop's top.
    const d = (g.rowPitch - o.stand - over(0, 0, o.stand)[0]) / cos;
    expect(over(0, d, o.stand)[1] - (g.shelf.z + 2 + stop)).toBeGreaterThan(1);
    // And the shelf ends short of it.
    expect(over(0, g.shelf.depth, 0)[0]).toBeLessThan(g.rowPitch - o.stand);
  });

  it('puts a post or a tab of every rib through every shelf, taking turns', () => {
    const copies = (kind: RegExp) => g.parts.filter((q) => kind.test(q.name)).flatMap((q) => q.copies!);
    expect(copies(/ rib$/)).toHaveLength(g.ribs.length);
    expect(copies(/ shelf$/)).toHaveLength(o.rows);
    for (let row = 0; row < o.rows; row++) {
      const shelf = part(g, row % 2 ? 'even shelf' : 'odd shelf');
      expect(shelf.holes.map((k) => k.x)).toEqual(g.ribs);
      shelf.holes.forEach((k, i) => {
        if (k.kind !== 'rect') throw new Error('not a slot');
        // What stands above the shelf's underside, clear of the hooks and back finger.
        const up = part(g, i % 2 ? 'even rib' : 'odd rib').outline.map((q) => {
          const [y, z] = [q.x - row * g.rowPitch - o.stand * sin, q.y - (g.shelf.z - g.floor) - 2 * row];
          return { y, along: y * cos + z * sin, above: z * cos - y * sin };
        }).filter((q) => q.above > 1 && q.y > 5 && q.y < g.rowPitch - 12);
        expect(up).toHaveLength(2);
        const post = up.every((q) => q.above > o.stand + o.itemThickness);
        expect(post).toBe((i + row) % 2 === 0);
        if (!post) up.forEach((q) => expect(Math.abs(q.along - k.y)).toBeCloseTo(k.h / 2 - 0.1, 6));
        // A post is upright, so it slants through the slot: check both faces.
        else for (const q of up) for (const face of [0, o.stand]) expect(Math.abs((q.y + face * sin) / cos - k.y)).toBeLessThan(k.h / 2);
      });
    }
  });

  it('stands every rib on two feet, hidden under the shelves', () => {
    const foot = part(g, 'foot');
    expect(foot.copies).toHaveLength(2 * g.ribs.length);
    const { x, y, w, h } = size(foot.outline);
    expect(y).toBe(0);
    // Wide enough to steady the rib, but not past the shelves or into the next foot.
    expect(w).toBeGreaterThan(25);
    expect(h).toBe(16);
    expect(g.ribs[g.ribs.length - 1]! - x).toBeLessThanOrEqual(g.shelf.width / 2 + 1e-6);
    g.ribs.slice(1).forEach((k, i) => expect(k - g.ribs[i]!).toBeGreaterThan(2 * (x + w)));
    const notch = foot.outline.filter((q) => q.y > 0 && q.y < h);
    expect(notch.map((q) => Math.abs(q.x) * 2)).toEqual([0, 0].map(() => expect.closeTo(o.stand + 0.1, 6)));
    for (const name of ['odd rib', 'even rib']) {
      const outline = part(g, name).outline;
      // The slots' ends: level, a sheet wide, facing down.
      const ends = outline.map((q, i) => [q, outline[(i + 1) % outline.length]!] as const)
        .filter(([a, c]) => a.y === c.y && a.y > 0 && Math.abs(Math.abs(c.x - a.x) - o.stand - 0.1) < 1e-6 && Math.abs(a.y - h / 2) < 0.2);
      expect(ends, name).toHaveLength(2);
      const at = ends.map(([a, c]) => (a.x + c.x) / 2).sort((a, c) => a - c);
      at.forEach((k, i) => {
        const row = i * (o.rows - 1);
        const along = k - row * g.rowPitch;
        const under = (d: number) => g.shelf.z - g.floor + 2 * row + ((d - o.stand * sin) * sin) / cos;
        // Rib and foot both reach the base: their slots leave a little to spare.
        expect(ends[0]![0].y + (h - notch[0]!.y) - h).toBeCloseTo(0.2, 6);
        // Under the shelf, which reaches past it.
        expect(under(along - o.stand / 2) - h).toBeGreaterThan(0);
        expect(along + o.stand / 2).toBeLessThan(o.stand * sin + g.shelf.depth * cos);
        // As much rib is left over the slot as where it is thinnest anyway.
        expect(under(along - o.stand / 2) - ends[0]![0].y).toBeGreaterThan(g.shelf.z - g.floor);
      });
    }
  });

  it('spaces the ribs evenly, never far apart', () => {
    expect(g.ribs.length).toBeGreaterThanOrEqual(2);
    g.ribs.slice(1).forEach((x, i) => expect(x - g.ribs[i]!).toBeLessThanOrEqual(Math.max(270, g.colPitch) + 1e-6));
    expect(g.ribs[0]).toBeCloseTo(-g.ribs[g.ribs.length - 1]!, 6);
  });

  it('stands the posts between the cards, and fits the shelves between the cheeks', () => {
    for (const x of g.ribs) {
      const nearest = Math.min(...Array.from({ length: o.columns }, (_, i) => Math.abs(x - (i - (o.columns - 1) / 2) * g.colPitch)));
      expect(nearest - o.itemWidth / 2 - o.stand / 2).toBeCloseTo(1, 6);
    }
    expect(g.shelf.width).toBeGreaterThan(o.columns * g.colPitch - o.stand - 2);
    expect(g.inner.width - 2 * o.base - g.shelf.width).toBeCloseTo(2, 6);
  });

  it('lines the cheeks and posts up when they stand on the base and its ledges', () => {
    const [end, cheek] = [part(g, 'end'), part(g, 'cheek')];
    const top = 2 * o.base;
    expect(g.floor).toBe(top);
    expect(size(cheek.outline).y).toBeCloseTo(top, 6);
    // The thumbscrew, with room for the base to sit a little high or low.
    const [insert, slot] = [end.holes[2]!, cheek.holes[0]!];
    expect([slot.x, slot.y]).toEqual([insert.x, insert.y]);
    expect(slot).toMatchObject({ w: 6.6, h: 8.6 });
    // The bolts that join two cases pass both.
    [0, 1].forEach((i) => {
      const [bolt, long] = [end.holes[i]!, cheek.holes[i + 1]!];
      if (long.kind !== 'rect') throw new Error('not a slot');
      expect(Math.abs(bolt.y - long.y) + 3).toBeLessThan(long.h / 2);
      expect(Math.abs(bolt.x - long.x)).toBeLessThanOrEqual((long.w - long.h) / 2 + 0.5);
    });
    for (const name of ['odd rib', 'even rib']) {
      const rib = part(g, name);
      if (!rib.copies!.length) continue;
      const { y, h } = size(rib.outline);
      expect(y).toBe(0);
      expect(g.height - top - h, name).toBeCloseTo(0.2, 6);
    }
  });

  it('opens the lid to 15°, under the lip and clear of the cards', () => {
    const { outline } = part(g, 'cheek');
    // Listed from the front bottom corner: the last edge is the one the lid lies on.
    const [foot, rest] = [outline[outline.length - 1]!, outline[outline.length - 2]!];
    expect((Math.atan2(rest.y - foot.y, rest.x - foot.x) * 180) / Math.PI).toBeCloseTo(15, 6);
    // The lid's front edge stays under the lip: along the front wall, up to the lip's back.
    const tan = Math.tan(Math.PI / 12);
    const lidTop = (y: number) => foot.y + (y - foot.x) * tan + o.lid / Math.cos(Math.PI / 12);
    const lip = size(part(g, 'front').outline).h - size(part(g, 'lip').outline).h;
    expect(lidTop(-g.inner.depth / 2 + o.wall)).toBeLessThan(lip);
    // The cards' own tops stay below it, even in the back row.
    for (let i = 0; i < o.rows; i++) {
      const [y, z] = over(i, g.itemOffset + o.itemHeight, o.stand + o.itemThickness);
      expect(foot.y + (y - g.inner.depth / 2 - foot.x) * tan).toBeGreaterThan(z);
    }
  });

  it('holds the stand from front to back, but lets it be lowered in', () => {
    for (const name of ['odd rib', 'even rib']) {
      const { x, w } = size(part(g, name).outline);
      expect(x).toBe(0);
      expect(g.inner.depth - w, name).toBeCloseTo(0.5, 6);
      // It goes in front first, under the lid support, and swings down on the first shelf's front corner.
      expect(Math.hypot(w, g.shelf.z - g.floor + o.stand * cos), name).toBeLessThan(g.inner.depth);
    }
  });

  it('puts the padlocks through just above the lid, and the corner screws in line', () => {
    const [front, back, end] = ['front', 'back', 'end'].map((name) => part(g, name)) as [CasePart, CasePart, CasePart];
    const round = (q: CasePart) => q.holes.flatMap((k) => (k.kind === 'round' ? [k] : []));
    const locks = round(back).filter((k) => k.d === o.shackleHole);
    expect(locks).toHaveLength(2);
    expect(locks[0]!.x).toBeCloseTo(-locks[1]!.x, 6);
    for (const k of locks) {
      expect(k.y - k.d / 2 - g.height - o.lid).toBeCloseTo(0.7, 6);
      expect(Math.abs(k.x) + 10).toBeLessThan(g.lid.width / 2);
    }
    for (const q of [front, back]) {
      const screws = round(q).filter((k) => k.d === 4.4);
      expect(screws.map((k) => Math.abs(k.x))).toEqual([0, 0].map(() => (g.inner.width + o.wall) / 2));
      // The slot they run in is centred half way up the end.
      const nut = end.outline.filter((k) => Math.abs(k.x) < g.inner.depth / 2 - 1);
      for (const k of screws) expect(nut.reduce((a, c) => a + c.y, 0) / nut.length).toBeCloseTo(k.y, 6);
    }
  });

  it('puts the tabs through the slots', () => {
    const [front, end] = [part(g, 'front'), part(g, 'end')];
    const slots = front.holes.filter((k) => k.kind === 'rect' && k.x > 0);
    expect(slots).toHaveLength(2);
    for (const k of slots) {
      const tab = end.outline.filter((q) => q.x > g.inner.depth / 2 + 1 && Math.abs(q.y - k.y) < 8);
      expect(tab.map((q) => Math.abs(q.y - k.y))).toEqual([7.5, 7.5]);
    }
  });
});

describe('drawing', () => {
  const KERF = { wall_kerf: 0.1, stand_kerf: 0.05, base_kerf: 0.2 };
  const draw = (values: ParamValues) => buildDrawing('cardcase', { labels: false, pack: false, ...values });

  it.each(['case', 'test'])('draws the %s with nothing to warn about', (build) => {
    const d = draw({ build });
    expect(d.warnings).toEqual([]);
    expect(overlappingPairs(d.parts, 'cardcase')).toEqual([]);
    expect(d.stocks!.map((k) => k.id)).toEqual(['walls', 'stand', 'base']);
  });

  it('cuts every outline to size, each material’s kerf outside', () => {
    const g = cardCaseGeometry(FULL);
    const d = draw({ ...KERF, base_cut: 'laser' });
    for (const q of g.parts) {
      for (const name of q.copies ?? [q.name]) {
        const got = d.parts.find((k) => k.name === name)!;
        // Rounded corners pull in a sloping outline's extremes.
        const kerf = 2 * KERF[`${({ walls: 'wall', stand: 'stand', base: 'base' } as const)[q.sheet]}_kerf`];
        const slack = q.name === 'cheek' ? 8 : 0.01;
        expect(Math.abs(got.bbox.width - size(q.outline).w - kerf), name).toBeLessThan(slack);
        expect(Math.abs(got.bbox.height - size(q.outline).h - kerf), name).toBeLessThan(slack);
        for (const k of got.paths) expect(k.closed, name).toBe(true);
      }
    }
  });

  it('draws the thumbscrew holes in line on the parts as cut', () => {
    const d = draw({ wall_kerf: 0.1 });
    const at = (name: string) => {
      const rings = d.parts.find((q) => q.name === name)!.paths.flatMap((q) => polylines(q.cmds)).map((ring) => {
        const [xs, ys] = [ring.map((k) => k[0]), ring.map((k) => k[1])];
        return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
      }).sort((a, c) => c.x1 - c.x0 - (a.x1 - a.x0));
      const outer = rings[0]!;
      const hole = rings.find((k) => Math.abs(k.x1 - k.x0 - (name.includes('cheek') ? 6.4 : 7.8)) < 0.02)!;
      // From the part's front, and up from its foot; y runs down the page.
      return [(hole.x0 + hole.x1) / 2 - outer.x0 - 0.1, outer.y1 - 0.1 - (hole.y0 + hole.y1) / 2];
    };
    for (const hand of ['right', 'left']) {
      const [end, cheek] = [at(`${hand} end`), at(`${hand} cheek`)];
      // The end's front tab sticks out a wall's thickness; the cheek starts 14.5 mm in, on the base.
      expect(end[0]! - 7).toBeCloseTo(cheek[0]! + 14.5, 1);
      expect(end[1]!).toBeCloseTo(cheek[1]! + 9.5, 1);
    }
  });

  it('rounds the end of the hook’s notch without cutting through', () => {
    const d = draw({ wall_kerf: 0 });
    const cheek = d.parts.find((q) => q.name === 'right cheek')!;
    const rings = cheek.paths.flatMap((q) => polylines(q.cmds));
    expect(rings).toHaveLength(4);
    rings.forEach((a, i) => rings.slice(i + 1).forEach((c) => expect(ringsCross(a, c)).toBe(false)));
    expect(ringCrossesItself(rings.sort((a, c) => c.length - a.length)[0]!)).toBe(false);
  });

  it.each(['case', 'test'])('packs the %s on Falcon2 Pro sheets, no two materials on one', (build) => {
    const values = { ...defaultsFor('cardcase'), build };
    const d = buildDrawing('cardcase', values, optimiseLayout('cardcase', values, { iterations: 3 }));
    expect(d.optimised).toBe(true);
    expect(d.warnings).toEqual([]);
    expect(d.sheets!.flatMap((p) => p.parts).sort((a, c) => a - c)).toEqual(d.parts.map((_, i) => i));
    expect(d.sheets!.map((p) => p.stock)).toEqual([...d.sheets!.map((p) => p.stock)].sort((a, c) => ORDER.indexOf(a!) - ORDER.indexOf(c!)));
    for (const p of d.sheets!) {
      for (const i of p.parts) {
        const k = d.parts[i]!.bbox;
        expect(d.parts[i]!.stock).toBe(p.stock);
        expect(k.x).toBeGreaterThanOrEqual(p.x);
        expect(k.x + k.width).toBeLessThanOrEqual(p.x + p.width);
        expect(k.y).toBeGreaterThanOrEqual(p.y);
        expect(k.y + k.height).toBeLessThanOrEqual(p.y + p.height);
      }
    }
  });

  it('cuts as many copies of every material as are asked for', () => {
    const [one, two] = [1, 2].map((pack_copies) => draw({ pack: true, build: 'test', pack_copies }));
    expect(two!.parts).toHaveLength(2 * one!.parts.length);
    two!.stocks!.forEach((k, i) => expect(k.lengthByLayer.cut).toBeCloseTo(2 * one!.stocks![i]!.lengthByLayer.cut, 6));
  });

  it('drops an optimised layout made for other settings', () => {
    const values = { ...defaultsFor('cardcase'), build: 'test' };
    const nested = optimiseLayout('cardcase', values, { iterations: 0 });
    expect(buildDrawing('cardcase', { ...values, wall_kerf: 0.2 }, nested).optimised).toBeUndefined();
  });

  it('suggests a case that does fit the suitcase', () => {
    const w = draw({ suitcase: 'cabin' }).warnings.find((k) => k.param === 'suitcase')!;
    const [, columns, rows] = /(\d+) columns × (\d+) rows/.exec(w.message)!;
    expect(draw({ suitcase: 'cabin', columns: Number(columns), rows: Number(rows) }).warnings).toEqual([]);
  });

  it('refuses a lid that would sit on the cards', () => {
    const d = draw({ height: 60 });
    expect(d.parts).toHaveLength(0);
    expect(d.warnings[0]!.param).toBe('height');
  });
});

const ORDER = ['walls', 'stand', 'base'];

describe('one file for every material', () => {
  const preset = (id: string) => BUILTIN_MATERIALS.find((m) => m.id === id)!;
  const materials: Record<string, Material> = { walls: preset('ply-7'), stand: preset('ply-3'), base: preset('mdf-4.8') };
  const d = buildDrawing('cardcase', { build: 'test' });
  const xml = toLBRN2(d, { material: preset('card-2'), materials });
  const layers = [...xml.matchAll(/<CutSetting Type="Cut">([\s\S]*?)<\/CutSetting>/g)].map((m) => {
    const value = (tag: string) => new RegExp(`<${tag} Value="([^"]*)"`).exec(m[1]!)![1]!;
    return { index: Number(value('index')), name: value('name'), priority: Number(value('priority')), speed: Number(value('speed')), power: Number(value('maxPower')) };
  });

  it('gives each material its own LightBurn layers, holes first', () => {
    expect(layers.map((k) => k.name)).toEqual([
      'Walls, 7 mm: Inner Cut', 'Walls, 7 mm: Outer Cut',
      'Shelves and ribs, 3 mm: Inner Cut', 'Shelves and ribs, 3 mm: Outer Cut',
      'Base and cheeks, 4.8 mm: Inner Cut', 'Base and cheeks, 4.8 mm: Outer Cut',
    ]);
    expect(new Set(layers.map((k) => k.index)).size).toBe(layers.length);
    expect(layers.every((k) => k.index < 30)).toBe(true);
    expect(layers.map((k) => k.priority)).toEqual(layers.map((k) => k.priority).sort((a, c) => a - c));
  });

  it('cuts each with its own preset', () => {
    for (const [i, id] of ORDER.entries()) {
      for (const k of layers.filter((x) => x.name.startsWith(d.stocks![i]!.name))) {
        expect([k.speed, k.power]).toEqual([+materials[id]!.layers.cut.speed.toFixed(3), materials[id]!.layers.cut.power]);
      }
    }
  });

  it('draws every page with the layers of its own material only', () => {
    const [head, ...rest] = xml.split('<Shape Type="Group" SubType="Page"');
    const pages = [head!, ...rest];
    expect(pages).toHaveLength(d.sheets!.length);
    pages.forEach((page, i) => {
      const used = new Set([...page.matchAll(/Type="Path" CutIndex="(\d+)"/g)].map((m) => Number(m[1])));
      const stock = d.stocks!.find((k) => k.id === d.sheets![i]!.stock)!;
      expect(used.size).toBeGreaterThan(0);
      for (const index of used) expect(layers.find((k) => k.index === index)!.name.startsWith(stock.name)).toBe(true);
      expect(page).toContain(`Name="${d.sheets![i]!.label}"`);
    });
  });

  it('keeps them apart by colour in an SVG', () => {
    const svg = toSVG(d);
    const colours = [...svg.matchAll(/<g id="(\w+-(?:cut|inner))"[^>]* stroke="([^"]+)"/g)].map((m) => m[2]);
    expect(colours).toHaveLength(6);
    expect(new Set(colours).size).toBe(6);
  });

  it('starts each material on the preset nearest its thickness', () => {
    const of = (id: string, thickness: number) => stockMaterial('cardcase', id, thickness, BUILTIN_MATERIALS)!.id;
    expect([of('walls', 7), of('stand', 3), of('base', 4.75)]).toEqual(['ply-7', 'ply-3', 'mdf-4.8']);
  });

  it('names parameters that exist, and shows none that do nothing', () => {
    const keys = paramsFor('cardcase').map((k) => k.key);
    const gen = getGenerator('cardcase');
    for (const k of gen.stocks!) expect(keys).toEqual(expect.arrayContaining([k.thickness, k.kerf]));
    for (const k of gen.hide!) expect(keys).toContain(k);
    const shown = visibleParams(paramsFor('cardcase'), defaultsFor('cardcase')).map((k) => k.key);
    expect(shown.filter((k) => gen.hide!.includes(k))).toEqual([]);
  });
});
