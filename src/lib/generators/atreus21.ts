/**
 * Atreus 21 — ported from boxes.py `boxes/generators/atreus21.py` (class
 * `Atreus21`), with the switch geometry from `keyboard.py`.
 *
 * The plates of a split keyboard, both halves: a switch plate, a support
 * plate, a hotswap socket plate and a rim, stacked and screwed together at
 * the corners.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { keyboardParams, keyboardParts, parseColumnsDefinition, STANDARD_KEY_SPACING, type Column } from '../keyboard';
import type { ParamValues } from '../params/schema';
import { b, s, type GeneratorDef } from './types';

interface Atreus21Options {
  hotswapEnable: boolean;
  pcbMountEnable: boolean;
  ledEnable: boolean;
  diodeEnable: boolean;
  cutoutType: string;
  columns: Column[];
}

const BTN_SIZE = 15.6;
const HALF_BTN = BTN_SIZE / 2;
const BORDER = 6;
const DEFAULT_COLUMNS = `4@3/4@6/4@11/4@5/4@0/1@${BTN_SIZE * 0.5}`;

class Atreus21 extends keyboardParts(Boxes) {
  protected cutoutType: string;

  constructor(
    private o: Atreus21Options,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
    this.cutoutType = o.cutoutType;
  }

  /** The plates' size inside the border. */
  private caseXY(): [number, number] {
    const spacing = STANDARD_KEY_SPACING;
    const margin = spacing - BTN_SIZE;
    const cols = this.o.columns;
    const x = cols.length * spacing - margin;
    const y = Math.max(...cols.map(([offset, keys]) => offset + keys * spacing)) - margin;
    return [x, y];
  }

  /** Screw holes just outside the key area's corners. */
  private holes(diameter = 3, margin = 1.5): void {
    const [caseX, caseY] = this.caseXY();
    for (const x of [-margin, caseX + margin]) {
      for (const y of [-margin, caseY + margin]) this.hole(x, y, 0, diameter);
    }
  }

  private rim(): void {
    this.withRestore(() => {
      const [x, y] = this.caseXY();
      this.moveTo(x * 0.5, y * 0.5);
      this.rectangularHole(0, 0, x, y, 5);
    });
  }

  private outer(): void {
    this.withRestore(() => {
      const [x, y] = this.caseXY();
      const b = BORDER;
      this.moveTo(0, -b);
      const corner: [number, number] = [90, b];
      this.polyline(x, corner, y, corner, x, corner, y, corner);
    });
  }

  private half(holeCb: () => void = this.key, reverse = false): void {
    this.withRestore(() => {
      this.moveTo(HALF_BTN, HALF_BTN);
      this.applyCallbackOnColumns(holeCb, this.o.columns, undefined, reverse);
    });
  }

  private support = (): void => this.configuredPlateCutout(true);
  private hotplug = (): void =>
    this.pcbHoles(this.o.hotswapEnable, this.o.pcbMountEnable, this.o.ledEnable, this.o.diodeEnable);
  private key = (): void => this.configuredPlateCutout();

  /** boxes.py draws every plate onto one part; each is its own part here. */
  private plate(name: string, first: boolean): void {
    this.ctx.stroke();
    if (first) this.ctx.nameCurrentPart(name);
    else this.ctx.newPart(name);
  }

  render(): void {
    this.moveTo(10, 30);
    const [caseX, caseY] = this.caseXY();
    const margin = 2 * BORDER + 1;

    for (const reverse of [false, true]) {
      const side = reverse ? 'right' : 'left';

      this.plate(`switch plate ${side}`, !reverse);
      this.outer();
      this.half(this.key, reverse);
      this.holes();
      this.moveTo(caseX + margin);

      this.plate(`support plate ${side}`, false);
      this.outer();
      this.half(this.support, reverse);
      this.holes();
      this.moveTo(-caseX - margin, caseY + margin);

      this.plate(`hotswap plate ${side}`, false);
      this.outer();
      this.half(this.hotplug, reverse);
      this.holes();
      this.moveTo(caseX + margin);

      this.plate(`rim ${side}`, false);
      this.outer();
      this.rim();
      this.holes();
      this.moveTo(-caseX - margin, caseY + margin);
    }
  }
}

export const atreus21: GeneratorDef = {
  meta: {
    id: 'atreus21',
    name: 'Atreus 21',
    group: 'Misc',
    summary: 'Plates for a split mechanical keyboard',
    description:
      'Both halves of a split keyboard laid out like the Atreus: for each, a ' +
      'switch plate for Cherry MX style switches, a plate to stiffen it, one ' +
      'for hotswap sockets, and a rim, all screwed together at the corners.',
  },
  params: keyboardParams({ columnsDefinition: DEFAULT_COLUMNS }),
  create: (v: ParamValues, config: BoxesConfig) =>
    new Atreus21(
      {
        hotswapEnable: b(v, 'hotswap_enable', true),
        pcbMountEnable: b(v, 'pcb_mount_enable', true),
        ledEnable: b(v, 'led_enable', false),
        diodeEnable: b(v, 'diode_enable', false),
        cutoutType: s(v, 'cutout_type', 'castle'),
        columns: parseColumnsDefinition(s(v, 'columns_definition', DEFAULT_COLUMNS)),
      },
      config,
    ),
};
