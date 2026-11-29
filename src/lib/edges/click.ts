/**
 * Click-on lids, ported from boxes.py `boxes/edges.py` (`ClickSettings`,
 * `ClickConnector`, `ClickEdge`).
 *
 * Two pairs of flexible hooks near each end of the box wall (`c`) bend outward
 * and snap into slots in the lid (`C`), so the lid clicks on and off without
 * glue.
 */
import type { Boxes } from '../boxes';
import { BaseEdge } from './base';
import { Settings } from './settings';

const DEG = Math.PI / 180;
type Poly = Array<number | [number, number]>;

export class ClickSettings extends Settings {
  static override absoluteParams = {
    angle: 5.0,
  };

  static override relativeParams = {
    depth: 3.0,
    bottom_radius: 0.1,
  };

  get angle(): number { return this.getNum('angle'); }
  get depth(): number { return this.getNum('depth'); }
  get bottom_radius(): number { return this.getNum('bottom_radius'); }

  edgeObjects(boxes: Boxes, chars = 'cC', add = true): BaseEdge[] {
    const edges: BaseEdge[] = [new ClickConnector(boxes, this), new ClickEdge(boxes, this)];
    edges.forEach((e, i) => {
      if (i < chars.length) e.char = chars[i]!;
    });
    if (add) boxes.addParts(edges);
    return edges;
  }
}

/** The box wall's top, carrying the hooks. */
export class ClickConnector extends BaseEdge {
  override char: string | null = 'c';
  override description = 'Click on (bottom side)';
  declare settings: ClickSettings;

  protected hook(reverse = false): void {
    const t = this.settings.thickness;
    const a = this.settings.angle;
    const d = this.settings.depth;
    const r = this.settings.bottom_radius;
    const c = Math.cos(a * DEG);
    const s = Math.sin(a * DEG);

    const p1: Poly = [0, 90 - a, c * d];
    const p2: Poly = [d + t, -90, t * 0.5, 135, t * 2 ** 0.5, 135, d + 2 * t + s * 0.5 * t];
    const p3: Poly = [c * d - s * c * 0.2 * t, -a, 0];

    if (!reverse) {
      this.polyline(...p1);
      this.corner(-180, r);
      this.polyline(...p2);
      this.corner(-180 + 2 * a, r);
      this.polyline(...p3);
    } else {
      this.polyline(...[...p3].reverse());
      this.corner(-180 + 2 * a, r);
      this.polyline(...[...p2].reverse());
      this.corner(-180, r);
      this.polyline(...[...p1].reverse());
    }
  }

  protected hookWidth(): number {
    const t = this.settings.thickness;
    const a = this.settings.angle;
    const d = this.settings.depth;
    const r = this.settings.bottom_radius;
    const c = Math.cos(a * DEG);
    const s = Math.sin(a * DEG);
    return 2 * s * d * c + 0.5 * c * t + c * 4 * r;
  }

  protected hookOffset(): number {
    const a = this.settings.angle;
    const d = this.settings.depth;
    const r = this.settings.bottom_radius;
    const c = Math.cos(a * DEG);
    const s = Math.sin(a * DEG);
    return s * d * c + 2 * r;
  }

  private finger(length: number): void {
    const t = this.settings.thickness;
    this.polyline(2 * t, 90, length, 90, 2 * t);
  }

  call(length: number): void {
    const t = this.settings.thickness;
    this.edge(4 * t);
    this.hook();
    this.finger(2 * t);
    this.hook(true);

    this.edge(length - 2 * (6 * t + 2 * this.hookWidth()), 2);

    this.hook();
    this.finger(2 * t);
    this.hook(true);
    this.edge(4 * t);
  }

  override margin(): number {
    return 2 * this.settings.thickness;
  }
}

/** The lid's edge, with the slots the hooks catch in. */
export class ClickEdge extends ClickConnector {
  override char: string | null = 'C';
  override description = 'Click on (top)';

  override startWidth(): number {
    return this.boxes.thickness;
  }

  override margin(): number {
    return 0.0;
  }

  override call(length: number): void {
    const t = this.settings.thickness;
    const o = this.hookOffset();
    const w = this.hookWidth();
    const p1: Poly = [4 * t + o, 90, t, -90, 2 * (t + w - o), -90, t, 90, 0];
    this.polyline(...p1);
    this.edge(length - 2 * (6 * t + 2 * w) + 2 * o, 2);
    this.polyline(...[...p1].reverse());
  }
}
