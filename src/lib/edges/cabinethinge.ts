/**
 * Cabinet hinges, ported from boxes.py `boxes/edges.py`
 * (`CabinetHingeSettings`, `CabinetHingeEdge`).
 *
 * Each hinge is a row of loose eyes threaded on a metal pin. The box wall
 * (`u`) and the lid (`U`) each get alternate slots for the eyes' tabs, and
 * `parts()` draws the eyes themselves. `v`/`V` are the same for a lid that
 * opens through 90°, where the box wall's slots move down by a thickness to
 * leave the lid room.
 */
import type { Boxes } from '../boxes';
import { BaseEdge } from './base';
import { Settings } from './settings';

const DEG = Math.PI / 180;

type Poly = Array<number | [number, number]>;

export type CabinetHingeStyle = 'inside' | 'outside';

export class CabinetHingeSettings extends Settings {
  static override absoluteParams = {
    bore: 3.2,
    eyes_per_hinge: 5,
    hinges: 2,
    style: ['inside', 'outside'] as const,
  };

  static override relativeParams = {
    eye: 1.5,
    play: 0.05,
    spacing: 2.0,
  };

  get bore(): number { return this.getNum('bore'); }
  get eyes_per_hinge(): number { return this.getNum('eyes_per_hinge'); }
  get hinges(): number { return this.getNum('hinges'); }
  get style(): CabinetHingeStyle { return this.getStr('style') as CabinetHingeStyle; }
  get eye(): number { return this.getNum('eye'); }
  get play(): number { return this.getNum('play'); }
  get spacing(): number { return this.getNum('spacing'); }

  edgeObjects(boxes: Boxes, chars = 'uUvV', add = true): CabinetHingeEdge[] {
    const edges = [
      new CabinetHingeEdge(boxes, this),
      new CabinetHingeEdge(boxes, this, true),
      new CabinetHingeEdge(boxes, this, false, true),
      new CabinetHingeEdge(boxes, this, true, true),
    ];
    edges.forEach((e, i) => {
      if (i < chars.length) e.char = chars[i]!;
    });
    if (add) boxes.addParts(edges);
    return edges;
  }
}

export class CabinetHingeEdge extends BaseEdge {
  override char: string | null = 'u';
  override description = 'Edge with cabinet hinges';
  declare settings: CabinetHingeSettings;
  readonly top: boolean;
  readonly angled: boolean;

  constructor(boxes: Boxes, settings: CabinetHingeSettings, top = false, angled = false) {
    super(boxes, settings);
    this.top = top;
    this.angled = angled;
    this.char = 'uUvV'[Number(top) + 2 * Number(angled)]!;
  }

  override startWidth(): number {
    return this.top && this.angled ? this.settings.thickness : 0.0;
  }

  /** The eye's radius as the slots see it, moved for an angled or outside hinge. */
  private eyeOffset(): number {
    const t = this.settings.thickness;
    if (this.settings.style === 'outside' && this.angled) return t;
    if (this.angled && !this.top) return this.settings.eye - t;
    return this.settings.eye;
  }

  private poly(): [Poly, number] {
    const n = this.settings.eyes_per_hinge;
    const p = this.settings.play;
    const t = this.settings.thickness;
    const spacing = this.settings.spacing;
    const e = this.eyeOffset();
    const top = Number(this.top);

    // The top starts with a space, the box side with an eye.
    const poly: Poly = this.top ? [spacing, 90, e + p] : [spacing + p, 90, e + p, 0];
    for (let i = 0; i < n; i++) {
      if ((i % 2) ^ top) {
        if (i === 0) poly.push(-90, t + 2 * p, 90);
        else poly.push(90, t + 2 * p, 90);
      } else {
        poly.push(t - p, -90, t, -90, t - p);
      }
    }

    if ((n % 2) ^ top) {
      // Ended on an eye.
      poly.push(0, e + p, 90, p + spacing);
    } else {
      // Ended on a space.
      poly.splice(poly.length - 1, 1, -90, e + p, 90, 0 + spacing);
    }

    const width = (t + p) * n + p + 2 * spacing;
    return [poly, width];
  }

  call(l: number): void {
    const n = this.settings.eyes_per_hinge;
    const p = this.settings.play;
    const t = this.settings.thickness;
    const [poly, width] = this.poly();
    const e = this.eyeOffset();
    const top = Number(this.top);

    // Where not even one hinge fits, boxes.py draws nothing at all.
    const hn = Math.min(this.settings.hinges, Math.floor(l / width));

    if (hn === 1) this.edge((l - width) / 2, 2);

    for (let j = 0; j < hn; j++) {
      for (let i = 0; i < n; i++) {
        if (!((i % 2) ^ top)) {
          this.boxes.rectangularHole(this.settings.spacing + 0.5 * t + p + i * (t + p), e + 2.5 * t, t, t);
        }
      }
      this.polyline(...poly);
      if (j < hn - 1) this.edge((l - hn * width) / (hn - 1), 2);
    }

    if (hn === 1) this.edge((l - width) / 2, 2);
  }

  /** The loose eyes, all hinges' worth. */
  parts(move?: string | null): void {
    const e = this.settings.eye;
    const b = this.settings.bore;
    const t = this.settings.thickness;
    const spacing = this.boxes.spacing;

    const n = this.settings.eyes_per_hinge * this.settings.hinges;
    const pairs = Math.floor(n / 2) + 2 * (n % 2);

    let th: number;
    let tw: number;
    if (this.settings.style === 'outside') {
      th = 2 * e + 4 * t;
      tw = n * (Math.max(3 * t, 2 * e) + spacing);
    } else {
      th = 4 * e + 3 * t + spacing;
      tw = Math.max(e, 2 * t) * pairs;
    }

    if (this.boxes.move(tw, th, move, true, 'hinges')) return;

    if (this.settings.style === 'outside') {
      const ax = Math.max(t / 2, e - t);
      this.moveTo(t + ax);
      for (let i = 0; i < n; i++) {
        let l: number;
        if (this.angled) l = i > Math.floor(n / 2) ? 4 * t + ax : 5 * t + ax;
        else l = 3 * t + e;
        this.hole(0, e, b / 2.0);
        const da = Math.asin((t - ax) / e);
        const dad = da / DEG;
        const dy = e * (1 - Math.cos(da));
        this.polyline(0, [180 - dad, e], 0, -90 + dad, dy + l - e, [90, t]);
        this.polyline(0, 90, t, -90, t, 90, t, 90, t, -90, t, -90, t, 90, t, 90, ax + t - e, -90, l - 3 * t, [90, e]);
        this.moveTo(2 * Math.max(e, 1.5 * t) + spacing);
      }
      this.boxes.move(tw, th, move, false, 'hinges');
      return;
    }

    let corner: Poly;
    if (e <= 2 * t) {
      if (this.angled) corner = [2 * e - t, [90, 2 * t - e], 0, -90, t, [90, e]];
      else corner = [2 * e, [90, 2 * t]];
    } else {
      const a = Math.asin((2 * t) / e);
      const ang = a / DEG;
      corner = [e * (1 - Math.cos(a)) + 2 * t, -90 + ang, 0, [180 - ang, e]];
    }
    this.moveTo(Math.max(e, 2 * t));
    for (let i = 0; i < n; i++) {
      this.hole(0, e, b / 2.0);
      this.polyline(0, [180, e], 0, -90, t, 90, t, -90, t, -90, t, 90, t, 90, t, [90, t], ...corner);
      this.moveTo(spacing, 4 * e + 3 * t + spacing, 180);
      if (i % 2) this.moveTo(2 * Math.max(e, 2 * t) + 2 * spacing);
    }

    // Width and height swapped, as in boxes.py: the sheet layout depends on it.
    this.boxes.move(th, tw, move, false, 'hinges');
  }
}
