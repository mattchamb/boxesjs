/**
 * The `Boxes` base class, ported from boxes.py `boxes/__init__.py`.
 *
 * Everything is turtle graphics: the pen sits at the origin of a moving
 * coordinate system, `edge()` walks it forward and `corner()` turns it. Kerf
 * compensation lives inside `corner()` — every turn is drawn as an arc whose
 * radius is offset by half the beam width, so the cut line lands on the true
 * outline and parts come out at their nominal size.
 *
 * Generators subclass this and implement `render()`.
 */
import type { ChartData } from './chart';
import { Context, Surface, type FontStyle, type InnerCorners, type TextAlign } from './geom/context';
import { Extents } from './geom/extents';
import { ANNOTATIONS, Color, INNER_CUT, OUTER_CUT, type RGB } from './geom/colors';
import { BaseEdge, CompoundEdge, Edge, NoopEdge, OutSetEdge, type BoltPolicy } from './edges/base';
import { FingerHoles, FingerJointSettings } from './edges/fingerjoint';
import { StackableSettings } from './edges/stackable';
import { DoveTailSettings } from './edges/dovetail';
import { WedgedTenonSettings, drawWedge, tenonHoles } from './edges/wedgedtenon';
import { GripSettings } from './edges/grip';
import { GroovedSettings } from './edges/grooved';
import { RoundedTriangleEdgeSettings } from './edges/roundedtriangle';
import { HandleEdgeSettings } from './edges/handle';
import { FlexEdge, FlexSettings } from './edges/flex';
import { MountingSettings } from './edges/mounting';
import { HingeSettings } from './edges/hinge';
import { ChestHingeSettings } from './edges/chesthinge';
import { CabinetHingeSettings } from './edges/cabinethinge';
import { SlideOnLidSettings } from './edges/slideonlid';
import { ClickSettings } from './edges/click';
import { GearSettings } from './edges/rack';
import { Lid, LidSettings } from './lids';
import { HexHolesSettings, type HexHoleSkip } from './hexholes';
import { Parts } from './parts';
import { Gears } from './gears';
import { kerf, type Vec } from './geom/vectors';
import { bounds as polygonBounds, containsConvex, erodeMitre, pointBuffer, ringDistance, seededRandom } from './geom/polygon';
import type { SettingsOverrides } from './edges/settings';

const DEG = Math.PI / 180;

/** Python's `%` on a positive modulus is never negative; JS's can be. */
const mod360 = (v: number): number => ((v % 360) + 360) % 360;

export type EdgeSpec = string | BaseEdge;

/**
 * One entry of a `polygonWall` border list, which alternates leg lengths and
 * corner angles. A corner may be `[angle, radius]` to sweep an arc instead of
 * turning on the spot.
 */
export type PolygonBorder = number | [number, number];
export type Callback =
  | ((n: number) => void)
  | Array<((n?: number) => void) | null | undefined>
  | null
  | undefined;

export interface BoxesConfig {
  thickness: number;
  /** Kerf compensation in mm — half the beam width. */
  burn: number;
  /** Gap between parts, in multiples of thickness. */
  spacingFactor: number;
  /** Additional flat gap between parts in mm. */
  spacingExtra: number;
  /** Draw part names on the annotation layer. */
  labels: boolean;
  /** Length of the reference rectangle; 0 disables it. */
  reference: number;
  /** Width of tabs holding parts in the sheet; 0 disables. */
  tabs: number;
  innerCorners: InnerCorners;
  debug: boolean;
  /** Per-edge-family setting overrides, keyed by family name. */
  edgeSettings: Record<string, SettingsOverrides>;
  /** `[d, d_nut, h_nut, l, l1]` for captive-nut bolts; see edges/bolts.ts. */
  bedBoltSettings?: readonly number[];
}

export const DEFAULT_CONFIG: BoxesConfig = {
  thickness: 3.0,
  burn: 0.1,
  spacingFactor: 0.5,
  spacingExtra: 0.0,
  labels: true,
  reference: 0,
  tabs: 0.0,
  innerCorners: 'loop',
  debug: false,
  edgeSettings: {},
};

/** One of the materials a design is cut from. */
export interface Stock {
  id: string;
  /** Names its layers and sheets, such as “Walls, 7 mm”. */
  name: string;
}

export abstract class Boxes {
  thickness: number;
  burn: number;
  labels: boolean;
  reference: number;
  tabs: number;
  innerCorners: InnerCorners;
  debug: boolean;
  edgeSettings: Record<string, SettingsOverrides>;

  /** Resolved gap between parts, computed in `open()`. */
  spacing = 0;
  private spacingFactor: number;
  private spacingExtra: number;

  surface!: Surface;
  ctx!: Context;
  edges: Record<string, BaseEdge> = {};
  fingerHolesObj!: FingerHoles;
  lidSettings!: LidSettings;
  lidObj!: Lid;
  hexHolesSettings!: HexHolesSettings;
  wedgedTenonSettings!: WedgedTenonSettings;
  /** Standalone part shapes; boxes.py hangs these off the box the same way. */
  parts: Parts = new Parts(this);
  /** Involute gears, likewise hung off the box as `self.gears` in boxes.py. */
  gears: Gears = new Gears(this);

  /** [d, d_nut, h_nut, l, l1] */
  bedBoltSettings: readonly number[] = [3, 5.5, 2, 20, 15];

  /** Collected non-fatal problems, surfaced next to the offending field. */
  warnings: { param?: string; message: string }[] = [];
  /** What a generator worked out for a field, such as a size left to it: not a problem, so not a warning. */
  notes: { param: string; message: string }[] = [];
  /** The materials used so far, in order, by a design that mixes them. */
  stocks: Stock[] = [];
  /** Diagrams for the panel; never drawn on the sheet. */
  charts: ChartData[] = [];

  /**
   * Set by a generator whose cuts reach into its parts — captive-nut T-slots —
   * to have each finished part checked for cuts that meet. Only the drawn
   * part knows where everything ended up, so the check runs after drawing.
   */
  partCutsCheck: { param: string; message: (parts: string[]) => string } | null = null;

  constructor(config: Partial<BoxesConfig> = {}) {
    const c = { ...DEFAULT_CONFIG, ...config };
    this.thickness = c.thickness;
    this.burn = c.burn;
    this.labels = c.labels;
    this.reference = c.reference;
    this.tabs = c.tabs;
    this.innerCorners = c.innerCorners;
    this.debug = c.debug;
    this.spacingFactor = c.spacingFactor;
    this.spacingExtra = c.spacingExtra;
    this.edgeSettings = c.edgeSettings ?? {};
    if (c.bedBoltSettings) this.bedBoltSettings = c.bedBoltSettings;
  }

  abstract render(): void;

  warn(message: string, param?: string): void {
    if (!this.warnings.some((w) => w.message === message && w.param === param)) {
      this.warnings.push({ message, param });
    }
  }

  note(message: string, param: string): void {
    if (!this.notes.some((w) => w.message === message && w.param === param)) {
      this.notes.push({ message, param });
    }
  }

  /**
   * Cut the parts that follow from `stock`, with its own kerf. Parts of
   * different stocks never share a sheet, and get layers of their own in the
   * exported file, so one file can cut a design that mixes materials.
   */
  protected useStock(stock: Stock, burn: number): void {
    if (!this.stocks.some((x) => x.id === stock.id)) this.stocks.push(stock);
    this.burn = burn;
    this.surface.stock = stock.id;
    // A part still empty was started before the change.
    if (this.surface.currentPart.pathes.length === 0) this.surface.currentPart.stock = stock.id;
  }

  // ==========================================================================
  // Lifecycle
  // ==========================================================================

  open(): void {
    if (this.ctx) return;

    this.surface = new Surface();
    this.ctx = new Context(this.surface);

    this.ctx.setLineWidth(Math.max(2 * this.burn, 0.05));
    this.setSourceColor(OUTER_CUT);

    this.spacing = 2 * this.burn + this.spacingFactor * this.thickness + this.spacingExtra;
    this.setFont('sans-serif');
    this.buildObjects();

    if (this.reference) {
      this.move(this.reference, 10, 'up', true);
      this.ctx.rectangle(0, 0, this.reference, 10);
      const caption = `${this.reference.toFixed(1)}mm, burn:${this.burn.toFixed(2)}mm`;
      if (this.reference < 80) {
        this.text(caption, this.reference + 5, 5, 0, 'middle left', 6, ANNOTATIONS);
      } else {
        this.text(caption, this.reference / 2.0, 5, 0, 'middle center', 6, ANNOTATIONS);
      }
      this.move(this.reference, 10, 'up');
      this.ctx.stroke();
    }
  }

  close(): Surface {
    this.ctx.stroke();
    return this.surface;
  }

  addPart(part: BaseEdge, name?: string): void {
    if (part.char) this.edges[part.char] = part;
    if (name) (this as unknown as Record<string, unknown>)[name] = part;
  }

  addParts(parts: BaseEdge[]): void {
    for (const p of parts) this.addPart(p);
  }

  private settingsFor(family: string): SettingsOverrides {
    return this.edgeSettings[family] ?? {};
  }

  /** Instantiate the edge families the generators can reference by character. */
  protected buildObjects(): void {
    this.edges = {};
    const t = this.thickness;

    this.addPart(new Edge(this, null));
    this.addPart(new OutSetEdge(this, null));

    new GripSettings(t, true, this.settingsFor('Grip')).edgeObjects(this);
    new GroovedSettings(t, true, this.settingsFor('Grooved')).edgeObjects(this);

    const fj = new FingerJointSettings(t, true, this.settingsFor('FingerJoint'));
    fj.edgeObjects(this);
    this.fingerHolesObj = new FingerHoles(this, fj);

    new StackableSettings(t, true, this.settingsFor('Stackable')).edgeObjects(this, 'sSšŠ', true, fj);
    new DoveTailSettings(t, true, this.settingsFor('DoveTail')).edgeObjects(this);
    // Not in boxes.py; see edges/wedgedtenon.ts. `w`/`W` are unused upstream.
    this.wedgedTenonSettings = new WedgedTenonSettings(t, true, this.settingsFor('WedgedTenon'));
    this.wedgedTenonSettings.edgeObjects(this);
    new RoundedTriangleEdgeSettings(t, true, this.settingsFor('RoundedTriangleEdge')).edgeObjects(this);
    new MountingSettings(t, true, this.settingsFor('Mounting')).edgeObjects(this);
    new HandleEdgeSettings(t, true, this.settingsFor('HandleEdge')).edgeObjects(this);
    this.addPart(new FlexEdge(this, new FlexSettings(t, true, this.settingsFor('Flex'))));
    // Hinges
    new HingeSettings(t, true, this.settingsFor('Hinge')).edgeObjects(this);
    new ChestHingeSettings(t, true, this.settingsFor('ChestHinge')).edgeObjects(this);
    new CabinetHingeSettings(t, true, this.settingsFor('CabinetHinge')).edgeObjects(this);
    // Slide-on and click-on lids
    new SlideOnLidSettings(t, true, this.settingsFor('SlideOnLid')).edgeObjects(this);
    new ClickSettings(t, true, this.settingsFor('Click')).edgeObjects(this);
    // boxes.py registers the rack edge under the settings name "Gear".
    new GearSettings(t, true, this.settingsFor('Gear')).edgeObjects(this);

    this.lidSettings = new LidSettings(t, true, this.settingsFor('Lid'));
    this.lidObj = new Lid(this, this.lidSettings);

    this.hexHolesSettings = new HexHolesSettings(t, true, this.settingsFor('HexHoles'));
  }

  /** Draw the configured lid. Returns false when the lid style is "none". */
  lid(x: number, y: number, edge?: string): boolean {
    return this.lidObj.call(x, y, edge);
  }

  /** Resolve an edge character (or an edge object) to an edge object. */
  getEdge(e: EdgeSpec): BaseEdge {
    if (typeof e !== 'string') return e;
    const found = this.edges[e];
    if (!found) throw new Error(`Unknown edge type: '${e}'`);
    return found;
  }

  makeCompoundEdge(types: EdgeSpec[], lengths: number[]): CompoundEdge {
    return new CompoundEdge(this, types.map((t) => this.getEdge(t)), lengths);
  }

  makeNoopEdge(margin = 0): NoopEdge {
    return new NoopEdge(this, margin);
  }

  // ==========================================================================
  // Context helpers
  // ==========================================================================

  /** Run `fn` with the transform saved and restored around it. */
  savedContext(fn: () => void): void {
    this.ctx.save();
    try {
      fn();
    } finally {
      this.ctx.restore();
    }
  }

  /** Python's `@restore` decorator: run, restore, then reset to the origin. */
  protected withRestore(fn: () => void): void {
    this.savedContext(fn);
    this.ctx.moveTo(0, 0);
  }

  /** Python's `@holeCol` decorator: draw in the inner-cut colour. */
  protected withHoleColor(color: RGB | undefined, fn: () => void): void {
    this.ctx.stroke();
    this.savedContext(() => {
      this.setSourceColor(color ?? INNER_CUT);
      fn();
      this.ctx.stroke();
    });
  }

  setSourceColor(color: RGB): void {
    this.ctx.setSourceRGB(color);
  }

  setFont(style: FontStyle, bold = false, italic = false): void {
    this.ctx.setFont(style, bold, italic);
  }

  getEntry<T>(param: T | T[] | null | undefined, idx: number): T | null {
    if (Array.isArray(param)) return idx < param.length ? (param[idx] as T) : null;
    return (param ?? null) as T | null;
  }

  /**
   * Invoke a part callback at a position on the part.
   * Callbacks are how generators punch holes into otherwise generic walls.
   */
  cc(callback: Callback, number: number, x = 0.0, y?: number, a = 0.0): void {
    if (y === undefined) y = this.burn;

    let fn: ((n?: number) => void) | null | undefined;
    let num: number | null = number;

    if (Array.isArray(callback)) {
      fn = callback[number];
      num = null;
    } else {
      fn = callback as ((n?: number) => void) | null | undefined;
    }

    if (typeof fn === 'function') {
      const f = fn;
      this.savedContext(() => {
        this.moveTo(x, y, a);
        if (num === null) f();
        else f(num);
      });
      this.ctx.moveTo(0, 0);
    }
  }

  /**
   * Shrink a nominal outside measurement to the inner size, accounting for the
   * material the chosen edges consume. This is what the "outside" toggle uses.
   */
  adjustSize(l: number, e1?: EdgeSpec | boolean, e2?: EdgeSpec | boolean): number;
  adjustSize(l: number[], e1?: EdgeSpec | boolean, e2?: EdgeSpec | boolean): number[];
  adjustSize(
    l: number | number[],
    e1: EdgeSpec | boolean = true,
    e2: EdgeSpec | boolean = true,
  ): number | number[] {
    const resolve = (e: EdgeSpec | boolean): BaseEdge | boolean => {
      if (typeof e === 'boolean') return e;
      const found = typeof e === 'string' ? this.edges[e] : e;
      return found ?? Boolean(e);
    };
    const r1 = resolve(e1);
    const r2 = resolve(e2);

    let total: number;
    let walls: number;
    if (Array.isArray(l)) {
      total = l.reduce((a, b) => a + b, 0);
      walls = (l.length - 1) * this.thickness;
    } else {
      total = l;
      walls = 0;
    }

    for (const r of [r1, r2]) {
      if (r instanceof BaseEdge) walls += r.startWidth() + r.margin();
      else if (r) walls += this.thickness;
    }

    if (Array.isArray(l)) {
      const factor = total > 0.0 ? (total - walls) / total : 1.0;
      return l.map((s) => s * factor);
    }
    return l - walls;
  }

  // ==========================================================================
  // Turtle graphics
  // ==========================================================================

  /**
   * Turn by `degrees`, optionally around a radius. This is where kerf
   * compensation happens: the arc radius is grown on outside turns and shrunk
   * on inside turns so the kerf falls outside the finished part.
   */
  corner(degrees: number | [number, number], radius = 0, tabs = 0): void {
    if (Array.isArray(degrees)) {
      [degrees, radius] = degrees;
    }
    const rad = degrees * DEG;

    if (tabs && this.tabs) {
      let r_: number;
      let tabrad: number;
      if (degrees > 0) {
        r_ = radius + this.burn;
        tabrad = this.tabs / Math.max(r_, 0.01);
      } else {
        r_ = radius - this.burn;
        tabrad = -this.tabs / Math.max(r_, 0.01);
      }
      const length = Math.abs(r_ * rad);
      const n = Math.min(tabs, Math.floor(length / (tabs * 3 * this.tabs)));

      if (n) {
        const l = (length - n * this.tabs) / n;
        let lang = (l / r_) / DEG;
        if (degrees < 0) lang = -lang;
        this.corner(lang / 2.0, radius);
        for (let i = 0; i < n - 1; i++) {
          this.moveArc(tabrad / DEG, r_);
          this.corner(lang, radius);
        }
        this.moveArc(tabrad / DEG, r_);
        this.corner(lang / 2.0, radius);
        return;
      }
    }

    // Break big turns into shallower arcs so the bézier approximation stays tight.
    if ((radius > 0.5 * this.burn && Math.abs(degrees) > 36) || Math.abs(degrees) > 100) {
      const steps = Math.floor(Math.abs(degrees) / 36) + 1;
      for (let i = 0; i < steps; i++) this.corner(degrees / steps, radius);
      return;
    }

    if (degrees > 0) {
      this.ctx.arc(0, radius + this.burn, radius + this.burn, -0.5 * Math.PI, rad - 0.5 * Math.PI);
    } else if (radius > this.burn) {
      this.ctx.arcNegative(0, -(radius - this.burn), radius - this.burn, 0.5 * Math.PI, rad + 0.5 * Math.PI);
    } else {
      // Inner corner tighter than the kerf: the beam rounds it for us.
      this.ctx.arcNegative(0, this.burn - radius, this.burn - radius, -0.5 * Math.PI, -0.5 * Math.PI + rad);
    }

    this.continueDirection(rad);
  }

  /** Straight line of `length` mm, optionally broken by holding tabs. */
  edge(length: number, tabs = 0): void {
    this.ctx.moveTo(0, 0);
    if (tabs && this.tabs) {
      if (this.tabs > length) {
        this.ctx.moveTo(length, 0);
      } else {
        const n = Math.min(tabs, Math.max(1, Math.floor(length / (tabs * 3 * this.tabs))));
        const l = (length - n * this.tabs) / n;
        this.ctx.lineTo(0.5 * l, 0);
        for (let i = 0; i < n - 1; i++) {
          this.ctx.moveTo((i + 0.5) * l + this.tabs, 0);
          this.ctx.lineTo((i + 0.5) * l + this.tabs + l, 0);
        }
        if (n === 1) this.ctx.moveTo((n - 0.5) * l + this.tabs, 0);
        else this.ctx.moveTo((n - 0.5) * l + 2 * this.tabs, 0);
        this.ctx.lineTo(length, 0);
      }
    } else {
      this.ctx.lineTo(length, 0);
    }
    const [cx, cy] = this.ctx.getCurrentPoint();
    this.ctx.translate(cx, cy);
  }

  /** Step sideways, perpendicular to the current heading. */
  step(out: number): void {
    if (out > 1e-5) {
      this.corner(-90);
      this.edge(out);
      this.corner(90);
    } else if (out < -1e-5) {
      this.corner(90);
      this.edge(-out);
      this.corner(-90);
    }
  }

  curveTo(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): void {
    this.ctx.curveTo(x1, y1, x2, y2, x3, y3);
    const rad = Math.atan2(y3 - y2, x3 - x2);
    this.continueDirection(rad);
  }

  /** Alternating lengths and angles. `[len, tabs]` and `[angle, radius]` pairs are allowed. */
  polyline(...args: Array<number | [number, number]>): void {
    args.forEach((arg, i) => {
      if (i % 2) {
        if (Array.isArray(arg)) this.corner(arg[0], arg[1]);
        else this.corner(arg);
      } else {
        if (Array.isArray(arg)) this.edge(arg[0], arg[1]);
        else this.edge(arg);
      }
    });
  }

  moveTo(x: number, y = 0.0, degrees = 0): void {
    this.ctx.moveTo(0, 0);
    this.ctx.translate(x, y);
    this.ctx.rotate(degrees * DEG);
    this.ctx.moveTo(0, 0);
  }

  moveArc(angle: number, r = 0.0): void {
    if (r < 0) {
      r = -r;
      angle = -angle;
    }
    const rad = angle * DEG;
    if (angle > 0) {
      this.moveTo(r * Math.sin(rad), r * (1 - Math.cos(rad)), angle);
    } else {
      this.moveTo(r * Math.sin(-rad), -r * (1 - Math.cos(-rad)), angle);
    }
  }

  private continueDirection(angle = 0): void {
    const [cx, cy] = this.ctx.getCurrentPoint();
    this.ctx.translate(cx, cy);
    this.ctx.rotate(angle);
  }

  /** Corner between two edges, allowing for how far each sits off the outline. */
  edgeCorner(edge1: EdgeSpec, edge2: EdgeSpec, angle = 90): void {
    const e1 = this.getEdge(edge1);
    const e2 = this.getEdge(edge2);
    this.edge(e2.startWidth() * Math.tan((angle / 2) * DEG));
    this.corner(angle);
    this.edge(e1.endWidth() * Math.tan((angle / 2) * DEG));
  }

  /** Note the rectangle a bolt's cut spans, for the check on drawn parts. */
  markBoltCut(x0: number, y0: number, x1: number, y1: number): void {
    this.ctx.markBoltCut([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  }

  /** Slot for a bed bolt: a keyhole that captures a nut. */
  bedBoltHole(length: number, bedBoltSettings: readonly number[] | null = null, tabs = 0): void {
    const [d, dNut, hNut, l, l1] = (bedBoltSettings ?? this.bedBoltSettings) as [
      number, number, number, number, number,
    ];
    this.markBoltCut((length - dNut) / 2, 0, (length + dNut) / 2, l);
    this.edge((length - d) / 2.0, Math.floor(tabs / 2));
    this.corner(90);
    this.edge(l1);
    this.corner(90);
    this.edge((dNut - d) / 2.0);
    this.corner(-90);
    this.edge(hNut);
    this.corner(-90);
    this.edge((dNut - d) / 2.0);
    this.corner(90);
    this.edge(l - l1 - hNut);
    this.corner(-90);
    this.edge(d);
    this.corner(-90);
    this.edge(l - l1 - hNut);
    this.corner(90);
    this.edge((dNut - d) / 2.0);
    this.corner(-90);
    this.edge(hNut);
    this.corner(-90);
    this.edge((dNut - d) / 2.0);
    this.corner(90);
    this.edge(l1);
    this.corner(90);
    this.edge((length - d) / 2.0, tabs - Math.floor(tabs / 2));
  }

  // ==========================================================================
  // Part placement
  // ==========================================================================

  /**
   * Part layout. Called twice per part: once with `before = true` to reserve
   * space and set up the transform, once after drawing to advance the cursor.
   * Returns true when the caller should skip drawing entirely.
   */
  move(x: number, y: number, where: string | null | undefined, before = false, label = ''): boolean {
    const terms = (where ?? '').split(/\s+/).filter(Boolean);
    const dontdraw = before && terms.includes('only');

    x += this.spacing;
    y += this.spacing;

    if (terms.includes('rotated')) {
      [x, y] = [y, x];
    }

    const moves: Record<string, [number, number, boolean | null]> = {
      up: [0, y, false],
      down: [0, -y, true],
      left: [-x, 0, true],
      right: [x, 0, false],
      only: [0, 0, null],
      mirror: [0, 0, null],
      upsidedown: [0, 0, null],
      rotated: [0, 0, null],
    };

    if (!before) {
      this.ctx.stroke();
      this.ctx.restore();
      if (this.labels && label) {
        this.text(label, x / 2, y / 2, 0, 'middle center', 4, ANNOTATIONS);
        this.ctx.stroke();
      }
      if (label) this.ctx.nameCurrentPart(label);
    }

    for (const term of terms) {
      const m = moves[term];
      if (!m) throw new Error(`Unknown direction: '${term}'`);
      const [mx, my, moveBeforePrint] = m;
      if (moveBeforePrint && before) {
        this.moveTo(mx, my);
      } else if ((!moveBeforePrint && !before) || dontdraw) {
        this.moveTo(mx, my);
      }
    }

    if (!dontdraw && before) {
      if (this.debug) {
        this.savedContext(() => {
          this.setSourceColor(ANNOTATIONS);
          this.ctx.rectangle(0, 0, x, y);
        });
      }
      this.ctx.save();
      if (terms.includes('rotated')) {
        this.moveTo(x, 0, 90);
        [x, y] = [y, x];
      }
      if (terms.includes('mirror')) {
        this.moveTo(x, 0);
        this.ctx.scale(-1, 1);
      }
      if (terms.includes('upsidedown')) {
        this.moveTo(0, y);
        this.ctx.scale(1, -1);
      }
      this.moveTo(this.spacing / 2.0, this.spacing / 2.0);
    }
    this.ctx.newPart();

    return dontdraw;
  }

  // ==========================================================================
  // Holes and markings
  // ==========================================================================

  /** Filled disc (drawn as a cut circle). */
  circle(x: number, y: number, r: number): void {
    this.withRestore(() => {
      const rr = r + this.burn;
      this.moveTo(x + rr, y);
      const n = 10;
      const da = (2 * Math.PI) / n;
      let a = 0;
      for (let i = 0; i < n; i++) {
        this.ctx.arc(-rr, 0, rr, a, a + da);
        a += da;
      }
      this.ctx.stroke();
    });
  }

  hole(x: number, y: number, r = 0.0, d = 0.0, tabs = 0, color?: RGB): void {
    this.withRestore(() =>
      this.withHoleColor(color, () => {
        if (!r) r = d / 2.0;
        if (r < this.burn) r = this.burn + 1e-9;
        const r_ = r - this.burn;
        this.moveTo(x + r_, y, -90);
        this.corner(-360, r, tabs);
      }),
    );
  }

  /**
   * Hole for a shaft with a flat side. `w` is the width across the flat in
   * mm; otherwise `relW` gives it as a fraction of the diameter. A flat that
   * would not cut the circle leaves a plain round hole.
   */
  dHole(
    x: number,
    y: number,
    opts: { r?: number; d?: number; w?: number; relW?: number; angle?: number },
  ): void {
    this.withRestore(() =>
      this.withHoleColor(undefined, () => {
        const { relW = 0.75, angle = 0 } = opts;
        let { r, w } = opts;
        if (r === undefined && opts.d === undefined) throw new Error('You must specify either r or d.');
        if (r === undefined) r = opts.d! / 2.0;
        if (w === undefined) w = 2.0 * r * relW;
        w -= r;
        if (r <= 0.0) return;
        if (Math.abs(w) > r) {
          this.hole(x, y, r);
          return;
        }
        const a = Math.acos(w / r) / DEG;
        this.moveTo(x, y, angle - a);
        this.moveTo(r - this.burn, 0, -90);
        this.corner(-360 + 2 * a, r);
        this.corner(-a);
        this.edge(2 * r * Math.sin(a * DEG));
      }),
    );
  }

  /**
   * Hexagonal hole for a nut, `size` across the flats: a number in mm or a
   * name from `HEX_SIZES` (`'M8'`, `'1/4'`). boxes.py's `NutHole` part, which
   * it registers as `self.nutHole`; `@restore` and `@holeCol`, like `hole`.
   */
  nutHole(size: number | string, x = 0, y = 0, angle = 0): void {
    this.withRestore(() =>
      this.withHoleColor(undefined, () => {
        const width = typeof size === 'string' ? (HEX_SIZES[size]?.[0] ?? Number(size)) : size;
        const side = width / 3 ** 0.5;
        this.moveTo(x, y, angle);
        // boxes.py turns by `angle` a second time here, so an angled nut is
        // centred off (x, y); kept, since the hole has to match upstream's.
        this.moveTo(-0.5 * side, 0.5 * width, angle);
        for (let i = 0; i < 6; i++) {
          this.edge(side);
          this.corner(-60);
        }
      }),
    );
  }

  /**
   * Draw a polyline given as points in the current coordinate system,
   * offset by the kerf. `kerfdir` 0 draws it as given (guide lines); the
   * offset comes from `kerf()` rather than the turtle, since these are not
   * built from edges and corners.
   */
  drawPoints(lines: readonly Vec[], kerfdir = 1, close = true): void {
    if (!lines.length) return;
    let pts: readonly Vec[] = lines;
    if (kerfdir !== 0) pts = kerf(lines, this.burn * kerfdir, close);

    this.savedContext(() => {
      this.ctx.moveTo(pts[0]![0], pts[0]![1]);
      for (const [x, y] of pts.slice(1)) this.ctx.lineTo(x, y);
      if (close) this.ctx.lineTo(pts[0]![0], pts[0]![1]);
    });
  }

  rectangularHole(
    x: number,
    y: number,
    dx: number,
    dy: number,
    r = 0,
    centerX = true,
    centerY = true,
    color?: RGB,
  ): void {
    this.withRestore(() =>
      this.withHoleColor(color, () => {
        r = Math.min(r, dx / 2.0, dy / 2.0);
        const xStart = centerX ? x : x + dx / 2.0;
        const yStart = centerY ? y - dy / 2.0 : y;
        this.moveTo(xStart, yStart + this.burn, 180);
        // Start on an edge so inner-corner handling has a straight run to work with.
        this.edge(dx / 2.0 - r);
        for (const d of [dy, dx, dy, dx / 2.0 + r]) {
          this.corner(-90, r);
          this.edge(d - 2 * r);
        }
      }),
    );
  }

  regularPolygonHole(
    x: number,
    y: number,
    r = 0.0,
    d = 0.0,
    n = 6,
    a = 0.0,
    tabs = 0,
    cornerRadius = 0.0,
    color?: RGB,
  ): void {
    this.withRestore(() =>
      this.withHoleColor(color, () => {
        if (!r) r = d / 2.0;
        if (n === 0) {
          this.hole(x, y, r, 0, tabs);
          return;
        }
        if (r < this.burn) r = this.burn + 1e-9;
        const r_ = r - this.burn;
        if (cornerRadius < this.burn) cornerRadius = this.burn;
        const cr_ = cornerRadius - this.burn;

        const sideLength = 2 * r_ * Math.sin(Math.PI / n);
        const s = Math.sqrt(2 * cr_ ** 2 * (1 - Math.cos((2 * Math.PI) / n)));
        const b = (Math.sin(Math.PI / n) / Math.sin((2 * Math.PI) / n)) * s;
        const flatSideLength = sideLength - 2 * b;

        this.moveTo(x, y, a);
        this.moveTo(r_, 0, 90 + 180 / n);
        this.moveTo(b, 0, 0);
        for (let i = 0; i < n; i++) {
          this.edge(flatSideLength);
          this.corner(360 / n, cr_);
        }
      }),
    );
  }

  /**
   * Pear-shaped hole to hang a part on a screw: a head-sized opening that
   * narrows to a shaft-sized slot. Total height is 1.5 * dShaft + dHead.
   */
  mountingHole(x: number, y: number, dShaft: number, dHead = 0.0, angle = 0, tabs = 0, color?: RGB): void {
    // Below the kerf width there is nothing to cut.
    if (dShaft < 2 * this.burn) return;
    if (!dHead || dHead < 2 * this.burn) {
      this.hole(x, y, 0, dShaft, tabs, color);
      return;
    }

    this.withRestore(() =>
      this.withHoleColor(color, () => {
        const rs = dShaft / 2;
        const rh = dHead / 2;
        this.moveTo(x, y, angle);
        this.moveTo(0, rs - this.burn, 0);
        this.corner(-180, rs, tabs);
        this.edge(2 * rs, tabs);
        const a = Math.asin(rs / rh) / DEG;
        this.corner(90 - a, 0, tabs);
        this.corner(-360 + 2 * a, rh, tabs);
        this.corner(90 - a, 0, tabs);
        this.edge(2 * rs, tabs);
      }),
    );
  }

  /** Finger slots at an arbitrary position and angle on the current part. */
  fingerHolesAt(
    x: number,
    y: number,
    length: number,
    angle = 90,
    bedBolts: BoltPolicy | null = null,
    bedBoltSettings: readonly number[] | null = null,
  ): void {
    this.fingerHolesObj.call(x, y, length, angle, bedBolts, bedBoltSettings);
  }

  /** Holes for a `w` edge of `length`; placed exactly as `fingerHolesAt` places finger holes. */
  tenonHolesAt(x: number, y: number, length: number, angle = 90): void {
    tenonHoles(this, this.wedgedTenonSettings, x, y, length, angle);
  }

  /** Number of tenons a `w` edge of `length` carries, and so wedges it needs. */
  tenonCount(length: number): number {
    return this.wedgedTenonSettings.centres(length).length;
  }

  /** `n` wedges for the `w` edges, laid out in rows. */
  wedges(n: number, move: string): void {
    this.partsMatrix(n, Math.min(n, 8), move, (m) => drawWedge(this, this.wedgedTenonSettings, m));
  }

  /** Slots forming a rectangle, for a box inside a box. */
  fingerHoleRectangle(dx: number, dy: number, x = 0, y = 0, angle = 0, outside = false): void {
    const t = this.thickness;
    const d = outside ? t : 0;
    this.withRestore(() => {
      this.moveTo(x, y, angle);
      this.fingerHolesAt(-dx / 2, -dy / 2 + d / 2, dx - d, 0);
      this.fingerHolesAt(-dx / 2, dy / 2 - d / 2, dx - d, 0);
      this.fingerHolesAt(-dx / 2 + d / 2, -dy / 2, dy - d, 90);
      this.fingerHolesAt(dx / 2 - d / 2, -dy / 2, dy - d, 90);
    });
  }

  /**
   * A staggered grid of round holes filling an `x` by `y` area.
   *
   * boxes.py has no `@restore` on this one, so it leaves the cursor where the
   * last hole put it — callers that care wrap it themselves.
   */
  hexHolesRectangle(
    x: number,
    y: number,
    settings?: HexHolesSettings,
    skip?: HexHoleSkip,
  ): void {
    const s = settings ?? this.hexHolesSettings;
    const r = s.diameter / 2;
    const b = s.distance;

    const w = r + b / 2.0;
    const dist = w * Math.cos(Math.PI / 6.0);

    // How many half circles fit, plus the two that hang over the edges.
    const cx = Math.floor((x - 2 * r) / w) + 2;
    const cy = Math.floor((y - 2 * r) / dist) + 2;

    // What is left over at the sides, so the grid ends up centred.
    const lx = (x - (2 * r + (cx - 2) * w)) / 2.0;
    const ly = (y - (2 * r + Math.floor(cy / 2) * 2 * dist - 2 * dist)) / 2.0;

    for (let i = 0; i < Math.floor(cy / 2); i++) {
      for (let j = 0; j < Math.floor((cx - (i % 2)) / 2); j++) {
        let px = 2 * j * w + r + lx;
        const py = i * 2 * dist + r + ly;
        if (i % 2) px += w;
        if (skip && skip(x, y, r, b, px, py)) continue;
        this.hole(px, py, r);
      }
    }
  }

  /** NEMA stepper frame sizes: motor width, flange diameter, hole spacing, screw diameter (mm). */
  static readonly nemaSizes: Readonly<Record<number, readonly [number, number, number, number]>> = {
    8: [20.3, 16, 15.4, 3],
    11: [28.2, 22, 23, 4],
    14: [35.2, 22, 26, 4],
    16: [39.2, 22, 31, 4],
    17: [42.2, 22, 31, 4],
    23: [56.4, 38.1, 47.1, 5.2],
    24: [60, 36, 49.8, 5.1],
    34: [86.3, 73, 69.8, 6.6],
    42: [110, 55.5, 89, 8.5],
  };

  /**
   * Holes for mounting a NEMA stepper: the flange and four screws, centred on
   * (x, y). `size` is the nominal frame size in tenths of an inch.
   * `screwholes` replaces the standard screw diameter when non-zero.
   */
  NEMA(size: number, x = 0, y = 0, angle = 0, screwholes = 0): void {
    this.withRestore(() => {
      const [width, flange, holedistance, standard] = Boxes.nemaSizes[size]!;
      const diameter = screwholes || standard;
      this.moveTo(x, y, angle);
      if (this.debug) this.rectangularHole(0, 0, width, width);
      this.hole(0, 0, 0.5 * flange);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          this.hole(sx * 0.5 * holedistance, sy * 0.5 * holedistance, 0.5 * diameter);
        }
      }
    });
  }

  /**
   * Outline a polygon on the annotation layer, numbering its corners. boxes.py
   * meant it for debugging; FrontPanel uses it to show each panel's outline.
   *
   * The outline is left unstroked here: the first corner's `hole` strokes it
   * on entry, while the colour is still the annotation one.
   */
  showBorderPoly(border: readonly Vec[], color: RGB = ANNOTATIONS): void {
    this.withRestore(() => {
      this.setSourceColor(color);
      this.savedContext(() => {
        this.ctx.moveTo(border[0]![0], border[0]![1]);
        for (const [x, y] of border.slice(1)) this.ctx.lineTo(x, y);
        this.ctx.lineTo(border[0]![0], border[0]![1]);
      });

      let i = 0;
      for (const [x, y] of border) {
        i += 1;
        this.hole(x, y, 0.5, 0, 0, color);
        this.text(String(i), x, y, 0, '', 2, color);
      }
    });
  }

  /**
   * Fill an `x` by `y` rectangle with interlocking spiral cuts, so the panel
   * bends along both axes. `width` is the spacing between cuts in multiples
   * of thickness. boxes.py has no `@restore` on this; it ends on a stroke.
   */
  flex2D(x: number, y: number, width = 1): void {
    width *= this.thickness;
    const cx = Math.floor(x / (5 * width));
    const cy = Math.floor(y / (5 * width));

    if (cx === 0 || cy === 0) return;

    const wx = x / 5 / cx;
    const wy = y / 5 / cy;

    const armx = [4 * wx, 90, 4 * wy, 90, 2 * wx, 90, 2 * wy];
    const army = [4 * wy, 90, 4 * wx, 90, 2 * wy, 90, 2 * wx];
    for (let i = 0; i < cx; i++) {
      for (let j = 0; j < cy; j++) {
        if ((i + j) % 2) {
          this.savedContext(() => {
            this.moveTo(5 * i * wx, 5 * j * wy);
            this.polyline(...armx);
          });
          this.savedContext(() => {
            this.moveTo((5 * i + 5) * wx, (5 * j + 5) * wy, -180);
            this.polyline(...armx);
          });
        } else {
          this.savedContext(() => {
            this.moveTo((5 * i + 5) * wx, 5 * j * wy, 90);
            this.polyline(...army);
          });
          this.savedContext(() => {
            this.moveTo(5 * i * wx, (5 * j + 5) * wy, -90);
            this.polyline(...army);
          });
        }
      }
    }
    this.ctx.stroke();
  }

  /**
   * Fill the polygon `border` with holes in a `pattern` (`random`, `hex`,
   * `square`, `hbar` or `vbar`; anything else draws nothing). boxes.py does
   * the geometry with shapely; `geom/polygon.ts` stands in for the calls it
   * makes, following GEOS where its rounding reaches the sheet.
   *
   * `random` takes `rng` in place of boxes.py's unseeded `random.randrange`,
   * so a pattern is the same on every render; the default is seeded.
   */
  fillHoles(
    pattern: string,
    border: readonly Vec[],
    maxRadius: number,
    hspace = 3,
    bspace = 0,
    minRadius = 0.5,
    style = 'round',
    barLength = 50,
    maxRandom = 1000,
    rng: () => number = seededRandom(1),
  ): void {
    if (!['random', 'hex', 'square', 'hbar', 'vbar'].includes(pattern)) return;
    const shapes: Record<string, [number, number]> = {
      round: [0, 0],
      triangle: [3, 60],
      square: [4, 0],
      hexagon: [6, 30],
      octagon: [8, 22.5],
    };
    const shape = shapes[style];
    if (!shape) throw new Error(`fillHoles - unknown hole style: ${style}`);
    const [n, a] = shape;

    this.withRestore(() =>
      this.withHoleColor(undefined, () => {
        if (this.debug) this.showBorderPoly(border);

        let pts: Vec[] = [...border];
        let [minX, minY, maxX, maxY] = polygonBounds(pts);

        if (pattern === 'vbar') {
          pts = pts.map(([x, y]) => [maxY - y + minY, x] as Vec);
          [minX, minY, maxX, maxY] = polygonBounds(pts);
          this.moveTo(0, maxX + minX, -90);
          pattern = 'hbar';
          if (this.debug) this.showBorderPoly(pts, Color.MAGENTA);
        }
        const borderDistance = (x: number, y: number) => ringDistance(pts, [x, y]);

        // The next smaller radius that fits a whole number of holes across...
        const nx = Math.ceil((maxX - minX - 2 * bspace + hspace) / (2 * maxRadius + hspace));
        const maxRadiusX = (maxX - minX - 2 * bspace - (nx - 1) * hspace) / nx / 2;
        // ...and down.
        let ny: number;
        let maxRadiusY: number;
        if (pattern === 'hex') {
          ny = Math.ceil((maxY - minY - 2 * bspace - 2 * maxRadius) / ((Math.sqrt(3) / 2) * (2 * maxRadius + hspace)));
          maxRadiusY = (maxY - minY - 2 * bspace - (Math.sqrt(3) / 2) * ny * hspace) / (Math.sqrt(3) * ny + 2);
        } else {
          ny = Math.ceil((maxY - minY - 2 * bspace + hspace) / (2 * maxRadius + hspace));
          maxRadiusY = (maxY - minY - 2 * bspace - (ny - 1) * hspace) / ny / 2;
        }
        // boxes.py divides by these and raises ZeroDivisionError; nothing fits.
        if (nx === 0 || (pattern !== 'hex' && ny === 0)) return;

        if (pattern === 'random') {
          const cell = 2 * maxRadius + hspace;
          const grid = new Map<string, [number, number, number][]>();
          const lo = [Math.floor(minX + bspace), Math.floor(minY + bspace)] as const;
          const hi = [Math.ceil(maxX - bspace), Math.ceil(maxY - bspace)] as const;
          // random.randrange raises on an empty range.
          if (hi[0] <= lo[0] || hi[1] <= lo[1]) return;
          const randrange = (l: number, h: number) => l + Math.floor(rng() * (h - l));
          let i = 0;
          let misses = 0; // in a row
          while (i < maxRandom && misses < 20) {
            i += 1;
            misses += 1;
            const x = randrange(lo[0], hi[0]);
            const y = randrange(lo[1], hi[1]);
            if (!containsConvex(pts, pointBuffer(x, y, minRadius + bspace))) continue;
            const gx0 = Math.floor(x / cell);
            const gy0 = Math.floor(y / cell);
            const bdist = borderDistance(x, y) - bspace;
            let hdist = maxRadius;
            search: for (const gx of [-1, 0, 1]) {
              for (const gy of [-1, 0, 1]) {
                for (const [x2, y2, r2] of grid.get(`${gx0 + gx},${gy0 + gy}`) ?? []) {
                  hdist = Math.min(hdist, Math.hypot(x - x2, y - y2) - r2 - hspace);
                  if (hdist < minRadius) {
                    hdist = 0;
                    break search;
                  }
                }
              }
            }
            let r = Math.min(bdist, hdist);
            if (r < minRadius) continue;
            if (r > maxRadius) r = maxRadius;
            const key = `${gx0},${gy0}`;
            grid.set(key, [...(grid.get(key) ?? []), [x, y, r]]);
            misses = 0;
            this.regularPolygonHole(x, y, r, 0, n, a);
          }
        } else if (pattern === 'square' || pattern === 'hex') {
          // The 'optimum' hole size.
          maxRadius = Math.min(maxRadiusX, maxRadiusY);
          // At least one row has to fit; rows run horizontally.
          if (maxY - minY < 2 * maxRadius + 2 * bspace) return;

          // The cut polygons are a hair wider than the test ones, so a line
          // cut by one is inside the other.
          const outerCut = erodeMitre(pts, bspace - 0.000001);
          const outerTest = erodeMitre(pts, bspace - 0.01);
          // Shrunk by a hole, for where full-size holes fit.
          const innerCut = erodeMitre(pts, bspace + maxRadius - 0.0001);
          const innerTest = erodeMitre(pts, bspace + maxRadius - 0.001);
          const xCpl = outerCut.minX;
          const stepX = 2 * maxRadiusX + hspace;

          let row = 0;
          let y = minY + bspace + maxRadiusY;
          while (y < maxY - bspace - maxRadiusY) {
            const xs = pattern === 'square' || row % 2 === 0 ? minX + bspace + maxRadiusX : minX + maxRadiusX * 2 + hspace / 2 + bspace;
            const outerSplit = outerCut.splitLine(xCpl, maxX + 1, y);
            const innerSplit = innerCut.splitLine(xCpl, maxX + 1, y);
            const innerOk = (k: number) => innerTest.containsLine(innerSplit[k]![0], innerSplit[k]![1], y);
            let k = 0;

            for (const [xStart, xEnd] of outerSplit) {
              if (!outerTest.containsLine(xStart, xEnd, y)) continue;
              let xw = Math.ceil((xStart - xs) / stepX) * stepX + xs;

              // The inner line that matches.
              while (k < innerSplit.length && (innerSplit[k]![1] < xw || !innerOk(k))) k++;

              while (!(xw > xEnd)) {
                if (innerSplit.length > k && xw > innerSplit[k]![0]) {
                  // Inside the inner polygon: full-size holes.
                  while (xw < innerSplit[k]![1]) {
                    this.regularPolygonHole(xw, y, maxRadius, 0, n, a);
                    xw += stepX;
                  }
                  while (k < innerSplit.length && (innerSplit[k]![0] < xw || !innerOk(k))) k++;
                  if (xw > xEnd) break;
                }
                // Near the border, sized to keep clear of it.
                const r = Math.min(borderDistance(xw, y) - bspace, maxRadius);
                if (r >= minRadius) this.regularPolygonHole(xw, y, r, 0, n, a);
                xw += stepX;
              }
            }

            row += 1;
            y += pattern === 'square' ? 2 * maxRadiusY + hspace - 0.0001 : (Math.sqrt(3) / 2) * (2 * maxRadiusY + hspace) - 0.0001;
          }
        } else {
          // hbar, and vbar turned on its side.
          maxRadius = maxRadiusY;
          if (maxY - minY < 2 * maxRadius + 2 * bspace) return;
          const shrink = erodeMitre(pts, bspace + maxRadius - 0.01);
          const cut = erodeMitre(pts, bspace + maxRadius - 0.000001);
          if (this.debug && !shrink.isEmpty) this.showBorderPoly(shrink.curves[0]!.slice(0, -1));

          const segmentLength = [barLength / 2, barLength];
          let segmentMax = 1;
          let segmentToggle = false;
          let y = minY + bspace + maxRadius;
          const bar = (x0: number, x1: number) => {
            this.setSourceColor(INNER_CUT);
            this.savedContext(() => {
              this.moveTo(x0, y + maxRadius, 0);
              this.edge(x1 - x0);
              this.corner(-180, maxRadius);
              this.edge(x1 - x0);
              this.corner(-180, maxRadius);
            });
          };

          const stepY = 2 * maxRadiusY + hspace - 0.0001;
          while (y < maxY - bspace - maxRadius) {
            // Lines alternate between starting long and starting short.
            if (segmentToggle) segmentMax = 0;
            segmentToggle = !segmentToggle;

            for (const [xs0, xe0] of cut.splitLine(minX - 1, maxX + 1, y)) {
              if (!shrink.containsLine(xs0, xe0, y)) continue;
              if (xe0 - xs0 > segmentLength[segmentMax]!) {
                // A long line is cut into bars. The working line runs from
                // p0 to p1, and comes out reversed when the last bar
                // overshoots, as boxes.py's LineString does.
                let p0 = xs0;
                let p1 = xe0;
                let length = xe0 - xs0;
                while (length > 0) {
                  const xStart = Math.min(p0, p1);
                  const xwEnd = Math.max(p0, p1);
                  // LineString.interpolate clamps to the line's length.
                  const len = Math.abs(p1 - p0);
                  const d = Math.min(segmentLength[segmentMax]!, len);
                  const xEnd = len === 0 ? p0 : p0 + (d * (p1 - p0)) / len;
                  bar(xStart, xEnd);
                  length -= xEnd - xStart + hspace + 2 * maxRadius;
                  p0 = xEnd + hspace + 2 * maxRadius;
                  p1 = xwEnd;
                  segmentMax = 1;
                }
              } else {
                bar(xs0, xe0);
                segmentMax = 1;
                // A line that starts short skips its short bar.
                if (segmentToggle) segmentMax = 0;
              }
            }
            y += stepY;
          }
        }
      }),
    );
  }

  /**
   * The same grid, kept to a circle of diameter `d` whose bounding square
   * starts at the cursor. A hole is kept while its centre is within `d/2 - r`
   * of the middle, so a hole's rim can reach the circle but not cross it.
   */
  hexHolesCircle(d: number, settings?: HexHolesSettings): void {
    this.hexHolesRectangle(d, d, settings, (x, y, r, _b, px, py) => {
      const cx = x / 2.0;
      const cy = y / 2.0;
      return Math.hypot(px - cx, py - cy) > cx - r;
    });
  }

  /**
   * Text, drawn on the annotation layer by default so it is never cut.
   * `align` combines (top|middle|bottom) with (left|center|right).
   *
   * The coordinate system is restored afterwards: without that, drawing a part
   * label would leave the cursor at the label and every part placed after it
   * would be offset.
   */
  text(
    text: string,
    x = 0,
    y = 0,
    angle = 0,
    align = '',
    fontsize = 10,
    color: RGB = Color.BLACK,
    font = 'Arial',
  ): void {
    this.withRestore(() => {
      this.moveTo(x, y, angle);
      const lines = text.split('\n');
      const height = lines.length * fontsize + (lines.length - 1) * 0.4 * fontsize;

      let halign: TextAlign = 'left';
      const vmoves: Record<string, number> = { top: -height, middle: -0.5 * height, bottom: 0 };
      const hmoves: Record<string, TextAlign> = { left: 'left', center: 'middle', right: 'end' };

      for (const a of align.split(/\s+/).filter(Boolean)) {
        if (a in hmoves) halign = hmoves[a]!;
        else if (a in vmoves) this.moveTo(0, vmoves[a]!);
        else throw new Error(`Unknown alignment: ${align}`);
      }

      for (const line of [...lines].reverse()) {
        this.ctx.showText(line, { fs: fontsize, align: halign, rgb: color, font });
        this.moveTo(0, 1.4 * fontsize);
      }
    });
  }

  // ==========================================================================
  // Walls
  // ==========================================================================

  /**
   * The everyday part: a rectangle whose four sides can each be any edge type.
   * Edges run counter-clockwise starting at the bottom.
   */
  rectangularWall(
    x: number,
    y: number,
    edges: string | EdgeSpec[] = 'eeee',
    opts: {
      ignoreWidths?: number[];
      bedBolts?: (BoltPolicy | null)[] | BoltPolicy | null;
      bedBoltSettings?: readonly number[][] | readonly number[] | null;
      callback?: Callback;
      move?: string | null;
      label?: string;
    } = {},
  ): void {
    const { ignoreWidths = [], bedBolts = null, bedBoltSettings = null, callback, move, label = '' } = opts;

    const specs = typeof edges === 'string' ? Array.from(edges) : edges;
    if (specs.length !== 4) throw new Error('four edges required');
    const e = specs.map((s) => this.getEdge(s));
    const ee = [...e, ...e]; // wrap around

    const overallwidth = x + e[3]!.spacing() + e[1]!.spacing();
    const overallheight = y + e[0]!.spacing() + e[2]!.spacing();

    if (this.move(overallwidth, overallheight, move, true)) return;

    if (!ignoreWidths.includes(7)) this.moveTo(e[3]!.spacing());
    this.moveTo(0, e[0]!.margin());

    const lengths = [x, y, x, y];
    for (let i = 0; i < 4; i++) {
      let l = lengths[i]!;
      this.cc(callback, i, 0, ee[i]!.startWidth() + this.burn);
      let e1 = ee[i]!;
      let e2 = ee[i + 1]!;

      if (ignoreWidths.includes(2 * i - 1) || ignoreWidths.includes(2 * i - 1 + 8)) {
        l += ee[(i + 3) % 4]!.endWidth();
      }
      if (ignoreWidths.includes(2 * i)) {
        l += ee[i + 1]!.startWidth();
        e2 = this.edges['e']!;
      }
      if (ignoreWidths.includes(2 * i + 1)) {
        e1 = this.edges['e']!;
      }

      ee[i]!.call(l, {
        bedBolts: this.getEntry(bedBolts as BoltPolicy | BoltPolicy[] | null, i),
        bedBoltSettings: this.getEntry(bedBoltSettings as never, i),
      });
      this.edgeCorner(e1, e2, 90);
    }

    this.move(overallwidth, overallheight, move, false, label);
  }

  /** Wall with different heights at left and right, joined by a straight slope. */
  trapezoidWall(
    w: number,
    h0: number,
    h1: number,
    edges: string | EdgeSpec[] = 'eeee',
    opts: { callback?: Callback; move?: string | null; label?: string } = {},
  ): void {
    const { callback, move, label = '' } = opts;
    const specs = typeof edges === 'string' ? Array.from(edges) : edges;
    const e = specs.map((s) => this.getEdge(s));

    const overallwidth = w + e[e.length - 1]!.spacing() + e[1]!.spacing();
    const overallheight = Math.max(h0, h1) + e[0]!.spacing() + e[2]!.spacing();

    if (this.move(overallwidth, overallheight, move, true)) return;

    const a = Math.atan((h1 - h0) / w) / DEG;
    const l = Math.sqrt((h0 - h1) ** 2 + w ** 2);

    this.moveTo(e[e.length - 1]!.spacing(), e[0]!.margin());
    this.cc(callback, 0, 0, e[0]!.startWidth());
    e[0]!.call(w);
    this.edgeCorner(e[0]!, e[1]!, 90);
    this.cc(callback, 1, 0, e[1]!.startWidth());
    e[1]!.call(h1);
    this.edgeCorner(e[1]!, this.edges['e']!, 90);
    this.corner(a);
    this.cc(callback, 2);
    e[2]!.call(l);
    this.corner(-a);
    this.edgeCorner(this.edges['e']!, e[e.length - 1]!, 90);
    this.cc(callback, 3, 0, e[e.length - 1]!.startWidth());
    e[3]!.call(h0);
    this.edgeCorner(e[e.length - 1]!, e[0]!, 90);

    this.move(overallwidth, overallheight, move, false, label);
  }

  /** Trapezoid whose sloped top can be rounded — the classic console side. */
  trapezoidSideWall(
    w: number,
    h0: number,
    h1: number,
    edges: string | EdgeSpec[] = 'eeee',
    opts: { radius?: number; callback?: Callback; move?: string | null; label?: string } = {},
  ): void {
    const { radius = 0.0, callback, move, label = '' } = opts;
    const specs = typeof edges === 'string' ? Array.from(edges) : edges;
    const e = specs.map((s) => this.getEdge(s));

    const overallwidth = w + e[e.length - 1]!.spacing() + e[1]!.spacing();
    const overallheight = Math.max(h0, h1) + e[0]!.spacing();

    if (this.move(overallwidth, overallheight, move, true)) return;

    const r = Math.min(radius, Math.abs(h0 - h1));
    let ws = w - r;
    if (h0 > h1) ws += e[1]!.endWidth();
    else ws += e[3]!.startWidth();
    const hs = Math.abs(h1 - h0) - r;
    const a = Math.atan(hs / ws) / DEG;
    const l = Math.sqrt(ws ** 2 + hs ** 2);

    this.moveTo(e[e.length - 1]!.spacing(), e[0]!.margin());
    this.cc(callback, 0, 0, e[0]!.startWidth());
    e[0]!.call(w);
    this.edgeCorner(e[0]!, e[1]!, 90);
    this.cc(callback, 1, 0, e[1]!.startWidth());
    e[1]!.call(h1);

    if (h0 > h1) {
      this.polyline(0, [90 - a, r]);
      this.cc(callback, 2);
      e[2]!.call(l);
      this.polyline(0, [a, r], e[3]!.startWidth(), 90);
    } else {
      this.polyline(0, 90, e[1]!.endWidth(), [a, r]);
      this.cc(callback, 2);
      e[2]!.call(l);
      this.polyline(0, [90 - a, r]);
    }
    this.cc(callback, 3, 0, e[e.length - 1]!.startWidth());
    e[3]!.call(h0);
    this.edgeCorner(e[e.length - 1]!, e[0]!, 90);

    this.move(overallwidth, overallheight, move, false, label);
  }

  /** Measures of a regular polygon: returns [radius, apothem, side]. */
  regularPolygon(
    corners = 3,
    radius?: number,
    h?: number,
    side?: number,
  ): [number, number, number] {
    if (radius) {
      side = 2 * Math.sin((180.0 / corners) * DEG) * radius;
      h = radius * Math.cos((180.0 / corners) * DEG);
    } else if (h) {
      side = 2 * Math.tan((180.0 / corners) * DEG) * h;
      radius = Math.sqrt((side / 2) ** 2 + h ** 2);
    } else if (side) {
      h = 0.5 * side * Math.tan((90 - 180.0 / corners) * DEG);
      radius = Math.sqrt((side / 2) ** 2 + h ** 2);
    }
    return [radius!, h!, side!];
  }

  regularPolygonWall(
    corners = 3,
    opts: {
      r?: number;
      h?: number;
      side?: number;
      edges?: string | EdgeSpec[];
      hole?: number;
      callback?: Callback;
      move?: string | null;
      label?: string;
    } = {},
  ): void {
    const { r: rIn, h: hIn, side: sideIn, edges = 'e', hole, callback, move, label = '' } = opts;
    const [r, h, side] = this.regularPolygon(corners, rIn, hIn, sideIn);

    let specs: EdgeSpec[] = typeof edges === 'string' ? Array.from(edges) : edges;
    if (specs.length === 1) specs = Array(corners).fill(specs[0]!);
    const e = specs.map((s) => this.getEdge(s));
    const ee = [...e, ...e];

    let th: number;
    if (corners % 2) {
      th =
        r +
        h +
        ee[0]!.spacing() +
        Math.max(ee[Math.floor(corners / 2)]!.spacing(), ee[Math.floor(corners / 2) + 1]!.spacing()) /
          Math.sin((90 - 180 / corners) * DEG);
    } else {
      th = 2 * h + ee[0]!.spacing() + ee[Math.floor(corners / 2)]!.spacing();
    }

    let tw = 0;
    for (let i = 0; i < corners; i++) {
      const ang = (180 + 360 * i) / corners;
      tw = Math.max(
        tw,
        2 *
          Math.abs(
            Math.sin(ang * DEG) *
              (r + Math.max(ee[i]!.spacing(), ee[i + 1]!.spacing()) / Math.sin((90 - 180 / corners) * DEG)),
          ),
      );
    }

    if (this.move(tw, th, move, true)) return;

    this.moveTo(0.5 * tw - 0.5 * side, ee[0]!.margin());

    if (hole) this.hole(side / 2, h + ee[0]!.startWidth() + this.burn, hole / 2);
    this.cc(callback, 0, side / 2, h + ee[0]!.startWidth() + this.burn);
    for (let i = 0; i < corners; i++) {
      this.cc(callback, i + 1, 0, ee[i]!.startWidth() + this.burn);
      ee[i]!.call(side);
      this.edgeCorner(ee[i]!, ee[i + 1]!, 360.0 / corners);
    }

    this.move(tw, th, move, false, label);
  }

  /** Regular polygon drawn about a point. boxes.py decorates this with `@restore`. */
  regularPolygonAt(
    x: number,
    y: number,
    corners: number,
    opts: { angle?: number; r?: number; h?: number; side?: number } = {},
  ): void {
    const { angle = 0, r: rIn, h: hIn, side: sideIn } = opts;
    this.withRestore(() => {
      this.moveTo(x, y, angle);
      const [, h, side] = this.regularPolygon(corners, rIn, hIn, sideIn);
      this.moveTo(-side / 2.0, -h - this.burn);
      for (let i = 0; i < corners; i++) {
        this.edge(side);
        this.corner(360.0 / corners);
      }
    });
  }

  // ==========================================================================
  // polygonWall and friends
  // ==========================================================================

  /**
   * Bounding box of a border list, in the coordinate system the path starts in.
   *
   * Ported literally from boxes.py `_polygonWallExtend`, which is the awkward
   * part of `polygonWall`: it has to size the part before drawing it, so it
   * walks the list twice — once expanding every edge's `margin()` into a
   * detour, so the box covers material the edge sits proud of, and once tracing
   * the result for extremes.
   *
   * `ext` starts at zero on all four sides, so the origin is always inside the
   * box. That is the original's behaviour and callers rely on it.
   *
   * boxes.py also takes an unused `close` argument here; it is dropped.
   */
  private polygonWallExtend(
    borders: PolygonBorder[],
    edges: BaseEdge[],
  ): [number, number, number, number] {
    let posx = 0;
    let posy = 0;
    let angle = 0;
    const ext: [number, number, number, number] = [0, 0, 0, 0];

    /** Does turning by `sweep` from `start` pass `target` on the way? */
    const angleInSweep = (start: number, sweep: number, target: number): boolean => {
      if (Math.abs(sweep) >= 360) return true;
      const s = mod360(start);
      const t = mod360(target);
      if (sweep >= 0) return mod360(t - s) <= sweep;
      return mod360(s - t) <= -sweep;
    };

    const checkpoint = (x: number, y: number): void => {
      ext[0] = Math.min(ext[0], x);
      ext[1] = Math.min(ext[1], y);
      ext[2] = Math.max(ext[2], x);
      ext[3] = Math.max(ext[3], y);
    };

    // Replace each leg with a detour out to its edge's margin and back, so the
    // trace below sees the widest point rather than the nominal outline.
    const nborders: PolygonBorder[] = [];
    borders.forEach((val, i) => {
      if (i % 2) {
        nborders.push(val);
        return;
      }
      const margin = edges[Math.floor(i / 2) % edges.length]!.margin();
      // A leg may carry a tab count alongside its length; only the length matters.
      const l = Array.isArray(val) ? val[0] : val;
      if (margin) nborders.push(0.0, -90, margin, 90, l, 90, margin, -90, 0.0);
      else nborders.push(val);
    });

    for (let i = 0; i < nborders.length; i++) {
      const val = nborders[i]!;
      if (i % 2) {
        if (!Array.isArray(val)) {
          angle = mod360(angle + val);
          continue;
        }
        const [a, r] = val;
        let centerx: number;
        let centery: number;
        if (a > 0) {
          centerx = posx + r * Math.cos((angle + 90) * DEG);
          centery = posy + r * Math.sin((angle + 90) * DEG);
        } else {
          centerx = posx + r * Math.cos((angle - 90) * DEG);
          centery = posy + r * Math.sin((angle - 90) * DEG);
        }

        // The arc point's angle about the centre is rotated ±90° from the
        // heading, depending on which way the sweep goes.
        const start = a > 0 ? angle - 90 : angle + 90;
        for (const direction of [0, 90, 180, 270]) {
          if (angleInSweep(start, a, direction)) {
            checkpoint(
              centerx + r * Math.cos(direction * DEG),
              centery + r * Math.sin(direction * DEG),
            );
          }
        }

        angle = mod360(angle + a);
        if (a > 0) {
          posx = centerx + r * Math.cos((angle - 90) * DEG);
          posy = centery + r * Math.sin((angle - 90) * DEG);
        } else {
          posx = centerx + r * Math.cos((angle + 90) * DEG);
          posy = centery + r * Math.sin((angle + 90) * DEG);
        }
      } else {
        const l = Array.isArray(val) ? val[0] : val;
        posx += l * Math.cos(angle * DEG);
        posy += l * Math.sin(angle * DEG);
      }
      checkpoint(posx, posy);
    }

    return ext;
  }

  /**
   * Close an open border list, ported from boxes.py `_closePolygon`.
   *
   * Only a list ending in `null` is open; anything else is returned untouched.
   * boxes.py appends to a slice copy, so the caller's array is never mutated —
   * kept that way here.
   */
  private closePolygon(borders: Array<PolygonBorder | null>): PolygonBorder[] {
    if (borders.length && borders[borders.length - 1] !== null) {
      return borders as PolygonBorder[];
    }

    const out = borders.slice(0, -1) as PolygonBorder[];

    let posx = 0;
    let posy = 0;
    let angle = 0;

    for (let i = 0; i < out.length; i++) {
      const val = out[i]!;
      if (i % 2) {
        if (!Array.isArray(val)) {
          angle = mod360(angle + val);
          continue;
        }
        const [a, r] = val;
        let centerx: number;
        let centery: number;
        if (a > 0) {
          centerx = posx + r * Math.cos((angle + 90) * DEG);
          centery = posy + r * Math.sin((angle + 90) * DEG);
        } else {
          centerx = posx + r * Math.cos((angle - 90) * DEG);
          centery = posy + r * Math.sin((angle - 90) * DEG);
        }
        angle = mod360(angle + a);
        if (a > 0) {
          posx = centerx + r * Math.cos((angle - 90) * DEG);
          posy = centery + r * Math.sin((angle - 90) * DEG);
        } else {
          posx = centerx + r * Math.cos((angle + 90) * DEG);
          posy = centery + r * Math.sin((angle + 90) * DEG);
        }
      } else {
        const l = val as number;
        posx += l * Math.cos(angle * DEG);
        posy += l * Math.sin(angle * DEG);
      }
    }

    if (out.length % 2 === 0) out.push(0.0);

    // Turn to face the origin, walk back to it, then turn to the start heading.
    const a = Math.atan2(-posy, -posx) / DEG;
    out.push(mod360(a - angle));
    out.push(Math.sqrt(posx ** 2 + posy ** 2));
    out.push(-a);
    return out;
  }

  /**
   * Wall for multi-edged objects: `borders` alternates leg length and corner
   * angle, and `edge` supplies one edge per leg, wrapping if it is shorter.
   * A trailing `null` closes the polygon.
   */
  polygonWall(
    borders: Array<PolygonBorder | null>,
    opts: {
      edge?: EdgeSpec | EdgeSpec[];
      turtle?: boolean;
      correctCorners?: boolean;
      callback?: Callback;
      /**
       * Bolt policies per leg, as rectangularWall takes them. boxes.py's
       * polygonWall has none; the port's bolted DisplayShelf needs them on
       * its sloped sides. Left out, nothing changes.
       */
      bedBolts?: (BoltPolicy | null)[];
      move?: string | null;
      label?: string;
    } = {},
  ): void {
    const { edge = 'f', turtle = false, correctCorners = true, callback, bedBolts, move, label = '' } = opts;

    let specs: EdgeSpec[];
    if (Array.isArray(edge)) specs = edge;
    else if (typeof edge === 'string') specs = Array.from(edge);
    else specs = [edge];
    const e = specs.map((s) => this.getEdge(s));

    const t = this.thickness;

    const closed = this.closePolygon(borders);
    const [minx, miny, maxx, maxy] = this.polygonWallExtend(closed, e);
    const tw = maxx - minx;
    const th = maxy - miny;

    if (!turtle) {
      if (this.move(tw, th, move, true)) return;
      this.moveTo(-minx, -miny);
    }

    // An inside corner needs the leg shortened by however far the material
    // overshoots the turn, split between the legs either side of it.
    let lengthCorrection = 0.0;
    for (let i = 0; i < closed.length; i += 2) {
      this.cc(callback, Math.floor(i / 2));
      this.edge(lengthCorrection);
      let l = (closed[i] as number) - lengthCorrection;
      const nextAngle = closed[i + 1]!;

      if (correctCorners && !Array.isArray(nextAngle) && nextAngle < 0) {
        lengthCorrection = t * Math.tan((-nextAngle / 2) * DEG);
      } else {
        lengthCorrection = 0.0;
      }
      l -= lengthCorrection;
      const bolts = bedBolts?.[Math.floor(i / 2)];
      e[Math.floor(i / 2) % e.length]!.call(l, bolts ? { bedBolts: bolts } : undefined);
      this.edge(lengthCorrection);
      this.corner(nextAngle, 0, 1);
    }

    if (!turtle) this.move(tw, th, move, false, label);
  }

  /**
   * The side walls standing on a polygon floor, ported from boxes.py
   * `polygonWalls` (`@restore`). One wall per run of straight legs: an arc
   * between legs is bent into the same wall as a flex section, so a rounded
   * corner does not start a new part. Neighbouring walls meet with finger
   * joints cut for the corner's angle, or with dovetails where the outline
   * runs straight on.
   *
   * With `symmetrical`, the walls alternate fingers and counterparts so that
   * opposite walls are the same part; the last wall of an odd count takes
   * one of each. Otherwise every wall has fingers on its left and
   * counterparts on its right.
   */
  polygonWalls(
    borders: Array<PolygonBorder | null>,
    h: number,
    bottom: EdgeSpec = 'F',
    top: EdgeSpec = 'F',
    symmetrical = true,
  ): void {
    this.withRestore(() => {
      if (!borders.length) return;

      const closed = this.closePolygon(borders);
      const bottomEdge = this.getEdge(bottom);
      const topEdge = this.getEdge(top);
      const t = this.thickness;

      // Each side of a wall gets its own copy of the finger-joint settings,
      // retuned to that corner's angle before the wall is drawn.
      const fj = this.getEdge('f').settings as FingerJointSettings;
      const leftsettings = fj.clone();
      const [lf, lF] = leftsettings.edgeObjects(this, 'fFh', false) as [BaseEdge, BaseEdge, BaseEdge];
      const rightsettings = fj.clone();
      const [rf, rF] = rightsettings.edgeObjects(this, 'fFh', false) as [BaseEdge, BaseEdge, BaseEdge];

      let lengthCorrection = 0;
      let angle = closed[closed.length - 1]!;
      let i = 0;
      let partCnt = 0;

      this.moveTo(0, bottomEdge.margin());
      while (i < closed.length) {
        // boxes.py draws every wall into one part. Each is a separate piece
        // of material, so here each gets a part of its own, to be named in
        // the preview and packed onto a sheet on its own. The paths, and
        // their order, are boxes.py's.
        this.ctx.newPart(`wall ${partCnt + 1}`);
        let left: BaseEdge;
        let right: BaseEdge;
        if (symmetrical) {
          if (partCnt % 2) [left, right] = [lf, rf];
          // The last part of an odd count.
          else if (partCnt === Math.floor(closed.length / 2) - 1) [left, right] = [lF, rf];
          else [left, right] = [lF, rF];
        } else {
          [left, right] = [lf, rF];
        }

        const topLengths: number[] = [];
        const topEdges: EdgeSpec[] = [];

        if (angle === 0) left = this.getEdge('d');

        leftsettings.setValues(t, true, { angle: angle as number });
        this.moveTo(left.spacing() + this.spacing, 0);
        let l = (closed[i] as number) - lengthCorrection;
        angle = closed[i + 1]!;

        while (Array.isArray(angle)) {
          bottomEdge.call(l);
          const [a, radius] = angle;
          const lr = Math.abs(a * DEG * radius);
          (this.getEdge('X') as FlexEdge).call(lr, { h: h + 2 * t });
          topLengths.push(l, lr);
          topEdges.push(topEdge, 'E');

          i += 2;
          l = closed[i] as number;
          angle = closed[i + 1]!;
        }

        rightsettings.setValues(t, true, { angle });
        lengthCorrection = angle < 0 ? t * Math.tan((-angle / 2) * DEG) : 0.0;
        if (angle === 0) right = this.getEdge('D');
        l -= lengthCorrection;

        bottomEdge.call(l);

        topLengths.push(l);
        topEdges.push(topEdge);
        this.savedContext(() => {
          this.edgeCorner(bottomEdge, right, 90);
          right.call(h);
          this.edgeCorner(right, topEdge, 90);

          topEdges.reverse();
          topLengths.reverse();
          this.makeCompoundEdge(topEdges, topLengths).call(topLengths.reduce((s, x) => s + x, 0));
          this.edgeCorner(topEdge, left, 90);
          left.call(h);
          this.edgeCorner(left, bottomEdge, 90);
          this.ctx.stroke();
        });

        this.moveTo(right.spacing() + this.spacing);
        partCnt += 1;
        i += 2;
      }
    });
  }

  /**
   * Rectangular wall that may extend past its nominal size on any side, as a
   * flange (e.g. a plate screwed to the wall either side of a bracket). A side
   * with a flange is drawn straight; an `F` or `h` edge there becomes finger
   * holes in the flange instead.
   */
  flangedWall(
    x: number,
    y: number,
    edges: string | EdgeSpec[] = 'FFFF',
    opts: { flanges?: number[]; r?: number; callback?: Callback; move?: string | null; label?: string } = {},
  ): void {
    const { r = 0.0, callback, move, label = '' } = opts;
    const t = this.thickness;
    const f4 = [...(opts.flanges ?? [])];
    while (f4.length < 4) f4.push(0.0);

    const specs = typeof edges === 'string' ? Array.from(edges) : edges;
    const e4 = specs.map((s) => this.getEdge(s));
    // Doubled so i + 1 runs past the end, as boxes.py does; i - 1 at i = 0 is
    // Python's index -1, the last of the doubled list.
    const e = [...e4, ...e4];
    const flanges = [...f4, ...f4];
    const prev = (i: number) => (i + 7) % 8;

    const tw = x + e[1]!.spacing() + flanges[1]! + e[3]!.spacing() + flanges[3]!;
    const th = y + e[0]!.spacing() + flanges[0]! + e[2]!.spacing() + flanges[2]!;

    if (this.move(tw, th, move, true)) return;

    let rl = Math.min(r, Math.max(flanges[7]!, flanges[0]!));
    this.moveTo(rl + e[7]!.margin(), e[0]!.margin());

    for (let i = 0; i < 4; i++) {
      const l = i % 2 ? y : x;
      const p = prev(i);
      rl = Math.min(r, Math.max(flanges[p]!, flanges[i]!));
      const rr = Math.min(r, Math.max(flanges[i]!, flanges[i + 1]!));
      this.cc(callback ?? null, i, -rl);
      if (flanges[i]) {
        // boxes.py compares identity, so only the box's own F and h qualify.
        if (e[i] === this.edges['F'] || e[i] === this.edges['h']) {
          this.fingerHolesAt(flanges[p]! + e[p]!.endWidth() - rl, 0.5 * t + flanges[i]!, l, 0);
        }
        this.edge(l + flanges[p]! + flanges[i + 1]! + e[p]!.endWidth() + e[i + 1]!.startWidth() - rl - rr);
      } else {
        this.edge(flanges[p]! + e[p]!.endWidth() - rl);
        e[i]!.call(l);
        this.edge(flanges[i + 1]! + e[i + 1]!.startWidth() - rr);
      }
      this.corner(90, rr);
    }
    this.move(tw, th, move, false, label);
  }

  /**
   * Which sides of a rounded plate or surrounding wall to split in two, for
   * `pieces` separate wall pieces (0-4).
   */
  private splitWall(pieces: number, side: number): boolean {
    return [
      [false, false, false, false, true],
      [true, false, false, false, true],
      [true, false, true, false, true],
      [true, true, true, false, true],
      [true, true, true, true, true],
    ][pieces]![side]!;
  }

  /**
   * Plate with rounded corners, the counterpart of boxes.py's
   * `surroundingWall`. boxes.py's `holesMargin`/`holesSettings` fill it with
   * hex holes through `hexHolesPlate`, which is not ported, so they are absent.
   */
  roundedPlate(
    x: number,
    y: number,
    r: number,
    opts: {
      edge?: EdgeSpec;
      callback?: Callback;
      bedBolts?: (BoltPolicy | null)[] | BoltPolicy | null;
      bedBoltSettings?: readonly number[][] | readonly number[] | null;
      wallpieces?: number;
      extendCorners?: boolean;
      move?: string | null;
      label?: string;
    } = {},
  ): void {
    const { callback, bedBolts = null, bedBoltSettings = null, extendCorners = true, move, label = '' } = opts;
    const cornerHoles = true;
    const t = this.thickness;
    const edge = this.getEdge(opts.edge ?? 'f');
    const overallwidth = x + 2 * edge.spacing();
    const overallheight = y + 2 * edge.spacing();

    if (this.move(overallwidth, overallheight, move, true)) return;

    const lx = x - 2 * r;
    const ly = y - 2 * r;

    this.moveTo(edge.spacing(), edge.margin());
    this.moveTo(r, 0);

    const wallpieces = Math.min(opts.wallpieces ?? 1, 4);

    let wallcount = 0;
    const side = (l: number) => {
      this.cc(callback ?? null, wallcount, 0, edge.startWidth() + this.burn);
      edge.call(l, {
        bedBolts: this.getEntry(bedBolts as BoltPolicy | BoltPolicy[] | null, wallcount),
        bedBoltSettings: this.getEntry(bedBoltSettings as never, wallcount),
      });
      wallcount++;
    };
    [lx, ly, lx, ly].forEach((l, nr) => {
      if (this.splitWall(wallpieces, nr)) {
        side(l / 2.0);
        side(l / 2.0);
      } else {
        side(l);
      }
      if (extendCorners) {
        if (cornerHoles) {
          this.savedContext(() => {
            this.moveTo(0, edge.startWidth());
            this.polyline(0, [90, r], 0, -90, t, -90, 0, [-90, r + t], 0, -90, t, -90, 0);
            this.ctx.stroke();
          });
        }
        this.corner(90, r + edge.startWidth());
      } else {
        this.step(-edge.endWidth());
        this.corner(90, r);
        this.step(edge.startWidth());
      }
    });

    this.ctx.restore();
    this.ctx.save();
    this.moveTo(edge.margin(), edge.margin());

    this.move(overallwidth, overallheight, move, false, label);
  }

  /**
   * The geometry of one piece of a `surroundingWall`, ported from boxes.py
   * `surroundingWallPiece`: whether it starts or ends at a split, and the
   * length of straight wall the callback with number `cbnr` stands on.
   */
  surroundingWallPiece(cbnr: number, x: number, y: number, r: number, pieces = 1): [boolean, number, boolean] {
    let sides: number[];
    if (pieces <= 2 && y - 2 * r < 1e-3) {
      // Leave out the y sides when they have no length.
      sides = [x / 2 - r, x - 2 * r, x - 2 * r];
      // boxes.py's own hack to get the right splits.
      if (pieces > 0) pieces += 1;
    } else {
      sides = [x / 2 - r, y - 2 * r, x - 2 * r, y - 2 * r, x - 2 * r];
    }

    let wallcount = 0;
    for (let nr = 0; nr < sides.length; nr++) {
      const l = sides[nr]!;
      if (this.splitWall(pieces, nr) && nr > 0) {
        if (wallcount === cbnr) return [false, l / 2, true];
        wallcount += 1;
        if (wallcount === cbnr) return [true, l / 2, false];
        wallcount += 1;
      } else {
        if (wallcount === cbnr) return [false, l, false];
        wallcount += 1;
      }
    }
    return [false, 0.0, false];
  }

  /**
   * The wall that runs round a `roundedPlate`, bent round its corners as a
   * living hinge, ported from boxes.py `surroundingWall`. It starts in the
   * middle of the first x side; with `pieces` above 1 it is split where
   * `roundedPlate` splits, each piece ending in `left` and `right`.
   * Callbacks are numbered along the straight runs, a split run counting as
   * two. All the pieces are one part, as in boxes.py.
   */
  surroundingWall(
    x: number,
    y: number,
    r: number,
    h: number,
    opts: {
      bottom?: EdgeSpec;
      top?: EdgeSpec;
      left?: EdgeSpec;
      right?: EdgeSpec;
      pieces?: number;
      extendCorners?: boolean;
      callback?: Callback;
      move?: string | null;
      label?: string;
    } = {},
  ): void {
    const { extendCorners = true, callback, move, label = '' } = opts;
    let pieces = opts.pieces ?? 1;
    const t = this.thickness;
    let c4 = (r + this.burn) * Math.PI * 0.5; // a quarter circle
    c4 = c4 / (this.getEdge('X').settings as FlexSettings).stretch;

    const top = this.getEdge(opts.top ?? 'e');
    const bottom = this.getEdge(opts.bottom ?? 'e');
    const left = this.getEdge(opts.left ?? 'D');
    const right = this.getEdge(opts.right ?? 'd');

    // boxes.py assumes each edge starts and ends at the same width.
    const topwidth = extendCorners ? t : top.startWidth();
    const bottomwidth = extendCorners ? t : bottom.startWidth();

    const overallwidth =
      2 * x + 2 * y - 8 * r + 4 * c4 + (this.getEdge('d').spacing() + this.getEdge('D').spacing() + this.spacing) * pieces;
    const overallheight = h + Math.max(t, top.spacing()) + Math.max(t, bottom.spacing());

    if (this.move(overallwidth, overallheight, move, true)) return;

    this.moveTo(left.spacing(), bottom.margin());

    let wallcount = 0;
    let tops: number[] = []; // what the top runs along, flex and straight in turn

    let sides: number[];
    if (pieces <= 2 && y - 2 * r < 1e-3) {
      // Leave out the y sides when they have no length.
      c4 *= 2;
      sides = [x / 2 - r, x - 2 * r, x - 2 * r];
      if (pieces > 0) pieces += 1;
    } else {
      sides = [x / 2 - r, y - 2 * r, x - 2 * r, y - 2 * r, x - 2 * r];
    }

    const flex = this.getEdge('X') as FlexEdge;
    for (let nr = 0; nr < sides.length; nr++) {
      const l = sides[nr]!;
      if (this.splitWall(pieces, nr) && nr > 0) {
        this.cc(callback ?? null, wallcount, 0, bottomwidth + this.burn);
        wallcount += 1;
        bottom.call(l / 2);
        tops.push(l / 2);

        // Close this piece back along the top.
        this.savedContext(() => {
          this.edgeCorner(bottom, right, 90);
          right.call(h);
          this.edgeCorner(right, top, 90);
          [...tops].reverse().forEach((d, n) => {
            if (n % 2) {
              // Over a flex section the top stays plain.
              this.step(topwidth - top.endWidth());
              this.edge(d);
              this.step(top.startWidth() - topwidth);
            } else {
              top.call(d);
            }
          });
          this.edgeCorner(top, left, 90);
          left.call(h);
          this.edgeCorner(left, bottom, 90);
        });

        if (nr === sides.length - 1) break;
        // Start the next piece.
        tops = [];
        this.moveTo(right.margin() + left.margin() + this.spacing);
        this.cc(callback ?? null, wallcount, 0, bottomwidth + this.burn);
        wallcount += 1;
        bottom.call(l / 2);
        tops.push(l / 2);
      } else {
        this.cc(callback ?? null, wallcount, 0, bottomwidth + this.burn);
        wallcount += 1;
        bottom.call(l);
        tops.push(l);
      }
      this.step(bottomwidth - bottom.endWidth());
      flex.call(c4, { h: h + topwidth + bottomwidth });
      this.step(bottom.startWidth() - bottomwidth);
      tops.push(c4);
    }

    this.move(overallwidth, overallheight, move, false, label);
  }

  /** A corrugated run, to give a finger something to grip, ported from boxes.py `grip`. */
  grip(length: number, depth: number): void {
    const grooves = Math.max(Math.floor(length / (depth * 2.0)) + 1, 1);
    depth = length / grooves / 4.0;
    for (let groove = 0; groove < grooves; groove++) {
      this.corner(90, depth);
      this.corner(-180, depth);
      this.corner(90, depth);
    }
  }

  // boxes.py's _latchHole and _latchGrip. Console2 has a latchHole of its own.
  private doorLatchHole(length: number): void {
    this.edge(1.1 * this.thickness);
    this.corner(-90);
    this.edge(length / 2.0 + 0.2 * this.thickness);
    this.corner(-90);
    this.edge(1.1 * this.thickness);
  }

  private doorLatchGrip(length: number, extraLength = 0.0): void {
    this.corner(90, this.thickness / 4.0);
    this.grip(length / 2.0 - this.thickness / 2.0 - 0.2 * this.thickness + extraLength, this.thickness / 2.0);
    this.corner(90, this.thickness / 4.0);
  }

  /**
   * The latch that holds a flex box's door shut, ported from boxes.py
   * `latch`: a tab on the box side (`positive`), or on the door a slot with a
   * grip beside it. `reverse` when running away from the latch.
   */
  latch(length: number, positive = true, reverse = false, extraLength = 0.0): void {
    const t = this.thickness;
    if (positive) {
      const poly = [0, -90, t, 90, length / 2.0, 90, t, -90, length / 2.0];
      this.polyline(...(reverse ? [...poly].reverse() : poly));
    } else {
      if (reverse) this.doorLatchGrip(length, extraLength);
      else this.corner(90);
      this.doorLatchHole(length);
      if (!reverse) this.doorLatchGrip(length, extraLength);
      else this.corner(90);
    }
  }

  /** Right triangle, used for brackets and shelf supports. */
  rectangularTriangle(
    x: number,
    y: number,
    edges: string | EdgeSpec[] = 'eee',
    opts: {
      r?: number;
      num?: number;
      bedBolts?: (BoltPolicy | null)[] | BoltPolicy | null;
      bedBoltSettings?: readonly number[][] | readonly number[] | null;
      callback?: Callback;
      move?: string | null;
      label?: string;
    } = {},
  ): void {
    const { r: rIn = 0.0, num = 1, bedBolts = null, bedBoltSettings = null, callback, move, label = '' } = opts;

    const specs = typeof edges === 'string' ? Array.from(edges) : edges;
    const e = specs.map((s) => this.getEdge(s));
    if (e.length === 2) e.push(this.edges['e']!);
    if (e.length !== 3) throw new Error('two or three edges required');
    if (num <= 0) return;

    const r = Math.min(rIn, x, y);
    const a = Math.atan2(y - r, x - r);
    const alpha = a / DEG;

    let width: number;
    if (a > 0) {
      width = x + (e[2]!.spacing() + this.spacing) / Math.sin(a) + e[1]!.spacing() + this.spacing;
    } else {
      width = x + (e[2]!.spacing() + this.spacing) + e[1]!.spacing() + this.spacing;
    }
    let height = y + e[0]!.spacing() + e[2]!.spacing() * Math.cos(a) + 2 * this.spacing + this.spacing;
    if (num > 1) width = 2 * width - x + r - this.spacing;

    const dx = width - x - e[1]!.spacing() - this.spacing / 2;
    const dy = e[0]!.margin() + this.spacing / 2;

    const overallwidth = width * (Math.floor(num / 2) + (num % 2)) - this.spacing;
    const overallheight = height - this.spacing;

    if (this.move(overallwidth, overallheight, move, true)) return;

    if (this.debug) this.rectangularHole(width / 2, height / 2, width, height);

    this.moveTo(dx - this.spacing / 2, dy - this.spacing / 2);

    for (let n = 0; n < num; n++) {
      const lengths = [x, y];
      for (let i = 0; i < 2; i++) {
        this.cc(callback, i, 0, e[i]!.startWidth() + this.burn);
        e[i]!.call(lengths[i]!, {
          bedBolts: this.getEntry(bedBolts as BoltPolicy | BoltPolicy[] | null, i),
          bedBoltSettings: this.getEntry(bedBoltSettings as never, i),
        });
        if (i === 0) this.edgeCorner(e[i]!, e[i + 1]!, 90);
      }
      this.edgeCorner(e[1]!, 'e', 90);

      this.corner(alpha, r);
      this.cc(callback, 2);
      this.step(e[2]!.startWidth());
      e[2]!.call(Math.sqrt((x - r) ** 2 + (y - r) ** 2));
      this.step(-e[2]!.endWidth());
      this.corner(90 - alpha, r);
      this.edge(e[0]!.startWidth());
      this.corner(90);
      this.ctx.stroke();

      this.moveTo(width - 2 * dx, height - 2 * dy, 180);
      if (n % 2) this.moveTo(width);
    }

    this.move(overallwidth, overallheight, move, false, label);
  }

  /**
   * Place `n` copies of the same part in rows of `width`.
   * `part` must accept a move directive and otherwise draw itself.
   */
  partsMatrix(
    n: number,
    width: number,
    move: string | null | undefined,
    part: (move: string) => void,
  ): void {
    if (n <= 0) return;
    if (!width) width = n;

    const rows = Math.floor(n / width) + (n % width ? 1 : 0);
    const terms = (move ?? '').split(/\s+/).filter(Boolean);

    // Reserve space by moving before drawing anything.
    for (const m of terms) {
      if (m === 'left') for (let i = 0; i < width; i++) part('left only');
      if (m === 'down') for (let i = 0; i < rows; i++) part('down only');
    }

    for (let i = 0; i < rows; i++) {
      this.savedContext(() => {
        for (let j = 0; j < width; j++) {
          if (terms.includes('only')) break;
          if (width * i + j >= n) break;
          part('right');
        }
      });
      part('up only');
    }

    if (!terms.includes('up')) {
      for (let i = 0; i < rows; i++) part('down only');
    }
    if (terms.includes('right')) {
      for (let i = 0; i < width; i++) part('right only');
    }
  }

  /** Wrap a drawing callback so it is mirrored across the y axis. */
  mirrorX(f: () => void, offset = 0.0): () => void {
    return () => {
      this.moveTo(offset, 0);
      this.savedContext(() => {
        this.ctx.scale(-1, 1);
        f();
      });
    };
  }

  /** Wrap a drawing callback so it is mirrored across the x axis. */
  mirrorY(f: () => void, offset = 0.0): () => void {
    return () => {
      this.moveTo(0, offset);
      this.savedContext(() => {
        this.ctx.scale(1, -1);
        f();
      });
    };
  }

  extents(): Extents {
    return this.surface.extents();
  }
}

/**
 * Nut sizes boxes.py knows by name, as (width across the flats, height,
 * shaft diameter) in mm. `nutHole` uses the width.
 */
export const HEX_SIZES: Record<string, readonly [number, number, number]> = {
  'M1.6': [3.2, 1.3, 1.6],
  M2: [4, 1.6, 2],
  'M2.5': [5, 2.0, 2.5],
  M3: [5.5, 2.4, 3],
  M4: [7, 3.2, 4],
  M5: [8, 4.7, 5],
  M6: [10, 5.2, 6],
  M8: [13.7, 6.8, 8],
  M10: [16, 8.4, 10],
  M12: [18, 10.8, 12],
  M14: [21, 12.8, 14],
  M16: [24, 14.8, 16],
  M20: [30, 18.0, 20],
  M24: [36, 21.5, 24],
  M30: [46, 25.6, 30],
  M36: [55, 31, 36],
  M42: [65, 34, 42],
  M48: [75, 38, 48],
  M56: [85, 45, 56],
  M64: [95, 51, 64],
  '#0': [0.156 * 25.4, 0.05 * 25.4, 0.06 * 25.4],
  '#1': [0.156 * 25.4, 0.05 * 25.4, 0.073 * 25.4],
  '#2': [0.188 * 25.4, 0.066 * 25.4, 0.086 * 25.4],
  '#3': [0.188 * 25.4, 0.066 * 25.4, 0.099 * 25.4],
  '#4': [0.25 * 25.4, 0.098 * 25.4, 0.112 * 25.4],
  '#5': [0.312 * 25.4, 0.114 * 25.4, 0.125 * 25.4],
  '#6': [0.312 * 25.4, 0.114 * 25.4, 0.138 * 25.4],
  '#8': [0.344 * 25.4, 0.13 * 25.4, 0.164 * 25.4],
  '#10': [0.375 * 25.4, 0.13 * 25.4, 0.19 * 25.4],
  '#12': [0.438 * 25.4, 0.161 * 25.4, 0.216 * 25.4],
  '1/4': [0.438 * 25.4, 0.226 * 25.4, 0.25 * 25.4],
  '5/16': [0.562 * 25.4, 0.273 * 25.4, (5 / 16) * 25.4],
  '3/8': [0.625 * 25.4, 0.337 * 25.4, (3 / 8) * 25.4],
  '7/16': [0.688 * 25.4, 0.385 * 25.4, (7 / 16) * 25.4],
  '1/2': [0.75 * 25.4, 0.448 * 25.4, (1 / 2) * 25.4],
  '9/16': [0.875 * 25.4, 0.496 * 25.4, (9 / 16) * 25.4],
  '5/8': [0.938 * 25.4, 0.559 * 25.4, (5 / 8) * 25.4],
  '3/4': [1.125 * 25.4, 0.665 * 25.4, (3 / 4) * 25.4],
  '7/8': [1.312 * 25.4, 0.776 * 25.4, (7 / 8) * 25.4],
  '1': [1.5 * 25.4, 0.887 * 25.4, 1 * 25.4],
  '1-1/8': [1.688 * 25.4, 0.999 * 25.4, (1 + 1 / 8) * 25.4],
  '1-1/4': [1.875 * 25.4, 1.094 * 25.4, (1 + 1 / 4) * 25.4],
  '1-3/8': [2.062 * 25.4, 1.206 * 25.4, (1 + 3 / 8) * 25.4],
  '1-1/2': [2.25 * 25.4, 1.317 * 25.4, (1 + 1 / 2) * 25.4],
  '1-5/8': [2.438 * 25.4, 1.429 * 25.4, (1 + 5 / 8) * 25.4],
  '1-3/4': [2.625 * 25.4, 1.54 * 25.4, (1 + 3 / 4) * 25.4],
  '1-7/8': [2.813 * 25.4, 1.651 * 25.4, (1 + 7 / 8) * 25.4],
  '2': [3.0 * 25.4, 1.763 * 25.4, 2 * 25.4],
  '2-1/4': [3.375 * 25.4, 1.986 * 25.4, (2 + 1 / 4) * 25.4],
  '2-1/2': [3.75 * 25.4, 2.209 * 25.4, (2 + 1 / 2) * 25.4],
};
