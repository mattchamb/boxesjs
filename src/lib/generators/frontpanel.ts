/**
 * Front panel — ported from boxes.py `boxes/generators/frontpanel.py`
 * (class `FrontPanel`).
 *
 * Holes and cut-outs for panels, typed as a small layout language: one
 * command per line, `#` comments, arguments split like a POSIX shell.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamValues } from '../params/schema';
import { s, type GeneratorDef } from './types';

const DEFAULT_LAYOUT = `
outline 100 100
rect 50 60 80 30 3 True False
text 50 91 7 "Super Front Panel With Buttons!" 0 bottom|center
circle 10 45 3.5
circle 30 45 3.5
circle 50 45 3.5
circle 70 45 3.5
circle 90 45 3.5
text 10 40 3 "BTN_1" 0 top|center
text 35 45 3 "BTN_2" 90 top|center
text 50 50 3 "BTN_3" 180 top|center
text 65 45 3 "BTN_4" 270 top|center
text 90 45 3 "5" 0 middle|center
mountinghole 5 85 3 6 90
mountinghole 95 85 3 6 90

# Start another panel, 30x50
outline 30 50
rect 15 25 15 15 1 True True
text 15 25 3 "__Fun!"   0 bottom|left
text 15 25 3 "__Fun!"  45 bottom|left
text 15 25 3 "__Fun!"  90 bottom|left
text 15 25 3 "__Fun!" 135 bottom|left
text 15 25 3 "__Fun!" 180 bottom|left
text 15 25 3 "__Fun!" 225 bottom|left
text 15 25 3 "__Fun!" 270 bottom|left

text 3  10 2 "Another panel, for fun" 0 top|left


# Let's create another panel with a nema motor on it
outline 40 40
nema 20 20 17
`;

/**
 * The subset of Python's `shlex.split(l, posix=True)` a layout line needs:
 * whitespace separates words, single quotes are literal, double quotes let a
 * backslash escape `"` or `\`, a bare backslash escapes the next character,
 * and quoted pieces join the word they touch. Comments are already gone,
 * since boxes.py strips everything from the first `#` before splitting.
 */
export function shlexSplit(line: string): string[] {
  const out: string[] = [];
  let word: string | null = null;
  let i = 0;
  while (i < line.length) {
    const c = line[i]!;
    if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
      if (word !== null) out.push(word);
      word = null;
      i++;
    } else if (c === "'") {
      const end = line.indexOf("'", i + 1);
      if (end < 0) throw new Error('No closing quotation');
      word = (word ?? '') + line.slice(i + 1, end);
      i = end + 1;
    } else if (c === '"') {
      let w: string = word ?? '';
      i++;
      for (;;) {
        if (i >= line.length) throw new Error('No closing quotation');
        const d = line[i]!;
        if (d === '"') break;
        if (d === '\\' && i + 1 < line.length && (line[i + 1] === '"' || line[i + 1] === '\\')) {
          w += line[i + 1];
          i += 2;
        } else {
          w += d;
          i++;
        }
      }
      word = w;
      i++;
    } else if (c === '\\') {
      if (i + 1 >= line.length) throw new Error('No escaped character');
      word = (word ?? '') + line[i + 1];
      i += 2;
    } else {
      word = (word ?? '') + c;
      i++;
    }
  }
  if (word !== null) out.push(word);
  return out;
}

/** Python's `float()` on a decimal string; anything else is an error, as there. */
function pyFloat(v: string): number {
  const t = v.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) throw new Error(`could not convert string to float: '${v}'`);
  return Number(t);
}

function strToBool(v: string): boolean {
  return ['true', '1', 't', 'y', 'yes', 'yeah', 'yup', 'certainly', 'uh-huh'].includes(v.toLowerCase());
}

const ALIGN_WORDS = new Set(['top', 'middle', 'bottom', 'left', 'center', 'right']);

class FrontPanel extends Boxes {
  private offset: [number, number] = [0, 0];
  private outline: [number, number] | null = null;

  constructor(
    private layout: string,
    config: Partial<BoxesConfig>,
  ) {
    super(config);
  }

  private applyOffset(x: number, y: number): [number, number] {
    return [x + this.offset[0], y + this.offset[1]];
  }

  /** Python's positional call: too few or too many arguments is a TypeError there. */
  private args(name: string, a: string[], required: number, defaults: string[]): string[] {
    if (a.length < required || a.length > required + defaults.length) {
      throw new Error(`${name} takes ${required}${defaults.length ? `–${required + defaults.length}` : ''} arguments, got ${a.length}`);
    }
    return [...a, ...defaults.slice(a.length - required)];
  }

  private run(cmd: string, a: string[]): void {
    switch (cmd) {
      case 'outline': {
        const [w, h] = this.args(cmd, a, 2, []).map(pyFloat) as [number, number];
        if (this.outline !== null) this.offset = this.applyOffset(this.outline[0] + 10, 0);
        this.outline = [w, h];
        const [x, y] = this.applyOffset(0, 0);
        this.showBorderPoly([
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
          [x, y],
        ]);
        return;
      }
      case 'rect': {
        const v = this.args(cmd, a, 4, ['0', 'True', 'True']);
        const [x0, y0, w, h, r] = v.slice(0, 5).map(pyFloat) as [number, number, number, number, number];
        const [x, y] = this.applyOffset(x0, y0);
        this.rectangularHole(x, y, w, h, r, strToBool(v[5]!), strToBool(v[6]!));
        return;
      }
      case 'circle': {
        const [x0, y0, r] = this.args(cmd, a, 3, []).map(pyFloat) as [number, number, number];
        const [x, y] = this.applyOffset(x0, y0);
        this.hole(x, y, r);
        return;
      }
      case 'mountinghole': {
        const [x0, y0, dShaft, dHead, angle] = this.args(cmd, a, 3, ['0', '0']).map(pyFloat) as [number, number, number, number, number];
        const [x, y] = this.applyOffset(x0, y0);
        this.mountingHole(x, y, dShaft, dHead, angle);
        return;
      }
      case 'text': {
        const v = this.args(cmd, a, 4, ['0', 'bottom|left']);
        const [x0, y0, size] = v.slice(0, 3).map(pyFloat) as [number, number, number];
        const angle = pyFloat(v[4]!);
        const align = v[5]!.replace(/\|/g, ' ');
        // Checked here rather than left to text(), so a bad word fails before
        // anything of the line is drawn.
        for (const w of align.split(/\s+/).filter(Boolean)) {
          if (!ALIGN_WORDS.has(w)) throw new Error(`Unknown alignment: ${align}`);
        }
        const [x, y] = this.applyOffset(x0, y0);
        this.text(v[3]!, x, y, angle, align, size);
        return;
      }
      case 'nema': {
        const [x0, y0, size, screw] = this.args(cmd, a, 3, ['0']).map(pyFloat) as [number, number, number, number];
        // boxes.py draws nothing for a size it does not know, without a word.
        if (!(size in Boxes.nemaSizes)) {
          this.warn(`NEMA ${size} is not a known size, so nothing is drawn for it.`, 'layout');
          return;
        }
        const [x, y] = this.applyOffset(x0, y0);
        this.NEMA(size, x, y, 0, screw);
        return;
      }
    }
  }

  render(): void {
    this.offset = [0, 0];
    this.outline = null;
    const lines = this.layout.split('\n');
    lines.forEach((raw, idx) => {
      const l = raw.replace(/#.*$/, '').trim();
      // boxes.py raises on any of these and draws nothing at all; the port
      // warns on the line and carries on with the rest of the layout.
      try {
        const la = shlexSplit(l);
        if (la.length === 0) return;
        const cmd = la[0]!;
        if (!['outline', 'rect', 'circle', 'mountinghole', 'text', 'nema'].includes(cmd.toLowerCase())) return;
        // boxes.py checks the lowercased word but dispatches the word as
        // typed, so "Circle" raises KeyError there.
        if (cmd !== cmd.toLowerCase()) throw new Error(`commands are lower case ("${cmd.toLowerCase()}")`);
        this.run(cmd, la.slice(1));
      } catch (e) {
        this.warn(`Layout line ${idx + 1}: ${(e as Error).message}`, 'layout');
      }
    });
    // boxes.py draws every panel without a move, so they share one part.
    this.ctx.nameCurrentPart('front panels');
  }
}

export const frontPanel: GeneratorDef = {
  meta: {
    id: 'frontpanel',
    name: 'Front Panel',
    group: 'Misc',
    summary: 'Mounting holes and cut-outs for panels, from a typed layout',
    description:
      'Front, side and top panels with rectangular and round cut-outs, mounting holes, NEMA motor patterns and etched text, placed by a few lines of layout. Each "outline" starts a new panel to the right of the last.',
  },
  params: [
    {
      key: 'layout',
      kind: 'text',
      label: 'Layout',
      default: DEFAULT_LAYOUT,
      multiline: true,
      group: 'dimensions',
      help:
        'One command per line, # starts a comment. outline w h · rect x y w h [corner radius] [centre x] [centre y] · ' +
        'circle x y r · mountinghole x y shaft-d [head-d] [angle] · text x y size "text" [angle] [top|middle|bottom + left|center|right] · ' +
        `nema x y size [screw-d], size one of ${Object.keys(Boxes.nemaSizes).join(', ')}.`,
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) => new FrontPanel(s(v, 'layout', DEFAULT_LAYOUT), config),
};
