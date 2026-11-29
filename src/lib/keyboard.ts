/**
 * Cherry MX switch plates and Kailh hotswap sockets — ported from boxes.py
 * `boxes/generators/keyboard.py` (class `Keyboard`).
 *
 * boxes.py mixes `Keyboard` into a generator with multiple inheritance
 * (`class Keypad(Boxes, Keyboard)`). Here it is a mixin function over any
 * `Boxes` subclass, the way DrillStand's parts are shared, and the
 * argparse helpers become the `keyboardParams` spec list and
 * `parseColumnsDefinition`.
 */
import type { Boxes } from './boxes';
import type { ParamSpec } from './params/schema';

export const STANDARD_KEY_SPACING = 19.05;
export const SWITCH_CASE_SIZE = 15.6;
export const FRAME_CUTOUT = 14;

/** One column of keys: how far up it starts, and how many keys it has. */
export type Column = [offset: number, keys: number];

/**
 * Python's `argparseColumnsDefinition`: columns separated by `/`, each
 * `nb_rows @ offset x repeat_count`, with offset and repeat optional.
 */
export function parseColumnsDefinition(s: string): Column[] {
  const result: Column[] = [];
  for (const column of s.split('/')) {
    const m = /^\s*(\d+)\s*@?\s*(\d*\.?\d*)(?:\s*x\s*(\d+))?\s*$/.exec(column);
    // float('.') fails in Python, so a lone dot is as invalid as no match.
    if (!m || m[2] === '.') throw new Error(`Don't understand columns definition string: ${s}`);
    const keys = parseInt(m[1]!, 10);
    const offset = m[2] ? parseFloat(m[2]) : 0;
    const n = m[3] ? parseInt(m[3], 10) : 1;
    for (let i = 0; i < n; i++) result.push([offset, keys]);
  }
  return result;
}

export interface KeyboardParamOptions {
  hotswap?: boolean;
  columnsDefinition: string;
}

/** Python's `add_common_keyboard_parameters`, as parameter specs. */
export function keyboardParams(o: KeyboardParamOptions): ParamSpec[] {
  const specs: ParamSpec[] = [];
  if (o.hotswap !== false) {
    specs.push({ key: 'hotswap_enable', kind: 'bool', label: 'Hotswap sockets', default: true, group: 'advanced', help: 'Enlarge the switch pin holes for hotswap PCB sockets.' });
  }
  specs.push(
    { key: 'pcb_mount_enable', kind: 'bool', label: 'PCB-mount pins', default: true, group: 'advanced', help: 'Holes for the extra pins of PCB-mount switches.' },
    { key: 'led_enable', kind: 'bool', label: 'LED holes', default: false, group: 'advanced', help: 'Pin holes under the switches for LEDs.' },
    { key: 'diode_enable', kind: 'bool', label: 'Diode holes', default: false, group: 'advanced', help: 'Pin holes under the switches for diodes.' },
    {
      key: 'cutout_type',
      kind: 'enum',
      label: 'Plate cutout',
      default: 'castle',
      choices: [
        { value: 'castle', label: 'Castle', help: 'Notched, so switches can be opened and rotated in the plate.' },
        { value: 'simple', label: 'Simple', help: 'A tighter, plain 14 mm square.' },
      ],
      group: 'dimensions',
    },
    {
      key: 'columns_definition',
      kind: 'text',
      label: 'Columns',
      default: o.columnsDefinition,
      group: 'dimensions',
      help:
        "Columns separated by '/', each 'rows @ offset x repeat'. The offset (mm, " +
        "upwards) and repeat count are optional: '3x2 / 4@11' is two columns of 3 " +
        'keys, then one of 4 keys starting 11 mm up.',
    },
  );
  return specs;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AbstractCtor<T> = abstract new (...args: any[]) => T;

export function keyboardParts<TBase extends AbstractCtor<Boxes>>(Base: TBase) {
  abstract class KeyboardParts extends Base {
    /** 'castle', or anything else for the simple square. */
    protected abstract cutoutType: string;

    protected pcbHoles(withHotswap = true, withPcbMount = true, withLed = false, withDiode = false): void {
      const gridUnit = 1.27;
      const mainHoleSize = 4;
      const pcbMountSize = 1.7;
      const ledHoleSize = 1;
      const pinHoleSize = withHotswap ? 2.9 : 1.5;

      const gridHole = (x: number, y: number, d: number) => this.hole(gridUnit * x, gridUnit * y, 0, d);

      gridHole(0, 0, mainHoleSize);

      // switch pins
      gridHole(-3, 2, pinHoleSize);
      gridHole(2, 4, pinHoleSize);

      if (withPcbMount) {
        gridHole(-4, 0, pcbMountSize);
        gridHole(4, 0, pcbMountSize);
      }
      if (withLed) {
        gridHole(-1, -4, ledHoleSize);
        gridHole(1, -4, ledHoleSize);
      }
      if (withDiode) {
        gridHole(-3, -4, ledHoleSize);
        gridHole(3, -4, ledHoleSize);
      }
    }

    protected applyCallbackOnColumns(
      cb: () => void,
      columns: Column[],
      spacing = STANDARD_KEY_SPACING,
      reverse = false,
    ): void {
      if (reverse) columns = [...columns].reverse();
      for (const [offset, nbKeys] of columns) {
        this.moveTo(0, offset);
        for (let i = 0; i < nbKeys; i++) {
          cb();
          this.moveTo(0, spacing);
        }
        this.moveTo(spacing, -nbKeys * spacing);
        this.moveTo(0, -offset);
      }
      this.moveTo(-1 * columns.length * spacing);
    }

    /** A rounded square round a whole switch case (15.6 mm). */
    protected outerHole(radius = 2, centered = true): void {
      const halfSize = SWITCH_CASE_SIZE / 2;
      if (centered) this.moveTo(-halfSize, -halfSize);

      // Drawn clockwise, which boxes.py needs for its burn correction.
      const straightEdge = SWITCH_CASE_SIZE - 2 * radius;
      const polyline: Array<number | [number, number]> = [];
      for (let i = 0; i < 4; i++) polyline.push(straightEdge, [-90, radius]);
      this.moveTo(this.burn, radius, 90);
      this.polyline(...polyline);
      this.moveTo(0, 0, 270);
      this.moveTo(0, -radius);
      this.moveTo(-this.burn);

      if (centered) this.moveTo(halfSize, halfSize);
    }

    /**
     * Notched like a castle so a switch can be opened and turned in the plate
     * (type 4 on https://geekhack.org/index.php?topic=59837.0).
     */
    protected castleShapedPlateCutout(centered = true): void {
      const halfSize = SWITCH_CASE_SIZE / 2;
      if (centered) this.moveTo(-halfSize, -halfSize);

      // Drawn clockwise, which boxes.py needs for its burn correction.
      const halfSide = [0.98, 90, 0.81, -90, 3.5, -90, 0.81, 90, 2.505];
      const fullSide = [...halfSide, 0, ...[...halfSide].reverse()];
      const btn: number[] = [];
      for (let i = 0; i < 4; i++) btn.push(...fullSide, -90);

      this.moveTo(this.burn + 0.81, 0.81, 90);
      this.polyline(...btn);
      this.moveTo(0, 0, 270);
      this.moveTo(-this.burn - 0.81, -0.81);

      if (centered) this.moveTo(halfSize, halfSize);
    }

    /**
     * The configured cutout. `support` gives the one for a second plate glued
     * under the 1.5 mm switch plate to stiffen it, clear of the switch clips.
     */
    protected configuredPlateCutout(support = false): void {
      if (this.cutoutType.toLowerCase() === 'castle') {
        if (support) this.outerHole();
        else this.castleShapedPlateCutout();
      } else {
        this.simplePlateCutout(0.2, support);
      }
    }

    /**
     * The plain 14 mm square from the MX datasheet, centred on the cursor. With
     * a notch, for the stiffening plate, so the switch clips can grip the plate
     * above it. Keep the radius at 0.3 mm or under.
     */
    protected simplePlateCutout(radius = 0.2, withNotch = false): void {
      const size = FRAME_CUTOUT;
      const halfSize = size / 2;

      if (withNotch) {
        const notchLength = 5;
        const notchDepth = 1;
        const straightPart = 0.5 * (size - 2 * radius - 2 * notchDepth - notchLength);

        this.moveTo(-halfSize + this.burn, 0, 90);
        const quarter: Array<number | [number, number]> = [
          halfSize - radius,
          [-90, radius],
          straightPart,
          [90, notchDepth / 2],
          0,
          [-90, notchDepth / 2],
          notchLength / 2,
        ];
        const reversed = [...quarter].reverse();
        this.polyline(...quarter, 0, ...reversed, 0, ...quarter, 0, ...reversed);
        this.moveTo(0, 0, -90);
        this.moveTo(halfSize - this.burn);
      } else {
        this.rectangularHole(0, 0, size, size, radius);
      }
    }
  }
  return KeyboardParts;
}
