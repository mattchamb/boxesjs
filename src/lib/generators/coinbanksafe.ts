/**
 * Coin bank safe — ported from boxes.py `boxes/generators/coinbanksafe.py`
 * (class `CoinBankSafe`).
 *
 * A piggy bank that looks like a safe: a coin slot in the top, and a hinged
 * door held shut by three combination dials. Each dial is a pin through a
 * stack of discs: wiggle disc, number disc, the disc cut from the door's
 * hole, spacer disc and D-disc. The first three are glued; the last two are
 * not, so the code can be changed and the pin taken out of the door. The
 * circles cut from the top, bottom and door are parts too.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { Color } from '../geom/colors';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

interface CoinBankSafeOptions {
  x: number;
  y: number;
  h: number;
  slotlength: number;
  slotwidth: number;
  handlelength: number;
  handleclearance: number;
}

class CoinBankSafe extends Boxes {
  constructor(
    private o: CoinBankSafeOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private name(label: string): void {
    this.ctx.nameCurrentPart(label);
  }

  private drawNumbers(radius: number, cover: number): void {
    const fontsize = 0.8 * (radius - cover);
    for (let num = 0; num < 8; num++) {
      const angle = num * 45;
      const x = (cover + fontsize * 0.4) * Math.sin(angle * DEG);
      const y = (cover + fontsize * 0.4) * Math.cos(angle * DEG);
      this.text(String(num + 1), x, y, -angle, 'center middle', fontsize, Color.RED);
    }
  }

  private lockPin(layers: number, move: string | null = null): void {
    const t = this.thickness;
    const cutoutWidth = t / 3;
    const barbLength = t;
    const baseLength = layers * t;
    const baseWidth = t;
    const totalLength = baseLength + barbLength;
    const totalWidth = baseWidth + cutoutWidth * 0.5;
    const cutoutAngle = Math.atan(cutoutWidth / baseLength) / DEG;
    const cutoutLength = Math.sqrt(cutoutWidth ** 2 + baseLength ** 2);

    if (this.move(totalLength, totalWidth, move, true)) return;
    // boxes.py gives the pin no label; a drawn one would overhang so thin a
    // part and change the labelled sheet.
    this.name('lock pin');

    this.edge(totalLength);
    this.corner(90);
    this.edge((baseWidth * 1) / 3);
    this.corner(90);
    this.edge(baseLength);
    this.corner(180 + cutoutAngle, 0);
    this.edge(cutoutLength);
    this.corner(90 - cutoutAngle);
    this.edge(cutoutWidth * 1.5);
    this.corner(90);
    this.edge(barbLength);
    this.corner(90);
    this.corner(-90, cutoutWidth * 0.5);
    this.edge(baseLength - cutoutWidth * 0.5);
    this.corner(90);
    this.edge(t);
    this.corner(90);

    this.move(totalLength, totalWidth, move);
  }

  render(): void {
    const { x, y, h } = this.o;
    const t = this.thickness;

    const slotLength = this.o.slotlength;
    const slotWidth = this.o.slotwidth;

    const handleLength = this.o.handlelength * t;
    const handleClearance = this.o.handleclearance * t;

    // lock parameters
    const bigRadius = 2.25 * t;
    const smallRadius = 1.4 * t;
    const doorholeRadius = 1.25 * t;

    const numDials = 3;
    const spaceUnderDials = 6 * bigRadius;
    const spaceNotUnderDials = h - spaceUnderDials;
    const dialSpacing = spaceNotUnderDials / (numDials + 1);
    // boxes.py raises ValueError here, part-way through the door; the port
    // warns and draws nothing, as for the other settings upstream rejects.
    if (dialSpacing < 1) {
      const minHeight = 6 * bigRadius + 4;
      this.warn(`With thickness ${t}, the height must be at least ${minHeight} mm to fit the dials.`, 'h');
      return;
    }

    // side walls
    this.savedContext(() => {
      this.rectangularWall(x, h, 'seFf', { move: 'mirror right', label: 'side' });
      this.rectangularWall(y, h, 'sFFF', { move: 'right', label: 'back' });

      // wall with holes for the locking bar
      this.rectangularWall(x, h, 'sfFe', {
        ignoreWidths: [3, 4, 7, 8],
        callback: [() => this.fingerHolesAt(2.75 * t, 0, h, 90)],
        move: 'mirror right',
        label: 'door side',
      });

      // locking bar: too thin for a drawn label, so named instead
      this.moveTo(0, this.getEdge('s').spacing() + t);
      this.rectangularWall(1.33 * t, h, 'eeef', { callback: [() => this.name('locking bar')], move: 'right' });
      // door
      const doorClearance = 0.1 * t; // amount to shave off of the door width so it can open
      const beforeHinge = 1.25 * t - doorClearance;
      const afterHinge = y - 2.25 * t - doorClearance;
      this.moveTo(this.spacing / 2, -t);
      // drawn without a move, into the part the locking bar's move opened
      this.name('door');
      this.polyline(
        afterHinge, -90, t, 90, t, 90, t, -90, beforeHinge, 90,
        h, 90,
        beforeHinge, -90, t, 90, t, 90, t, -90, afterHinge, 90,
        h, 90,
      );

      for (const posY of [h / 2, h / 2 - (2 * bigRadius + dialSpacing), h / 2 + (2 * bigRadius + dialSpacing)]) {
        this.hole(3 * t - doorClearance, posY, doorholeRadius);
        this.rectangularHole(3 * t - doorClearance, posY, t, t);
      }
      this.rectangularHole(y / 2 - doorClearance, h / 2, t, handleLength / 2);
    });

    this.rectangularWall(x, h, 'seff', { move: 'up only' });

    // top
    this.rectangularWall(y, x, 'efff', {
      callback: [
        () => this.rectangularHole(y / 2, x / 2, slotLength, slotWidth),
        () => {
          this.hole(1.75 * t, 1.75 * t, 1.15 * t);
          this.rectangularHole(1.75 * t, 1.75 * t, t, t);
        },
      ],
      label: 'top',
      move: 'right',
    });

    // bottom
    this.rectangularWall(y, x, 'efff', {
      callback: [
        () => {
          this.hole(1.75 * t, 1.75 * t, 1.15 * t);
          this.rectangularHole(1.75 * t, 1.75 * t, t, t);
        },
      ],
      label: 'bottom',
      move: 'right',
    });

    const holeCB = () => {
      this.rectangularHole(0, 0, t, t);
      this.moveTo(0, 0, 45);
      this.rectangularHole(0, 0, t, t);
    };

    // locks; boxes.py's parts take no label, so each is named from its callback
    this.savedContext(() => {
      this.partsMatrix(3, 1, 'right', (move) =>
        this.parts.disc(2 * bigRadius, {
          callback: () => {
            this.name('number disc');
            this.drawNumbers(bigRadius, smallRadius);
            this.rectangularHole(0, 0, t, t);
          },
          move,
        }),
      );
      this.partsMatrix(3, 1, 'right', (move) =>
        this.parts.disc(2 * bigRadius, {
          dwidth: 0.8,
          callback: () => {
            this.name('D-disc');
            holeCB();
          },
          move,
        }),
      );
      this.partsMatrix(3, 1, 'right', (move) =>
        this.parts.disc(2 * smallRadius, {
          callback: () => {
            this.name('spacer disc');
            this.rectangularHole(0, 0, t, t);
          },
          move,
        }),
      );
      this.partsMatrix(3, 1, 'right', (move) =>
        this.parts.wavyKnob(2 * smallRadius, {
          callback: () => {
            this.name('wiggle disc');
            this.rectangularHole(0, 0, t, t);
          },
          move,
        }),
      );
    });

    this.partsMatrix(3, 1, 'up only', (move) => this.parts.disc(2 * bigRadius, { move }));

    // lock pins
    this.savedContext(() => {
      this.lockPin(5, 'up');
      this.lockPin(5, 'up');
      this.lockPin(5, 'up');
    });
    this.lockPin(5, 'right only');

    // handle, drawn without a move like the door
    this.name('handle');
    this.moveTo(0);
    const handleCurveRadius = 0.2 * t;
    this.moveTo(t * 2.5);
    this.polyline(
      0,
      [90, handleCurveRadius],
      handleLength - 2 * handleCurveRadius,
      [90, handleCurveRadius],
      handleClearance - handleCurveRadius,
      90,
      handleLength / 4,
      -90,
      t,
      90,
      handleLength / 2,
      90,
      t,
      -90,
      handleLength / 4,
      90,
      handleClearance - handleCurveRadius,
    );
  }
}

export const coinBankSafe: GeneratorDef = {
  meta: {
    id: 'coinbanksafe',
    name: 'Coin Bank Safe',
    group: 'Misc',
    summary: 'A piggy bank that looks like a safe, with three combination dials',
    description:
      'A box with a coin slot in the top and a door held shut by three dials. Keep the circles cut from the top, bottom and door: they are parts. Stack each dial’s pin through wiggle disc, number disc, door-hole disc, spacer disc and D-disc. Glue the first three; leave the last two loose, so the code can be changed and the pin taken out of the door.',
  },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 100, min: 30, max: 500, step: 1, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Depth', unit: 'mm', default: 100, min: 30, max: 500, step: 1, group: 'dimensions', help: 'The door is on this side.' },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 100, min: 30, max: 500, step: 1, group: 'dimensions', help: 'At least 13.5 thicknesses plus 4 mm, to fit the dials.' },
    { key: 'slotlength', kind: 'length', label: 'Coin slot length', unit: 'mm', default: 30, min: 5, max: 200, step: 1, group: 'dimensions' },
    { key: 'slotwidth', kind: 'length', label: 'Coin slot width', unit: 'mm', default: 4, min: 1, max: 30, step: 0.5, group: 'dimensions' },
    { key: 'handlelength', kind: 'number', label: 'Handle length', unit: '× thickness', default: 8, min: 3, max: 30, step: 0.5, group: 'advanced' },
    { key: 'handleclearance', kind: 'number', label: 'Handle clearance', unit: '× thickness', default: 1.5, min: 0.5, max: 10, step: 0.1, group: 'advanced', help: 'Between the door and the grip.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new CoinBankSafe(
      {
        x: n(v, 'x', 100),
        y: n(v, 'y', 100),
        h: n(v, 'h', 100),
        slotlength: n(v, 'slotlength', 30),
        slotwidth: n(v, 'slotwidth', 4),
        handlelength: n(v, 'handlelength', 8),
        handleclearance: n(v, 'handleclearance', 1.5),
      },
      config,
    ),
};
