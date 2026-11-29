/**
 * Pole hook — ported from boxes.py `boxes/generators/polehook.py`
 * (class `PoleHook`).
 *
 * A hook that clamps one pole to another: a stack of forks round the pole to
 * hook, finger-jointed and bolted into a round back plate, which a bolt with
 * a wavy knob clamps to the second pole. Locking bars on pins close the forks.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { BoltsPolicy } from '../edges/fingerjoint';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

interface PoleHookOptions {
  diameter: number;
  screw: number;
  screwhead: number;
  screwheadheight: number;
  pin: number;
}

class PoleHook extends Boxes {
  private ww = 0;

  constructor(
    private o: PoleHookOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private fork(d: number, w: number, edge = 'e', full = true, move: string | null = null, label = ''): void {
    const tw = d + 2 * w;
    const th = 2 * d;

    if (this.move(tw, th, move, true, label)) return;

    const e = this.getEdge(edge);

    this.moveTo(0, e.margin());

    if (e === this.edges['e']) {
      this.bedBoltHole(tw);
    } else {
      e.call(tw, { bedBolts: new BoltsPolicy(1) });
    }
    if (full) {
      this.hole(-0.5 * w, 2 * d, this.o.pin / 2);
      this.polyline(0, 90, 2 * d, [180, w / 2], d, [-180, d / 2], 0.5 * d, [180, w / 2], 1.5 * d, 90);
    } else {
      this.polyline(0, 90, d, 90, w, 90, 0, [-180, d / 2], 0.5 * d, [180, w / 2], 1.5 * d, 90);
    }

    this.move(tw, th, move, false, label);
  }

  private lock(l1: number, l2: number, w: number, move: string | null = null): void {
    l1 += w / 2;
    l2 += w / 2;
    if (this.move(l1, l2, move, true, 'lock')) return;
    this.hole(w / 2, w / 2, this.o.pin / 2);
    this.moveTo(w / 2, 0);
    this.polyline(l2 - w, [180, w / 2], l2 - 2 * w, [-90, w / 2], l1 - 2 * w, [180, w / 2], l1 - w, [90, w / 2]);
    this.move(l1, l2, move, false, 'lock');
  }

  private backplate(): void {
    const tw = this.o.diameter + 2 * this.ww;
    const t = this.thickness;
    // One policy for all three rows, as boxes.py shares its `Bolts(1)`.
    const b = new BoltsPolicy(1);
    // A bolt diameter of 0, as boxes.py passes: where each fork's bolt goes,
    // the finger holes get only a kerf-sized prick, not a clearance hole.
    const bs = [0.0];
    this.fingerHolesAt(-tw / 2, -2 * t, tw, 0, b, bs);
    this.fingerHolesAt(-tw / 2, 0, tw, 0, b, bs);
    this.fingerHolesAt(-tw / 2, +2 * t, tw, 0, b, bs);
  }

  private clamp(): void {
    const d = this.o.diameter + 2 * this.ww;
    this.moveTo(10, -0.5 * d, 90);
    this.edge(d);
    this.moveTo(0, -8, -180);
    this.edge(d);
  }

  render(): void {
    const { diameter: d, screw, screwhead } = this.o;
    const t = this.thickness;

    const shh = this.o.screwheadheight;
    this.bedBoltSettings = [screw, screwhead, shh, d / 4 + shh, d / 4]; // d, d_nut, h_nut, l, l1
    const ww = (this.ww = 4 * t);
    this.fork(d, ww, 'f', true, 'right', 'fork');
    this.fork(d, ww, 'f', true, 'right', 'fork');
    this.fork(d, ww, 'f', false, 'right', 'half fork');
    this.fork(d, ww, 'e', false, 'right', 'half fork');
    this.fork(d, ww, 'e', false, 'right', 'half fork');

    this.parts.disc(d + 2 * ww, { callback: () => this.backplate(), hole: screw, move: 'right', label: 'back plate' });
    this.parts.disc(d + 2 * ww, { hole: screw, move: 'right', label: 'back plate' });
    this.parts.disc(d + 2 * ww, { callback: () => this.clamp(), hole: screw + 0.5 * t, move: 'right', label: 'clamp' });
    this.parts.disc(d + 2 * ww, { hole: screw + 0.5 * t, move: 'right', label: 'clamp' });
    // boxes.py's knobs take no label; naming from the callback keeps the
    // labelled sheet the size boxes.py makes it. The knob is a fixed 50 mm.
    const name = (label: string) => this.ctx.nameCurrentPart(label);
    this.parts.wavyKnob(50, {
      callback: () => {
        name('knob');
        this.nutHole(screwhead);
      },
      move: 'right',
    });
    this.parts.wavyKnob(50, {
      callback: () => {
        name('knob');
        this.nutHole(screwhead);
      },
      move: 'right',
    });
    this.parts.wavyKnob(50, { hole: screw + 0.5 * t, callback: () => name('knob'), move: 'right' });

    const ll = (d ** 2 + (0.5 * (d + ww)) ** 2) ** 0.5 - 0.5 * d;
    for (let i = 0; i < 3; i++) this.lock(ll, ll, ww, 'right');

    for (let i = 0; i < 2; i++) this.parts.disc(ww, { callback: () => name('washer'), move: 'up' });
  }
}

export const poleHook: GeneratorDef = {
  meta: {
    id: 'polehook',
    name: 'Pole Hook',
    group: 'Misc',
    summary: 'Hook for a pole, clamped to another pole',
    description:
      'Forks round the pole to hook, finger-jointed and bolted into a round back plate that a knob and bolt clamp to a second pole. Bars on pins lock the forks shut.',
  },
  params: [
    { key: 'diameter', kind: 'length', label: 'Pole diameter', unit: 'mm', default: 50, min: 10, max: 300, step: 1, group: 'dimensions', help: 'Of the pole to hook.' },
    { key: 'screw', kind: 'length', label: 'Screw', unit: 'mm', default: 7.8, min: 1, max: 30, step: 0.1, group: 'dimensions', help: 'Diameter.' },
    { key: 'screwhead', kind: 'length', label: 'Screw head', unit: 'mm', default: 13, min: 2, max: 50, step: 0.1, group: 'dimensions', help: 'Width across the flats.' },
    { key: 'screwheadheight', kind: 'length', label: 'Screw head height', unit: 'mm', default: 5.5, min: 0.5, max: 30, step: 0.1, group: 'dimensions' },
    { key: 'pin', kind: 'length', label: 'Pin', unit: 'mm', default: 4, min: 0.5, max: 20, step: 0.1, group: 'dimensions', help: 'Diameter of the pins the locking bars turn on.' },
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new PoleHook(
      {
        diameter: n(v, 'diameter', 50),
        screw: n(v, 'screw', 7.8),
        screwhead: n(v, 'screwhead', 13),
        screwheadheight: n(v, 'screwheadheight', 5.5),
        pin: n(v, 'pin', 4),
      },
      config,
    ),
};
