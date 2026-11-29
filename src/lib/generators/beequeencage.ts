/**
 * Bee queen cage — ported from boxes.py `boxes/generators/beequeencage.py`
 * (class `BeeQueenCage`).
 *
 * A closed box with rows of slotted air holes in its sides, a round opening
 * in the top for a queen-rearing cell cup block or a cork, and a two-layer
 * plug to close that opening.
 *
 * boxes.py declares its wall settings as a Settings subclass whose arguments
 * are `--BeeQueenCageWall_*`; the form keys keep that spelling, as
 * DividerTray's `Slot_*` do. The plug has a settings class too, but boxes.py
 * never adds it to its argument parser, so the plug is always drawn at its
 * defaults; the port does the same rather than offering sizes upstream cannot
 * take.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { ETCHING } from '../geom/colors';
import type { ParamSpec, ParamValues } from '../params/schema';
import { b, n, type GeneratorDef } from './types';

interface WallSettings {
  airholeWidth: number;
  airholeSeparation: number;
  radius: number;
  topMargin: number;
  bottomMargin: number;
  sideMargin: number;
}

type Side = 'front' | 'back' | 'left' | 'right';

interface Options {
  x: number;
  y: number;
  h: number;
  outside: boolean;
  d: number;
  holes: Record<Side, boolean>;
  wall: WallSettings;
}

// `BeeQueenCagePlugSettings` defaults; see the header for why they are fixed.
const PLUG = { diameterTop: 25.0, diameterBottom: 17.0, diameterInner: 9.65 };

class BeeQueenCage extends Boxes {
  constructor(
    private o: Options,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private airholes(w: number, h: number, label: string): void {
    if (label === 'Top') {
      this.renderTop(w, h);
    } else if (label === 'Bottom') {
      // No holes in the floor.
    } else if (this.o.holes[label.toLowerCase() as Side]) {
      const { airholeWidth: g, airholeSeparation: dg, radius: r, topMargin: tm, bottomMargin: bm, sideMargin: sm } =
        this.o.wall;

      const k = g + dg; // pitch of the holes
      // Python's int() truncates toward zero; a negative count draws nothing either way.
      const numHoles = Math.trunc((h - tm - bm + dg / 2) / k);
      const xch = w / 2;
      const l = w - 2 * sm;
      const bh = (h - k * numHoles + dg + bm - tm) / 2;

      for (let i = 0; i < numHoles; i++) {
        this.rectangularHole(xch, bh + i * k, l, g, r, true, false);
      }
    }
  }

  private renderTop(x: number, h: number): void {
    this.hole(x / 2, h / 2, 0, this.o.d);
  }

  private renderWall(edges: string, w: number, h: number, label: string, move: string): void {
    this.rectangularWall(w, h, edges, {
      bedBolts: [null, null, null, null],
      move,
      label,
      callback: [() => this.airholes(w, h, label)],
    });
  }

  private renderPlug(): void {
    const { diameterTop: dt, diameterBottom: db, diameterInner: di } = PLUG;

    if (dt > 0 && db > 0) {
      this.savedContext(() => {
        this.parts.disc(dt, {
          label: 'Plug\nTop',
          move: 'up',
          callback: () => this.hole(0, 0, 0, db, 0, ETCHING),
        });
        this.parts.disc(db, {
          label: 'Plug\nBottom',
          callback: di === 0 ? null : () => this.hole(0, 0, 0, di),
        });
      });
    }
  }

  render(): void {
    const { x: ox, y: oy, h: oh } = this.o;
    let x = ox;
    let y = oy;
    let h = oh;

    if (this.o.outside) {
      x = this.adjustSize(x);
      y = this.adjustSize(y);
      h = this.adjustSize(h);
    }

    this.renderWall('FFFF', x, h, 'Front', 'right');
    this.renderWall('FFFF', x, h, 'Back', 'right');
    this.renderWall('FfFf', y, h, 'Left', 'right');
    this.renderWall('FfFf', y, h, 'Right', 'right');

    // Top and bottom stack when the cage is tall enough, otherwise sit side by side.
    this.savedContext(() => {
      this.renderWall('ffff', x, y, 'Top', 2 * oy <= oh ? 'up' : 'right');
      this.renderWall('ffff', x, y, 'Bottom', 'right');
    });

    if (2 * oy > oh) this.renderWall('ffff', x, y, 'Top', 'right only');
    this.renderWall('ffff', x, y, 'Bottom', 'right only');

    this.renderPlug();
  }
}

const SIDES: Side[] = ['front', 'back', 'left', 'right'];

const WALL_KEYS = {
  airholeWidth: 'BeeQueenCageWall_airhole_width',
  airholeSeparation: 'BeeQueenCageWall_airhole_separation',
  radius: 'BeeQueenCageWall_radius',
  topMargin: 'BeeQueenCageWall_top_margin',
  bottomMargin: 'BeeQueenCageWall_bottom_margin',
  sideMargin: 'BeeQueenCageWall_side_margin',
} as const;

const WALL_DEFAULTS: WallSettings = {
  airholeWidth: 3.0,
  airholeSeparation: 1.5,
  radius: 1.0,
  topMargin: 4.0,
  bottomMargin: 22.0,
  sideMargin: 4.0,
};

const holesShown = (v: ParamValues) => SIDES.some((side) => v[`holes_${side}`] !== false);

const airholeParam = (
  field: keyof WallSettings,
  label: string,
  max: number,
  help?: string,
): ParamSpec => ({
  key: WALL_KEYS[field],
  kind: 'length',
  label,
  unit: 'mm',
  default: WALL_DEFAULTS[field],
  min: 0,
  max,
  step: 0.1,
  group: 'dimensions',
  section: 'Air holes',
  showIf: holesShown,
  ...(help ? { help } : {}),
});

export const beeQueenCage: GeneratorDef = {
  meta: {
    id: 'beequeencage',
    name: 'Bee Queen Cage',
    group: 'Misc',
    summary: 'Cage to house a bee queen, with air holes and a plugged top',
    description:
      'The opening in the top fits a Nicot queen-rearing cell cup block (CNE2) or a cork, which makes ' +
      'the cage suitable for hatching. Air holes can be switched on or off per side: 3 mm slots let air ' +
      'through, 4.2 mm make a queen excluder and 5.2 mm a drone excluder. Leave some sides closed to ' +
      'give the young queen cover from aggressive workers. The round plug closes the top; its inner ' +
      'cutout takes a Nicot cell cup (CNE3), a wooden alternative to the plastic cup block.',
  },
  params: [
    { key: 'x', kind: 'length', label: 'Width', unit: 'mm', default: 25, min: 10, max: 300, step: 1, group: 'dimensions' },
    { key: 'y', kind: 'length', label: 'Depth', unit: 'mm', default: 25, min: 10, max: 300, step: 1, group: 'dimensions' },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 70, min: 10, max: 500, step: 1, group: 'dimensions' },
    {
      key: 'outside',
      kind: 'bool',
      label: 'Outside measurements',
      default: true,
      group: 'dimensions',
      help: 'When on, the sizes above are the finished exterior. When off, they are the usable interior.',
    },
    { key: 'd', kind: 'length', label: 'Top hole diameter', unit: 'mm', default: 17, min: 0, max: 200, step: 0.5, group: 'dimensions' },
    { key: 'holes_front', kind: 'bool', label: 'Air holes in the front', default: true, group: 'dimensions' },
    { key: 'holes_back', kind: 'bool', label: 'Air holes in the back', default: true, group: 'dimensions' },
    { key: 'holes_left', kind: 'bool', label: 'Air holes on the left', default: true, group: 'dimensions' },
    { key: 'holes_right', kind: 'bool', label: 'Air holes on the right', default: true, group: 'dimensions' },
    airholeParam('airholeWidth', 'Hole width', 20, '3 mm for air, 4.2 mm for a queen excluder, 5.2 mm for a drone excluder.'),
    airholeParam('airholeSeparation', 'Gap between holes', 20),
    airholeParam('radius', 'Hole corner radius', 10),
    airholeParam('topMargin', 'Margin at the top', 100),
    airholeParam('bottomMargin', 'Margin at the bottom', 200),
    airholeParam('sideMargin', 'Margin at the sides', 100),
  ],
  create: (v: ParamValues, config: BoxesConfig) => {
    const wall = Object.fromEntries(
      (Object.keys(WALL_KEYS) as (keyof WallSettings)[]).map((f) => [f, n(v, WALL_KEYS[f], WALL_DEFAULTS[f])]),
    ) as unknown as WallSettings;
    const holes = Object.fromEntries(SIDES.map((side) => [side, b(v, `holes_${side}`, true)])) as Record<Side, boolean>;
    return new BeeQueenCage(
      { x: n(v, 'x', 25), y: n(v, 'y', 25), h: n(v, 'h', 70), outside: b(v, 'outside', true), d: n(v, 'd', 17), holes, wall },
      config,
    );
  },
};
