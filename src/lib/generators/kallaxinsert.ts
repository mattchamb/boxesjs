/**
 * Kallax insert — this port's own; boxes.py has no counterpart.
 *
 * An open-fronted shelf carcass that slides into one cube of an IKEA KALLAX,
 * or any other cubby. The carcass itself is the Storage Shelf's: the insert
 * only works out its size from the opening, less a clearance all round, and
 * spreads the shelves and bays across it in the proportions given, so a
 * three-shelf insert is "1*3" whatever the opening measures.
 *
 * IKEA quotes the cube as 33 × 33 cm inside and 39 cm deep; units vary by a
 * millimetre or two, so the opening is a parameter to measure and type in.
 *
 * IKEA's own inserts are screwed through their sides into the cube, but
 * reports have the cube's holes often not lining up, and the screws leave
 * holes behind. So by default this is a snug fit with no fixings, and both
 * fixings are optional: screw holes in the side walls, and a front frame
 * that overlaps the cube's front edges, stopping the insert going in too far
 * and hiding the gap. The frame is finger-jointed onto the sides, bottom and
 * top; the shelves and dividers butt against its back.
 *
 * Any level can hold drawers instead: one per bay, each an open-topped
 * finger-jointed box riding on the shelf or floor below it, so no runners are
 * needed. A drawer's front is flush with the front of the insert (the frame's
 * face, when there is one, since the frame's opening is the whole inside).
 */
import type { BoxesConfig } from '../boxes';
import { FingerHoleEdge, FingerHoleEdgeSettings } from '../edges/fingerhole';
import { parseSections } from '../params/sections';
import type { ParamValues } from '../params/schema';
import { StorageShelf } from './storageshelf';
import { b, n, s, type GeneratorDef } from './types';

export interface KallaxInsertOptions {
  openingW: number;
  openingH: number;
  /** Overall, front of the frame (when there is one) to the back. */
  depth: number;
  /** Gap on each side, taken off both the width and the height. */
  clearance: number;
  /** Relative shelf heights, bottom to top. */
  sh: number[];
  /** Relative bay widths, left to right. */
  sy: number[];
  topClosed: boolean;
  retainer: number;
  /** How far the front frame overlaps the opening's edges; 0 for none. */
  flange: number;
  screwHoles: boolean;
  screwD: number;
  /** Above the outside bottom of the insert. */
  screwHeight: number;
  /** From the front and back ends of the carcass. */
  screwInset: number;
  /** Levels holding drawers, counted from 1 at the bottom. */
  drawerLevels: number[];
  /** As typed, to warn when it cannot be read. */
  drawerLevelsText: string;
  /** Gap each side of a drawer, and above it. */
  drawerPlay: number;
  /** Gap left between a drawer's back and the carcass's back. */
  drawerBackGap: number;
  pull: Pull;
  pullWidth: number;
  /** A hole's height, or a scoop's depth. */
  pullHeight: number;
}

export type Pull = 'hole' | 'scoop' | 'none';

/** Drawer levels as typed: whole numbers separated by spaces or commas. Null when unreadable. */
export function parseLevels(text: string): number[] | null {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  const out: number[] = [];
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return null;
    const v = Number(p);
    if (!out.includes(v)) out.push(v);
  }
  return out.sort((a, b) => a - b);
}

/**
 * A drawer's outside size in a bay `width` wide and a level `height` tall
 * (both clear), on a carcass `depth` deep from the drawer's front face to the
 * back panel.
 */
export function drawerSize(width: number, height: number, depth: number, play: number, backGap: number): {
  w: number;
  h: number;
  d: number;
} {
  // It sits on the shelf below, so the height loses only the gap above it.
  return { w: width - 2 * play, h: height - play, d: depth - backGap };
}

/**
 * The insert's outside size, and the shelf heights and bay widths scaled to
 * fill it. Storage Shelf's outside measurements take the walls out of these
 * in proportion, so the carcass comes out exactly this size.
 */
export function kallaxLayout(o: Pick<KallaxInsertOptions, 'openingW' | 'openingH' | 'clearance' | 'sh' | 'sy'>): {
  outerW: number;
  outerH: number;
  sy: number[];
  sh: number[];
} {
  const outerW = o.openingW - 2 * o.clearance;
  const outerH = o.openingH - 2 * o.clearance;
  const fill = (rel: number[], total: number) => {
    const parts = rel.length ? rel : [1];
    const sum = parts.reduce((a, v) => a + v, 0);
    return parts.map((v) => (sum > 0 ? (v * total) / sum : total / parts.length));
  };
  return { outerW, outerH, sy: fill(o.sy, outerW), sh: fill(o.sh, outerH) };
}

class KallaxInsert extends StorageShelf {
  constructor(
    private k: KallaxInsertOptions,
    config: Partial<BoxesConfig>,
  ) {
    const framed = k.flange > 0;
    super(
      {
        x: k.depth,
        sy: kallaxLayout(k).sy,
        sh: kallaxLayout(k).sh,
        outside: true,
        // A floor in finger holes keeps the bottom flat: no feet to catch.
        bottomEdge: 'h',
        topEdge: k.topClosed ? 'f' : 'e',
        // The frame's bottom rail is the lowest level's lip, and a retainer
        // would need the fingers the frame takes.
        // Drawers would have to lift over a retainer.
        retainer: framed || k.drawerLevels.length ? 0 : k.retainer,
        retainerHoleEdge: false,
        wedged: false,
        bolted: false,
        frontEdge: framed ? 'f' : 'e',
      },
      config,
    );
    if (k.screwHoles) this.sideWallExtras = (isLeft) => this.screwHoles(isLeft);
  }

  private get layout() {
    return kallaxLayout(this.k);
  }

  private get bottomWidth(): number {
    return this.getEdge('h').startWidth();
  }

  private get innerHeight(): number {
    return this.sh.reduce((a, v) => a + v, 0) + this.thickness * (this.sh.length - 1);
  }

  /** Centre lines of the shelves, up from the floor's top. */
  private shelfLines(): number[] {
    const t = this.thickness;
    const lines: number[] = [];
    let pos = -0.5 * t;
    for (const h of this.sh.slice(0, -1)) {
      pos += h + t;
      lines.push(pos);
    }
    return lines;
  }

  /**
   * Hole centres along a side wall's inner depth, measured from its front:
   * the inset is from the carcass's outside ends, past the joints there.
   */
  private screwPositions(): [number, number] {
    // How far each end's joint reaches past the inner depth: what
    // rectangularWall adds to the wall's width for it.
    const frontW = this.getEdge(this.front).spacing();
    const backW = this.getEdge('F').spacing();
    return [this.k.screwInset - frontW, this.x - (this.k.screwInset - backW)];
  }

  private screwHoles(isLeft: boolean): void {
    const y = this.k.screwHeight - this.bottomWidth;
    const [a, b] = this.screwPositions();
    // The left wall's front is at x = 0; the right wall is drawn the other way round.
    for (const x of isLeft ? [a, b] : [this.x - a, this.x - b]) this.hole(x, y, 0, this.k.screwD);
  }

  private checkFit(): void {
    const t = this.thickness;
    const k = this.k;
    if (parseLevels(k.drawerLevelsText) === null) {
      this.warn('Drawer levels should be whole numbers, like 1 2.', 'drawer_levels');
    }
    if (k.clearance < 0) this.warn('A negative clearance makes the insert bigger than the opening.', 'clearance');
    if (this.sh.some((h) => h < 3 * t)) {
      this.warn('A level has less than three thicknesses of clear height. Use fewer levels or change their proportions.', 'sh');
    }
    if (this.sy.some((w) => w < 3 * t)) {
      this.warn('A bay has less than three thicknesses of clear width. Use fewer bays or change their proportions.', 'sy');
    }
    if (k.screwHoles) {
      const y = k.screwHeight - this.bottomWidth;
      const r = k.screwD / 2;
      if (y - r < 0 || y + r > this.innerHeight) {
        this.warn('The screw holes are below the floor or above the top. Put them where the side walls are clear.', 'screw_height');
      } else if (this.shelfLines().some((p) => Math.abs(p - y) < r + t / 2)) {
        this.warn('The screw holes cut into a shelf’s slots. Move them up or down.', 'screw_height');
      }
      const [a, bk] = this.screwPositions();
      if (a - r < 0 || bk + r > this.x) {
        this.warn('The screw holes cut into the joints at the ends of the side walls. Move them in.', 'screw_inset');
      } else if (bk - a < 2 * r) {
        this.warn('The front and back screw holes meet. Move them nearer the ends.', 'screw_inset');
      }
    }
  }

  /**
   * A ring that covers the cube's front edges, finger-jointed onto the front
   * edges of the sides, bottom and top. Their positions come from the same
   * edges Storage Shelf draws: the floor sits up by the finger-hole edge's
   * lip, the top is flush with the sides.
   */
  private frontFrame(): void {
    const t = this.thickness;
    const f = this.k.flange;
    const { outerW, outerH } = this.layout;
    const innerW = this.sy.reduce((a, v) => a + v, 0) + t * (this.sy.length - 1);
    const h = this.innerHeight;
    const below = this.bottomWidth;
    this.rectangularWall(outerW + 2 * f, outerH + 2 * f, 'eeee', {
      callback: [
        () => {
          const x0 = f + t;
          const y0 = f + below;
          this.rectangularHole(x0, y0, innerW, h, 0, false, false);
          this.fingerHolesAt(f + t / 2, y0, h, 90);
          this.fingerHolesAt(f + outerW - t / 2, y0, h, 90);
          this.fingerHolesAt(x0, f + below - t / 2, innerW, 0);
          if (this.k.topClosed) this.fingerHolesAt(x0, y0 + h + t / 2, innerW, 0);
        },
      ],
      move: 'up',
      label: 'front frame',
    });
  }

  /**
   * One open-topped drawer: the floor and sides fit inside the front and back,
   * which run the full width, as in an Open Box.
   */
  private drawer(w: number, h: number, d: number, name: string): void {
    const t = this.thickness;
    const k = this.k;
    const xi = w - 2 * t;
    const yi = d - 2 * t;
    const hi = h - t;
    let top: 'e' | FingerHoleEdge = 'e';
    let pullHole: (() => void) | null = null;
    if (k.pull === 'scoop') {
      const fh = new FingerHoleEdgeSettings(t, true, {
        absolute_width: k.pullWidth,
        relative_width: 0,
        absolute_depth: k.pullHeight,
        relative_depth: 0,
      });
      fh.wallheight = hi;
      top = new FingerHoleEdge(this, fh);
    } else if (k.pull === 'hole') {
      // A rounded slot near the top, where a hand lifts as it pulls.
      const pw = Math.min(k.pullWidth, xi - 2 * t);
      const ph = Math.min(k.pullHeight, hi - 2 * t);
      if (pw > 0 && ph > 0) {
        const cy = hi - Math.max(t, Math.min(10, (hi - ph) / 2)) - ph / 2;
        pullHole = () => this.rectangularHole(xi / 2, cy, pw, ph, ph / 2);
      }
    }
    // One row per drawer, so its parts read together.
    this.savedContext(() => {
      this.rectangularWall(xi, hi, ['F', 'F', top, 'F'], { callback: [pullHole], move: 'right', label: `${name} front` });
      this.rectangularWall(xi, hi, 'FFeF', { move: 'right', label: `${name} back` });
      this.rectangularWall(yi, hi, 'Ffef', { move: 'right', label: `${name} left` });
      this.rectangularWall(yi, hi, 'Ffef', { move: 'right', label: `${name} right` });
      this.rectangularWall(xi, yi, 'ffff', { move: 'right', label: `${name} bottom` });
    });
    // Up past the row: as tall as the floor, or the walls if they are taller.
    this.rectangularWall(xi, Math.max(yi, hi), 'ffff', { move: 'up only' });
  }

  private drawers(): void {
    const t = this.thickness;
    const k = this.k;
    const levels = k.drawerLevels;
    if (!levels.length) return;
    if (levels.some((l) => l < 1 || l > this.sh.length)) {
      this.warn(`Drawer levels are counted from 1 at the bottom, up to ${this.sh.length}.`, 'drawer_levels');
    }
    // The front is flush with the insert's front face, frame or no frame.
    const depth = this.x + this.getEdge(this.front).spacing();
    let tooSmall = false;
    for (const level of levels) {
      const height = this.sh[level - 1];
      if (height === undefined) continue;
      this.sy.forEach((width, i) => {
        const size = drawerSize(width, height, depth, k.drawerPlay, k.drawerBackGap);
        if (size.w < 4 * t || size.h < 3 * t || size.d < 4 * t) {
          tooSmall = true;
          return;
        }
        const name = this.sy.length > 1 ? `drawer ${level}.${i + 1}` : `drawer ${level}`;
        this.drawer(size.w, size.h, size.d, name);
      });
    }
    if (tooSmall) {
      this.warn('Some drawers are too small to make and are left out. Give their levels or bays more room.', 'drawer_levels');
    }
    if (k.pull !== 'none' && k.pullHeight > Math.min(...levels.map((l) => this.sh[l - 1] ?? Infinity)) - k.drawerPlay - 3 * t) {
      this.warn('The pull is taller than the lowest drawer can take, so it is cut smaller there.', 'pull_height');
    }
  }

  override render(): void {
    super.render();
    this.checkFit();
    if (this.k.flange > 0) this.frontFrame();
    this.drawers();
  }
}

const drawersOn = (v: ParamValues) => typeof v['drawer_levels'] === 'string' && v['drawer_levels'].trim() !== '';
const screwsOn = (v: ParamValues) => v['screw_holes'] === true;

export const kallaxInsert: GeneratorDef = {
  meta: {
    id: 'kallaxinsert',
    name: 'Kallax Insert',
    group: 'Shelf',
    summary: 'Shelf insert sized to slide into a KALLAX cube or any cubby',
    description:
      'An open-fronted shelf carcass sized from the opening it goes in, less a ' +
      'clearance all round. Shelves and bays are given as proportions, so ' +
      '"1*3" is three equal levels whatever the opening. Defaults fit one cube ' +
      'of an IKEA KALLAX (33 × 33 cm, 39 cm deep): measure yours, as units ' +
      'vary. It can be a snug fit, screwed through its sides, or held by a ' +
      'front frame that overlaps the cube’s edges.',
  },
  // Shelves and dividers are short walls next to a deep carcass; as in the
  // Storage Shelf, the standard edge margin would leave some with no fingers.
  paramDefaults: { fj_surroundingspaces: 0.5 },
  params: [
    {
      key: 'opening_w',
      kind: 'length',
      label: 'Opening width',
      unit: 'mm',
      default: 330,
      min: 50,
      max: 1000,
      step: 0.5,
      group: 'dimensions',
      help: 'Inside width of the cube. A KALLAX cube is about 330: measure yours.',
    },
    {
      key: 'opening_h',
      kind: 'length',
      label: 'Opening height',
      unit: 'mm',
      default: 330,
      min: 50,
      max: 1000,
      step: 0.5,
      group: 'dimensions',
      help: 'Inside height of the cube. A KALLAX cube is about 330: measure yours.',
    },
    {
      key: 'depth',
      kind: 'length',
      label: 'Insert depth',
      unit: 'mm',
      default: 380,
      min: 50,
      max: 1000,
      step: 1,
      group: 'dimensions',
      help: 'Front to back, frame included. A KALLAX is 390 deep and open at the back.',
    },
    {
      key: 'clearance',
      kind: 'length',
      label: 'Clearance',
      unit: 'mm',
      default: 1.5,
      min: -2,
      max: 20,
      step: 0.1,
      group: 'dimensions',
      help: 'Gap on each side, taken off the width and the height.',
    },
    {
      key: 'sh',
      kind: 'sections',
      label: 'Shelf proportions, bottom to top',
      default: '1*3',
      group: 'dimensions',
      itemLabel: 'level',
      relative: true,
      help: 'Relative heights: 1*3 is three equal levels, 2:1 makes the bottom level twice the top.',
    },
    {
      key: 'sy',
      kind: 'sections',
      label: 'Bay proportions, left to right',
      default: '1',
      group: 'dimensions',
      itemLabel: 'bay',
      relative: true,
      help: 'Relative widths: 1 is one bay, 1*2 adds a divider down the middle.',
    },
    {
      key: 'retainer',
      kind: 'length',
      label: 'Retainer height',
      unit: 'mm',
      default: 0,
      min: 0,
      max: 200,
      step: 1,
      group: 'dimensions',
      help: 'A lip across the front of every level. 0 leaves the fronts fully open.',
      showIf: (v) => !(Number(v['flange']) > 0) && !drawersOn(v),
    },
    {
      key: 'drawer_levels',
      kind: 'text',
      label: 'Drawer levels',
      default: '',
      group: 'dimensions',
      placeholder: 'e.g. 1 2',
      help: 'Levels that hold drawers instead of open shelves, counted from 1 at the bottom. One drawer per bay, each riding on the shelf below it.',
    },
    {
      key: 'pull',
      kind: 'enum',
      label: 'Drawer pull',
      default: 'hole',
      choices: [
        { value: 'hole', label: 'Hand hole', help: 'A rounded slot near the top of the front.' },
        { value: 'scoop', label: 'Scoop', help: 'A notch cut down from the top of the front.' },
        { value: 'none', label: 'None', help: 'Add your own knob or handle.' },
      ],
      group: 'dimensions',
      section: 'Drawers',
      showIf: drawersOn,
    },
    {
      key: 'pull_width',
      kind: 'length',
      label: 'Pull width',
      unit: 'mm',
      default: 60,
      min: 10,
      max: 300,
      step: 1,
      group: 'dimensions',
      section: 'Drawers',
      showIf: (v) => drawersOn(v) && v['pull'] !== 'none',
    },
    {
      key: 'pull_height',
      kind: 'length',
      label: 'Pull height',
      unit: 'mm',
      default: 20,
      min: 5,
      max: 200,
      step: 1,
      group: 'dimensions',
      section: 'Drawers',
      help: 'The hole’s height, or how deep the scoop cuts down.',
      showIf: (v) => drawersOn(v) && v['pull'] !== 'none',
    },
    {
      key: 'drawer_play',
      kind: 'length',
      label: 'Drawer play',
      unit: 'mm',
      default: 1,
      min: 0,
      max: 10,
      step: 0.1,
      group: 'dimensions',
      section: 'Drawers',
      help: 'Gap each side of a drawer and above it.',
      showIf: drawersOn,
    },
    {
      key: 'drawer_back_gap',
      kind: 'length',
      label: 'Gap behind drawers',
      unit: 'mm',
      default: 2,
      min: 0,
      max: 200,
      step: 0.5,
      group: 'dimensions',
      section: 'Drawers',
      help: 'Left between the back of a drawer and the back of the insert, so it shuts flush.',
      showIf: drawersOn,
    },
    {
      key: 'top_closed',
      kind: 'bool',
      label: 'Top panel',
      default: true,
      group: 'top',
      help: 'Closes the top, which keeps a glued carcass square and stiff.',
    },
    {
      key: 'flange',
      kind: 'length',
      label: 'Front frame overlap',
      unit: 'mm',
      default: 0,
      min: 0,
      max: 100,
      step: 0.5,
      group: 'dimensions',
      section: 'Fixing',
      help: 'A frame on the front that overlaps the opening’s edges by this much. 0 for no frame.',
    },
    {
      key: 'screw_holes',
      kind: 'bool',
      label: 'Screw holes in the sides',
      default: false,
      group: 'dimensions',
      section: 'Fixing',
      help: 'Two holes in each side wall, for screws into the sides of the cube.',
    },
    {
      key: 'screw_d',
      kind: 'length',
      label: 'Screw hole diameter',
      unit: 'mm',
      default: 4,
      min: 1,
      max: 10,
      step: 0.1,
      group: 'dimensions',
      section: 'Fixing',
      showIf: screwsOn,
    },
    {
      key: 'screw_height',
      kind: 'length',
      label: 'Screw hole height',
      unit: 'mm',
      default: 30,
      min: 0,
      max: 1000,
      step: 0.5,
      group: 'dimensions',
      section: 'Fixing',
      help: 'Above the outside bottom of the insert.',
      showIf: screwsOn,
    },
    {
      key: 'screw_inset',
      kind: 'length',
      label: 'Screw hole inset',
      unit: 'mm',
      default: 40,
      min: 5,
      max: 500,
      step: 0.5,
      group: 'dimensions',
      section: 'Fixing',
      help: 'From the front and the back of the carcass.',
      showIf: screwsOn,
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new KallaxInsert(
      {
        openingW: n(v, 'opening_w', 330),
        openingH: n(v, 'opening_h', 330),
        depth: n(v, 'depth', 380),
        clearance: n(v, 'clearance', 1.5),
        sh: parseSections(s(v, 'sh', '1*3')),
        sy: parseSections(s(v, 'sy', '1')),
        topClosed: b(v, 'top_closed', true),
        retainer: n(v, 'retainer', 0),
        flange: n(v, 'flange', 0),
        screwHoles: b(v, 'screw_holes', false),
        screwD: n(v, 'screw_d', 4),
        screwHeight: n(v, 'screw_height', 30),
        screwInset: n(v, 'screw_inset', 40),
        // Unreadable levels are flagged by checkFit, so draw no drawers then.
        drawerLevels: parseLevels(s(v, 'drawer_levels', '')) ?? [],
        drawerLevelsText: s(v, 'drawer_levels', ''),
        drawerPlay: n(v, 'drawer_play', 1),
        drawerBackGap: n(v, 'drawer_back_gap', 2),
        pull: s(v, 'pull', 'hole') as Pull,
        pullWidth: n(v, 'pull_width', 60),
        pullHeight: n(v, 'pull_height', 20),
      },
      config,
    ),
};
