/**
 * Tiered stand — this port's own; boxes.py has no counterpart.
 *
 * A display riser built from stacked tiers. Each tier is a box turned upside
 * down: a top and four walls, open underneath. The bottom tier stands on its
 * walls' plain edges. Every tier above has finger tabs along the bottom of its
 * walls, which drop into finger-hole slots in the top of the tier below. Dry,
 * the tiers lift off, so the base can be used alone or with fewer levels;
 * glued, the stand is one piece. The joint is the same either way.
 *
 * A tier cannot sit flush with the edge of the one below. Its walls' tabs need
 * slots, and a slot needs a web of material between it and the top's own
 * finger joint, so a tier's outer face is at least two thicknesses in from
 * the outer face below (`minLedge`). A "flush" side therefore shows that small
 * lip, and a step narrower than it is widened to it, with a warning.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { parseSections } from '../params/sections';
import type { ParamValues } from '../params/schema';
import { b, n, s, type GeneratorDef } from './types';

export type AlignX = 'centre' | 'left' | 'right';
export type AlignY = 'centre' | 'back';

export interface TieredStandOptions {
  /** Base footprint, outside unless `outside` is off. */
  x: number;
  y: number;
  /** Height of each tier, bottom to top. */
  heights: number[];
  /** Ledge left showing beside each tier, on a side that steps. */
  stepX: number;
  stepY: number;
  alignX: AlignX;
  alignY: AlignY;
  outside: boolean;
  /** Slots in the top tier for one more tier of the next size. */
  spareSlots: boolean;
}

/** One tier's outside footprint and height, and where it sits on the tier below. */
export interface Tier {
  /** Outside width, depth and visible height. */
  w: number;
  d: number;
  h: number;
  /** Outside face to outside face, from the left and front of the tier below. */
  left: number;
  front: number;
}

/** The narrowest ledge that leaves a web of material outside a tier's slots. */
export const minLedge = (t: number) => 2 * t;

/**
 * Left and right (or front and back) ledges for an axis. The aligned side
 * takes the minimum; a centred tier shows the step on both sides.
 */
function ledges(align: AlignX | AlignY, step: number, min: number): [number, number] {
  const s = Math.max(step, min);
  if (align === 'left') return [min, s];
  // The second ledge is the back one in y.
  if (align === 'right' || align === 'back') return [s, min];
  return [s, s];
}

/**
 * Every tier's footprint, from the base up, in outside measurements. Stops
 * before a tier too small to have room inside its walls, and says so.
 */
export function tierLayout(
  o: Pick<TieredStandOptions, 'x' | 'y' | 'heights' | 'stepX' | 'stepY' | 'alignX' | 'alignY'>,
  t: number,
  extra = 0,
): { tiers: Tier[]; truncated: boolean } {
  const min = minLedge(t);
  const [l, r] = ledges(o.alignX, o.stepX, min);
  // Front comes first in the plate's frame, back second.
  const [f, k] = ledges(o.alignY, o.stepY, min);
  const tiers: Tier[] = [];
  const count = o.heights.length + extra;
  for (let i = 0; i < count; i++) {
    const h = o.heights[i] ?? 0;
    const prev = tiers[i - 1];
    const tier: Tier = prev
      ? { w: prev.w - l - r, d: prev.d - f - k, h, left: l, front: f }
      : { w: o.x, d: o.y, h, left: 0, front: 0 };
    // A tier needs some inside between its walls, or there is no top to slot into.
    if (tier.w - 2 * t < 2 * t || tier.d - 2 * t < 2 * t) return { tiers, truncated: true };
    tiers.push(tier);
  }
  return { tiers, truncated: false };
}

export class TieredStand extends Boxes {
  constructor(
    private o: TieredStandOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const t = this.thickness;
    const o = this.o;
    // Everything below works in outside measurements; inside ones are the
    // walls' thickness away: the x walls cover the corners, the top's
    // finger joint stands on the walls.
    const opts = o.outside
      ? o
      : { ...o, x: o.x + 2 * t, y: o.y + 2 * t, heights: o.heights.map((h) => h + t) };

    if (o.heights.length === 0) {
      this.warn('Give at least one tier height.', 'heights');
      return;
    }
    if (o.heights.some((h) => !(h > t))) {
      this.warn(`Every tier must be taller than the material (${t} mm).`, 'heights');
      return;
    }
    const min = minLedge(t);
    if (o.stepX < min) this.warn(`Steps narrower than ${min} mm (twice the material) are widened to it, to leave room for the slots.`, 'step_x');
    if (o.stepY < min) this.warn(`Steps narrower than ${min} mm (twice the material) are widened to it, to leave room for the slots.`, 'step_y');

    const { tiers, truncated } = tierLayout(opts, t);
    if (truncated) {
      this.warn(
        `Only ${tiers.length} of ${o.heights.length} tiers fit: the next would have no room inside its walls. Use smaller steps or a bigger base.`,
        'heights',
      );
    }
    let spare: Tier | undefined;
    if (o.spareSlots) {
      const more = tierLayout(opts, t, 1);
      spare = more.truncated ? undefined : more.tiers[tiers.length];
      if (!spare) this.warn('There is no room on the top tier for another one, so it has no spare slots.', 'spare_slots');
    }

    tiers.forEach((tier, i) => {
      const above = tiers[i + 1] ?? (i === tiers.length - 1 ? spare : undefined);
      this.drawTier(tier, i, above);
    });
  }

  /**
   * One tier, as a column: top, then the four walls. Its walls' bottom edge
   * is plain on the base and tabbed on every tier above.
   */
  private drawTier(tier: Tier, i: number, above: Tier | undefined): void {
    const t = this.thickness;
    const x = tier.w - 2 * t;
    const y = tier.d - 2 * t;
    const h = tier.h - t;
    const name = `Tier ${i + 1}`;
    const bottom = i === 0 ? 'e' : 'f';

    const slots = above ? () => this.slotsFor(above) : null;

    this.ctx.save();
    this.rectangularWall(x, y, 'ffff', { callback: [slots], move: 'up', label: `${name} top` });
    this.rectangularWall(x, h, [bottom, 'F', 'F', 'F'], { move: 'up', label: `${name} front` });
    this.rectangularWall(x, h, [bottom, 'F', 'F', 'F'], { move: 'up', label: `${name} back` });
    this.rectangularWall(y, h, [bottom, 'f', 'F', 'f'], { move: 'up', label: `${name} left` });
    this.rectangularWall(y, h, [bottom, 'f', 'F', 'f'], { move: 'up', label: `${name} right` });
    this.ctx.restore();
    // Step past the column's widest part.
    this.rectangularWall(Math.max(x, y), h, 'FFFF', { move: 'right only' });
  }

  /**
   * Finger holes in a top, in its frame (origin at the inside corner, front
   * edge along x), for the walls of the tier standing on it. Each row of holes
   * is on the centre line of the wall it takes; the front and back walls span
   * the tier's inside width, the side walls its inside depth between them.
   */
  private slotsFor(tier: Tier): void {
    const t = this.thickness;
    const x = tier.w - 2 * t;
    const y = tier.d - 2 * t;
    // The upper tier's outside face is `left` from ours, which is `t` outside
    // our top's frame, so its inside face is at `left` in that frame.
    const x0 = tier.left;
    const y0 = tier.front;
    this.fingerHolesAt(x0, y0 - t / 2, x, 0);
    this.fingerHolesAt(x0, y0 + y + t / 2, x, 0);
    this.fingerHolesAt(x0 - t / 2, y0, y, 90);
    this.fingerHolesAt(x0 + x + t / 2, y0, y, 90);
  }
}

export const tieredStand: GeneratorDef = {
  meta: {
    id: 'tieredstand',
    name: 'Tiered Stand',
    group: 'Misc',
    summary: 'Stepped display riser of stacked, upside-down boxes',
    description:
      'A display stand or podium in tiers. Each tier is a box turned upside down, ' +
      'open underneath; every tier above the base has tabs along the bottom of its ' +
      'walls that drop into slots in the top of the tier below. Fitted dry, the ' +
      'tiers lift off, so you can show the base alone or add levels later; glue ' +
      'them for a single piece. Tiers can be centred, set to the back like steps, ' +
      'or set to one side. A tier always sits at least twice the material in from ' +
      'the edge below, to leave room for its slots.',
    thumbnail: { heights: '60:45:30', align_y: 'back' },
  },
  params: [
    { key: 'x', kind: 'length', label: 'Base width', unit: 'mm', default: 300, min: 30, max: 1500, step: 1, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Base depth', unit: 'mm', default: 200, min: 30, max: 1500, step: 1, group: 'dimensions' },
    {
      key: 'heights',
      kind: 'sections',
      label: 'Tier heights, bottom to top',
      default: '100:70:40',
      group: 'dimensions',
      itemLabel: 'tier',
      help: 'Height of each tier above the one below. One number per tier: 100:70:40 is three tiers.',
    },
    {
      key: 'step_x',
      kind: 'length',
      label: 'Side step',
      unit: 'mm',
      default: 30,
      min: 0,
      max: 500,
      step: 1,
      group: 'dimensions',
      help: 'Ledge left showing on the left and right of each tier, on the sides that step.',
    },
    {
      key: 'step_y',
      kind: 'length',
      label: 'Front step',
      unit: 'mm',
      default: 30,
      min: 0,
      max: 500,
      step: 1,
      group: 'dimensions',
      help: 'Ledge left showing in front of each tier, and behind it when centred.',
    },
    {
      key: 'align_x',
      kind: 'enum',
      label: 'Side to side',
      default: 'centre',
      choices: [
        { value: 'centre', label: 'Centred', help: 'Each tier steps in on both sides.' },
        { value: 'left', label: 'Left', help: 'Tiers line up on the left and step in on the right.' },
        { value: 'right', label: 'Right', help: 'Tiers line up on the right and step in on the left.' },
      ],
      group: 'dimensions',
    },
    {
      key: 'align_y',
      kind: 'enum',
      label: 'Front to back',
      default: 'centre',
      choices: [
        { value: 'centre', label: 'Centred', help: 'Each tier steps in at the front and the back.' },
        { value: 'back', label: 'Back', help: 'Tiers line up at the back and step up from the front, like stairs.' },
      ],
      group: 'dimensions',
    },
    {
      key: 'outside',
      kind: 'bool',
      label: 'Outside measurements',
      default: true,
      group: 'dimensions',
      help: 'When on, the base size and tier heights are the finished exterior.',
    },
    {
      key: 'spare_slots',
      kind: 'bool',
      label: 'Slots for another tier',
      default: false,
      group: 'top',
      help: 'Cut slots in the top tier too, so one more tier can be added later.',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) => {
    let heights: number[];
    try {
      heights = parseSections(s(v, 'heights', '100:70:40'));
    } catch {
      heights = [];
    }
    return new TieredStand(
      {
        x: n(v, 'x', 300),
        y: n(v, 'y', 200),
        heights,
        stepX: n(v, 'step_x', 30),
        stepY: n(v, 'step_y', 30),
        alignX: s(v, 'align_x', 'centre') as AlignX,
        alignY: s(v, 'align_y', 'centre') as AlignY,
        outside: b(v, 'outside', true),
        spareSlots: b(v, 'spare_slots', false),
      },
      config,
    );
  },
};
