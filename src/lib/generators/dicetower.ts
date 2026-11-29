/**
 * Dice tower — ported from boxes.py `boxes/generators/dicetower.py`
 * (class `DiceTower`).
 *
 * A tall box with ramps inside, alternating front and back, that tumble a die
 * dropped in at the top out through a gap at the foot of the front. An
 * optional shallow tray catches the dice, and fits over the front as a lid.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { Lid, LidSettings } from '../lids';
import type { ParamValues } from '../params/schema';
import { b, n, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

interface DiceTowerOptions {
  width: number;
  depth: number;
  height: number;
  outside: boolean;
  bottom: boolean;
  ramps: number;
  angle: number;
  trayHeight: number;
}

class DiceTower extends Boxes {
  private width: number;
  private depth: number;
  private height: number;
  private leftRampCutoff = 0;
  private rightRampCutoff = 0;
  private rampLen = 0;

  constructor(
    private o: DiceTowerOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
    this.width = o.width;
    this.depth = o.depth;
    this.height = o.height;
  }

  private side(): void {
    const a = this.o.angle * DEG;

    // Bottom ramp (full length)
    const posX = this.leftRampCutoff;
    const posY = (this.depth - this.leftRampCutoff) * Math.tan(a);
    this.fingerHolesAt(posX, posY, this.rampLen, -this.o.angle);

    // With a single ramp boxes.py divides by zero here, though nothing reads
    // the result; the port skips the division (only the bottom ramp is drawn).
    if (this.o.ramps < 2) return;

    // Other ramps
    const topGap = 4 * this.thickness;
    const sectionHeight = (this.height - posY - topGap) / (this.o.ramps - 1);

    for (let i = 0; i < this.o.ramps - 1; i++) {
      const posYi = posY + sectionHeight * (i + 1);
      this.ramp(posX, posYi, i % 2 === 0);
    }
  }

  /** Finger slots for one of the short upper ramps, sloping from alternate sides. */
  private ramp(posX: number, posY: number, mirror: boolean): void {
    if (mirror) {
      // Starts on left side (front)
      this.fingerHolesAt(this.depth - posX, posY, 0.5 * this.rampLen, 180 + this.o.angle);
    } else {
      // Starts on right side (back)
      this.fingerHolesAt(posX, posY, 0.5 * this.rampLen, -this.o.angle);
    }
  }

  render(): void {
    const t = this.thickness;

    if (this.o.outside) {
      this.width = this.adjustSize(this.width);
      this.depth = this.adjustSize(this.depth);
      this.height = this.adjustSize(this.height);
    }
    const { width, depth, height } = this;

    // Calculate length of the bottom ramp
    const a = this.o.angle * DEG;
    // Start ramps a bit to the side, so we don't have overlap
    this.leftRampCutoff = 0.5 * t * Math.sin(a);
    // Bottom ramp also needs to end a bit earlier
    this.rightRampCutoff = ((0.5 * t) / Math.tan(a)) * Math.cos(a);
    this.rampLen = (depth - this.leftRampCutoff - this.rightRampCutoff) / Math.cos(a);

    // Leave room for dice to fall through on the bottom
    const frontGap = depth * Math.tan(a);
    const frontEdge = this.makeCompoundEdge(['E', 'f'], [frontGap, height - frontGap]);

    // Outer walls
    const bottomEdge = this.o.bottom ? 'F' : 'e';
    this.rectangularWall(depth, height, [bottomEdge, frontEdge, 'e', 'f'], {
      callback: [() => this.side()],
      move: 'mirror right',
      label: 'side',
    });
    this.rectangularWall(width, height, [bottomEdge, 'F', 'e', 'F'], { move: 'right', label: 'back' });
    this.rectangularWall(depth, height, [bottomEdge, frontEdge, 'e', 'f'], {
      callback: [() => this.side()],
      move: 'right',
      label: 'side',
    });
    this.rectangularWall(width, height - frontGap, ['e', 'F', 'e', 'F'], { move: 'right', label: 'front' });

    // Bottom
    if (this.o.bottom) {
      this.rectangularWall(width, depth, 'Efff', { move: 'right', label: 'bottom' });
    }

    // ramps
    this.savedContext(() => {
      this.rectangularWall(width, this.rampLen, 'efef', { move: 'up', label: 'ramp' });
      for (let i = 0; i < this.o.ramps - 1; i++) {
        this.rectangularWall(width, 0.5 * this.rampLen, 'efef', { move: 'up', label: 'ramp' });
      }
    });
    this.rectangularWall(width, this.rampLen, 'efef', { move: 'right only' });

    if (this.o.trayHeight) {
      const lid = new Lid(this, new LidSettings(t, true, { style: 'overthetop', height: this.o.trayHeight }));
      lid.call(width, height - (this.o.bottom ? t : 2 * t), 'e');
    }
  }
}

export const diceTower: GeneratorDef = {
  meta: {
    id: 'dicetower',
    name: 'Dice Tower',
    group: 'Misc',
    summary: 'Tower of ramps for rolling dice fairly, with a catching tray',
    description:
      'Dice dropped in at the top tumble down ramps that alternate front and ' +
      'back, and roll out through the gap at the foot of the front. The ' +
      'catching tray fits over the front as a lid when the tower is not in ' +
      'use; put the tower inside it to stop dice rolling away.',
  },
  params: [
    { key: 'width', kind: 'length', label: 'Width', unit: 'mm', default: 80, min: 30, max: 300, step: 1, group: 'dimensions', help: 'Across the front, where the dice fall out.' },
    { key: 'depth', kind: 'length', label: 'Depth', unit: 'mm', default: 80, min: 30, max: 300, step: 1, group: 'dimensions' },
    { key: 'height', kind: 'length', label: 'Height', unit: 'mm', default: 170, min: 80, max: 600, step: 1, group: 'dimensions' },
    {
      key: 'outside',
      kind: 'bool',
      label: 'Outside measurements',
      default: true,
      group: 'dimensions',
      help: 'When on, the sizes above are the finished exterior. When off, they are the usable interior.',
    },
    { key: 'bottom', kind: 'bool', label: 'Bottom', default: true, group: 'dimensions', help: 'Close the foot of the tower with a bottom panel.' },
    { key: 'ramps', kind: 'number', label: 'Ramps', default: 3, min: 1, max: 10, step: 1, integer: true, group: 'dimensions' },
    { key: 'angle', kind: 'number', label: 'Ramp angle', unit: '°', default: 30, min: 10, max: 60, step: 1, group: 'dimensions', help: 'Steeper ramps leave a taller gap at the foot of the front.' },
    { key: 'tray_height', kind: 'number', label: 'Tray height', default: 4, min: 0, max: 20, step: 0.5, group: 'dimensions', help: 'In multiples of the material thickness; 0 leaves the tray out.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new DiceTower(
      {
        width: n(v, 'width', 80),
        depth: n(v, 'depth', 80),
        height: n(v, 'height', 170),
        outside: b(v, 'outside', true),
        bottom: b(v, 'bottom', true),
        ramps: n(v, 'ramps', 3),
        angle: n(v, 'angle', 30),
        trayHeight: n(v, 'tray_height', 4),
      },
      config,
    ),
};
