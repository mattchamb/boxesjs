/**
 * Pin hinges, ported from boxes.py `boxes/edges.py` (`HingeSettings`, `Hinge`,
 * `HingePin`).
 *
 * The box wall carries a round eye (`i`, `j`, `k`: at the start, the end or
 * both ends of the edge) and the lid a tongue with a slot that drops into it
 * (`I`, `J`, `K`), held by a pin through both. `I`/`J`/`K` are the lid's side.
 *
 * `style` is a plain attribute in boxes.py, not a declared parameter, so its
 * argument parser never sees it: NightLightBox's `style="flush"` default is
 * silently dropped there. Generators set it on the settings object
 * (`flush_inset` for a lid sitting between the walls), and so do the ports.
 */
import type { Boxes } from '../boxes';
import { BaseEdge } from './base';
import { Settings } from './settings';

const DEG = Math.PI / 180;

export type HingeStyle = 'outset' | 'flush' | 'flush_inset';
type Poly = Array<number | [number, number]>;

export class HingeSettings extends Settings {
  static override absoluteParams = {
    outset: false,
    pinwidth: 0.5,
    grip_percentage: 0,
  };

  static override relativeParams = {
    hingestrength: 1,
    axle: 2.0,
    grip_length: 0,
  };

  style: HingeStyle = 'outset';

  get outset(): boolean { return this.getBool('outset'); }
  get pinwidth(): number { return this.getNum('pinwidth'); }
  get grip_percentage(): number { return this.getNum('grip_percentage'); }
  get hingestrength(): number { return this.getNum('hingestrength'); }
  get axle(): number { return this.getNum('axle'); }
  get grip_length(): number { return this.getNum('grip_length'); }

  override checkValues(): void {
    if (this.axle / this.thickness < 0.1) {
      throw new Error("HingeSettings: 'axle' need to be at least 0.1 strong");
    }
  }

  edgeObjects(boxes: Boxes, chars = 'iIjJkK', add = true): BaseEdge[] {
    const edges: BaseEdge[] = [
      new Hinge(boxes, this, 1),
      new HingePin(boxes, this, 1),
      new Hinge(boxes, this, 2),
      new HingePin(boxes, this, 2),
      new Hinge(boxes, this, 3),
      new HingePin(boxes, this, 3),
    ];
    edges.forEach((e, i) => {
      if (i < chars.length) e.char = chars[i]!;
    });
    if (add) boxes.addParts(edges);
    return edges;
  }
}

/** `layout` is a bit set: 1 puts the hinge at the start, 2 at the end. */
type Layout = 1 | 2 | 3;

const LAYOUT_SUFFIX = ['', ' (start)', ' (end)', ' (both ends)'];

/** The eye: a straight edge with a rounded knuckle for the pin. */
export class Hinge extends BaseEdge {
  override char: string | null = 'i';
  override description = 'Straight edge with hinge eye';
  declare settings: HingeSettings;
  readonly layout: Layout;

  constructor(boxes: Boxes, settings: HingeSettings, layout: Layout = 1) {
    super(boxes, settings);
    this.layout = layout;
    this.char = 'eijk'[layout]!;
    this.description += LAYOUT_SUFFIX[layout];
  }

  override margin(): number {
    const t = this.settings.thickness;
    if (this.settings.style === 'outset') {
      const r = 0.5 * this.settings.axle;
      const alpha = Math.asin((0.5 * t) / r) / DEG;
      const pos = Math.cos(alpha * DEG) * r;
      return 1.5 * t + pos;
    }
    return 0.5 * t + 0.5 * this.settings.axle + this.settings.hingestrength;
  }

  private outsetHinge(reversed = false): void {
    const t = this.settings.thickness;
    const r = 0.5 * this.settings.axle;
    const alpha = Math.asin((0.5 * t) / r) / DEG;
    const pinl = (this.settings.axle ** 2 - t ** 2) ** 0.5 * this.settings.pinwidth;
    const pos = Math.cos(alpha * DEG) * r;
    const hinge: Poly = [0, 90 - alpha, 0, [-360, r], 0, 90 + alpha, t, 90, 0.5 * t, [180, t + pos], 0, [-90, 0.5 * t], 0];

    if (reversed) {
      this.polyline(...[...hinge].reverse());
      this.boxes.rectangularHole(-pos, -0.5 * t, pinl, t);
    } else {
      this.boxes.rectangularHole(pos, -0.5 * t, pinl, t);
      this.polyline(...hinge);
    }
  }

  private outsetLen(): number {
    const t = this.settings.thickness;
    const r = 0.5 * this.settings.axle;
    const alpha = Math.asin((0.5 * t) / r) / DEG;
    const pos = Math.cos(alpha * DEG) * r;
    return 2.0 * pos + 1.5 * t;
  }

  private flushHinge(reversed = false): void {
    const t = this.settings.thickness;
    const { axle, hingestrength } = this.settings;
    const hinge: Poly = [0, -90, 0.5 * t, [180, 0.5 * axle + hingestrength], 0, [-90, 0.5 * t], 0];
    const pos = 0.5 * axle + hingestrength;
    const pinl = (axle ** 2 - t ** 2) ** 0.5 * this.settings.pinwidth;

    if (reversed) {
      this.hole(0.5 * t + pos, -0.5 * t, 0.5 * axle);
      this.boxes.rectangularHole(0.5 * t + pos, -0.5 * t, pinl, t);
      this.polyline(...[...hinge].reverse());
    } else {
      this.hole(pos, -0.5 * t, 0.5 * axle);
      this.boxes.rectangularHole(pos, -0.5 * t, pinl, t);
      this.polyline(...hinge);
    }
  }

  private flushLen(): number {
    return this.settings.axle + 2.0 * this.settings.hingestrength + 0.5 * this.settings.thickness;
  }

  // boxes.py looks the methods up by style name and falls back to the flush
  // ones, so `flush_inset` draws the eye exactly as `flush` does.
  private drawHinge(reversed = false): void {
    if (this.settings.style === 'outset') this.outsetHinge(reversed);
    else this.flushHinge(reversed);
  }

  call(l: number): void {
    const hlen = this.settings.style === 'outset' ? this.outsetLen() : this.flushLen();

    if (this.layout === 1 || this.layout === 3) this.drawHinge();

    this.edge(l - (this.layout & 1) * hlen - (this.layout & 2 ? 1 : 0) * hlen, 2);

    if (this.layout === 2 || this.layout === 3) this.drawHinge(true);
  }
}

/** The lid's tongue, slotted for the pin, with an optional grip beside it. */
export class HingePin extends BaseEdge {
  override char: string | null = 'I';
  override description = 'Edge with hinge pin';
  declare settings: HingeSettings;
  readonly layout: Layout;

  constructor(boxes: Boxes, settings: HingeSettings, layout: Layout = 1) {
    super(boxes, settings);
    this.layout = layout;
    this.char = 'EIJK'[layout]!;
    this.description += LAYOUT_SUFFIX[layout];
  }

  override startWidth(): number {
    if (this.layout & 1) return 0.0;
    return Number(this.settings.outset) * this.boxes.thickness;
  }

  override endWidth(): number {
    if (this.layout & 2) return 0.0;
    return Number(this.settings.outset) * this.boxes.thickness;
  }

  override margin(): number {
    const s = this.settings;
    if (s.outset && (s.grip_percentage > 0.0 || s.grip_length > 0.0)) {
      return s.thickness + this.boxes.edges['g']!.margin();
    }
    return s.thickness;
  }

  private outsetPin(reversed = false): void {
    const t = this.settings.thickness;
    const r = 0.5 * this.settings.axle;
    const alpha = Math.asin((0.5 * t) / r) / DEG;
    const pos = Math.cos(alpha * DEG) * r;
    const pinl = (this.settings.axle ** 2 - t ** 2) ** 0.5 * this.settings.pinwidth;
    const pin: Poly = [pos - 0.5 * pinl, -90, t, 90, pinl, 90, t, -90];

    if (this.settings.outset) pin.push(pos - 0.5 * pinl + 1.5 * t, -90, t, 90, 0);
    else pin.push(pos - 0.5 * pinl);

    this.polyline(...(reversed ? [...pin].reverse() : pin));
  }

  private outsetLen(): number {
    const t = this.settings.thickness;
    const r = 0.5 * this.settings.axle;
    const alpha = Math.asin((0.5 * t) / r) / DEG;
    const pos = Math.cos(alpha * DEG) * r;
    if (this.settings.outset) return 2 * pos + 1.5 * t;
    return 2 * pos;
  }

  private flushPin(reversed = false): void {
    const t = this.settings.thickness;
    const { axle, hingestrength } = this.settings;
    const pinl = (axle ** 2 - t ** 2) ** 0.5 * this.settings.pinwidth;
    const d = (axle - pinl) / 2.0;
    let d1 = d;
    if (this.settings.style === 'flush_inset') d1 -= t;

    const pin: Poly = [hingestrength + d1, -90, t, 90, pinl, 90, t, -90, d];
    if (this.settings.outset) pin.push(0, hingestrength + 0.5 * t, -90, t, 90, 0);

    this.polyline(...(reversed ? [...pin].reverse() : pin));
  }

  private flushLen(): number {
    let l = this.settings.hingestrength + this.settings.axle;
    if (this.settings.style === 'flush_inset') l -= this.settings.thickness;
    if (this.settings.outset) l += this.settings.hingestrength + 0.5 * this.settings.thickness;
    return l;
  }

  private drawPin(reversed = false): void {
    if (this.settings.style === 'outset') this.outsetPin(reversed);
    else this.flushPin(reversed);
  }

  call(l: number): void {
    const s = this.settings;
    const plen = s.style === 'outset' ? this.outsetLen() : this.flushLen();
    let glen = (l * s.grip_percentage) / 100 + s.grip_length;
    if (!s.outset) glen = 0.0;
    glen = Math.min(glen, l - plen);
    const grip = this.boxes.edges['g']!;

    if (this.layout === 3) {
      this.drawPin();
      this.edge(l - 2 * plen, 2);
      this.drawPin(true);
    } else if (this.layout === 1) {
      this.drawPin();
      this.edge(l - plen - glen, 2);
      grip.call(glen);
    } else {
      grip.call(glen);
      this.edge(l - plen - glen, 2);
      this.drawPin(true);
    }
  }
}
