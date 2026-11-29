/**
 * Chest hinges, ported from boxes.py `boxes/edges.py` (`ChestHingeSettings`
 * and its four edge classes).
 *
 * The hinge is cut into the side walls themselves: the box side ends in a
 * round knuckle with a disc-shaped hole (`o`, `O` the mirror image), the lid
 * side in a hook that wraps round it (`p`, `P`). The lid's back carries the
 * pins that ride in the holes (`q`), and the box's front stands proud by the
 * knuckle's height to match (`Q`).
 */
import type { Boxes } from '../boxes';
import { BaseEdge, Edge } from './base';
import { Settings } from './settings';

type Poly = Array<number | [number, number]>;

export class ChestHingeSettings extends Settings {
  static override absoluteParams = {
    finger_joints_on_box: false,
    finger_joints_on_lid: false,
  };

  static override relativeParams = {
    pin_height: 2.0,
    hinge_strength: 1.0,
    play: 0.1,
  };

  get pin_height(): number { return this.getNum('pin_height'); }
  get hinge_strength(): number { return this.getNum('hinge_strength'); }
  get play(): number { return this.getNum('play'); }
  get finger_joints_on_box(): boolean { return this.getBool('finger_joints_on_box'); }
  get finger_joints_on_lid(): boolean { return this.getBool('finger_joints_on_lid'); }

  override checkValues(): void {
    if (this.pin_height / this.thickness < 1.2) {
      throw new Error("ChestHingeSettings: 'pin_height' must be >= 1.2");
    }
  }

  /** Length of the pin's flat, where it meets the knuckle's disc. */
  pinheight(): number {
    return ((0.9 * this.pin_height) ** 2 - this.thickness ** 2) ** 0.5;
  }

  edgeObjects(boxes: Boxes, chars = 'oOpPqQ', add = true): BaseEdge[] {
    const edges: BaseEdge[] = [
      new ChestHinge(boxes, this),
      new ChestHinge(boxes, this, true),
      new ChestHingeTop(boxes, this),
      new ChestHingeTop(boxes, this, true),
      new ChestHingePin(boxes, this),
      new ChestHingeFront(boxes, this),
    ];
    edges.forEach((e, i) => {
      if (i < chars.length) e.char = chars[i]!;
    });
    if (add) boxes.addParts(edges);
    return edges;
  }
}

/** The box side's knuckle, with the hole the lid's pin turns in. */
export class ChestHinge extends BaseEdge {
  override char: string | null = 'o';
  override description = 'Edge with chest hinge';
  declare settings: ChestHingeSettings;
  readonly reversed: boolean;

  constructor(boxes: Boxes, settings: ChestHingeSettings, reversed = false) {
    super(boxes, settings);
    this.reversed = reversed;
    this.char = reversed ? 'O' : 'o';
    this.description += reversed ? ' (end)' : ' (start)';
  }

  call(l: number): void {
    const t = this.settings.thickness;
    const p = this.settings.pin_height;
    const s = this.settings.hinge_strength;
    const pinh = this.settings.pinheight();
    if (this.reversed) {
      this.hole(l + t, 0, p, 0, 4);
      this.boxes.rectangularHole(l + 0.5 * t, -0.5 * pinh, t, pinh);
    } else {
      this.hole(-t, -s - p, p, 0, 4);
      this.boxes.rectangularHole(-0.5 * t, -s - p - 0.5 * pinh, t, pinh);
    }

    let finalSegment: number;
    let drawRestOfEdge = (): void => {};
    if (this.settings.finger_joints_on_box) {
      finalSegment = t - s;
      drawRestOfEdge = () => this.boxes.edges['F']!.call(l - p);
    } else {
      finalSegment = l + t - p - s;
    }

    const poly: Poly = [0, -180, t, [270, p + s], 0, -90, finalSegment];

    if (this.reversed) {
      drawRestOfEdge();
      this.polyline(...[...poly].reverse());
    } else {
      this.polyline(...poly);
      drawRestOfEdge();
    }
  }

  override margin(): number {
    if (this.reversed) return 0.0;
    return this.settings.pin_height + this.settings.hinge_strength;
  }

  override startWidth(): number {
    if (this.reversed) return this.settings.pin_height + this.settings.hinge_strength;
    return 0.0;
  }

  override endWidth(): number {
    if (this.reversed) return 0.0;
    return this.settings.pin_height + this.settings.hinge_strength;
  }
}

/** The lid side's hook, which wraps round the box side's knuckle. */
// Constructed with the knuckle's characters, as in boxes.py; `edgeObjects`
// renames them `p`/`P`.
export class ChestHingeTop extends ChestHinge {
  override call(l: number): void {
    const t = this.settings.thickness;
    const p = this.settings.pin_height;
    const s = this.settings.hinge_strength;
    const play = this.settings.play;

    let finalSegment: number;
    let drawRestOfEdge = (): void => {};
    if (this.settings.finger_joints_on_lid) {
      finalSegment = t - s - play;
      drawRestOfEdge = () => this.boxes.edges['F']!.call(l - p);
    } else {
      finalSegment = l + t - p - s - play;
    }

    const poly: Poly = [0, -180, t, -180, 0, [-90, p + s + play], 0, 90, finalSegment];

    if (this.reversed) {
      drawRestOfEdge();
      this.polyline(...[...poly].reverse());
    } else {
      this.polyline(...poly);
      drawRestOfEdge();
    }
  }

  private width(): number {
    return this.settings.play + this.settings.pin_height + this.settings.hinge_strength;
  }

  override startWidth(): number {
    return this.reversed ? this.width() : 0.0;
  }

  override endWidth(): number {
    return this.reversed ? 0.0 : this.width();
  }

  override margin(): number {
    return this.reversed ? 0.0 : this.width();
  }
}

/** The lid back's two pins, one at each end. */
export class ChestHingePin extends BaseEdge {
  override char: string | null = 'q';
  override description = 'Edge with pins for an chest hinge';
  declare settings: ChestHingeSettings;

  call(l: number): void {
    const t = this.settings.thickness;
    const p = this.settings.pin_height;
    const s = this.settings.hinge_strength;
    const pinh = this.settings.pinheight();

    let middleSegment: number[];
    let drawRestOfEdge = (): void => {};
    if (this.settings.finger_joints_on_lid) {
      middleSegment = [0];
      drawRestOfEdge = () => {
        this.edge(t);
        this.boxes.edges['F']!.call(l);
        this.edge(t);
      };
    } else {
      middleSegment = [l + 2 * t];
    }

    const poly: Poly = [0, -90, this.settings.play + s + p - pinh, -90, t, 90, pinh, 90];
    this.polyline(...poly);
    drawRestOfEdge();
    this.polyline(...middleSegment, ...[...poly].reverse());
  }

  override margin(): number {
    return this.settings.play + this.settings.pin_height + this.settings.hinge_strength;
  }
}

/** The box front, standing as tall as the knuckles at the back. */
export class ChestHingeFront extends Edge {
  override char: string | null = 'Q';
  override description = 'Edge opposing a chest hinge';
  declare settings: ChestHingeSettings;

  override startWidth(): number {
    return this.settings.pin_height + this.settings.hinge_strength;
  }
}
