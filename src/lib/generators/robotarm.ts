/**
 * Robot arm — ported from boxes.py `boxes/generators/robotarm.py`
 * (class `RobotArm`), with `boxes/robot.py` and `boxes/servos.py` as
 * `../robot` and `../servos`.
 *
 * Up to five servo-powered arm segments, each a small box round its servos or
 * hinge knuckles.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamSpec, ParamValues } from '../params/schema';
import { ROBOT_ARMS } from '../robot';
import { SERVOS } from '../servos';
import { n, s, type GeneratorDef } from './types';

const SEGMENTS = [1, 2, 3, 4, 5];

interface Segment {
  type: string;
  servoA: string;
  servoB: string;
  length: number;
}

class RobotArm extends Boxes {
  constructor(
    private segments: Segment[],
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    // boxes.py draws the last segment first, stacking upwards.
    for (let i = 5; i >= 1; i--) {
      const seg = this.segments[i - 1]!;
      const arm = ROBOT_ARMS[seg.type];
      if (!arm) continue;
      const servoA = (SERVOS[seg.servoA] ?? SERVOS.Servo9g!)(this);
      const servoB = (SERVOS[seg.servoB] ?? SERVOS.Servo9g!)(this);
      new arm.cls(this, servoA, servoB, `segment ${i}`).draw(seg.length, 'up');
    }
  }
}

function segmentParams(i: number): ParamSpec[] {
  const servoChoices = Object.keys(SERVOS).map((k) => ({ value: k, label: k }));
  const section = `Segment ${i}`;
  const on = (v: ParamValues) => s(v, `type${i}`, 'none') !== 'none';
  return [
    {
      key: `type${i}`,
      kind: 'enum',
      label: `Segment ${i}`,
      // boxes.py leaves every segment out by default and draws an empty page;
      // the port starts with one, so the generator opens on something.
      default: i === 1 ? 'RobotArmMM' : 'none',
      choices: [
        { value: 'none', label: 'None' },
        ...Object.entries(ROBOT_ARMS).map(([k, a]) => ({ value: k, label: k.slice(8), help: `With ${a.description}` })),
      ],
      group: 'dimensions',
      section,
      help: 'M is a servo, U a set of hinge knuckles; a lower-case second letter turns the second joint 90°.',
    },
    {
      key: `length${i}`,
      kind: 'length',
      label: 'Length',
      unit: 'mm',
      default: 50,
      min: 0,
      max: 300,
      step: 1,
      group: 'dimensions',
      section,
      showIf: on,
      help: 'Axle to axle.',
    },
    {
      key: `servo${i}a`,
      kind: 'enum',
      label: 'Servo',
      default: 'Servo9g',
      choices: servoChoices,
      group: 'dimensions',
      section,
      showIf: on,
    },
    {
      key: `servo${i}b`,
      kind: 'enum',
      label: 'Second servo',
      default: 'Servo9g',
      choices: servoChoices,
      group: 'dimensions',
      section,
      showIf: on,
      help: 'For the second joint, where the segment type allows a different one.',
    },
  ];
}

export const robotArm: GeneratorDef = {
  meta: {
    id: 'robotarm',
    name: 'Robot Arm',
    group: 'Misc',
    summary: 'Segments of a servo-powered robot arm',
    description:
      'Up to five arm segments, each a small box holding one or two 9 g hobby servos or a set of hinge knuckles that turn on the next servo.',
  },
  params: SEGMENTS.flatMap(segmentParams),
  create: (v: ParamValues, config: BoxesConfig) =>
    new RobotArm(
      SEGMENTS.map((i) => ({
        type: s(v, `type${i}`, i === 1 ? 'RobotArmMM' : 'none'),
        servoA: s(v, `servo${i}a`, 'Servo9g'),
        servoB: s(v, `servo${i}b`, 'Servo9g'),
        length: n(v, `length${i}`, 50),
      })),
      config,
    ),
};
