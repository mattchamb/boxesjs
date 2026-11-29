/**
 * Servo-driven robot arm segments, ported from boxes.py `boxes/robot.py`.
 *
 * Each segment is a box of six walls round one or two servos (`M`) or hinge
 * knuckles (`U`); a lower-case second letter means the second joint is turned
 * 90° to the first.
 *
 * boxes.py draws these walls without labels. The port names each one through
 * its first callback, which leaves the drawing as it was, labels or not.
 */
import type { Boxes } from './boxes';
import type { EdgeSpec } from './boxes';
import type { Servo } from './servos';

type Cb = (() => void) | null;

export abstract class RobotArm {
  constructor(
    protected b: Boxes,
    protected servo: Servo,
    protected servo2: Servo = servo,
    /** Prefix for the part names, so several segments can be told apart. */
    protected name = 'segment',
  ) {}

  abstract draw(length: number, move?: string | null): void;

  /** `rectangularWall` with the part named, and boxes.py's callbacks kept in place. */
  protected wall(
    x: number,
    y: number,
    edges: string | EdgeSpec[],
    label: string,
    move: string,
    callback: Cb[] = [],
    ignoreWidths?: number[],
  ): void {
    const first = callback[0];
    const cbs: Cb[] = [
      () => {
        this.b.ctx.nameCurrentPart(`${this.name} ${label}`);
        first?.();
      },
      ...callback.slice(1),
    ];
    this.b.rectangularWall(x, y, edges, { callback: cbs, move, ignoreWidths });
  }
}

/** Robot arm segment with two parallel servos. */
export class RobotArmMM extends RobotArm {
  draw(length: number, move: string | null = null): void {
    const b = this.b;
    const s = this.servo;
    const t = b.thickness;
    const w = s.height;
    const l = Math.max(s.length * 2, length + 2 * s.axlePos);

    const th = Math.max(2 * t + l, 2 * w + 4 * t + b.spacing);
    const tw = 5 * (w + 2 * b.thickness + b.spacing);

    if (b.move(tw, th, move, true)) return;

    this.wall(w, l, 'FfFf', 'servo top', 'right', [() => s.top(w / 2), null, () => s.top(w / 2)]);
    this.wall(w, l, 'FfFf', 'servo bottom', 'right', [() => s.bottom(w / 2), null, () => s.bottom(w / 2)]);
    this.wall(w, l, 'FFFF', 'side', 'right');
    this.wall(w, l, 'FFFF', 'side', 'right');
    this.wall(w, w, 'ffff', 'end', 'up', [() => s.front(w / 2)]);
    this.wall(w, w, 'ffff', 'end', '', [() => s.front(w / 2)]);

    b.move(tw, th, move);
  }
}

/** Robot arm segment with two orthogonal servos. */
export class RobotArmMm extends RobotArm {
  draw(length: number, move: string | null = null): void {
    const b = this.b;
    const s = this.servo;
    const s2 = this.servo2;
    const t = b.thickness;
    const w = s.height;
    const w2 = s2.height;
    const l = Math.max(s.length * 2, length + 2 * s.axlePos);

    const th = Math.max(2 * b.thickness + l, w + w2 + 4 * t + b.spacing);
    const tw = 5 * (Math.max(w, w2) + 2 * b.thickness + b.spacing);

    if (b.move(tw, th, move, true)) return;

    this.wall(w2, l, 'FfFf', 'servo top', 'right', [() => s.top(w2 / 2)]);
    this.wall(w2, l, 'FfFf', 'servo bottom', 'right', [() => s.bottom(w2 / 2)]);
    this.wall(w, l, 'FFFF', 'servo 2 top', 'right', [null, null, () => s2.top(w / 2)]);
    this.wall(w, l, 'FFFF', 'servo 2 bottom', 'right', [null, null, () => s2.bottom(w / 2)]);
    this.wall(w2, w, 'ffff', 'end', 'up', [() => s.front(w2 / 2)]);
    this.wall(w, w2, 'ffff', 'end 2', '', [() => s2.front(w / 2)]);

    b.move(tw, th, move);
  }
}

/** Robot arm segment with two parallel sets of hinge knuckles. */
export class RobotArmUU extends RobotArm {
  draw(length: number, move: string | null = null): void {
    const b = this.b;
    const s = this.servo;
    const t = b.thickness;
    const w = s.hingeWidth();
    const l = Math.max(4 * b.thickness, length - 2 * t - 2 * s.height);

    const th = Math.max(2 * s.edgesByChar['m']!.spacing() + l, 2 * w + 4 * t + b.spacing);
    const tw = 5 * (w + 2 * b.thickness + b.spacing);

    if (b.move(tw, th, move, true)) return;

    const iw = [0, 3, 4, 7];
    this.wall(w, l, s.edges('mFmF'), 'knuckles', 'right', [], iw);
    this.wall(w, l, s.edges('MFMF'), 'driven knuckles', 'right', [], iw);
    this.wall(w, l, 'FfFf', 'side', 'right');
    this.wall(w, l, 'FfFf', 'side', 'right');
    this.wall(w, w, 'ffff', 'end', 'up', [() => b.hole(w / 2, w / 2, 6)]);
    this.wall(w, w, 'ffff', 'end', '', [() => b.hole(w / 2, w / 2, 6)]);

    b.move(tw, th, move);
  }
}

/** Robot arm segment with two orthogonal sets of hinge knuckles. */
export class RobotArmUu extends RobotArm {
  draw(length: number, move: string | null = null): void {
    const b = this.b;
    const s = this.servo;
    const t = b.thickness;
    const w = s.hingeWidth();
    const w2 = this.servo2.hingeWidth();
    const l = Math.max(4 * b.thickness, length - 2 * t - 2 * s.height);

    const th = Math.max(
      b.thickness + s.edgesByChar['m']!.spacing() + l,
      2 * w + b.thickness + 4 * b.getEdge('f').spacing(),
    );
    const tw = 5 * (w + 2 * b.thickness + b.spacing);

    if (b.move(tw, th, move, true)) return;

    const iw = [3, 4];
    // boxes.py takes all four knuckle walls' edges from the first servo.
    this.wall(w2, l, s.edges('nfFf'), 'knuckles', 'right');
    this.wall(w2, l, s.edges('NfFf'), 'driven knuckles', 'right');
    this.wall(w, l, s.edges('FFmF'), 'knuckles 2', 'right', [], iw);
    this.wall(w, l, s.edges('FFMF'), 'driven knuckles 2', 'right', [], iw);
    this.wall(w2, w, 'ffff', 'end', 'up', [() => b.hole(w2 / 2, w / 2, 6)]);
    this.wall(w2, w, 'ffff', 'end', '', [() => b.hole(w2 / 2, w / 2, 6)]);

    b.move(tw, th, move);
  }
}

/** Robot arm segment with a servo and an orthogonal set of hinge knuckles. */
export class RobotArmMu extends RobotArm {
  draw(length: number, move: string | null = null): void {
    const b = this.b;
    const s = this.servo;
    const s2 = this.servo2;
    const t = b.thickness;
    const w = s.height;
    const w2 = s2.hingeWidth();
    const l = Math.max(s.length, length + s.axlePos - s.height - t);

    const th = Math.max(t + l + s2.edgesByChar['m']!.spacing(), w + w2 + b.thickness + 4 * b.getEdge('f').spacing());
    const tw = 5 * (w + 2 * b.thickness + b.spacing);

    if (b.move(tw, th, move, true)) return;

    const iw = [3, 4];
    this.wall(w2, l, 'FfFf', 'servo top', 'right', [() => s.top(w2 / 2)]);
    this.wall(w2, l, 'FfFf', 'servo bottom', 'right', [() => s.bottom(w2 / 2)]);
    this.wall(w, l, s2.edges('FFmF'), 'knuckles', 'right', [], iw);
    this.wall(w, l, s2.edges('FFMF'), 'driven knuckles', 'right', [], iw);
    this.wall(w2, w, 'ffff', 'end', 'up', [() => s.front(w2 / 2)]);
    this.wall(w2, w, 'ffff', 'end 2', '', [() => b.hole(w2 / 2, w / 2, 6)]);

    b.move(tw, th, move);
  }
}

type ArmCtor = new (b: Boxes, servo: Servo, servo2: Servo, name: string) => RobotArm;

/** The arm types boxes.py's `RobotArg` offers, with its descriptions. */
export const ROBOT_ARMS: Record<string, { cls: ArmCtor; description: string }> = {
  RobotArmMM: { cls: RobotArmMM, description: 'two parallel servos' },
  RobotArmMm: { cls: RobotArmMm, description: 'two orthogonal servos' },
  RobotArmUU: { cls: RobotArmUU, description: 'two parallel sets of hinge knuckles' },
  RobotArmUu: { cls: RobotArmUu, description: 'two orthogonal sets of hinge knuckles' },
  RobotArmMu: { cls: RobotArmMu, description: 'a servo and an orthogonal sets of hinge knuckles' },
};
