/**
 * Royal Game of Ur — ported from boxes.py `boxes/generators/royalgame.py`
 * (class `RoyalGame`).
 *
 * The board is the lid of a box that holds the pieces: it slides on with the
 * slide-on lid edges, and its twenty squares are engraved with the
 * traditional rosettes, eyes and castles. Seven pieces a player and four
 * tetrahedral dice (drawn flat, as two triangles each) are included.
 */
import { Boxes, type BoxesConfig } from '../boxes';
import type { ParamValues } from '../params/schema';
import { n, type GeneratorDef } from './types';

type Pattern = ((x: number, y: number, s: number) => void) | null;

class RoyalGame extends Boxes {
  private size = 0;

  constructor(private x: number, config: Partial<BoxesConfig>) {
    super(config);
  }

  /** `num` dice, each a pair of rounded triangles with a slot to join them. */
  private dice(size: number, num: number, move: string): void {
    const s = size;
    const r = s / 20.0;
    const dr = r * 2;
    const h = (s / 2) * 3 ** 0.5;
    const t = this.thickness;
    const tw = (num + 0.5) * size;
    const th = size;

    if (this.move(tw, th, move, true, 'Dice')) return;

    this.moveTo(r, 0);
    for (let i = 0; i < 2 * num; i++) {
      this.polyline(
        (s - t) / 2 - dr, 90, h / 2 - r, -90, t, -90, h / 2 - r, 90, (s - t) / 2 - dr,
        [120, r], s - 2 * dr, [120, r], s - 2 * dr, [120, r],
      );
      this.ctx.stroke();
      if (i % 2) this.moveTo(0.5 * s - 2 * dr, s, 180);
      else this.moveTo(1.5 * s - 2 * dr, s, 180);
    }

    this.move(tw, th, move, false, 'Dice');
  }

  private five(x: number, y: number, s: number): void {
    this.hole(x, y, 0.05 * s);
    this.hole(x, y, 0.12 * s);
    for (const dx of [-1, 1]) {
      for (const dy of [-1, 1]) {
        this.hole(x + dx * 0.25 * s, y + dy * 0.25 * s, 0.05 * s);
        this.hole(x + dx * 0.25 * s, y + dy * 0.25 * s, 0.12 * s);
      }
    }
  }

  private castleOutline(x: number, y: number, s: number): void {
    this.withRestore(() =>
      this.withHoleColor(undefined, () => {
        const l = (s / 7) * 2 ** 0.5;
        this.moveTo(x - s / 2 + s / 14, y - s / 2, 45);
        const side = [l, -90, l, 90, l, -90, l, 90, l, -90, l, 90, l / 2, 90];
        this.polyline(...side, ...side, ...side, ...side);
      }),
    );
  }

  private castle = (x: number, y: number, s: number): void => {
    this.castleOutline(x, y, 0.9 * s);
    this.castleOutline(x, y, 0.5 * s);
    this.five(x, y, 0.4 * s);
  };

  private castles = (x: number, y: number, s: number): void => {
    for (const dx of [-1, 1]) {
      for (const dy of [-1, 1]) {
        this.castleOutline(x + dx * 0.25 * s, y + dy * 0.25 * s, 0.4 * s);
        this.five(x + dx * 0.25 * s, y + dy * 0.25 * s, 0.3 * s);
      }
    }
  };

  private rosette = (x: number, y: number, s: number): void => {
    this.withRestore(() =>
      this.withHoleColor(undefined, () => {
        this.moveTo(x, y, 22.5);
        this.savedContext(() => {
          this.moveTo(0.1 * s, 0, -30);
          for (let i = 0; i < 8; i++) {
            this.polyline(0, [60, 0.35 * s], 0, 120, 0, [60, 0.35 * s], 0, -120, 0, [45, 0.1 * s], 0, -120);
          }
        });
        this.moveTo(0, 0, -22.5);
        this.moveTo(0.175 * s, 0);
        for (let i = 0; i < 8; i++) {
          this.polyline(0, [67.5, 0.32 * s], 0, 90, 0, [67.5, 0.32 * s], 0, -180);
        }
      }),
    );
  };

  private eyes = (x: number, y: number, s: number): void => {
    this.withHoleColor(undefined, () => {
      for (const dx of [-1, 1]) {
        for (const dy of [-1, 1]) {
          const posx = x + dx * 0.3 * s;
          const posy = y + dy * 0.25 * s;
          this.rectangularHole(posx, posy, 0.4 * s, 0.5 * s);
          this.hole(posx, posy, 0.05 * s);
          this.savedContext(() => {
            this.moveTo(posx, posy - 0.2 * s, 60);
            this.corner(60, 0.4 * s);
            this.corner(120);
            this.corner(60, 0.4 * s);
            this.corner(120);
            this.moveTo(0, 0, -60);
            this.moveTo(0, -0.05 * s, 60);
            this.corner(60, 0.5 * s);
            this.corner(120);
            this.corner(60, 0.5 * s);
          });
        }
      }
      for (let i = 0; i < 4; i++) {
        this.rectangularHole(x, y + (i - 1.5) * s * 0.25, 0.12 * s, 0.12 * s);
      }
    });
  };

  private race = (x: number, y: number, s: number): void => {
    for (let dx = 0; dx < 4; dx++) {
      for (let dy = 0; dy < 4; dy++) {
        const posx = ((dx - 1.5) * s) / 4.5 + x;
        const posy = ((dy - 1.5) * s) / 4.5 + y;
        this.rectangularHole(posx, posy, s / 5, s / 5);
        if ([1, 2].includes(dx) && [0, 3].includes(dy)) continue;
        this.hole(posx, posy, s / 20);
      }
    }
  };

  private fiveSquare = (x: number, y: number, s: number): void => this.five(x, y, s);

  /** The board: three rows of eight squares, less the four missing from the middle. */
  private top(): void {
    const patterns: Pattern[][] = [
      [this.castle, this.rosette, null, null, this.eyes, this.fiveSquare, this.eyes, this.rosette],
      [this.fiveSquare, this.eyes, this.castles, this.fiveSquare, this.rosette, this.castles, this.fiveSquare, this.race],
    ];

    const s = this.size;
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 3; y++) {
        if ((x === 2 || x === 3) && y !== 1) continue;
        const posx = (0.5 + x) * s;
        const posy = (0.5 + y) * s;
        this.rectangularHole(posx, posy, 0.9 * s, 0.9 * s);
        const pattern = patterns[y % 2]![x]!;
        if (pattern) pattern(posx, posy, 0.9 * s);
      }
    }
  }

  private player1(): void {
    for (let i = 0; i < 3; i++) this.hole(0, 0, (this.size * (i + 2)) / 12);
  }

  private player2(x = 0, y = 0): void {
    const s = this.size;
    this.hole(x, y, 0.07 * s);
    for (const dx of [-1, 1]) {
      for (const dy of [-1, 1]) {
        this.hole(x + dx * 0.2 * s, y + dy * 0.2 * s, 0.07 * s);
      }
    }
  }

  render(): void {
    const x = this.x;
    const size = (this.size = x / 8.0);
    const h = (size / 2) * 3 ** 0.5;
    const y = 3 * size;

    this.rectangularWall(x, h, 'FLFF', { move: 'right', label: 'Back' });
    this.rectangularWall(y, h, 'nlmE', {
      callback: [() => this.hole(y / 2, h / 2, 0, 0.6 * h)],
      move: 'up',
      label: 'Lid end',
    });
    this.rectangularWall(y, h, 'FfFf', { label: 'End' });
    this.rectangularWall(x, h, 'FeFF', { move: 'left up', label: 'Front' });

    this.rectangularWall(x, y, 'fMff', { move: 'up', label: 'Bottom' });
    this.rectangularWall(x, y, 'fNff', { callback: [() => this.top()], move: 'up', label: 'Board' });

    // Unlabelled, as in boxes.py: a label's text is wider than a 20 mm piece
    // and would widen the sheet.
    this.partsMatrix(7, 7, 'up', (move) =>
      this.parts.disc(0.8 * size, { callback: () => this.player1(), move }),
    );
    this.partsMatrix(7, 7, 'up', (move) =>
      this.parts.disc(0.8 * size, { callback: () => this.player2(), move }),
    );

    this.dice(size, 4, 'up');
    this.dice(size, 4, 'up');
  }
}

export const royalGame: GeneratorDef = {
  meta: {
    id: 'royalgame',
    name: 'Royal Game of Ur',
    group: 'Misc',
    summary: 'The ancient board game, as a box with the board for its lid',
    description:
      'A box for the pieces whose lid is the board, sliding on from one end. Most of ' +
      'the blue lines are engravings, to be cut fast at low power. Three blue holes ' +
      'are real cuts: the grip hole in the lid end, and two tiny rectangles at the top ' +
      'and bottom that the lid grips into. Seven pieces for each player and four ' +
      'tetrahedral dice are included.',
  },
  params: [
    {
      key: 'x',
      kind: 'length',
      label: 'Board length',
      unit: 'mm',
      default: 200,
      min: 80,
      max: 1000,
      step: 1,
      group: 'dimensions',
      help: 'Eight squares long and three wide; the box height follows from the square size.',
    },
  ],
  create: (v: ParamValues, config: BoxesConfig) => new RoyalGame(n(v, 'x', 200), config),
};
