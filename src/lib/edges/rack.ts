/**
 * Rack (and pinion) edge `R`, ported from boxes.py `boxes/edges.py`
 * (`GearSettings`, `RackEdge`). The edge is a rack's toothed line, drawn by
 * the same `Gears.rack` that the Rack and Pinion generator uses.
 */
import type { Boxes } from '../boxes';
import { BaseEdge } from './base';
import { Settings } from './settings';

export class GearSettings extends Settings {
  static override absoluteParams = {
    dimension: 3.0,
    angle: 20.0,
    profile_shift: 20.0,
    clearance: 0.0,
  };

  static override relativeParams = {};

  get dimension(): number { return this.getNum('dimension'); }
  get angle(): number { return this.getNum('angle'); }
  get profileShift(): number { return this.getNum('profile_shift'); }
  get clearance(): number { return this.getNum('clearance'); }

  edgeObjects(boxes: Boxes, chars = 'R', add = true): BaseEdge[] {
    const edges: BaseEdge[] = [new RackEdge(boxes, this)];
    edges.forEach((e, i) => {
      if (i < chars.length) e.char = chars[i]!;
    });
    if (add) boxes.addParts(edges);
    return edges;
  }
}

export class RackEdge extends BaseEdge {
  override char: string | null = 'R';
  override description = 'Rack (and pinion) Edge';
  declare settings: GearSettings;

  call(length: number): void {
    const s = this.settings;
    const b = this.boxes;
    const teethLength = Math.floor(length / (s.dimension * Math.PI));
    // A base height just below zero makes the rack an open toothed line;
    // boxes.py uses -1E-36 for the same reason.
    const baseHeight = -1e-36;
    const baseTab = (length - teethLength * s.dimension * Math.PI) / 2.0;
    // The rack is drawn as a part, which would add the spacing round it.
    const spacing = b.spacing;
    b.spacing = 0;
    b.moveTo(length, 0, 180);
    b.gears.rack({
      dimension: s.dimension,
      angle: s.angle,
      profile_shift: s.profileShift,
      clearance: s.clearance,
      teethLength,
      baseHeight,
      baseTab,
      move: '',
    });
    b.moveTo(0, 0, 180);
    b.spacing = spacing;
  }

  override margin(): number {
    return this.settings.dimension * 1.1;
  }
}
