/**
 * Keypad — ported from boxes.py `boxes/generators/keypad.py` (class
 * `Keypad`), with the switch geometry from `keyboard.py`.
 *
 * A box for a grid of mechanical key switches: the switch plate, a plate
 * under it to stiffen it, optionally a third holding hotswap sockets, and a
 * screw-on bottom on triangles in the corners, as ElectronicsBox has.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { FingerJointSettings } from '../edges/fingerjoint';
import { keyboardParams, keyboardParts, parseColumnsDefinition, type Column } from '../keyboard';
import type { ParamValues } from '../params/schema';
import { b, n, s, type GeneratorDef } from './types';

interface KeypadOptions {
  h: number;
  top1Thickness: number;
  top2Enable: boolean;
  top2Thickness: number;
  pcbMountEnable: boolean;
  ledEnable: boolean;
  diodeEnable: boolean;
  cutoutType: string;
  columns: Column[];
}

const BTN_SIZE = 15.6;
const SPACE_BETWEEN_BTN = 4;
const BOX_PADDING = 10;
const TRIANGLE = 25.0;

class Keypad extends keyboardParts(Boxes) {
  protected cutoutType: string;

  constructor(
    private o: KeypadOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
    this.cutoutType = o.cutoutType;
  }

  /** The box's inside size, from the number of keys. */
  private getXY(): [number, number] {
    const spacing = BTN_SIZE + SPACE_BETWEEN_BTN;
    const border = 2 * BOX_PADDING - SPACE_BETWEEN_BTN;
    const cols = this.o.columns;
    const x = cols.length * spacing + border;
    const y = Math.max(...cols.map(([offset, keys]) => offset + keys * spacing)) + border;
    return [x, y];
  }

  private wallxCB = (): void => {
    const [x] = this.getXY();
    const t = this.thickness;
    this.fingerHolesAt(0, this.o.h - 1.5 * t, TRIANGLE, 0);
    this.fingerHolesAt(x, this.o.h - 1.5 * t, TRIANGLE, 180);
  };

  private wallyCB = (): void => {
    const [, y] = this.getXY();
    const t = this.thickness;
    this.fingerHolesAt(0, this.o.h - 1.5 * t, TRIANGLE, 0);
    this.fingerHolesAt(y, this.o.h - 1.5 * t, TRIANGLE, 180);
  };

  private toGridCallback(inner: () => void): [() => void] {
    return [
      () => {
        // to the first key's centre
        const keyMargin = BOX_PADDING + BTN_SIZE / 2;
        this.moveTo(keyMargin, keyMargin);
        this.applyCallbackOnColumns(inner, this.o.columns, BTN_SIZE + SPACE_BETWEEN_BTN);
      },
    ];
  }

  private hotplug = (): void => this.pcbHoles(true, this.o.pcbMountEnable, this.o.ledEnable, this.o.diodeEnable);
  private supportHole = (): void => this.configuredPlateCutout(true);
  private keyHole = (): void => this.configuredPlateCutout();

  render(): void {
    const { h, top2Enable } = this.o;
    // The top edge of the sides is deep enough for every top layer.
    const deep = (this.getEdge('f').settings as FingerJointSettings).clone();
    deep.thickness = this.thickness + this.o.top1Thickness;
    if (top2Enable) deep.thickness += this.o.top2Thickness;
    deep.edgeObjects(this, 'gGH', true);

    const d1 = 2.0;
    const d2 = 3.0;
    const [x, y] = this.getXY();

    this.rectangularWall(x, h, 'GFEF', { callback: [this.wallxCB], move: 'right', label: 'Wall 1' });
    this.rectangularWall(y, h, 'GfEf', { callback: [this.wallyCB], move: 'up', label: 'Wall 2' });
    this.rectangularWall(y, h, 'GfEf', { callback: [this.wallyCB], label: 'Wall 4' });
    this.rectangularWall(x, h, 'GFEF', { callback: [this.wallxCB], move: 'left up', label: 'Wall 3' });

    this.rectangularWall(x, y, 'ffff', { callback: this.toGridCallback(this.supportHole), move: 'right', label: 'Support plate' });
    this.rectangularWall(x, y, 'ffff', { callback: this.toGridCallback(this.keyHole), move: 'up', label: 'Switch plate' });
    if (top2Enable) {
      this.rectangularWall(x, y, 'ffff', { callback: this.toGridCallback(this.hotplug), label: 'Hotswap plate' });
    }

    const tr = TRIANGLE;
    const trh = tr / 3;
    const screwHole = () => this.hole(trh, trh, 0, d2);
    this.rectangularWall(x, y, 'eeee', { callback: [screwHole, screwHole, screwHole, screwHole], move: 'left up', label: 'Bottom' });
    this.rectangularTriangle(tr, tr, 'ffe', { num: 4, callback: [null, () => this.hole(trh, trh, 0, d1)], label: 'supports' });
  }
}

export const keypad: GeneratorDef = {
  meta: {
    id: 'keypad',
    name: 'Keypad',
    group: 'Box',
    summary: 'Box for a grid of mechanical key switches',
    description:
      'A switch plate for Cherry MX style switches, a plate under it to ' +
      'stiffen it, optionally a third for CPG151101S11 hotswap sockets, and ' +
      'a screw-on bottom. The top layers use their own material thickness, ' +
      'set separately from the box.',
  },
  // boxes.py's own default for this generator.
  paramDefaults: { fj_surroundingspaces: 1 },
  params: [
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 30, min: 10, max: 200, step: 1, group: 'dimensions' },
    ...keyboardParams({ hotswap: false, columnsDefinition: '4x3' }),
    { key: 'top1_thickness', kind: 'length', label: 'Switch plate thickness', unit: 'mm', default: 1.5, min: 0.5, max: 5, step: 0.1, group: 'top', help: 'Cherry style switches need 1.5 mm or less to snap in.' },
    { key: 'top2_enable', kind: 'bool', label: 'Hotswap plate', default: false, group: 'top', help: 'Another top layer, to hold CPG151101S11 hotswap sockets.' },
    { key: 'top2_thickness', kind: 'length', label: 'Hotswap plate thickness', unit: 'mm', default: 1.5, min: 0.5, max: 5, step: 0.1, group: 'top', help: 'The sockets need 1.2 to 1.5 mm.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new Keypad(
      {
        // boxes.py reads the height as an int.
        h: Math.trunc(n(v, 'h', 30)),
        top1Thickness: n(v, 'top1_thickness', 1.5),
        top2Enable: b(v, 'top2_enable', false),
        top2Thickness: n(v, 'top2_thickness', 1.5),
        pcbMountEnable: b(v, 'pcb_mount_enable', true),
        ledEnable: b(v, 'led_enable', false),
        diodeEnable: b(v, 'diode_enable', false),
        cutoutType: s(v, 'cutout_type', 'castle'),
        columns: parseColumnsDefinition(s(v, 'columns_definition', '4x3')),
      },
      config,
    ),
};
