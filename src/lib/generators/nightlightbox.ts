/**
 * Night Light Box, ported from boxes.py `boxes/generators/nightlightbox.py`.
 *
 * A light box: a stack of decorative plates, each cut and engraved with
 * art, slides into rails in front of an acrylic diffuser, with LEDs and
 * electronics in a closed compartment behind. The lid is hinged at the back
 * (`i`, `edges/hinge.ts`), sitting between the side walls.
 *
 * The box is sized from the plates, not the other way round: the window size,
 * the plate count and thicknesses, and the gaps between them fix every
 * dimension.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { HingeSettings } from '../edges/hinge';
import { ANNOTATIONS } from '../geom/colors';
import { STACKABLE_PARAMS, hingeParams } from '../params/common';
import type { ParamValues } from '../params/schema';
import { drawLid } from '../topedge';
import { b, n, s, type GeneratorDef } from './types';

type BoxStyle = 'minimalist' | 'large face' | 'extra customizable face';

interface NightLightOptions {
  BoxStyle: BoxStyle;
  PlateVisibleWidth: number;
  PlateVisibleHeight: number;
  WoodPlatesCount: number;
  WoodPlateThickness: number;
  DiffuserPlateThickness: number;
  BackgroundDepth: number;
  InterPlateSpacing: number;
  hooks: boolean;
  Margin: number;
  DiffuserPlateTLockScrewDiameter: number;
  DiffuserPlateTLockScrewLength: number;
  DiffuserPlateTLockNutThickness: number;
  DiffuserPlateTLockNutWidth: number;
  BackExtraHoles: string;
}

class NightLightBox extends Boxes {
  constructor(
    private o: NightLightOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private get minimalist(): boolean {
    return this.o.BoxStyle === 'minimalist';
  }

  private railSlots(xSize: number): void {
    const t = this.thickness;
    const o = this.o;
    const l = t * 2 + o.DiffuserPlateThickness + (o.InterPlateSpacing + o.WoodPlateThickness) * o.WoodPlatesCount;
    this.fingerHolesAt(t * 1.5, o.InterPlateSpacing - t - o.Margin / 2, l);
    this.fingerHolesAt(xSize - t * 1.5, o.InterPlateSpacing - t - o.Margin / 2, l);
  }

  private woodPlate(move: string, label: string): void {
    const t = this.thickness;
    const o = this.o;
    const mini = this.minimalist;
    const w = o.PlateVisibleWidth + t * (mini ? 6 : 10);
    const hh = o.PlateVisibleHeight + t * (mini ? 4 : 8);
    if (this.move(w, hh, move, true)) return;
    // The visible window, marked for placing the art.
    if (mini) {
      this.rectangularHole(t * 3, t * 2, o.PlateVisibleWidth, o.PlateVisibleHeight, 0, false, false, ANNOTATIONS);
    } else {
      this.rectangularHole(t * 5, t * 4, o.PlateVisibleWidth, o.PlateVisibleHeight, 0, false, false, ANNOTATIONS);
    }
    this.moveTo(t + o.Margin / 2, 0, 0);
    // Bottom, with the two tabs that ride in the rails
    this.polyline(
      t - o.Margin, 90, t + o.Margin, -90, t + o.Margin, -90, t + o.Margin, 90,
      o.PlateVisibleWidth + t * (mini ? 0 : 4) - o.Margin, 90,
      t + o.Margin, -90, t + o.Margin, -90, t + o.Margin, 90, t - o.Margin, 90,
    );
    // Right side
    this.polyline(o.PlateVisibleHeight + t * (mini ? 2 : 6) + o.Margin, -90, t + o.Margin / 2);
    if (o.hooks) this.polyline(0, -90, t, 90, 0, [90, t], t, [90, t]);
    else this.polyline(0, 90, t * 2 - o.Margin * 2, 90);
    // Top
    this.polyline(o.PlateVisibleWidth + t * (mini ? 6 : 10));
    // Left side
    if (o.hooks) this.polyline(0, [90, t], t, [90, t], 0, 90, t, -90);
    else this.polyline(0, 90, t * 2 - o.Margin * 2, 90);
    this.polyline(t + o.Margin / 2, -90, o.PlateVisibleHeight + t * (mini ? 2 : 6) + o.Margin, 90);
    this.move(w, hh, move, false, label);
  }

  /** The T-slot for the screw and captive nut that lock the diffuser in. */
  private boltAndScrewHole(): void {
    const t = this.thickness;
    const o = this.o;
    const nw = o.DiffuserPlateTLockNutWidth / 2 - o.DiffuserPlateTLockScrewDiameter / 2;
    const shank = o.DiffuserPlateTLockScrewLength - o.DiffuserPlateTLockNutThickness - t * 2;
    this.polyline(
      0, 90, t, 90, nw, -90, o.DiffuserPlateTLockNutThickness, -90,
      nw, 90, shank, -90,
      o.DiffuserPlateTLockScrewDiameter, -90, shank, 90,
      nw, -90, o.DiffuserPlateTLockNutThickness, -90,
      nw, 90, t, 90,
    );
  }

  private diffuserPlate(move: string, label: string): void {
    const t = this.thickness;
    const o = this.o;
    const mini = this.minimalist;
    const w = o.PlateVisibleWidth + t * (mini ? 4 : 8);
    const hh = o.PlateVisibleHeight + t * (mini ? 4 : 8);
    if (this.move(w, hh, move, true)) return;
    // Bottom
    this.polyline(
      t - o.Margin, 90, t + o.Margin, -90, t + o.Margin, -90, t + o.Margin, 90,
      o.PlateVisibleWidth + t * (mini ? 0 : 4) - o.Margin, 90,
      t + o.Margin, -90, t + o.Margin, -90, t + o.Margin, 90, t - o.Margin, 90,
    );
    const side = o.PlateVisibleHeight + t * (mini ? -2 : 2) - o.Margin - o.DiffuserPlateTLockScrewDiameter / 2;
    // Right side
    this.edge(t * 6 - o.DiffuserPlateTLockScrewDiameter / 2);
    this.boltAndScrewHole();
    this.polyline(side, 90);
    // Top
    this.polyline(o.PlateVisibleWidth + t * (mini ? 4 : 8) - o.Margin, 90);
    // Left side
    this.edge(side);
    this.boltAndScrewHole();
    this.polyline(t * 6 - o.DiffuserPlateTLockScrewDiameter / 2, 90);
    this.move(w, hh, move, false, label);
  }

  private elecCompartmentTop(move: string, label: string): void {
    const t = this.thickness;
    const o = this.o;
    // boxes.py reserves space for the minimalist width whatever the style.
    const w = t * 4 + o.PlateVisibleWidth + o.Margin;
    const hh = o.BackgroundDepth - t * 2.5 - o.Margin;
    if (this.move(w, hh, move, true)) return;
    const across = t * (this.minimalist ? 4 : 8) + o.PlateVisibleWidth + o.Margin;
    this.polyline(across, 90);
    this.edge(t * 1.5);
    this.getEdge('f').call(o.BackgroundDepth - t * 5 - o.Margin);
    this.corner(90);
    this.polyline(across, 90);
    this.getEdge('f').call(o.BackgroundDepth - t * 5 - o.Margin);
    this.polyline(t * 1.5, 90);
    this.move(w, hh, move, false, label);
  }

  private side(ySize: number, hSize: number, move: string, label: string): void {
    const t = this.thickness;
    const o = this.o;
    const be = this.getEdge('s');
    if (this.move(ySize + t, hSize + t * 4, move, true)) return;
    // Square hole guiding the diffuser
    this.rectangularHole(
      ySize - o.BackgroundDepth - o.DiffuserPlateThickness - t - o.Margin * 1.5,
      o.PlateVisibleHeight + t * (this.minimalist ? 4 : 8),
      t,
      t,
      0,
      false,
      false,
    );
    // Hole for the diffuser's locking screw
    this.hole(ySize - o.BackgroundDepth - o.DiffuserPlateThickness / 2 - o.Margin / 2, t * 10, o.DiffuserPlateTLockScrewDiameter / 2);
    // Bottom
    be.call(ySize);
    this.corner(90);
    // Right side
    this.edge(be.endWidth());
    this.getEdge('f').call(hSize);
    this.corner(90);
    // Top: the lid's hinge eye, then the slots the plates drop into
    (this.getEdge('i').settings as HingeSettings).style = 'flush_inset';
    this.getEdge('i').call(t * 5);
    this.getEdge('F').call(o.BackgroundDepth - t * 5 - o.Margin / 2);
    this.polyline(o.DiffuserPlateThickness + o.InterPlateSpacing + o.Margin / 2, 90);
    for (let i = 0; i < o.WoodPlatesCount; i++) {
      this.polyline(t * 2 + o.Margin, -90, o.WoodPlateThickness + o.Margin, -90, t * 2 + o.Margin, 90, o.InterPlateSpacing - o.Margin, 90);
    }
    // Left side
    this.getEdge('f').call(hSize);
    this.edge(be.startWidth());
    this.corner(90);
    // boxes.py moves on by more than it reserved.
    this.move(ySize + t, hSize + t * 8, move, false, label);
  }

  private rail(move: string, label: string): void {
    const t = this.thickness;
    const o = this.o;
    const w = o.WoodPlatesCount * (o.InterPlateSpacing + o.WoodPlateThickness) + o.DiffuserPlateThickness + t * 2;
    if (this.move(w, t * 3, move, true)) return;
    this.getEdge('f').call(t * 2 + o.DiffuserPlateThickness + (o.InterPlateSpacing + o.WoodPlateThickness) * o.WoodPlatesCount);
    this.corner(90);
    this.polyline(t * 2, 90);
    this.polyline(t - o.Margin / 2, 90);
    for (let i = 0; i < o.WoodPlatesCount; i++) {
      this.polyline(t + o.Margin, -90, o.WoodPlateThickness + o.Margin, -90, t + o.Margin, 90, o.InterPlateSpacing - o.Margin, 90);
    }
    this.polyline(t + o.Margin, -90, o.DiffuserPlateThickness + o.Margin, -90, t + o.Margin, 90, t - o.Margin / 2, 90);
    this.polyline(t * 2, 90);
    this.move(w, t * 3, move, false, label);
  }

  private backExtraHoles(): void {
    for (const line of this.o.BackExtraHoles.split('\n')) {
      // boxes.py raises on a blank line; skip it instead.
      if (!line) continue;
      const p = line.split(' ');
      const v = p.slice(1).map(Number);
      if (line[0] === 'R') {
        if (v.slice(0, 4).some((x) => !Number.isFinite(x)) || v.length < 4) {
          this.warn(`Cannot read the hole "${line}".`, 'BackExtraHoles');
          continue;
        }
        this.rectangularHole(v[0]!, v[1]!, v[2]!, v[3]!);
      } else if (line[0] === 'C') {
        if (v.slice(0, 3).some((x) => !Number.isFinite(x)) || v.length < 3) {
          this.warn(`Cannot read the hole "${line}".`, 'BackExtraHoles');
          continue;
        }
        this.hole(v[0]!, v[1]!, v[2]! / 2);
      }
    }
  }

  render(): void {
    const t = this.thickness;
    const o = this.o;
    const y =
      o.BackgroundDepth + o.DiffuserPlateThickness + (o.WoodPlateThickness + o.InterPlateSpacing) * o.WoodPlatesCount + o.InterPlateSpacing;
    const x = (this.minimalist ? t * 4 : t * 8) + o.PlateVisibleWidth + o.Margin;
    const h = o.PlateVisibleHeight + (this.minimalist ? t * 4 : t * 8) + o.Margin;

    this.ctx.save();

    this.side(y, h, 'mirror', 'left');
    this.side(y, h, 'left up', 'right');

    this.rail('up', 'rail');
    this.rail('up mirror', 'rail');

    this.rectangularWall(x, y, 'ffff', { callback: [() => this.railSlots(x)], move: 'up', label: 'bottom' });

    this.rectangularWall(x, h, 'sFeF', { callback: [() => this.backExtraHoles()], move: 'up', label: 'back' });

    const pw = o.PlateVisibleWidth;
    const ph = o.PlateVisibleHeight;
    if (o.BoxStyle === 'extra customizable face') {
      const holes = (color?: typeof ANNOTATIONS) => [
        () => this.rectangularHole(pw / 2 + t * 4 + o.Margin / 2, ph / 2 + t * 4, pw, ph, 0, true, true, color),
        () => this.rectangularHole(t * 1.5, t * 1.5, t, t),
        () => this.rectangularHole(pw / 2 + t * 4 + o.Margin / 2, t * 1.5, t, t),
        () => this.rectangularHole(ph + t * 6.5 + o.Margin, t * 1.5, t, t),
      ];
      this.rectangularWall(x, h, 'sFeF', { callback: holes(), move: 'up', label: 'front' });
      this.rectangularWall(x, h, 'EEEE', { callback: holes(ANNOTATIONS), move: 'up', label: 'customizable face' });
      this.rectangularWall(t * 2, t, 'eeee', { move: 'up', label: 'pin' });
      this.rectangularWall(t * 2, t, 'eeee', { move: 'up', label: 'pin' });
    } else if (this.minimalist) {
      this.rectangularWall(x, h, 'sFeF', {
        callback: [() => this.rectangularHole(pw / 2 + t * 2, ph / 2 + t * 2, pw, ph)],
        move: 'up',
        label: 'front',
      });
    } else {
      this.rectangularWall(x, h, 'sFeF', {
        callback: [() => this.rectangularHole(pw / 2 + t * 4, ph / 2 + t * 4, pw, ph)],
        move: 'up',
        label: 'front',
      });
    }

    this.elecCompartmentTop('up', 'elec. comp.');

    this.rectangularWall(t * 2, t, 'eeee', { move: 'up', label: 'guide' });
    this.rectangularWall(t * 2, t, 'eeee', { move: 'up', label: 'guide' });

    drawLid(this, y - t, x, 'i');

    this.diffuserPlate('up', 'Diffuser');

    for (let i = 0; i < o.WoodPlatesCount; i++) {
      this.woodPlate('up', 'Insert cut and\nengraved art here');
    }
  }
}

export const nightLightBox: GeneratorDef = {
  meta: {
    id: 'nightlightbox',
    name: 'Night Light Box',
    group: 'Misc',
    summary: 'Light box for a stack of cut and engraved art plates',
    description:
      'A simple decorative lamp: art plates slide into rails in front of a diffuser, ' +
      'with a closed compartment behind for the electronics and the backlighting.',
  },
  // boxes.py's hinge sits outside the walls, with a thinner pin and thicker
  // axle. It also asks for the `flush` style, which its argument parser drops.
  paramDefaults: { fj_surroundingspaces: 1, hinge_outset: true, hinge_pinwidth: 0.4, hinge_axle: 2.5 },
  params: [
    {
      key: 'BoxStyle',
      kind: 'enum',
      label: 'Front style',
      default: 'large face',
      choices: [
        { value: 'minimalist', label: 'Minimalist' },
        { value: 'large face', label: 'Large face' },
        { value: 'extra customizable face', label: 'Customizable face' },
      ],
      group: 'dimensions',
      help: 'Minimalist has a narrow frame round the window. The customizable face adds a second front panel to engrave.',
    },
    { key: 'PlateVisibleWidth', kind: 'length', label: 'Window width', unit: 'mm', default: 150, min: 20, max: 1000, step: 1, group: 'dimensions' },
    { key: 'PlateVisibleHeight', kind: 'length', label: 'Window height', unit: 'mm', default: 75, min: 20, max: 1000, step: 1, group: 'dimensions' },
    { key: 'WoodPlatesCount', kind: 'number', label: 'Art plates', default: 3, min: 1, max: 10, step: 1, group: 'dimensions' },
    { key: 'WoodPlateThickness', kind: 'length', label: 'Art plate thickness', unit: 'mm', default: 5, min: 1, max: 20, step: 0.1, group: 'material' },
    { key: 'DiffuserPlateThickness', kind: 'length', label: 'Diffuser thickness', unit: 'mm', default: 5, min: 1, max: 20, step: 0.1, group: 'material', help: 'The acrylic plate behind the art.' },
    { key: 'BackgroundDepth', kind: 'length', label: 'Electronics depth', unit: 'mm', default: 40, min: 25, max: 300, step: 1, group: 'dimensions', help: 'Depth of the compartment behind the diffuser for the electronics and LEDs.' },
    { key: 'InterPlateSpacing', kind: 'length', label: 'Plate spacing', unit: 'mm', default: 10, min: 2, max: 50, step: 0.5, group: 'dimensions' },
    { key: 'hooks', kind: 'bool', label: 'Hooks on plates', default: false, group: 'dimensions', help: 'Hooks on the art plates, so a plate can carry art on one side only.' },
    { key: 'Margin', kind: 'length', label: 'Play', unit: 'mm', default: 0.5, min: 0, max: 2, step: 0.05, group: 'advanced', help: 'Clearance for the parts that slide.' },
    ...[
      { key: 'DiffuserPlateTLockScrewDiameter', label: 'Lock screw diameter', default: 3.0, min: 1, max: 8 },
      { key: 'DiffuserPlateTLockScrewLength', label: 'Lock screw length', default: 20.0, min: 10, max: 40 },
      { key: 'DiffuserPlateTLockNutThickness', label: 'Lock nut thickness', default: 2.1, min: 0.5, max: 6 },
      { key: 'DiffuserPlateTLockNutWidth', label: 'Lock nut width', default: 5.1, min: 3, max: 15 },
    ].map((p) => ({
      ...p,
      kind: 'length' as const,
      unit: 'mm',
      step: 0.1,
      group: 'advanced' as const,
      section: 'Diffuser lock',
      help: 'A screw and captive nut lock the diffuser in, to keep fingers away from the electronics.',
    })),
    {
      key: 'BackExtraHoles',
      kind: 'text',
      multiline: true,
      label: 'Back holes',
      default: 'R 20 15 11.5 8\nC 11.58 15 3\nC 28.42 15 3',
      group: 'dimensions',
      help: 'Holes in the back for connectors or buttons, one per line: "R x y width height" for a rectangle or "C x y diameter" for a circle, centred at x, y, in mm.',
    },
    ...hingeParams(() => true),
    ...STACKABLE_PARAMS,
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new NightLightBox(
      {
        BoxStyle: s(v, 'BoxStyle', 'large face') as BoxStyle,
        PlateVisibleWidth: n(v, 'PlateVisibleWidth', 150),
        PlateVisibleHeight: n(v, 'PlateVisibleHeight', 75),
        WoodPlatesCount: Math.floor(n(v, 'WoodPlatesCount', 3)),
        WoodPlateThickness: n(v, 'WoodPlateThickness', 5),
        DiffuserPlateThickness: n(v, 'DiffuserPlateThickness', 5),
        BackgroundDepth: n(v, 'BackgroundDepth', 40),
        InterPlateSpacing: n(v, 'InterPlateSpacing', 10),
        hooks: b(v, 'hooks', false),
        Margin: n(v, 'Margin', 0.5),
        DiffuserPlateTLockScrewDiameter: n(v, 'DiffuserPlateTLockScrewDiameter', 3),
        DiffuserPlateTLockScrewLength: n(v, 'DiffuserPlateTLockScrewLength', 20),
        DiffuserPlateTLockNutThickness: n(v, 'DiffuserPlateTLockNutThickness', 2.1),
        DiffuserPlateTLockNutWidth: n(v, 'DiffuserPlateTLockNutWidth', 5.1),
        BackExtraHoles: s(v, 'BackExtraHoles', ''),
      },
      config,
    ),
};
