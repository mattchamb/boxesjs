/**
 * Slide-on lids, ported from boxes.py `boxes/edges.py` (`SlideOnLidSettings`,
 * `LidEdge`, `LidHoleEdge`, `LidRight`, `LidLeft`, `LidSideRight`,
 * `LidSideLeft`).
 *
 * The lid slides in from the front along grooves formed by the side walls,
 * which stand `edge_width` above it. The back is a finger joint (`l` on the
 * lid, `L` holes in the box back); `m`/`n` are the lid's left and right
 * edges, `M`/`N` the box sides' matching rails. A spring cut into the lid
 * clicks into a hole in the rail to hold it shut.
 *
 * The settings are a finger joint's, with their own defaults, so the back
 * joint can differ from the box's other finger joints.
 */
import type { Boxes } from '../boxes';
import { BaseEdge, type EdgeCallOptions } from './base';
import { FingerHoleEdge, FingerJointEdge, FingerJointSettings } from './fingerjoint';

const DEG = Math.PI / 180;
type Poly = Array<number | [number, number]>;

export type SlideOnLidSpring = 'both' | 'none' | 'left' | 'right';

export class SlideOnLidSettings extends FingerJointSettings {
  static override absoluteParams = {
    ...FingerJointSettings.absoluteParams,
    second_pin: true,
    spring: ['both', 'none', 'left', 'right'] as const,
    hole_width: 0,
  };

  static override relativeParams = {
    ...FingerJointSettings.relativeParams,
    play: 0.05,
    finger: 3.0,
    space: 2.0,
  };

  get second_pin(): boolean { return this.getBool('second_pin'); }
  get spring(): SlideOnLidSpring { return this.getStr('spring') as SlideOnLidSpring; }
  get hole_width(): number { return this.getNum('hole_width'); }

  /**
   * boxes.py's default `chars` is None, which keeps each class's own char
   * (`l L n m N M`, in this order), so no default string is given here: one
   * read off the docs as `lLmMnN` would swap the left and right edges.
   */
  override edgeObjects(boxes: Boxes, chars: string | null = null, add = true): BaseEdge[] {
    const edges: BaseEdge[] = [
      new LidEdge(boxes, this),
      new LidHoleEdge(boxes, this),
      new LidRight(boxes, this),
      new LidLeft(boxes, this),
      new LidSideRight(boxes, this),
      new LidSideLeft(boxes, this),
    ];
    if (chars !== null) {
      edges.forEach((e, i) => {
        if (i < chars.length) e.char = chars[i]!;
      });
    }
    if (add) boxes.addParts(edges);
    return edges;
  }
}

/** The lid's back: a finger joint, broken by a finger grip when `hole_width` is set. */
export class LidEdge extends FingerJointEdge {
  override char: string | null = 'l';
  override description = 'Edge for slide on lid (back)';
  declare settings: SlideOnLidSettings;

  // boxes.py swallows bed bolts here, so the joint is never bolted.
  override call(length: number, _opts: EdgeCallOptions = {}): void {
    const hw = this.settings.hole_width;
    if (hw > 0) {
      super.call((length - hw) / 2);
      // GroovedEdgeBase.groove_arc at its defaults, borrowed unbound upstream.
      const side = hw / Math.sin(90 * DEG) / 2;
      this.corner(90);
      this.corner(-90, side);
      this.corner(-90, side);
      this.corner(90);
      super.call((length - hw) / 2);
    } else {
      super.call(length);
    }
  }
}

/** The box back's finger holes for the lid, with a gap under the finger grip. */
export class LidHoleEdge extends FingerHoleEdge {
  override char: string | null = 'L';
  override description = 'Edge for slide on lid (box back)';
  declare settings: SlideOnLidSettings;

  override call(length: number, _opts: EdgeCallOptions = {}): void {
    const hw = this.settings.hole_width;
    if (hw > 0) {
      super.call((length - hw) / 2);
      this.edge(hw);
      super.call((length - hw) / 2);
    } else {
      super.call(length);
    }
  }
}

/** The lid's right edge (`n`); `LidLeft` (`m`) is the same drawn in reverse. */
export class LidRight extends BaseEdge {
  override char: string | null = 'n';
  override description = 'Edge for slide on lid (right)';
  declare settings: SlideOnLidSettings;
  protected rightside = true;

  call(length: number): void {
    const t = this.boxes.thickness;
    const spring = this.rightside
      ? ['right', 'both'].includes(this.settings.spring)
      : ['left', 'both'].includes(this.settings.spring);

    let p: Poly;
    if (spring) {
      const l = Math.min(6 * t, length - 2 * t);
      const a = 30;
      const sqt = (0.4 * t) / Math.cos(a * DEG);
      const sw = 0.5 * t;
      p = [0, 90, 1.5 * t + sw, -90, l, [-180, 0.25 * t], l - 0.2 * t, 90, sw, 90 - a, sqt, 2 * a, sqt, -a, length - t];
    } else {
      p = [t, 90, t, -90, length - t];
    }

    if (this.settings.second_pin) {
      const pinl = 2 * t;
      p.splice(p.length - 1, 1, length - 2 * t - pinl, -90, t, 90, pinl, 90, t, -90, t);
    }

    if (!this.rightside) p = [...p].reverse();
    this.polyline(...p);
  }

  override startWidth(): number {
    return this.rightside ? this.boxes.thickness : 0.0;
  }

  override endWidth(): number {
    return this.rightside ? 0.0 : this.boxes.thickness;
  }

  override margin(): number {
    return this.rightside ? 0.0 : this.boxes.thickness;
  }
}

export class LidLeft extends LidRight {
  override char: string | null = 'm';
  override description = 'Edge for slide on lid (left)';
  protected override rightside = false;
}

/** The box's right side (`N`): the rail the lid slides under; `M` is its mirror. */
export class LidSideRight extends BaseEdge {
  override char: string | null = 'N';
  override description = 'Edge for slide on lid (box right)';
  declare settings: SlideOnLidSettings;
  protected rightside = true;

  call(length: number): void {
    const t = this.boxes.thickness;
    const s = this.settings.play;
    const pin = this.settings.second_pin;
    const ew = this.settings.edge_width;
    const r = ew / 3;
    const spring = this.rightside
      ? ['right', 'both'].includes(this.settings.spring)
      : ['left', 'both'].includes(this.settings.spring);

    let p: Poly = spring
      ? [s, -90, t + s, -90, t + s, 90, ew - s / 2, 90, length + t]
      : [t + s, -90, t + s, -90, 2 * t + s, 90, ew - s / 2, 90, length + t];

    if (pin) {
      const pinl = 2 * t;
      const last = p[p.length - 1] as number;
      p.splice(
        p.length - 1, 1,
        last - 1.5 * t - 2 * pinl - r, [90, r], ew + t + s / 2 - r, -90, 2 * pinl + s + 0.5 * t, -90, t + s, -90,
        pinl - r, [90, r], ew - s / 2 - 2 * r, [90, r], pinl + t - s - r,
      );
    }

    let holex = 0.6 * t;
    let holey = -0.5 * t + this.burn - s / 2;
    if (this.rightside) {
      p = [...p].reverse();
      holex = length - holex;
      holey = ew + 0.5 * t + this.burn;
    }

    if (spring) this.boxes.rectangularHole(holex, holey, 0.4 * t, t + 2 * s);
    this.polyline(...p);
  }

  override startWidth(): number {
    return this.rightside ? this.boxes.thickness + this.settings.edge_width : -this.settings.play / 2;
  }

  override endWidth(): number {
    return this.rightside ? -this.settings.play / 2 : this.boxes.thickness + this.settings.edge_width;
  }

  override margin(): number {
    return this.rightside ? 0.0 : this.boxes.thickness + this.settings.edge_width + this.settings.play / 2;
  }
}

export class LidSideLeft extends LidSideRight {
  override char: string | null = 'M';
  override description = 'Edge for slide on lid (box left)';
  protected override rightside = false;
}
