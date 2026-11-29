/**
 * Kamishibai — ported from boxes.py `boxes/generators/kamishibai.py` (class
 * `Kamishibai`).
 *
 * A kamishibai butai, the Japanese paper theatre: a frame the picture sheets
 * slide through, with a carrying handle, side panels on slide-on rails, a
 * back cover, and a front cover that is either slide-on or two hinged doors
 * with a lock.
 *
 * boxes.py derives the class from `_TopEdge` but never uses it: it calls no
 * `topEdges` and offers no top edge, so this extends `Boxes` directly.
 *
 * Every test of the three-part front cover upstream compares against
 * "three-part lid, higes not provided", which is not the spelling of the
 * choice, so none of them is ever true. That choice therefore draws the box
 * with no front cover, and its hinge-hole settings
 * (`HingeHoles*`) reach no geometry; they are not offered, and the panels
 * only those dead branches draw (`coverPanel3Side`, `coverPanel3Top`,
 * `boxFrontSideCallback`) are not ported.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { HingeSettings } from '../edges/hinge';
import { Color } from '../geom/colors';
import { hingeParams, slideOnLidParams } from '../params/common';
import type { ParamValues } from '../params/schema';
import { b, n, s, type GeneratorDef } from './types';

const SLIDE = 'slide-on lid';
const TWO_PART = 'two-part lid with hinge eyes (both ends)';
const THREE_PART = 'three-part lid, hinges not provided';

// boxes.py reads these class defaults rather than the generator's overrides.
const HINGE_DEFAULT_STRENGTH = 1;
const HINGE_DEFAULT_AXLE = 2.0;
const SLIDE_ON_DEFAULT_PLAY = 0.05;

interface KamishibaiOptions {
  SheetWidth: number;
  SheetHeight: number;
  SheetsStackDepth: number;
  FrameThickness: number;
  FrameCornerRadius: number;
  Margin: number;
  HandleThickness: number;
  HandleWidth: number;
  HandleMargin: number;
  BackExtraDepth: number;
  PegsWidthMargin: number;
  FrontCoverStyle: string;
  FrontExtraDepth: number;
  FrontLockStyle: string;
  FrontExtraTopAndBottomLocks: boolean;
  LockScrewDiameter: number;
  TopLockScrewLength: number;
  BottomLockScrewLength: number;
  DoorFeetScrewLength: number;
  LockNutThickness: number;
  LockNutWidth: number;
  LockScrewDistanceFromBorder: number;
  LockScrewExtraFeetScewDiameter: number;
  LockScrewExtraFeetDistanceFromBorder: number;
}

class Kamishibai extends Boxes {
  private o: KamishibaiOptions;

  constructor(o: KamishibaiOptions, config: Partial<BoxesConfig>) {
    super(config);
    this.o = { ...o };
  }

  /** Names a part boxes.py leaves unlabelled, without drawing a label. */
  private name(label: string): () => void {
    return () => this.ctx.nameCurrentPart(label);
  }

  /** A T-slot for a screw and its captive nut. */
  private screwAttachement(len: number): void {
    const t = this.thickness;
    const { LockNutWidth: nw, LockScrewDiameter: sd, LockNutThickness: nt } = this.o;
    this.polyline(
      0, 90, t, 90, nw / 2 - sd / 2, -90,
      nt, -90, nw / 2 - sd / 2, 90,
      len - nt - t, -90, sd, -90,
      len - nt - t, 90, nw / 2 - sd / 2, -90,
      nt, -90, nw / 2 - sd / 2, 90, t, 90,
    );
  }

  private boxFrontBackCallback(wi: number, hi: number, isFront: boolean): void {
    const t = this.thickness;
    const o = this.o;
    // window hole
    this.rectangularHole(
      t * 2 + o.FrameThickness, o.FrameThickness, wi - o.FrameThickness * 2,
      hi - o.Margin - o.FrameThickness * 2 - t * (o.HandleThickness > 0 ? 2 : 0),
      o.FrameCornerRadius, false, false,
    );
    // finger holes for handle ceiling
    if (o.HandleThickness > 0) {
      this.fingerHolesAt(t * 2, hi - t * 1.5, t * 4, 0);
      this.fingerHolesAt(wi - t * 2, hi - t * 1.5, t * 4, 0);
      this.fingerHolesAt(wi / 2 - o.HandleWidth / 2, hi - t * 1.5, t * 4, 0);
      this.fingerHolesAt(wi / 2 + o.HandleWidth / 2, hi - t * 1.5, t * 4, 0);
    }
    // finger holes for extra depth
    if ((isFront && o.FrontExtraDepth > 0) || !isFront) {
      this.fingerHolesAt(t * 1.5, 0, hi);
      this.fingerHolesAt(t * 2.5 + wi, 0, hi);
    }
    // Upstream's else branch adds the three-part cover's hinge holes, under
    // the misspelt test that is never true.
  }

  private boxFrontBack(wi: number, hi: number, isFront: boolean, move: string, label: string): void {
    const t = this.thickness;
    const o = this.o;
    if (o.LockScrewDiameter > 0) {
      const sd = o.LockScrewDiameter;
      const dfb = o.LockScrewDistanceFromBorder;
      const f = this.getEdge('f');
      if (this.move(wi + t * 6, hi + t * 3, move, true)) return;
      this.boxFrontBackCallback(wi, hi, isFront);
      this.moveTo(-t * 2, 0);
      // bottom
      this.edge(t * 2);
      f.call(t * (dfb - 3) - sd);
      this.edge(sd / 2);
      this.screwAttachement(o.BottomLockScrewLength - t);
      this.edge(sd / 2);
      f.call(wi / 2 - t * (dfb - 5) - sd * 2);
      this.edge(sd / 2);
      this.screwAttachement(o.BottomLockScrewLength - t);
      this.edge(sd / 2);
      f.call(wi / 2 - t * (dfb - 5) - sd * 2);
      this.edge(sd / 2);
      this.screwAttachement(o.BottomLockScrewLength - t);
      this.edge(sd / 2);
      f.call(t * (dfb - 3) - sd);
      this.polyline(t * 2, 90);
      // right
      this.getEdge('N').call(hi);
      this.corner(90);
      // top
      f.call(t * (dfb - 3 - SLIDE_ON_DEFAULT_PLAY) - sd);
      this.edge(sd / 2);
      this.screwAttachement(o.TopLockScrewLength - t);
      this.edge(sd / 2);
      f.call(wi / 2 - t * (dfb - 5) - sd * 2);
      this.edge(sd / 2);
      this.screwAttachement(o.TopLockScrewLength - t);
      this.edge(sd / 2);
      f.call(wi / 2 - t * (dfb - 5) - sd * 2);
      this.edge(sd / 2);
      this.screwAttachement(o.TopLockScrewLength - t);
      this.edge(sd / 2);
      f.call(t * (dfb - 3 - SLIDE_ON_DEFAULT_PLAY) - sd);
      this.corner(90);
      // left
      this.getEdge('M').call(hi);
      this.corner(90);
      this.move(wi + t * 6, hi + t * 3, move, false, label);
    } else {
      this.rectangularWall(wi + t * 4, hi, 'fNfM', {
        callback: [() => this.boxFrontBackCallback(wi, hi, isFront)],
        move,
        label,
      });
    }
  }

  private boxTopBottom(wi: number, di: number, isTop: boolean, move: string, label: string): void {
    const t = this.thickness;
    const o = this.o;
    const style = o.FrontCoverStyle;
    const fed = o.FrontExtraDepth;
    const bed = o.BackExtraDepth;
    const tw = wi + t * 8;
    const th = di + t * (fed + bed + 6) + (style === TWO_PART ? t * 3 : 0);
    if (this.move(tw, th, move, true)) return;

    if (o.LockScrewDiameter > 0) {
      const sd = o.LockScrewDiameter;
      const dfb = o.LockScrewDistanceFromBorder;
      // screw holes
      this.hole(t * (dfb - 1), t * (bed + 2.5), sd / 2);
      this.hole(wi / 2 + t * 4, t * (bed + 2.5), sd / 2);
      this.hole(wi - t * (dfb - 9), t * (bed + 2.5), sd / 2);
      this.hole(t * (dfb - 1), di + t * (bed + 3.5), sd / 2);
      this.hole(wi / 2 + t * 4, di + t * (bed + 3.5), sd / 2);
      this.hole(wi - t * (dfb - 9), di + t * (bed + 3.5), sd / 2);

      const fd = o.LockScrewExtraFeetScewDiameter;
      const fdist = o.LockScrewExtraFeetDistanceFromBorder;
      if (fd > 0 && fdist > 0 && !isTop) {
        this.hole(fdist, fdist, fd / 2);
        this.hole(wi + t * 8 - fdist, fdist, fd / 2);
        if (style === TWO_PART) {
          this.hole(t * 6, di + t * (bed + fed + 4) - fdist, fd / 2);
          this.hole(wi + t * 2, di + t * (bed + fed + 4) - fdist, fd / 2);
        } else {
          // Upstream's three-part branch sits behind the misspelt test.
          this.hole(fdist, di + t * (bed + fed + 6) - fdist, fd / 2);
          this.hole(wi + t * 8 - fdist, di + t * (bed + fed + 6) - fdist, fd / 2);
        }
      }

      // finger holes for top and bottom door locks
      if (o.FrontExtraTopAndBottomLocks && style === TWO_PART) {
        this.fingerHolesAt(wi / 2 - t * 4, di + t * (bed + fed + 2.5), t * 16, 0);
      }

      // finger holes for front and back, broken round the screws
      const rows = [t * (bed + 2.5)];
      if (fed > 0) rows.push(di + t * (bed + 3.5));
      for (const y of rows) {
        this.fingerHolesAt(t * 2, y, t * (dfb - 3) - sd, 0);
        this.fingerHolesAt(t * (dfb - 1) + sd, y, wi / 2 - t * (dfb - 5) - sd * 2, 0);
        this.fingerHolesAt(wi / 2 + t * 4 + sd, y, wi / 2 - t * (dfb - 5) - sd * 2, 0);
        this.fingerHolesAt(wi - t * (dfb - 9) + sd, y, t * (dfb - 3) - sd, 0);
      }
    } else {
      // finger holes for front and back if necessary
      this.fingerHolesAt(t * 2, t * (bed + 2.5), wi + t * 4, 0);
      if (fed > 0) this.fingerHolesAt(t * 2, di + t * (bed + 3.5), wi + t * 4, 0);
    }
    // finger holes for sides
    // back
    if (isTop) {
      if (bed > 2) {
        this.fingerHolesAt(t * 3.5, t * 2, t * bed, 90);
        this.fingerHolesAt(wi + t * 4.5, t * 2, t * bed, 90);
      }
    } else {
      this.fingerHolesAt(t * 3.5, t * 2, t * bed, 90);
      this.fingerHolesAt(wi + t * 4.5, t * 2, t * bed, 90);
    }
    // front; upstream's second branch (three-part or "none") is never taken
    if (style === TWO_PART) {
      this.fingerHolesAt(t * 3.5, di + t * (bed + 4), t * (fed - 2), 90);
      this.fingerHolesAt(wi + t * 4.5, di + t * (bed + 4), t * (fed - 2), 90);
    } else if (fed > 2 && style === SLIDE) {
      this.fingerHolesAt(t * 3.5, di + t * (bed + 4), t * fed, 90);
      this.fingerHolesAt(wi + t * 4.5, di + t * (bed + 4), t * fed, 90);
    } else if (fed > 0 && !isTop && style === SLIDE) {
      this.fingerHolesAt(t * 3.5, di + t * (bed + 4), t * fed, 90);
      this.fingerHolesAt(wi + t * 4.5, di + t * (bed + 4), t * fed, 90);
    } else if (fed > 0 && !isTop && style !== SLIDE) {
      this.fingerHolesAt(t * 3.5, di + (bed + 4.5) * t, t * (fed - 1), 90);
      this.fingerHolesAt(wi + t * 4.5, di + (bed + 4.5) * t, t * (fed - 1), 90);
    }
    // hole for handle
    if (isTop && o.HandleThickness > 0 && o.HandleWidth > 0) {
      this.rectangularHole(
        t * 4 + wi / 2 - o.HandleWidth / 2 - o.HandleMargin / 2,
        t * (bed + 3 - o.HandleThickness / 2) + di / 2 - o.HandleMargin / 2,
        o.HandleWidth + o.HandleMargin,
        t * o.HandleThickness + o.HandleMargin,
        0, false, false,
      );
    }
    // plate
    const M = o.Margin;
    const L = this.getEdge('L');
    // back side
    this.moveTo(t * 2, 0);
    if (isTop) {
      this.polyline(t - M / 2, 90, t * 2, -90, wi + t * 2 + M, -90, t * 2, 90, t - M / 2, [90, t * 2]);
    } else {
      this.edge(t * 2);
      L.call(wi);
      this.polyline(t * 2, [90, t * 2]);
    }
    // right side
    if (isTop) {
      this.polyline(t * bed - M / 2, 90, t * 2, -90, di + t * 2 + M, 0);
      if (fed > 0) {
        this.polyline(0, -90, t * 2, 90);
        this.edge(t * fed - M / 2);
      }
    } else {
      this.edge(t * (bed + 1));
      L.call(di);
      this.edge(t * (1 + fed));
    }
    if (style === SLIDE) this.corner(90, t * 2);
    else this.corner(90);
    // front side
    if (fed > 0) {
      if (style === TWO_PART) {
        (this.edges['k']!.settings as HingeSettings).style = 'flush_inset';
        this.getEdge('k').call(wi + t * 8);
        this.corner(90);
      } else if (style === SLIDE) {
        if (isTop) {
          this.polyline(t - M / 2, 90, t * 2, -90, wi + t * 2 + M, -90, t * 2, 90, t - M / 2, [90, t * 2]);
        } else {
          this.edge(t * 2);
          L.call(wi);
          this.polyline(t * 2, [90, t * 2]);
        }
      } else {
        this.polyline(wi + t * 8, 90);
      }
    } else {
      if (!isTop) this.edge(t * 2);
      this.getEdge('F').call(wi + t * 4);
      if (!isTop) this.edge(t * 2);
      this.corner(90);
    }
    // left side
    if (isTop) {
      if (fed > 0) {
        this.polyline(t * fed - M / 2, 90);
        this.polyline(t * 2, -90);
      }
      this.polyline(di + t * 2 + M, -90, t * 2, 90, t * bed - M / 2, 0);
    } else {
      this.edge(t * (1 + fed));
      L.call(di);
      this.edge(t * (bed + 1));
    }
    this.corner(90, t * 2);
    this.move(tw, th, move, false, label);
  }

  private boxOpenSide(hi: number, move: string): void {
    const t = this.thickness;
    const o = this.o;
    this.rectangularWall(hi, t * o.BackExtraDepth, o.BackExtraDepth > 2 ? 'Nfff' : 'Neff', { move, label: 'back side' });
    if (o.FrontExtraDepth > 0) {
      if (o.FrontCoverStyle === SLIDE) {
        this.rectangularWall(hi, t * o.FrontExtraDepth, 'Nfff', { move, label: 'front side' });
      } else if (o.FrontCoverStyle === TWO_PART) {
        this.rectangularWall(hi, t * (o.FrontExtraDepth - 2), 'efff', { move, label: 'front side' });
      } else {
        // The three-part branch, with its hinge holes, is behind the misspelt test.
        this.rectangularWall(hi, t * o.FrontExtraDepth, 'efff', { move, label: 'front side' });
      }
    }
  }

  private topHandle(wi: number, di: number, move: string, label: string): void {
    const t = this.thickness;
    const o = this.o;
    const ht = o.HandleThickness;
    const hw = o.HandleWidth;
    // handle plates
    for (let i = 0; i < ht; i++) {
      if (this.move(wi, 30 + t * (ht * 2 + 2), move, true)) return;
      // holes for holders
      this.rectangularHole(wi / 2 - hw / 2 + t, t, t * 3, t, 0, false, false);
      this.rectangularHole(wi / 2 + hw / 2 - t * 4, t, t * 3, t, 0, false, false);
      // hole for screw
      if (o.LockScrewDiameter > 0) this.hole(wi / 2, t * 1.5, o.LockScrewDiameter / 2);
      // hole for handle
      this.rectangularHole((wi - hw) / 2 + t * ht, t * 2 + t * ht, hw - t * ht * 2, 30, 15, false, false);
      // bottom
      this.polyline(t * 5, 90, t, -90, wi / 2 - hw / 2 - t * 5, -90, t, 90, t * 5, 90, t, -90);
      if (o.LockScrewDiameter > 0) {
        this.polyline(hw / 2 - t * 5 - o.LockNutWidth, -90, t, 90, o.LockNutWidth * 2, 90, t, -90);
        this.edge(hw / 2 - t * 5 - o.LockNutWidth);
      } else {
        this.edge(hw - t * 10);
      }
      this.polyline(0, -90, t, 90, t * 5, 90, t, -90, wi / 2 - hw / 2 - t * 5, -90, t, 90, t * 5, 90);
      // right
      this.polyline(t * 2, 90);
      // plate holder
      this.polyline(t, 90, t, -90, t * 3, -90, t, 90, wi / 2 - hw / 2 - t * (ht + 2), -90);
      // handle
      this.polyline(
        30 - 15 + t * (ht * 2), [90, 15], hw - 30, [90, 15],
        30 - 15 + t * (ht * 2), -90, wi / 2 - hw / 2 - t * (ht + 2), 90,
      );
      // plate holder
      this.polyline(t, -90, t * 3, -90, t, 90, t, 90);
      // left
      this.polyline(t * 2, 90);
      this.move(wi, 30 + t * (ht * 2 + 2), move, false, label);
    }
    // plate holders
    for (let i = 0; i < 4; i++) {
      this.rectangularWall(di, t * 3, 'eeee', { callback: [this.name('plate holder')], move });
    }
    // ceiling
    if (this.move(wi + t, di + t * 4, move, true)) return;
    this.moveTo(0, t * 2);
    this.rectangularHole(wi / 2 - hw / 2, di / 2 - (t * ht) / 2, t * 5, t * ht, 0, false, false);
    this.rectangularHole(wi / 2 + hw / 2 - t * 5, di / 2 - (t * ht) / 2, t * 5, t * ht, 0, false, false);
    if (o.LockScrewDiameter > 0) {
      this.rectangularHole(wi / 2 - o.LockNutWidth, t, o.LockNutWidth * 2, di - t * 2, 0, false, false);
    }
    const f = this.getEdge('f');
    const fingersAlong = (): void => {
      f.call(t * 4);
      this.edge(wi / 2 - hw / 2 - t * 6);
      f.call(t * 4);
      this.edge(hw - t * 4);
      f.call(t * 4);
      this.edge(wi / 2 - hw / 2 - t * 6);
      f.call(t * 4);
      this.corner(90);
    };
    const across = (): void => {
      this.polyline(
        di / 2 - (ht * t) / 2, 90, t * 5, -90,
        t * ht, -90, t * 5, 90,
        di / 2 - (ht * t) / 2, 90,
      );
    };
    fingersAlong(); // bottom
    across(); // right
    fingersAlong(); // top
    across(); // left
    this.move(wi + t, di + t * 4, move, false, 'handle ceiling');
  }

  private coverPanel1Lid(wi: number, hi: number, hasSubLayer: boolean, move: string, label: string): void {
    const t = this.thickness;
    const o = this.o;
    const M = o.Margin;
    if (hasSubLayer) {
      // sides
      this.rectangularWall(wi, hi, 'lmen', {
        callback: [
          () => this.rectangularHole(wi / 2, t * 3.5, t, t),
          () => this.rectangularHole(hi - t * 5.5, wi / 2, t, t),
        ],
        move,
        label,
      });
      for (let i = 0; i < 2; i++) {
        this.rectangularWall(wi - M, hi - t * 6, 'eeee', {
          callback: [
            () => this.rectangularHole(wi / 2 - M / 2, t * 1.5, t, t),
            () => this.rectangularHole(hi - t * 7.5, wi / 2 - M / 2, t, t),
          ],
          move,
          label: 'side panel inner',
        });
      }
      for (let i = 0; i < 2; i++) {
        this.rectangularWall(t + o.PegsWidthMargin, t * 3, 'eeee', { callback: [this.name('side panel peg')], move });
      }
    } else if (o.FrontCoverStyle === TWO_PART && o.FrontLockStyle === 'with key') {
      // back or front, with the key holder; upstream also tests the
      // three-part cover here, under the misspelt name
      this.rectangularWall(wi, hi, 'lmen', {
        callback: [
          () => this.hole(wi / 2, hi - t * 4, 0, t * 4),
          () => this.rectangularHole(t * 2, t * 2, t, t),
        ],
        move,
        label,
      });
      this.rectangularWall(t * 2, t + o.PegsWidthMargin, 'eeee', { callback: [this.name('key peg')], move });
    } else {
      this.rectangularWall(wi, hi, 'lmen', { callback: [() => this.hole(wi / 2, hi - t * 4, 0, t * 4)], move, label });
    }
  }

  private coverPanel2SideCallback(wi: number, hi: number, lockStyle: string): void {
    const t = this.thickness;
    const M = this.o.Margin;
    const x = (wi - M) / 2;
    if (lockStyle.includes('with key')) {
      this.hole(x - t * 1.5, hi / 2, t * 3.5);
      this.rectangularHole(x - t * 1.5, hi / 2, t + M, t + M, 0, true, true, Color.MAGENTA);
      this.rectangularHole(x - t * 3.5, hi / 2, t, t, 0, true, true, Color.MAGENTA);
      this.rectangularHole(x + t * 0.5, hi / 2, t, t, 0, true, true, Color.MAGENTA);
    } else if (lockStyle.includes('simple')) {
      this.hole(x, hi / 2, t * 2);
      this.rectangularHole(x, hi / 2, t, t, 0, true, true, Color.MAGENTA);
    }
    if (lockStyle.includes('top')) {
      this.hole(x - t, hi - t * 4, t * 2);
      this.rectangularHole(x - t, hi - t * 4, t, t, 0, true, true, Color.MAGENTA);
    }
    if (lockStyle.includes('bottom')) {
      this.hole(x - t, t * 4, t * 2);
      this.rectangularHole(x - t, t * 4, t, t, 0, true, true, Color.MAGENTA);
    }
  }

  private coverPanel2Side(wi: number, hi: number, lockStyle: string, move: string, label: string): void {
    const t = this.thickness;
    const o = this.o;
    const M = o.Margin;
    if (o.DoorFeetScrewLength > 0 && o.LockScrewDiameter > 0) {
      if (this.move((wi + t * 6 - M) / 2, hi + t * 2, move, true)) return;
      this.coverPanel2SideCallback(wi, hi, lockStyle);
      this.getEdge('I').call(wi / 2 + t * 1.5 - o.LockScrewDiameter / 2 - M / 2);
      this.screwAttachement(o.DoorFeetScrewLength);
      this.polyline(t * 1.5 - o.LockScrewDiameter / 2, 90, hi + t * 2, 90, t * 1.5, 0);
      this.getEdge('J').call(wi / 2 + t * 1.5 - M / 2);
      this.polyline(0, 90, hi, 90);
      this.move((wi + t * 6 - M) / 2, hi + t * 2, move, false, label);
    } else {
      this.rectangularWall((wi + t * 6 - M) / 2, hi, 'IeJe', {
        callback: [() => this.coverPanel2SideCallback(wi, hi, lockStyle)],
        move,
        label,
      });
    }
  }

  /**
   * Draws `draw` as one part inside a move box of `w`×`h`. The part is named
   * from inside, since the move's own label lands after the nested part has
   * closed. `after` is the size boxes.py passes to the closing move, which in
   * `lockExtra` is not always the opening one.
   */
  private lockPart(w: number, h: number, move: string, label: string, draw: (name: () => void) => void, after = [w, h]): boolean {
    if (this.move(w, h, move, true)) return true;
    draw(this.name(label));
    this.move(after[0]!, after[1]!, move, false, label);
    return false;
  }

  private lockSimple(move: string): void {
    const t = this.thickness;
    const hole = (name: () => void) => () => {
      name();
      this.rectangularHole(0, 0, t, t);
    };
    if (this.lockPart(t * 10, t * 10, move, 'lock external', (nm) => this.parts.disc(t * 10, { callback: hole(nm) }))) return;
    if (this.lockPart(t * 6, t * 6, move, 'lock grip', (nm) => this.parts.wavyKnob(t * 5, { callback: hole(nm) }))) return;
    if (this.lockPart(t * 11, t * 11, move, 'lock internal', (nm) => this.parts.disc(t * 10, { dwidth: 0.8, callback: hole(nm) }))) return;
    this.rectangularWall(t * 4, t + this.o.PegsWidthMargin, 'eeee', { callback: [this.name('lock pin')], move });
  }

  private lockExtra(move: string): void {
    const t = this.thickness;
    const M = this.o.Margin;
    const hole = (name: () => void) => () => {
      name();
      this.rectangularHole(0, 0, t, t);
    };
    if (this.lockPart(t * 7, t * 7, move, 'lock grip', (nm) => this.parts.wavyKnob(t * 5, { callback: hole(nm) }), [t * 6, t * 6])) return;
    if (this.lockPart(t * 6 - M, t * 6 - M, move, 'lock internal', (nm) => this.parts.disc(t * 6 - M, { callback: hole(nm) }), [t * 6 - M, t * 6])) return;
    if (this.lockPart(t * 6 - M, t * 6 - M, move, 'lock spacer', (nm) => this.parts.disc(t * 6 - M, { callback: hole(nm) }))) return;
    if (this.lockPart(t * 8 - M, t * 8 - M, move, 'lock locker', (nm) => this.parts.disc(t * 8 - M, { dwidth: 0.8, callback: hole(nm) }))) return;
    this.rectangularWall(t * 5, t + this.o.PegsWidthMargin, 'eeee', { callback: [this.name('lock pin')], move });
  }

  private keyHoles(centerHoleLength: number, isRotated = false): void {
    const t = this.thickness;
    const M = this.o.Margin;
    if (centerHoleLength === 2) this.rectangularHole(-t / 2, 0, t * 2 + M, t + M);
    else if (centerHoleLength === 3) this.rectangularHole(0, 0, t * 3 + M, t + M);
    else if (centerHoleLength === 1) this.rectangularHole(0, 0, t + M, t + M);
    if (isRotated) {
      this.rectangularHole(t * 2, 0, t, t);
      this.rectangularHole(-t * 2, 0, t, t);
    } else {
      this.rectangularHole(0, t * 2, t, t);
      this.rectangularHole(0, -t * 2, t, t);
    }
  }

  private lockWithKey(isInnerLockRotated: boolean, move: string): void {
    const t = this.thickness;
    const keyed = (name: () => void, len: number, rotated = false) => () => {
      name();
      this.keyHoles(len, rotated);
    };
    if (this.lockPart(t * 15, t * 15, move, 'lock external', (nm) => this.parts.disc(t * 15, { callback: keyed(nm, 2) }))) return;
    if (this.lockPart(t * 8, t * 8, move, 'lock front', (nm) => this.parts.wavyKnob(t * 7, { callback: keyed(nm, 3) }))) return;
    if (
      this.lockPart(t * 15, t * 15, move, 'lock internal', (nm) =>
        this.parts.disc(t * 15, { dwidth: 12 / 15, callback: keyed(nm, 0, isInnerLockRotated) }),
      )
    )
      return;
    for (let i = 0; i < 2; i++) {
      this.rectangularWall(t * 4, t + this.o.PegsWidthMargin, 'eeee', { callback: [this.name('lock pin')], move });
    }
    // key
    if (this.move(t * 10, t * 4, move, true)) return;
    this.rectangularHole(t, t, t, t, 0, false, false);
    this.polyline(
      t * 3, 90, t, -90, t * 3, -90, t, 90,
      t * 2, 90, t, -90, t, 90, t, 90,
      t * 2, -90, t, 90, t, 90, t, -90,
      t * 3, -90, t, 90, t * 3, 90, t * 3, 90,
    );
    this.move(t * 10, t * 4, move, false, 'key');
  }

  render(): void {
    const t = this.thickness;
    const o = this.o;
    const hi = o.SheetHeight + o.Margin * 2 + (o.HandleThickness > 0 ? t * 2 : 0);
    const wi = o.SheetWidth + o.Margin;
    const di = o.SheetsStackDepth + o.Margin;

    // The hinged doors need room for the hinge eyes, the slide-on lid for its rails.
    const minHinged = 2 * HINGE_DEFAULT_STRENGTH + HINGE_DEFAULT_AXLE / 2;
    if (o.FrontCoverStyle === TWO_PART && o.FrontExtraDepth < minHinged) o.FrontExtraDepth = minHinged;
    if (o.FrontCoverStyle === SLIDE && o.FrontExtraDepth < 3) o.FrontExtraDepth = 3;
    if (o.BackExtraDepth < 1) o.BackExtraDepth = 1;

    this.boxFrontBack(wi, hi, true, 'up', 'front');
    this.boxFrontBack(wi, hi, false, 'mirror up', 'back');

    this.boxTopBottom(wi, di, true, 'up', 'top');
    this.boxTopBottom(wi, di, false, 'up', 'bottom');

    this.boxOpenSide(hi, 'up');
    this.boxOpenSide(hi, 'mirror up');

    this.coverPanel1Lid(di, hi, true, 'rotated up', 'side panel');
    this.coverPanel1Lid(di, hi, true, 'rotated up', 'side panel');

    if (o.HandleThickness > 0 && o.HandleWidth > 0) this.topHandle(wi, di, 'up', 'top handle');

    if (o.FrontCoverStyle === TWO_PART) {
      this.coverPanel2Side(wi, hi, o.FrontExtraTopAndBottomLocks ? 'top bottom' : 'none', 'mirror up', 'front panel right');
      this.coverPanel2Side(wi, hi, o.FrontLockStyle, 'up', 'front panel left');
      if (o.FrontLockStyle === 'simple') this.lockSimple('up');
      else if (o.FrontLockStyle === 'with key') this.lockWithKey(true, 'up');
      if (o.FrontExtraTopAndBottomLocks) {
        this.lockExtra('up');
        this.lockExtra('up');
        for (let i = 0; i < 2; i++) {
          this.rectangularWall(t * 16, t, 'feee', { callback: [this.name('lock bar')], move: 'up' });
        }
      }
    } else if (o.FrontCoverStyle === SLIDE) {
      this.coverPanel1Lid(wi, hi, false, 'up', 'front panel');
    }
    // THREE_PART: upstream's branch for it is behind the misspelt test.

    this.coverPanel1Lid(wi, hi, false, 'up', 'back panel');
  }
}

const COVER = (v: ParamValues): boolean => s(v, 'FrontCoverStyle', TWO_PART) === TWO_PART;
const SCREWS = (v: ParamValues): boolean => n(v, 'LockScrewDiameter', 0) > 0;

export const kamishibai: GeneratorDef = {
  meta: {
    id: 'kamishibai',
    name: 'Kamishibai',
    group: 'Misc',
    summary: 'A Japanese paper theatre, with sliding side panels and lockable doors',
    description:
      'A kamishibai butai: a frame the picture sheets slide through from either side, with ' +
      'a carrying handle, side panels and a back cover on slide-on rails, and a front ' +
      'cover that slides on or opens as two hinged doors with a lock. Cut the magenta ' +
      'lines before the blue ones: they free the lock plates from the doors. At least ' +
      '5 mm material is recommended for A4 or A3 sheets. Screws make the box easy to ' +
      'take apart, but need a wide frame and usually feet under the box.',
  },
  paramDefaults: {
    fj_surroundingspaces: 1.5,
    slideonlid_hole_width: 15,
    slideonlid_spring: 'none',
    slideonlid_second_pin: true,
    slideonlid_play: 0.1,
    // boxes.py also asks for style="flush", which its argument parser never
    // sees: style is a plain attribute (see hinge.ts).
    hinge_outset: true,
    hinge_pinwidth: 0.4,
    hinge_axle: 2.5,
    hinge_hingestrength: 1,
  },
  params: [
    { key: 'SheetWidth', kind: 'length', label: 'Sheet width', unit: 'mm', default: 297, min: 50, max: 1000, step: 1, group: 'dimensions' },
    { key: 'SheetHeight', kind: 'length', label: 'Sheet height', unit: 'mm', default: 210, min: 50, max: 1000, step: 1, group: 'dimensions' },
    { key: 'SheetsStackDepth', kind: 'length', label: 'Sheet stack depth', unit: 'mm', default: 30, min: 5, max: 200, step: 1, group: 'dimensions' },
    { key: 'FrameThickness', kind: 'length', label: 'Frame width', unit: 'mm', default: 20, min: 5, max: 100, step: 1, group: 'dimensions', help: 'Width of the frame round the window.' },
    { key: 'FrameCornerRadius', kind: 'length', label: 'Window corner radius', unit: 'mm', default: 5, min: 0, max: 50, step: 0.5, group: 'dimensions' },
    { key: 'Margin', kind: 'length', label: 'Margin', unit: 'mm', default: 2, min: 0, max: 10, step: 0.1, group: 'dimensions', help: 'Clearance for the sheets and the moving parts.' },
    {
      key: 'HandleThickness',
      kind: 'number',
      label: 'Handle thickness',
      unit: '× thickness',
      default: 2,
      min: 0,
      max: 5,
      step: 1,
      integer: true,
      group: 'dimensions',
      help: 'Number of plates in the top handle. 0 for no handle.',
    },
    { key: 'HandleWidth', kind: 'length', label: 'Handle width', unit: 'mm', default: 120, min: 0, max: 500, step: 1, group: 'dimensions', help: 'Width of the top handle. 0 for none. The sheet stack should be at least four thicknesses deeper.' },
    { key: 'HandleMargin', kind: 'length', label: 'Handle clearance', unit: 'mm', default: 0, min: 0, max: 5, step: 0.1, group: 'dimensions', help: 'Clearance round the handle where it passes through the top.' },
    {
      key: 'BackExtraDepth',
      kind: 'number',
      label: 'Back extra depth',
      unit: '× thickness',
      default: 4,
      min: 0,
      max: 20,
      step: 1,
      integer: true,
      group: 'dimensions',
      help: 'Room behind the sheets, for buttons for example. At least 1.',
    },
    {
      key: 'FrontCoverStyle',
      kind: 'enum',
      label: 'Front cover',
      default: TWO_PART,
      choices: [
        { value: TWO_PART, label: 'Two hinged doors' },
        { value: SLIDE, label: 'Slide-on lid' },
        { value: THREE_PART, label: 'None (three-part lid)' },
      ],
      group: 'top',
      help:
        'Two doors on hinge eyes at both ends, a slide-on lid, or no front cover. boxes.py ' +
        'offers a three-part lid here, but never draws it, so that choice leaves the front open.',
    },
    {
      key: 'FrontExtraDepth',
      kind: 'number',
      label: 'Front extra depth',
      unit: '× thickness',
      default: 4,
      min: 0,
      max: 20,
      step: 1,
      integer: true,
      group: 'top',
      help: 'Room in front of the sheets, for the hinges for example. Raised to 3 for doors or a slide-on lid.',
    },
    {
      key: 'FrontLockStyle',
      kind: 'enum',
      label: 'Door lock',
      default: 'with key',
      choices: [
        { value: 'none', label: 'None' },
        { value: 'simple', label: 'Simple' },
        { value: 'with key', label: 'With key' },
      ],
      group: 'top',
      showIf: COVER,
      help: 'A turn lock in the doors, with a knob or a key.',
    },
    {
      key: 'FrontExtraTopAndBottomLocks',
      kind: 'bool',
      label: 'Top and bottom locks',
      default: true,
      group: 'top',
      showIf: COVER,
      help: 'Small extra locks holding the doors at the top and bottom.',
    },
    {
      key: 'PegsWidthMargin',
      kind: 'length',
      label: 'Peg clearance',
      unit: 'mm',
      default: 0.5,
      min: 0,
      max: 2,
      step: 0.05,
      group: 'advanced',
      help: 'Lower if the pieces are forced together, higher if they slide and are glued or screwed.',
    },
    {
      key: 'LockScrewDiameter',
      kind: 'length',
      label: 'Screw diameter',
      unit: 'mm',
      default: 0,
      min: 0,
      max: 8,
      step: 0.5,
      group: 'joints',
      help: 'Screws and captive nuts to hold the box together. 0 for none.',
    },
    { key: 'TopLockScrewLength', kind: 'length', label: 'Top screw length', unit: 'mm', default: 16, min: 5, max: 50, step: 1, group: 'joints', showIf: SCREWS },
    { key: 'BottomLockScrewLength', kind: 'length', label: 'Bottom screw length', unit: 'mm', default: 13, min: 5, max: 50, step: 1, group: 'joints', showIf: SCREWS },
    { key: 'DoorFeetScrewLength', kind: 'length', label: 'Door foot screw length', unit: 'mm', default: 16, min: 0, max: 50, step: 1, group: 'joints', showIf: SCREWS, help: '0 for no screws in the door feet.' },
    { key: 'LockNutThickness', kind: 'length', label: 'Nut thickness', unit: 'mm', default: 2.4, min: 1, max: 10, step: 0.1, group: 'joints', showIf: SCREWS },
    { key: 'LockNutWidth', kind: 'length', label: 'Nut width', unit: 'mm', default: 5.5, min: 2, max: 15, step: 0.1, group: 'joints', showIf: SCREWS },
    {
      key: 'LockScrewDistanceFromBorder',
      kind: 'number',
      label: 'Screw distance from side',
      unit: '× thickness',
      default: 11,
      min: 5,
      max: 30,
      step: 0.5,
      group: 'joints',
      showIf: SCREWS,
    },
    { key: 'LockScrewExtraFeetScewDiameter', kind: 'length', label: 'Foot screw diameter', unit: 'mm', default: 3, min: 0, max: 8, step: 0.5, group: 'joints', showIf: SCREWS, help: 'Holes for feet at the bottom corners. 0 for none.' },
    { key: 'LockScrewExtraFeetDistanceFromBorder', kind: 'length', label: 'Foot screw inset', unit: 'mm', default: 7, min: 0, max: 50, step: 0.5, group: 'joints', showIf: SCREWS, help: '0 for no foot holes.' },
    ...hingeParams(COVER),
    ...slideOnLidParams(() => true),
  ],
  create: (v: ParamValues, config: BoxesConfig) =>
    new Kamishibai(
      {
        SheetWidth: n(v, 'SheetWidth', 297),
        SheetHeight: n(v, 'SheetHeight', 210),
        SheetsStackDepth: n(v, 'SheetsStackDepth', 30),
        FrameThickness: n(v, 'FrameThickness', 20),
        FrameCornerRadius: n(v, 'FrameCornerRadius', 5),
        Margin: n(v, 'Margin', 2),
        HandleThickness: n(v, 'HandleThickness', 2),
        HandleWidth: n(v, 'HandleWidth', 120),
        HandleMargin: n(v, 'HandleMargin', 0),
        BackExtraDepth: n(v, 'BackExtraDepth', 4),
        PegsWidthMargin: n(v, 'PegsWidthMargin', 0.5),
        FrontCoverStyle: s(v, 'FrontCoverStyle', TWO_PART),
        FrontExtraDepth: n(v, 'FrontExtraDepth', 4),
        FrontLockStyle: s(v, 'FrontLockStyle', 'with key'),
        FrontExtraTopAndBottomLocks: b(v, 'FrontExtraTopAndBottomLocks', true),
        LockScrewDiameter: n(v, 'LockScrewDiameter', 0),
        TopLockScrewLength: n(v, 'TopLockScrewLength', 16),
        BottomLockScrewLength: n(v, 'BottomLockScrewLength', 13),
        DoorFeetScrewLength: n(v, 'DoorFeetScrewLength', 16),
        LockNutThickness: n(v, 'LockNutThickness', 2.4),
        LockNutWidth: n(v, 'LockNutWidth', 5.5),
        LockScrewDistanceFromBorder: n(v, 'LockScrewDistanceFromBorder', 11),
        LockScrewExtraFeetScewDiameter: n(v, 'LockScrewExtraFeetScewDiameter', 3),
        LockScrewExtraFeetDistanceFromBorder: n(v, 'LockScrewExtraFeetDistanceFromBorder', 7),
      },
      config,
    ),
};
