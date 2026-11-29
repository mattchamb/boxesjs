/**
 * Arcade — ported from boxes.py `boxes/generators/arcade.py` (class `Arcade`).
 *
 * A desktop arcade cabinet: a floor, a back in three parts, a front, the
 * control deck tilted 15° towards the player, and a speaker panel and top over
 * the monitor. The side panels carry the finger slots for all of them.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

interface ArcadeOptions {
  width: number;
  monitorHeight: number;
  keyboardDepth: number;
}

class Arcade extends Boxes {
  // Fixed proportions of the cabinet; boxes.py sets them in render() too.
  private back = 40;
  private front = 120;
  private keyback = 50;
  private speaker = 150;
  private top = 100;
  private topback = 200;
  private y = 0;
  private h = 0;
  private bottom = 0;
  private backwall = 0;

  constructor(
    private o: ArcadeOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private side(move: string): void {
    const { y, h } = this;
    const t = this.thickness;
    const r = 10;
    const d30 = 2 * r * Math.tan(15 * DEG);

    const tw = y + 2 * r + (this.front + t) * Math.sin(15 * DEG);
    const th = h + 2 * r + (this.topback + t) / 2 ** 0.5;
    if (this.move(tw, th, move, true)) return;

    this.moveTo(r + (this.front + t) * Math.sin(15 * DEG), 0);

    // The sharp-cornered outline the rounded one below is offset from. boxes.py
    // draws it on the cut layer too, so it is kept for parity.
    this.savedContext(() => {
      this.moveTo(0, r);
      this.polyline(
        y, 90, h, 45, this.topback + t, 90, this.top + 2 * t, 90, 100, -90,
        this.o.monitorHeight, -30, this.o.keyboardDepth + 2 * t, 90, this.front + t, 75,
      );
    });

    this.fingerHolesAt(10, r + t / 2, this.bottom, 0);
    this.polyline(y, [90, r]);
    this.fingerHolesAt(0.5 * t, r + t / 2, this.back, 0);
    this.fingerHolesAt(h - 40 - 40, r + t / 2, this.back, 0);

    this.polyline(h, [45, r]);
    this.fingerHolesAt(0, r + t / 2, this.topback, 0);
    this.fingerHolesAt(this.topback + t / 2, r + t, this.top, 90);
    this.fingerHolesAt(this.topback, this.top + r + 1.5 * t, this.speaker, -180);
    this.polyline(
      this.topback + t, [90, r], this.top + 2 * t, [90, r], 100 - 2 * r, [-90, r],
      this.o.monitorHeight - 2 * r - d30, [-30, r],
    );
    this.fingerHolesAt(-d30 + t, r + 0.5 * t, this.o.keyboardDepth, 0);
    this.fingerHolesAt(-d30 + 0.5 * t, r + t, this.keyback, 90);
    this.fingerHolesAt(this.o.keyboardDepth - d30 + 1.5 * t, r + t, this.front, 90);
    this.polyline(this.o.keyboardDepth - d30 + 2 * t, [90, r], this.front + t, [75, r]);

    this.move(tw, th, move, false, 'side');
  }

  private speakers(): void {
    this.hole(this.o.width / 4, 50, 40);
    this.hole((this.o.width * 3) / 4, 50, 40);
  }

  render(): void {
    const { width, monitorHeight, keyboardDepth } = this.o;
    const t = this.thickness;

    // The depth and height of the cabinet follow from the panels' lengths
    // and the 45° and 15° slopes of the top and the control deck.
    const y = (this.y =
      (this.topback + this.top + 3 * t - 100 + monitorHeight) / 2 ** 0.5 +
      (keyboardDepth + 2 * t) * Math.cos(15 * DEG) -
      (this.front + t) * Math.sin(15 * DEG));
    const h = (this.h =
      (monitorHeight - this.topback + this.top + 1 * t + 100) / 2 ** 0.5 +
      (keyboardDepth + 2 * t) * Math.sin(15 * DEG) +
      (this.front + t) * Math.cos(15 * DEG));

    this.bottom = y - 40 - 0.5 * t;
    this.backwall = h - 40;

    // Floor
    this.rectangularWall(width, this.bottom, 'efff', { move: 'up', label: 'floor' });
    // Back
    this.rectangularWall(width, this.back, 'Ffef', { move: 'up', label: 'back bottom' });
    this.rectangularWall(width, this.backwall, 'eeee', { move: 'up', label: 'back' });
    this.rectangularWall(width, this.back, 'efef', { move: 'up', label: 'back top' });

    // Front bottom
    this.rectangularWall(width, this.front, 'efff', { move: 'up', label: 'front' });
    // boxes.py leaves a hook here for joystick and button holes, and draws none.
    this.rectangularWall(width, keyboardDepth, 'FfFf', { move: 'up', label: 'controls' });
    this.rectangularWall(width, this.keyback, 'ffef', { move: 'up', label: 'controls back' });
    // Top
    this.rectangularWall(width, this.speaker, 'efff', {
      callback: [null, null, () => this.speakers()],
      move: 'up',
      label: 'speaker panel',
    });
    this.rectangularWall(width, this.top, 'FfFf', { move: 'up', label: 'top' });
    this.rectangularWall(width, this.topback, 'ffef', { move: 'up', label: 'top back' });
    // Sides
    this.side('up');
    this.side('up');
  }
}

export const arcade: GeneratorDef = {
  meta: {
    id: 'arcade',
    name: 'Arcade',
    group: 'Misc',
    summary: 'Desktop arcade cabinet with a tilted control deck',
    description:
      'A cabinet for a monitor, a control deck tilted towards the player and ' +
      'a speaker panel with two 80 mm holes. The control deck is left blank: ' +
      'cut the holes for your joystick and buttons yourself.',
  },
  params: [
    { key: 'width', kind: 'length', label: 'Inner width', unit: 'mm', default: 450, min: 200, max: 1000, step: 1, group: 'dimensions' },
    { key: 'monitor_height', kind: 'length', label: 'Monitor height', unit: 'mm', default: 350, min: 150, max: 800, step: 1, group: 'dimensions', help: 'Inner height of the sloped panel the monitor sits behind.' },
    { key: 'keyboard_depth', kind: 'length', label: 'Control deck depth', unit: 'mm', default: 150, min: 60, max: 400, step: 1, group: 'dimensions' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new Arcade(
      {
        width: n(v, 'width', 450),
        monitorHeight: n(v, 'monitor_height', 350),
        keyboardDepth: n(v, 'keyboard_depth', 150),
      },
      config,
    ),
};
