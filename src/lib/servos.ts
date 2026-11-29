/**
 * Hobby servos and the hinge-eye edges round their axles, ported from
 * boxes.py `boxes/servos.py`.
 *
 * Only `Servo9g` is offered. `servos.py` also defines `Servo9gt`, but its own
 * `ServoArg` lists `Servo9g` alone, so boxes.py's argument parser refuses
 * anything else and the taller servo can neither be chosen nor checked
 * against a golden.
 */
import type { Boxes } from './boxes';
import type { EdgeSpec } from './boxes';
import { BaseEdge } from './edges/base';
import type { FingerHoles } from './edges/fingerjoint';
import { tangent } from './geom/vectors';

const DEG = Math.PI / 180;

/**
 * A hinge eye round a servo's axle, with finger holes for the wall it stands
 * on. boxes.py subclasses `FingerHoleEdge`, but overrides everything it would
 * inherit, so here it is a plain edge holding the box's finger holes.
 */
export class EyeEdge extends BaseEdge {
  override char: string | null = 'm';
  override description = 'Hinge eye round a servo axle';
  private fingerHoles: FingerHoles;

  constructor(
    boxes: Boxes,
    private servo: Servo,
    private outset = false,
    private driven = false,
  ) {
    super(boxes, null);
    this.fingerHoles = boxes.fingerHolesObj;
  }

  call(length: number): void {
    const t = this.fingerHoles.settings.thickness;
    const posAxle = this.servo.hingeDepth();
    this.boxes.savedContext(() => {
      this.hole(length / 2.0, -posAxle, this.driven ? this.servo.axle / 2.0 : this.servo.servoAxle / 2.0);
      if (this.outset) this.fingerHoles.call(t, this.thickness / 2, length - 2 * t, 0);
      else this.fingerHoles.call(0, this.thickness / 2, length, 0);
    });
    const r = this.servo.servoAxle * 2;
    const [a, l] = tangent(length / 2, posAxle, r);
    const angle = a / DEG;
    this.polyline(0, -angle, l, [2 * angle, r], l, -angle, 0);
  }

  override startWidth(): number {
    return this.fingerHoles.settings.thickness;
  }

  override margin(): number {
    return this.servo.hingeDepth() + this.fingerHoles.settings.thickness + this.servo.servoAxle * 2;
  }
}

/** `m`, `M` outset by a thickness; `n`, `N` not. The capitals are the driven side. */
function buildEdges(boxes: Boxes, servo: Servo, chars = 'mMnN'): Record<string, EyeEdge> {
  const result: Record<string, EyeEdge> = {};
  Array.from(chars).forEach((c, n) => {
    const e = new EyeEdge(boxes, servo, n < 2, n % 2 === 1);
    e.char = c;
    result[c] = e;
  });
  return result;
}

export abstract class Servo {
  abstract readonly height: number;
  abstract readonly length: number;
  abstract readonly width: number;
  abstract readonly axlePos: number;
  abstract readonly servoAxle: number;
  readonly edgesByChar: Record<string, EyeEdge>;

  constructor(
    protected boxes: Boxes,
    readonly axle = 3,
  ) {
    this.edgesByChar = buildEdges(boxes, this);
  }

  /** boxes.py's `edges()`: the eye edges for their chars, anything else passed through. */
  edges(chars: string): EdgeSpec[] {
    return Array.from(chars).map((c) => this.edgesByChar[c] ?? c);
  }

  abstract top(x?: number, y?: number, angle?: number): void;
  abstract bottom(x?: number, y?: number, angle?: number): void;
  abstract front(x?: number, y?: number, angle?: number): void;
  abstract hingeWidth(): number;
  abstract hingeDepth(): number;
}

export class Servo9g extends Servo {
  readonly height = 22.5;
  readonly length = 28.0; // one tab in the wall
  readonly width = 12.0;
  readonly axlePos = 6.0;
  readonly servoAxle = 4.6; // 6.9 for servo arm

  top(x = 0.0, y = 0.0, angle = 90.0): void {
    this.boxes.moveTo(x, y, angle);
    this.boxes.hole(6, 0, 6);
    this.boxes.hole(12, 0, 3);
  }

  bottom(x = 0.0, y = 0.0, angle = 90.0): void {
    this.boxes.moveTo(x, y, angle);
    this.boxes.hole(6, 0, this.axle / 2.0);
  }

  front(x = 0.0, y = 0.0, angle = 90.0): void {
    this.boxes.moveTo(x, y, angle);
    this.boxes.rectangularHole(5.4, 0, 2.4, 12);
    this.boxes.rectangularHole(17, 0, 4, 16);
  }

  hingeWidth(): number {
    return this.height + this.boxes.thickness + 4.5;
  }

  hingeDepth(): number {
    return this.height; // boxes.py marks this XXX
  }
}

/** The servo types boxes.py's `ServoArg` offers. */
export const SERVOS: Record<string, (b: Boxes) => Servo> = {
  Servo9g: (b) => new Servo9g(b),
};
