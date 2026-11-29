/**
 * Small parts tray 2 — ported from boxes.py
 * `boxes/generators/smallpartstray2.py` (class `SmallPartsTray2`).
 *
 * A type tray whose compartments each slope down toward the front, so small
 * parts slide forward to where fingers can reach them. Each row of
 * compartments has a slope board resting in slots in the inner walls.
 *
 * boxes.py fixes the top edge at `e` and the bottom at `F` ("tmp settings")
 * and leaves its lid commented out, so neither is offered here, and the
 * LidSettings it registers are not shown.
 */
import { Boxes, type BoxesConfig, type EdgeSpec } from '../boxes';
import { BaseEdge, CompoundEdge } from '../edges/base';
import { SlottedEdge } from '../edges/slots';
import { parseSections } from '../params/sections';
import type { ParamValues } from '../params/schema';
import { topEdges } from '../topedge';
import { b, n, s, type GeneratorDef } from './types';

const SQRT2 = 2 ** 0.5;

/** The inner front-to-back walls' top: a notch for each slope board to rest in. */
class SlopeTopEdge extends BaseEdge {
  constructor(boxes: Boxes, private lengths: number[], private h: number) {
    super(boxes, null);
  }

  call(_length: number): void {
    const h = this.h;
    const t = this.boxes.thickness;
    const t2 = t * SQRT2;
    const slot = h / SQRT2 + t / 2;
    this.polyline(0, 90, t2, -45, slot - t, -90, t, -90, slot, 135, this.lengths[0]! - t2 / 2);

    for (const l of this.lengths.slice(1)) {
      this.polyline(
        0, 45, t, 45, h / 2 - t2 / 2, -90, t, -90, h / 2 - t2, 135,
        slot - t, -90, t, -90, slot, 135,
        l - t2 / 2,
      );
    }
    this.polyline(t2 / 2);
  }
}

interface SmallPartsTray2Options {
  sx: number[];
  sy: number[];
  h: number;
  hi: number;
  outside: boolean;
  backHeight: number;
  radius: number;
  handle: boolean;
}

class SmallPartsTray2 extends Boxes {
  private sx: number[];
  private sy: number[];
  private hi = 0;

  constructor(private o: SmallPartsTray2Options, config: Partial<BoxesConfig>) {
    super(config);
    this.sx = o.sx;
    this.sy = o.sy;
  }

  private compound(chars: string, lengths: number[]): CompoundEdge {
    return new CompoundEdge(this, Array.from(chars).map((c) => this.getEdge(c)), lengths);
  }

  private fingerHolesCB(sections: number[], height: number): () => void {
    return () => {
      let posx = -0.5 * this.thickness;
      for (const x of sections.slice(0, -1)) {
        posx += x + this.thickness;
        this.fingerHolesAt(posx, 0, height);
      }
    };
  }

  private fingerHoleLineCB(posx: number, posy: number, sections: number[]): () => void {
    return () => {
      this.moveTo(posx, posy, 90);
      for (const l of sections) {
        this.fingerHolesAt(0, 0, l, 0);
        this.moveTo(l + this.thickness);
      }
    };
  }

  private xHoles(): void {
    let posx = -0.5 * this.thickness;
    for (const x of this.sx.slice(0, -1)) {
      posx += x + this.thickness;
      this.fingerHolesAt(posx, 0, this.hi);
    }
  }

  private yHoles(): void {
    const t = this.thickness;
    let posy = -0.5 * t;
    for (const y of this.sy.slice(0, -1)) {
      posy += y + t;
      this.fingerHolesAt(posy, 0, this.hi - t * SQRT2);
      const py = posy;
      this.savedContext(() => {
        this.moveTo(py - 0.5 * t, this.hi, 135);
        this.fingerHolesAt(-0.5 * t, 0, this.hi * SQRT2 + t / 2);
      });
    }

    this.moveTo(posy + this.sy[this.sy.length - 1]! + 0.5 * t, this.hi, 135);
    this.fingerHolesAt(-0.5 * t, 0, this.hi * SQRT2 + t / 2);
  }

  render(): void {
    const topEdge = 'e';
    const bottomEdge = 'F';
    let { h, hi } = this.o;

    if (this.o.outside) {
      this.sx = this.adjustSize(this.sx);
      this.sy = this.adjustSize(this.sy);
      h = this.adjustSize(h, true, false);
      if (hi) hi = this.adjustSize(hi, true, false);
    }

    const t = this.thickness;
    const x = this.sx.reduce((a, c) => a + c, 0) + t * (this.sx.length - 1);
    const y = this.sy.reduce((a, c) => a + c, 0) + t * (this.sy.length - 1);
    hi = this.hi = hi || h;

    const bEdge: EdgeSpec = bottomEdge;
    const [tl, tb] = topEdges(this, topEdge);
    const bh = this.o.backHeight;
    const handle = this.o.handle;
    const rsx = [...this.sx].reverse();

    this.ctx.save();

    // Outer walls, back and front
    if (bh) {
      this.rectangularWall(x, h + bh, [bEdge, 'f', tb, 'f'], {
        callback: [() => this.xHoles()],
        move: 'up',
        label: 'Back',
      });
      this.rectangularWall(x, h, [handle ? 'f' : bEdge, 'f', 'e', 'f'], {
        callback: [this.fingerHolesCB(rsx, h)],
        move: 'up',
        label: 'Front',
      });
    } else {
      this.rectangularWall(x, h, [bEdge, 'F', tb, 'F'], {
        callback: [() => this.xHoles()],
        move: 'up',
        label: 'Back',
      });
      this.rectangularWall(x, hi - t * SQRT2, [handle ? 'f' : bEdge, 'F', 'e', 'F'], {
        callback: [this.fingerHolesCB(rsx, hi - t * SQRT2)],
        move: 'up',
        label: 'Front',
      });
    }

    // Floor boards
    const t2 = t * SQRT2;
    const slot = t + t2 / 2;
    const floors = [this.sy[0]! - hi - slot + t2, slot];
    this.rectangularWall(x, floors[0]!, 'ffef', {
      callback: [this.fingerHolesCB(this.sx, floors[0]!)],
      move: 'up',
      label: 'Floor back side',
    });
    for (const y_ of this.sy.slice(1)) {
      this.rectangularWall(x, y_ - slot + t, 'efef', {
        callback: [this.fingerHolesCB(this.sx, y_ - slot + t), this.fingerHoleLineCB(hi - t2 + t / 2, 0, rsx)],
        move: 'up',
        label: 'Floor',
      });
      floors.push(y_ - slot + t, slot);
    }
    this.rectangularWall(x, hi - t2, handle ? 'efYf' : 'efff', {
      callback: [this.fingerHolesCB(this.sx, hi - t2)],
      move: 'up',
      label: 'Floor front side',
    });
    floors.push(hi - t2);

    // Inner walls
    const be = bEdge !== 'e' ? 'f' : 'e';
    for (let i = 0; i < this.sy.length - 1; i++) {
      this.rectangularWall(
        x,
        hi - t2,
        [new SlottedEdge(this, this.sx, be, 0.5 * hi), 'f', new SlottedEdge(this, rsx, 'e'), 'f'],
        { move: 'up', label: `Inner x ${i + 1}` },
      );
    }
    // Slopes
    for (let i = 0; i < this.sy.length; i++) {
      this.rectangularWall(
        x,
        hi * SQRT2 + t / 2,
        [new SlottedEdge(this, this.sx, 'e', hi / SQRT2), 'f', new SlottedEdge(this, rsx, 'e'), 'f'],
        { move: 'up', label: 'Slope' },
      );
    }

    this.ctx.restore();
    this.rectangularWall(x, hi, 'ffff', { move: 'right only' });

    // Outer walls, left and right
    const floorChars = 'FE'.repeat(this.sy.length) + 'F';
    for (const move of ['up', 'up mirror']) {
      if (bh) {
        this.trapezoidSideWall(y, h + bh, hi - t * SQRT2, [this.compound(floorChars, floors), 'h', 'e', 'h'], {
          radius: this.o.radius,
          callback: [() => this.yHoles()],
          move,
          label: 'Side',
        });
      } else {
        this.rectangularWall(
          y,
          h,
          [this.compound(floorChars, floors), this.compound('fE', [hi - t * SQRT2, h - hi + t * SQRT2]), tl, 'f'],
          { callback: [() => this.yHoles()], move, label: 'Side' },
        );
      }
    }

    // Inner walls, front to back
    const innerChars = 'fE'.repeat(this.sy.length) + 'f';
    const rsy = [...this.sy].reverse();
    for (let i = 0; i < this.sx.length - 1; i++) {
      this.rectangularWall(
        y,
        hi,
        [
          this.compound(innerChars, floors),
          this.compound('fe', [hi - t * SQRT2, t * SQRT2]),
          new SlopeTopEdge(this, rsy, hi),
          'f',
        ],
        { move: 'up', label: `Inner y ${i + 1}` },
      );
    }
  }
}

export const smallPartsTray2: GeneratorDef = {
  meta: {
    id: 'smallpartstray2',
    name: 'Small Parts Tray 2',
    group: 'Tray',
    summary: 'A type tray whose compartments slope toward the front',
    description:
      'Assemble inside out. If there are inner front-to-back walls, start by attaching ' +
      'the floor boards to them, then add the inner left-to-right walls. Slide in the ' +
      'slopes, then attach the outer walls to fix everything in place. Without inner ' +
      'front-to-back walls, build everything onto one side wall and add the other last, ' +
      'leaving the front and back until the end if need be.',
  },
  // Short inner walls; boxes.py halves the standard edge margin for them.
  paramDefaults: { fj_surroundingspaces: 1.0 },
  params: [
    {
      key: 'sx',
      kind: 'sections',
      label: 'Compartments left to right',
      default: '50*3',
      group: 'dimensions',
      itemLabel: 'compartment',
    },
    {
      key: 'sy',
      kind: 'sections',
      label: 'Compartments back to front',
      default: '50*3',
      group: 'dimensions',
      itemLabel: 'compartment',
    },
    { key: 'h', kind: 'length', label: 'Height', unit: 'mm', default: 30, min: 10, max: 500, step: 1, group: 'dimensions' },
    {
      key: 'hi',
      kind: 'length',
      label: 'Divider height',
      unit: 'mm',
      default: 0,
      min: 0,
      max: 500,
      step: 1,
      group: 'dimensions',
      help: 'Height of the inner walls and slopes. Leave at 0 to match the outer walls.',
    },
    { key: 'outside', kind: 'bool', label: 'Outside measurements', default: true, group: 'dimensions' },
    {
      key: 'back_height',
      kind: 'length',
      label: 'Extra back height',
      unit: 'mm',
      default: 0,
      min: 0,
      max: 500,
      step: 1,
      group: 'dimensions',
      help: 'Raises the back wall, with the sides sloping up to it.',
    },
    {
      key: 'radius',
      kind: 'length',
      label: 'Side corner radius',
      unit: 'mm',
      default: 0,
      min: 0,
      max: 200,
      step: 1,
      group: 'dimensions',
      help: 'Rounds the sides where they rise to a raised back, to strengthen them.',
      showIf: (v) => Number(v['back_height']) > 0,
    },
    {
      key: 'handle',
      kind: 'bool',
      label: 'Handle',
      default: false,
      group: 'dimensions',
      help: 'A handle cut-out at the front of the bottom.',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new SmallPartsTray2(
      {
        sx: parseSections(s(v, 'sx', '50*3')),
        sy: parseSections(s(v, 'sy', '50*3')),
        h: n(v, 'h', 30),
        hi: n(v, 'hi', 0),
        outside: b(v, 'outside', true),
        backHeight: n(v, 'back_height', 0),
        radius: n(v, 'radius', 0),
        handle: b(v, 'handle', false),
      },
      config,
    ),
};
