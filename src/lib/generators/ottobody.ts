/**
 * Otto Body, ported from boxes.py `boxes/generators/ottobody.py`.
 *
 * The body of Otto LC, a laser-cut chassis for the Otto DIY biped robot: a
 * fixed-size box with a lid on a chest hinge cut into the sides
 * (`edges/chesthinge.ts`), holes for the eyes (an ultrasonic sensor), switch,
 * USB, button and speaker grille, clamps for the board and the servo mounts.
 * Every size is fixed by the electronics; only the material and joints vary.
 */
import { Boxes, type BoxesConfig, type EdgeSpec } from '../boxes';
import { CompoundEdge } from '../edges/base';
import { HexHolesSettings } from '../hexholes';
import { chestHingeParams } from '../params/common';
import type { ParamValues } from '../params/schema';
import type { GeneratorDef } from './types';

class OttoBody extends Boxes {
  private x = 60.0;
  private y = 60.0;
  private h = 35.0;
  private hl = 30.0;

  constructor(config: Partial<BoxesConfig>) {
    super(config);
  }

  private bottomCB(): void {
    this.hole(6, this.y / 2, 6);
    this.hole(6, this.y / 2 - 6, 3);
    this.hole(this.x - 6, this.y / 2, 6);
    this.hole(this.x - 6, this.y / 2 - 6, 3);

    this.rectangularHole(this.x / 2, this.y / 2, 10, 5, 1.5);

    // Switch
    this.rectangularHole(this.x - 7, this.y - 2.8, 7, 4);

    // Speaker grille
    this.moveTo(0, this.y - 12);
    this.hexHolesCircle(12, new HexHolesSettings(this.thickness, true, { diameter: 2, distance: 2, style: 'circle' }));
  }

  private leftBottomCB(): void {
    this.hole(7, this.y - 7, 6);

    this.hole(6, this.y / 2 + 9, 0.9);
    this.rectangularHole(6, this.y / 2 - 5.5, 12, 23);
    this.hole(6, this.y / 2 - 20, 0.9);
  }

  private rightBottomCB(): void {
    this.hole(7, this.y - 5, 2);

    this.hole(8, this.y / 2 + 9, 0.9);
    this.rectangularHole(8, this.y / 2 - 5.5, 12, 23);
    this.hole(8, this.y / 2 - 20, 0.9);
  }

  private eyeCB(): void {
    this.hole(this.x / 2 + 13, this.hl / 2, 8);
    this.hole(this.x / 2 - 13, this.hl / 2, 8);
  }

  private frontCB(): void {
    const t = this.thickness;
    this.rectangularHole(0.5 * t, 2 + t, t, 2.5);
    this.rectangularHole(this.x - 0.5 * t, 2 + t, t, 2.5);
  }

  private IOCB(): void {
    this.rectangularHole(26, 18, 12, 10);
  }

  private buttonCB(): void {
    const px = 7.5;
    const py = 7.5;
    this.rectangularHole(px, py - 2.25, 5.2, 2.5);
    this.rectangularHole(px, py + 2.25, 5.2, 2.5);
  }

  private PCB_Clip(x: number, y: number, move: string, label: string): void {
    if (this.move(x + 4, y, move, true)) return;
    this.moveTo(1.5);
    this.polyline(x - 1.5, 90, [y, 2], 90, x, 85, [y - 2 - 4, 2], -30, 2, 120, 1, -90, 2, [180, 1.0], y - 7, -175, y - 5);
    this.move(x + 4, y, move, false, label);
  }

  private PCB_Clamp(w: number, s: number, h: number, move: string, label = ''): void {
    const t = this.thickness;
    const f = 2 ** 0.5;

    if (this.move(w + 4, h + 8 + t, move, true)) return;
    this.polyline(w, 90, s, -90, 1, [90, 1], [h - s - 1, 2], 90, w - 2, 90, h - 8, [-180, 1], h - 8 + 3 * t, 135, f * 4, 90, f * 2, -45, [h + t, 2]);
    this.move(w + 4, h + 8 + t, move, false, label);
  }

  render(): void {
    const { x, y, h, hl } = this;

    const hx = this.getEdge('O').startWidth();
    const hx2 = this.getEdge('P').startWidth();

    const F = this.getEdge('F');
    const e = this.getEdge('e');
    const e1 = new CompoundEdge(this, [F, e], [h - hx, hx]);
    const e2 = new CompoundEdge(this, [e, F], [hx, h - hx]);
    const eBack: EdgeSpec[] = ['F', e1, 'e', e2];

    // Sides. The lower left side's knuckle sticks out at its start, so it
    // and the lid side above it are shifted over to make room.
    this.moveTo(hx);
    this.rectangularWall(x, h - hx, 'FfOf', { ignoreWidths: [2], move: 'up', label: 'Left bottom side' });
    this.rectangularWall(x, hl - hx2, 'pfFf', { ignoreWidths: [1], move: 'up', label: 'Left top side' });
    this.moveTo(-hx);
    this.rectangularWall(x, h - hx, 'Ffof', {
      ignoreWidths: [5],
      callback: [() => this.rectangularHole(y - 7.5, h - 4 - 7.5, 6.2, 7.0)],
      move: 'up',
      label: 'Right bottom side',
    });
    this.rectangularWall(x, hl - hx2, 'PfFf', {
      ignoreWidths: [6],
      callback: [null, null, () => this.IOCB()],
      move: 'up',
      label: 'Right top side',
    });

    // Lower walls
    this.rectangularWall(y, h, 'FFeF', { callback: [null, null, () => this.frontCB()], move: 'up', label: 'Lower front' });
    this.rectangularWall(y, h, eBack, { move: 'up', label: 'Lower back' });

    // Upper walls
    this.rectangularWall(y, hl, 'FFeF', { callback: [() => this.eyeCB()], move: 'up', label: 'Upper front' });
    this.rectangularWall(y, hl - hx2, 'FFqF', { move: 'up', label: 'Upper back' });

    this.rectangularWall(x, y, 'ffff', { move: 'up', label: 'Top' });
    this.rectangularWall(x, y, 'ffff', { callback: [() => this.bottomCB()], move: 'up', label: 'Bottom' });

    // Board mounts
    this.savedContext(() => {
      this.PCB_Clamp(y - 53.5, 4.5, hl, 'right', 'Clamp');
      this.PCB_Clamp(y - 50, 4.5, hl, 'right', 'Clamp');
      this.PCB_Clip(3.5, hl, 'right', 'Clip');
      this.rectangularWall(15, 15, 'eeee', { callback: [() => this.buttonCB()], label: 'Button' });
    });
    this.PCB_Clamp(y - 53.5, 4.5, hl, 'up only');

    // Servo mounts
    this.moveTo(0, 50);
    this.rectangularWall(y, 14, 'eeee', { callback: [null, null, null, () => this.leftBottomCB()], move: 'up', label: 'Servo mount' });
    this.rectangularWall(y - 5.6, 14, 'eeee', {
      callback: [null, null, null, () => this.rightBottomCB()],
      move: 'up',
      label: 'Servo mount',
    });
  }
}

export const ottoBody: GeneratorDef = {
  meta: {
    id: 'ottobody',
    name: 'Otto Body',
    group: 'Misc',
    summary: 'Laser-cut body for the Otto DIY biped robot',
    description:
      'The body of Otto LC, with a hinged lid and mounts for the board, servos, ' +
      'ultrasonic eyes, switch, button and speaker. The sizes are fixed by the parts it holds.',
  },
  params: [...chestHingeParams(() => true)],
  create: (_v: ParamValues, config: BoxesConfig) => new OttoBody(config),
};
