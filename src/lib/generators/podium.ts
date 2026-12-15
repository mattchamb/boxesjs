/**
 * Podium — this port's own; boxes.py has no counterpart.
 *
 * A row of blocks of different heights standing side by side, like a
 * 2-1-3 medal podium. It is built as one box with a stepped top rather than
 * separate blocks, so neighbours share a wall and the front and back are each
 * one piece:
 *
 * - The front and back are a single stepped panel. Like a ClosedBox's x walls
 *   they cover the corners: their legs are `F`, drawn on the outer outline, so
 *   a top, an end wall or a divider puts its fingers into notches cut in from
 *   that outline.
 * - Each pair of neighbours shares a divider as tall as the taller one. The
 *   taller top sits on it (`F` top, as on an end wall); the shorter top puts
 *   its fingers into a row of holes across it.
 * - A divider's front edge is in two parts. Below the shorter block's top
 *   surface it is behind the panel, so its fingers go into a column of holes
 *   there; above, it is the side of the taller block, and they go into the
 *   notches of the panel's step. Each part is its own finger run (a compound
 *   of two `f` edges), matched by a hole run and an `F` leg of the same length.
 *
 * Neighbours must differ in height by at least two thicknesses: the step is a
 * corner square plus an `F` leg, and with less than that there is no leg.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import { ETCHING } from '../geom/colors';
import { parseSections } from '../params/sections';
import type { ParamValues } from '../params/schema';
import { b, n, s, type GeneratorDef } from './types';

export interface PodiumOptions {
  /** Width of each block, left to right. */
  sx: number[];
  /** Height of each block's top surface, left to right. */
  heights: number[];
  y: number;
  outside: boolean;
  engrave: EngraveOptions;
}

export type EngraveMode = 'places' | 'text' | 'none';
export type Typeface = 'sans-serif' | 'serif' | 'monospaced';

export interface EngraveOptions {
  mode: EngraveMode;
  /** One line per block, left to right; `|` breaks a block's text. */
  text: string;
  typeface: Typeface;
  bold: boolean;
  italic: boolean;
  /** Font size in mm; 0 sizes each block's text to fit its face. */
  size: number;
}

/**
 * Text leaves the engine as text, so its real width depends on the font the
 * cutter's software has. These are typical advances per character, as a
 * fraction of the font size, for Arial, Times New Roman and Courier New:
 * enough to size text to a face, not to measure it.
 */
const ADVANCE: Record<Typeface, number> = { 'sans-serif': 0.56, serif: 0.5, monospaced: 0.6 };
const BOLD_WIDER = 1.08;
/** Height of a capital or a digit, as a fraction of the font size. */
const CAP = 0.72;
/** `text()`'s line pitch. */
const LINE = 1.4;

/** The lines engraved on each block, left to right. */
export function blockLines(o: Pick<EngraveOptions, 'mode' | 'text'>, heights: number[]): string[][] {
  if (o.mode === 'none') return heights.map(() => []);
  if (o.mode === 'places') return places(heights).map((p) => [String(p)]);
  const rows = o.text.split('\n');
  return heights.map((_, i) =>
    trimBlank((rows[i] ?? '').split('|').map((l) => l.trim())),
  );
}

/** Blank lines between others space them out; at either end they are dropped. */
function trimBlank(lines: string[]): string[] {
  let a = 0;
  let z = lines.length;
  while (a < z && lines[a] === '') a++;
  while (z > a && lines[z - 1] === '') z--;
  return lines.slice(a, z);
}

/** Estimated width and height of `lines` at font size `fs`. */
export function textExtent(lines: string[], fs: number, o: Pick<EngraveOptions, 'typeface' | 'bold'>) {
  const longest = Math.max(0, ...lines.map((l) => [...l].length));
  const advance = ADVANCE[o.typeface] * (o.bold ? BOLD_WIDER : 1);
  return { w: fs * advance * longest, h: lines.length ? fs * (CAP + LINE * (lines.length - 1)) : 0 };
}

/**
 * The largest font size that keeps `lines` within half the face's height and
 * four fifths of its width, by the estimate above.
 */
export function fitSize(lines: string[], faceW: number, faceH: number, o: Pick<EngraveOptions, 'typeface' | 'bold'>): number {
  const unit = textExtent(lines, 1, o);
  if (unit.h === 0) return 0;
  return Math.min((0.5 * faceH) / unit.h, unit.w > 0 ? (0.8 * faceW) / unit.w : Infinity);
}

/**
 * Places by height: the tallest is 1. Blocks of the same height share a
 * place, and the next place skips past them, as in a results table.
 */
export function places(heights: number[]): number[] {
  return heights.map((h) => 1 + heights.filter((o) => o > h).length);
}

export class Podium extends Boxes {
  constructor(
    private o: PodiumOptions,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  render(): void {
    const t = this.thickness;
    const o = this.o;
    if (o.sx.length === 0 || o.heights.length === 0) {
      this.warn('Give at least one block.', o.sx.length === 0 ? 'sx' : 'heights');
      return;
    }
    if (o.sx.length !== o.heights.length) {
      this.warn(`There are ${o.sx.length} widths but ${o.heights.length} heights; give one of each per block.`, 'heights');
      return;
    }

    // Inside measurements from here: widths between walls, heights to the
    // underside of each top, depth between the front and back.
    const sx = o.outside ? this.adjustSize(o.sx) : o.sx;
    const y = o.outside ? this.adjustSize(o.y) : o.y;
    const h = o.outside ? o.heights.map((v) => v - t) : o.heights;
    const H = h.map((v) => v + t);

    if (sx.some((w) => !(w > 2 * t))) {
      this.warn('Every block must be wider than its walls.', 'sx');
      return;
    }
    if (!(y > 2 * t)) {
      this.warn('The podium must be deeper than its front and back.', 'y');
      return;
    }
    if (h.some((v) => !(v > t))) {
      this.warn(`Every block must be taller than the material (${t} mm).`, 'heights');
      return;
    }
    for (let i = 1; i < H.length; i++) {
      if (Math.abs(H[i]! - H[i - 1]!) < 2 * t) {
        this.warn(
          `Neighbouring blocks must differ in height by at least ${2 * t} mm (twice the material), for the step's joint.`,
          'heights',
        );
        return;
      }
    }

    const lines = blockLines(o.engrave, o.heights);
    if (o.engrave.mode === 'text') {
      const rows = o.engrave.text.split('\n').length;
      if (rows > sx.length) {
        this.warn(`There are ${rows} lines of text for ${sx.length} blocks; the extra lines are left out.`, 'engrave_text');
      }
    }
    this.panel(sx, h, lines, 'front');
    this.panel(sx, h, null, 'back');

    const n = sx.length;
    this.rectangularWall(y, h[0]!, ['e', 'f', 'F', 'f'], { move: 'right', label: 'left end' });
    this.rectangularWall(y, h[n - 1]!, ['e', 'f', 'F', 'f'], { move: 'right', label: 'right end' });
    for (let i = 1; i < n; i++) {
      const tall = Math.max(h[i - 1]!, h[i]!);
      const short = Math.min(H[i - 1]!, H[i]!);
      const up = this.makeCompoundEdge(['f', 'f'], [short, tall - short]);
      const down = this.makeCompoundEdge(['f', 'f'], [tall - short, short]);
      // Centred on the shorter top, which is a thickness under its surface.
      const holes = () => this.fingerHolesAt(0, short - t / 2, y, 0);
      this.rectangularWall(y, tall, ['e', up, 'F', down], {
        callback: [holes],
        move: 'right',
        label: `divider ${i}`,
      });
    }
    sx.forEach((w, i) => this.rectangularWall(w, y, 'ffff', { move: 'right', label: `top ${i + 1}` }));
  }

  /**
   * The front or back: one panel with a stepped top, drawn as its outer
   * outline anticlockwise from the bottom left. The back is the same part
   * turned round, so both are drawn alike; only the front is engraved.
   */
  private panel(sx: number[], h: number[], lines: string[][] | null, label: string): void {
    const t = this.thickness;
    const n = sx.length;
    const H = h.map((v) => v + t);
    const F = this.getEdge('F');
    const W = sx.reduce((a, w) => a + w, 0) + (n + 1) * t;
    const Hmax = Math.max(...H);

    if (this.move(W, Hmax, 'up', true)) return;

    this.edge(W);
    this.corner(90);
    F.call(h[n - 1]!);
    this.edge(t);
    this.corner(90);
    this.edge(t);
    for (let i = n - 1; i >= 0; i--) {
      F.call(sx[i]!);
      if (i === 0) break;
      if (H[i - 1]! > H[i]!) {
        // Stepping up to the left: the divider is the left block's, and the
        // step is its right-hand face.
        this.corner(-90);
        F.call(h[i - 1]! - H[i]!);
        this.edge(t);
        this.corner(90);
        this.edge(t);
      } else {
        // Stepping down: the divider is this block's, under its corner square.
        this.edge(t);
        this.corner(90);
        this.edge(t);
        F.call(h[i]! - H[i - 1]!);
        this.corner(-90);
      }
    }
    this.edge(t);
    this.corner(90);
    this.edge(t);
    F.call(h[0]!);
    this.corner(90);

    let x = t;
    for (let i = 0; i < n; i++) {
      const w = sx[i]!;
      if (lines?.[i]?.length) this.engraveFace(lines[i]!, x, w, H[i]! - t);
      x += w;
      // Holes for the divider's lower finger run, on its centre line.
      if (i < n - 1) this.fingerHolesAt(x + t / 2, 0, Math.min(H[i]!, H[i + 1]!), 90);
      x += t;
    }

    this.move(W, Hmax, 'up', false, label);
  }

  /**
   * Centre `lines` on a block's face: `faceH` is the face below the top's
   * notches, starting at `x0` and `w` wide.
   *
   * Text here hangs down from its anchor (the preview and SVG both set
   * `dominant-baseline: hanging`, and the port does not raise it by a font
   * size as boxes.py's SVG writer does), so each line's capitals span CAP
   * below its anchor, and `text()` stacks earlier lines LINE above later ones.
   */
  private engraveFace(lines: string[], x0: number, w: number, faceH: number): void {
    const e = this.o.engrave;
    const fs = e.size > 0 ? e.size : fitSize(lines, w, faceH, e);
    if (!(fs > 0)) return;
    if (e.size > 0) {
      const ext = textExtent(lines, fs, e);
      if (ext.w > w || ext.h > faceH) {
        this.warn(`At ${fs} mm, "${lines.join(' ')}" is likely wider or taller than its block's face. Set the size to 0 to fit it.`, 'text_size');
      }
    }
    const y = faceH / 2 + (fs * CAP - fs * LINE * (lines.length - 1)) / 2;
    this.setFont(e.typeface, e.bold, e.italic);
    this.text(lines.join('\n'), x0 + w / 2, y, 0, 'bottom center', fs, ETCHING);
    // Part labels are text too, and take whatever font was set last.
    this.setFont('sans-serif');
  }
}

const engraving = (v: ParamValues) => v['engrave'] !== 'none';

export const podium: GeneratorDef = {
  meta: {
    id: 'podium',
    name: 'Podium',
    group: 'Misc',
    summary: 'Blocks of different heights side by side, like a medal podium',
    description:
      'A winners’ podium, or any row of display blocks of different heights. It is ' +
      'one box with a stepped top: the front and back are single pieces, and ' +
      'neighbouring blocks share a wall. Each block can have its place engraved on ' +
      'the front. Neighbours must differ in height by at least twice the material.',
  },
  params: [
    {
      key: 'sx',
      kind: 'sections',
      label: 'Block widths, left to right',
      default: '120*3',
      group: 'dimensions',
      itemLabel: 'block',
      help: 'Width of each block. One number per block, matching the heights.',
    },
    {
      key: 'heights',
      kind: 'sections',
      label: 'Block heights, left to right',
      default: '70:100:50',
      group: 'dimensions',
      itemLabel: 'block',
      help: 'Height of each block’s top. 70:100:50 is a 2-1-3 podium.',
    },
    { key: 'y', kind: 'length', label: 'Depth', unit: 'mm', default: 120, min: 20, max: 1000, step: 1, group: 'dimensions' },
    {
      key: 'outside',
      kind: 'bool',
      label: 'Outside measurements',
      default: true,
      group: 'dimensions',
      help: 'When on, the widths, heights and depth are the finished exterior.',
    },
    {
      key: 'engrave',
      kind: 'enum',
      label: 'Engrave',
      default: 'places',
      choices: [
        { value: 'places', label: 'Places', help: '1, 2, 3… by height, the tallest first; equal heights share a place.' },
        { value: 'text', label: 'Own text', help: 'Your own words on each block.' },
        { value: 'none', label: 'Nothing' },
      ],
      group: 'dimensions',
      help: 'On the front of each block, centred.',
    },
    {
      key: 'engrave_text',
      kind: 'text',
      label: 'Text',
      default: '',
      multiline: true,
      placeholder: 'Silver\nGold\nBronze',
      group: 'dimensions',
      section: 'Engraving',
      help: 'One line per block, left to right. A | starts a new line on the same block. A blank line leaves that block plain.',
      showIf: (v) => v['engrave'] === 'text',
    },
    {
      key: 'typeface',
      kind: 'enum',
      label: 'Typeface',
      default: 'sans-serif',
      choices: [
        { value: 'sans-serif', label: 'Sans', help: 'Arial, or the closest the laser software has.' },
        { value: 'serif', label: 'Serif', help: 'Times New Roman, or the closest the laser software has.' },
        { value: 'monospaced', label: 'Mono', help: 'Courier New, or the closest the laser software has.' },
      ],
      group: 'dimensions',
      section: 'Engraving',
      showIf: engraving,
    },
    { key: 'bold', kind: 'bool', label: 'Bold', default: false, group: 'dimensions', section: 'Engraving', showIf: engraving },
    { key: 'italic', kind: 'bool', label: 'Italic', default: false, group: 'dimensions', section: 'Engraving', showIf: engraving },
    {
      key: 'text_size',
      kind: 'length',
      label: 'Text size',
      unit: 'mm',
      default: 0,
      min: 0,
      max: 200,
      step: 1,
      group: 'dimensions',
      section: 'Engraving',
      help: 'Font size. 0 sizes each block to fill about half its face, judged from typical letter widths, since the exact font is up to the laser software.',
      showIf: engraving,
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) => {
    const read = (key: string, fallback: string) => {
      try {
        return parseSections(s(v, key, fallback));
      } catch {
        return [];
      }
    };
    return new Podium(
      {
        sx: read('sx', '120*3'),
        heights: read('heights', '70:100:50'),
        y: n(v, 'y', 120),
        outside: b(v, 'outside', true),
        engrave: {
          mode: s(v, 'engrave', 'places') as EngraveMode,
          text: s(v, 'engrave_text', ''),
          typeface: s(v, 'typeface', 'sans-serif') as Typeface,
          bold: b(v, 'bold', false),
          italic: b(v, 'italic', false),
          size: n(v, 'text_size', 0),
        },
      },
      config,
    );
  },
};
