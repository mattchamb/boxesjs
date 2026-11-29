/**
 * Can storage — ported from boxes.py `boxes/generators/can_storage.py`
 * (class `CanStorage`).
 *
 * A gravity-fed dispenser for round containers: cans go in at the top, roll
 * down one chute to the back, drop, and roll forward along the other to a
 * barrier at the front.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { BaseEdge } from '../edges/base';
import type { FingerJointSettings } from '../edges/fingerjoint';
import type { StackableSettings } from '../edges/stackable';
import { ANNOTATIONS } from '../geom/colors';
import { STACKABLE_PARAMS } from '../params/common';
import type { ParamValues } from '../params/schema';
import { fillHolesParams, readFillHoles, type FillHoles } from '../fillholes';
import { n, s, type GeneratorDef } from './types';

const DEG = Math.PI / 180;

/** The side wall's front: the opening the cans are taken from, and the barrier's slot. */
class FrontEdge extends BaseEdge {
  override char: string | null = 'a';

  constructor(private cs: CanStorage) {
    super(cs, null);
  }

  call(_length: number): void {
    const cs = this.cs;
    const t = this.thickness;
    const d = cs.canDiameter;
    const x = Math.ceil(((d * 0.5 + 2 * t) * Math.sin(cs.chuteAngle * DEG)) / t);
    if (cs.topEdge !== 'e') {
      this.corner(90, t);
      this.edge(0.5 * d);
      this.corner(-90, 0.25 * d);
    } else {
      this.moveTo(-this.burn, d + t, -90);
      this.corner(90, 0.25 * d);
      this.edge(t);
    }

    this.edge(0.5 * d - t);
    this.corner(-90, 0.25 * d);
    this.edge(0.5 * d);
    this.corner(90, t);
    this.edge(x * t);
    this.corner(90, t);
    this.edge(0.5 * d);
    this.corner(-90, 0.25 * d);
    this.edge(0.5 * d - (1 + x) * t + cs.topChuteHeight + cs.bottomChuteHeight - cs.barrierHeight);
    this.corner(-90, 0.25 * d);
    this.edge(0.5 * d);
    this.corner(90, t);
    this.edge(cs.barrierHeight);
    this.edge(t);
  }
}

/** The top chute's back edge, notched where the cans drop to the bottom chute. */
class TopChuteEdge extends BaseEdge {
  override char: string | null = 'b';

  constructor(private cs: CanStorage) {
    super(cs, null);
  }

  call(length: number): void {
    const t = this.thickness;
    const d = this.cs.canDiameter;
    this.edge(0.2 * length - t);
    this.corner(90, t);
    this.edge(1.5 * d - 2 * t);
    this.corner(-90, t);
    this.edge(0.6 * length - 2 * t);
    this.corner(-90, t);
    this.edge(1.5 * d - 2 * t);
    this.corner(90, t);
    this.edge(0.2 * length - t);
  }
}

/** The barrier's top, with a shallow dip for a finger to lift the front can. */
class BarrierEdge extends BaseEdge {
  override char: string | null = 'A';

  call(length: number): void {
    const t = this.thickness;
    this.edge(0.2 * length);
    this.corner(90, t / 2);
    this.corner(-90, t / 2);
    this.edge(0.6 * length - 2 * t);
    this.corner(-90, t / 2);
    this.corner(90, t / 2);
    this.edge(0.2 * length);
  }

  override startWidth(): number {
    return this.boxes.thickness;
  }
}

class CanStorage extends Boxes {
  pusherAngle = 30;
  pusherA = 0;
  pusherB = 0;
  pusherC = 0;
  depth = 0;
  topChuteHeight = 0;
  topChuteDepth = 0;
  bottomChuteHeight = 0;
  bottomChuteDepth = 0;
  barrierHeight = 0;
  height = 0;
  width = 0;

  constructor(
    readonly topEdge: string,
    readonly bottomEdge: string,
    readonly canDiameter: number,
    readonly canHeight: number,
    readonly canNum: number,
    readonly chuteAngle: number,
    private fill: FillHoles,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private drawPusher(dbg = false): void {
    const t = this.thickness;
    this.savedContext(() => {
      if (!dbg) this.moveTo(0, t);
      this.edge(0.25 * this.pusherA);
      this.corner(-90);
      this.edge(t);
      this.corner(90);
      this.edge(0.5 * this.pusherA);
      this.corner(90);
      this.edge(t);
      this.corner(-90);
      this.edge(0.25 * this.pusherA);

      this.corner(90 - this.chuteAngle);

      this.edge(0.25 * this.pusherB);
      this.corner(-90);
      this.edge(t);
      this.corner(90);
      this.edge(0.5 * this.pusherB);
      this.corner(90);
      this.edge(t);
      this.corner(-90);
      this.edge(0.25 * this.pusherB);

      this.corner(90 + this.pusherAngle + this.chuteAngle);
      this.edge(this.pusherC);
    });
  }

  /**
   * The chutes and top are always filled with bars. Their size comes from the
   * settings only when the pattern is a bar one; otherwise from the width.
   */
  private barFill(border: [number, number][]): void {
    const f = this.fill;
    if (f.pattern === 'no fill') return;
    const t = this.thickness;
    const barred = f.pattern === 'hbar' || f.pattern === 'vbar';
    this.fillHoles(
      'hbar',
      border,
      barred ? Math.min(2 * t, f.maxRadius) : Math.min(2 * t, this.width / 30),
      barred ? Math.min(2 * t, f.hspace) : Math.min(2 * t, this.width / 20),
      barred ? Math.min(2 * t, f.bspace) : Math.min(2 * t, this.width / 20),
      0.5,
      'round',
      f.barLength,
      f.maxRandom,
    );
  }

  private cbTopChute(nr: number): void {
    if (nr !== 0) return;
    const t = this.thickness;
    const tcd = this.topChuteDepth;
    const w = this.width;
    const d = this.canDiameter;
    this.barFill([
      [0, 0],
      [tcd, 0],
      [tcd, 0.2 * w - t],
      [tcd - t, 0.2 * w],
      [tcd - 1.5 * d, 0.2 * w],
      [tcd - 1.5 * d, 0.8 * w],
      [tcd - t, 0.8 * w],
      [tcd, 0.8 * w + t],
      [tcd, w],
      [0, w],
    ]);
  }

  private cbTop(nr: number): void {
    if (nr !== 0) return;
    this.barFill([
      [0, 0],
      [this.depth, 0],
      [this.depth, this.width],
      [0, this.width],
    ]);
  }

  /** Slots for the pushers' feet. */
  private cbBottomChute(nr: number): void {
    if (nr !== 1) return;
    const t = this.thickness;
    for (const f of [0.85, 0.5, 0.15]) {
      this.rectangularHole(this.width * f - 0.5 * t, 0.25 * this.pusherA, t, 0.5 * this.pusherA, 0, false, false);
    }
  }

  private cbBack(nr: number): void {
    if (nr !== 1) return;
    const t = this.thickness;
    const y = t + this.depth * Math.tan(this.chuteAngle * DEG) + 0.25 * this.pusherB;
    for (const f of [0.85, 0.5, 0.15]) {
      this.rectangularHole(this.width * f - 0.5 * t, y, t, 0.5 * this.pusherB + t, 0, false, false);
    }
  }

  // boxes.py also draws the cans, pusher and barrier here in debug mode, as
  // annotations; that is not ported.
  private cbSides(nr: number): void {
    if (nr !== 0) return;
    const t = this.thickness;
    const d = this.canDiameter;
    const a = this.chuteAngle * DEG;
    const tch = this.topChuteHeight;
    const bch = this.bottomChuteHeight;
    const tcd = this.topChuteDepth;

    // bottom chute
    this.savedContext(() => {
      this.moveTo(0, 0.5 * t, this.chuteAngle);
      this.fingerHolesAt(0, 0, this.depth / Math.cos(a), 0);
    });
    // top chute
    this.savedContext(() => {
      this.moveTo(0, t + d + bch + tch + 0.5 * t, -this.chuteAngle);
      this.fingerHolesAt(0, 0, tcd, 0);
    });
    // front barrier
    this.savedContext(() => {
      this.moveTo(1.5 * t, 1.1 * t + this.burn + Math.sin(a) * 2 * t, 90);
      this.fingerHolesAt(0, 0, this.barrierHeight, 0);
    });
    const x1 = t + 0.75 * d;
    const border: [number, number][] = [
      [2 * t, 0.5 * t + 2 * t * Math.tan(a) + (0.5 * t) / Math.cos(a)],
      [this.depth, t + this.depth * Math.tan(a)],
      [this.depth, this.height],
      [x1, this.height],
      [x1, 0.5 * t + d + bch + tch + t - x1 * Math.tan(a) + (0.5 * t) / Math.cos(a)],
      [tcd * Math.cos(a), t + d + bch + tch + t - tcd * Math.sin(a)],
      [tcd * Math.cos(a), t + d + bch + tch - tcd * Math.sin(a)],
      [x1, 1.5 * t + d + bch + tch - x1 * Math.tan(a) - (0.5 * t) / Math.cos(a)],
      [x1, 2 * t + this.barrierHeight],
      [2 * t, 2 * t + this.barrierHeight],
    ];
    const f = this.fill;
    this.fillHoles(f.pattern, border, f.maxRadius, f.hspace, f.bspace, f.minRadius, f.style, f.barLength, f.maxRandom);
  }

  render(): void {
    const t = this.thickness;
    const d = this.canDiameter;
    const a = this.chuteAngle * DEG;
    this.pusherA = 0.75 * d;
    const sinOpp = Math.sin((180 - (90 + this.chuteAngle) - this.pusherAngle) * DEG);
    this.pusherB = (this.pusherA / sinOpp) * Math.sin(this.pusherAngle * DEG);
    this.pusherC = (this.pusherA / sinOpp) * Math.sin((90 + this.chuteAngle) * DEG);

    this.addPart(new FrontEdge(this));
    this.addPart(new TopChuteEdge(this));
    this.addPart(new BarrierEdge(this, null));

    // boxes.py sets these on the shared finger settings, after the form's,
    // so surroundingspaces is always 0 whatever the form says.
    const fj = this.getEdge('f').settings as FingerJointSettings;
    if (d < 8 * t) {
      fj.setValues(t, true, { finger: 1.0 });
      fj.setValues(t, true, { space: 1.0 });
    }
    fj.setValues(t, true, { surroundingspaces: 0.0 });

    // boxes.py raises ValueError for both.
    if (d < 4 * t) {
      this.warn('Can diameter has to be at least 4 times the material thickness.', 'canDiameter');
      return;
    }
    if (this.canNum < 4) {
      this.warn('4 cans is the minimum.', 'canNum');
      return;
    }

    this.depth = d * (Math.ceil(this.canNum / 2) + 0.1) + t;
    this.topChuteHeight = Math.max(this.depth * Math.sin(a), 0.1 * d);
    this.topChuteDepth = (this.depth - 1.1 * d) / Math.cos(a);
    this.bottomChuteHeight = Math.max((this.depth - 1.1 * d) * Math.sin(a), 0.1 * d);
    this.bottomChuteDepth = this.depth / Math.cos(a);
    this.barrierHeight = Math.min(0.25 * d, this.bottomChuteHeight + this.topChuteHeight - t);

    if (this.topChuteDepth + this.bottomChuteHeight - t < this.barrierHeight + d * 0.1) {
      this.bottomChuteHeight = this.barrierHeight + d * 0.1 + t - this.topChuteDepth;
    }

    this.height = t + d + this.bottomChuteHeight + this.topChuteHeight + 0.5 * t + d + 1.5 * t;
    this.width = 0.01 * this.canHeight + this.canHeight + 0.01 * this.canHeight;
    const edgs = this.bottomEdge + 'h' + this.topEdge + 'a';

    const sides = (nr: number) => this.cbSides(nr);
    this.rectangularWall(this.depth, this.height, edgs, { callback: sides, move: 'up', label: 'right' });
    this.rectangularWall(this.depth, this.height, edgs, { callback: sides, move: 'up mirror', label: 'left' });

    this.rectangularWall(this.bottomChuteDepth, this.width, 'fefe', {
      callback: (nr) => this.cbBottomChute(nr),
      move: 'up',
      label: 'bottom chute',
    });
    this.rectangularWall(this.topChuteDepth, this.width, 'fbfe', {
      callback: (nr) => this.cbTopChute(nr),
      move: 'up',
      label: 'top chute',
    });

    this.rectangularWall(this.barrierHeight, this.width, 'fAfe', { move: 'right', label: 'barrier' });
    this.rectangularWall(this.height, this.width, 'fefe', { callback: (nr) => this.cbBack(nr), move: 'up', label: 'back' });
    this.rectangularWall(this.barrierHeight, this.width, 'fefe', { move: 'left only', label: 'invisible' });

    if (this.topEdge !== 'e') {
      this.rectangularWall(this.depth, this.width, 'fefe', { callback: (nr) => this.cbTop(nr), move: 'up', label: 'top' });
    }

    const pusherH = this.pusherB * Math.cos(a) + t;
    const pusherV = this.pusherC * Math.cos(a) + t;

    for (const where of ['right', 'right', 'up']) {
      this.move(pusherV, pusherH, where, true, 'Pusher');
      this.drawPusher();
      if (where === 'up') {
        this.text('Glue the Pusher pieces into slots on bottom\nand back plates to prevent stuck cans.', pusherV + 3, 0, 0, '', 4, ANNOTATIONS);
      }
      this.move(pusherV, pusherH, where, false, 'Pusher');
    }
    this.move(pusherV, pusherH, 'left only', true, 'Pusher');
    this.move(pusherV, pusherH, 'left only', true, 'Pusher');

    if (this.bottomEdge === 'š') {
      const st = this.getEdge('š').settings as StackableSettings;
      const h = st.height - 4 * this.burn;
      this.rectangularWall(st.width + 3 * t, h, 'eeee', { move: 'right', label: 'Stabilizer 1' });
      this.rectangularWall(st.width + 3 * t, h, 'eeee', { move: 'right', label: 'Stabilizer 2' });
      this.rectangularWall(st.width + 5 * t, h, 'eeee', { move: 'right', label: 'Stabilizer 3' });
      this.rectangularWall(st.width + 5 * t, h, 'eeee', { move: 'right', label: 'Stabilizer 4' });
      this.text('Glue a stabilizer on the inside of each bottom\nside stacking foot for lateral stabilization.', 3, 0, 0, '', 4, ANNOTATIONS);
    }
  }
}

export const canStorage: GeneratorDef = {
  meta: {
    id: 'canstorage',
    name: 'Can Storage',
    group: 'Misc',
    summary: 'Gravity-fed dispenser for cans or batteries',
    description:
      'Storage for round containers, from AA batteries to tins of tomatoes. Load them at the top; they roll down one chute and back along the other, and the front one waits behind a low barrier. Three pushers glued into the slots keep the cans from jamming.',
  },
  paramDefaults: { fj_finger: 2.0, fj_space: 2.0, fj_surroundingspaces: 0.0 },
  params: [
    { key: 'canDiameter', kind: 'length', label: 'Can diameter', unit: 'mm', default: 75, min: 10, max: 300, step: 0.5, group: 'dimensions', help: 'Outer diameter of the cans.' },
    { key: 'canHeight', kind: 'length', label: 'Can height', unit: 'mm', default: 110, min: 10, max: 500, step: 0.5, group: 'dimensions' },
    { key: 'canNum', kind: 'number', label: 'Number of cans', default: 12, min: 4, max: 60, step: 1, group: 'dimensions' },
    { key: 'chuteAngle', kind: 'number', label: 'Chute slope', unit: '°', default: 5.0, min: 1, max: 20, step: 0.5, group: 'dimensions', help: 'Slope of the chutes the cans roll down.' },
    { key: 'top_edge', kind: 'edge', label: 'Top edge', choices: 'efhŠ', default: 'Š', group: 'top' },
    { key: 'bottom_edge', kind: 'edge', label: 'Bottom edge', choices: 'eEš', default: 'š', group: 'joints', help: 'Stackable feet come with four stabilizers to glue inside them.' },
    ...fillHolesParams('Hole pattern'),
    ...STACKABLE_PARAMS,
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new CanStorage(
      s(v, 'top_edge', 'Š'),
      s(v, 'bottom_edge', 'š'),
      n(v, 'canDiameter', 75),
      n(v, 'canHeight', 110),
      Math.trunc(n(v, 'canNum', 12)),
      n(v, 'chuteAngle', 5.0),
      readFillHoles(v),
      config,
    ),
};
