/**
 * Which font a piece of text names, for every writer that shows it.
 *
 * Text leaves the engine as text, not outlines, so the program that opens the
 * file draws it with whatever it has installed. boxes.py records a style
 * (serif, sans-serif, monospaced) and bold and italic alongside an optional
 * font name; this turns them into one face so the SVG, the preview and
 * LightBurn all ask for the same thing.
 */
import type { TextParams } from './context';

export interface FontFace {
  /** A single installed font, for LightBurn, which takes one name. */
  name: string;
  /** The same as a CSS font-family list, with a generic fallback. */
  css: string;
  bold: boolean;
  italic: boolean;
}

const BY_STYLE = {
  'sans-serif': { name: 'Arial', generic: 'sans-serif' },
  serif: { name: 'Times New Roman', generic: 'serif' },
  monospaced: { name: 'Courier New', generic: 'monospace' },
} as const;

export function fontFace(p: Pick<TextParams, 'ff' | 'font'>): FontFace {
  const [style, bold, italic] = p.ff;
  const byStyle = BY_STYLE[style] ?? BY_STYLE['sans-serif'];
  // `text()` passes Arial when no font is asked for, so Arial means "go by
  // the style". A sans face keeps the bare name, as every export has always
  // written it.
  const named = p.font && p.font !== 'Arial' ? p.font : null;
  const name = named ?? byStyle.name;
  const css = named || style !== 'sans-serif' ? `${name}, ${byStyle.generic}` : name;
  return { name, css, bold, italic };
}
