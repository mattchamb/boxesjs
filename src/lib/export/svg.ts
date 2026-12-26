/**
 * SVG output.
 *
 * Written for import rather than for viewing: real millimetre dimensions with a
 * 1:1 viewBox so nothing rescales on the way in, one group per layer with a
 * stable id, and hairline strokes in the layer colours LightBurn maps to its
 * own. The Inkscape RDF metadata boxes.py emits is dropped — it is noise for
 * this purpose — but the `inkscape:label` layer names are kept, so the
 * namespace they need is declared on the root element.
 */
import { LAYERS, LAYER_INFO, SHEET_OUTLINE, rgbToCSS, stockLayerColour, type Layer } from '../geom/colors';
import { fontFace } from '../geom/fonts';
import type { Drawing } from '../render';

export interface SVGOptions {
  /** Layers to include; defaults to everything with geometry. */
  layers?: Layer[];
  /** Link back to the configuration that produced this file. */
  permalink?: string;
  title?: string;
  /** Stroke width in mm. Hairline keeps it unambiguous that this is a cut. */
  strokeWidth?: number;
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(n: number): string {
  const r = Math.round(n * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
}

export function toSVG(drawing: Drawing, options: SVGOptions = {}): string {
  const { permalink, title = 'boxesjs', strokeWidth = 0.1 } = options;
  // Text is held on the parts, not in the layer path data, so a layer can be
  // non-empty with no geometry at all — part labels live on `annotate`, which
  // has paths only when the reference stick is switched on.
  const hasText = (l: Layer) => drawing.parts.some((p) => p.texts.some((t) => t.layer === l));
  const active =
    options.layers ?? LAYERS.filter((l) => drawing.layers[l].length > 0 || hasText(l));

  const w = fmt(drawing.bbox.width);
  const h = fmt(drawing.bbox.height);

  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>');

  const notes = [`${title} — created with boxesjs`, permalink ? `Settings: ${permalink}` : null]
    .filter(Boolean)
    .join('\n');
  // Angle brackets are stripped rather than escaped: entities are not expanded
  // inside a comment, and "--" would end it early.
  out.push(`<!--\n${notes.replace(/[<>]/g, '').replace(/--/g, '- -')}\n-->`);

  // The layer groups carry inkscape:label, so the prefix has to be declared
  // here or the file is not well-formed XML and strict parsers reject it.
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" ` +
      `xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" version="1.1" ` +
      `width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">`,
  );
  out.push(`<title>${esc(title)}</title>`);

  // Packed sheets sit side by side; their outlines are where the stock ends.
  if (drawing.sheets) {
    out.push(
      `<g id="sheet" inkscape:label="${esc(SHEET_OUTLINE.name)}" fill="none" ` +
        `stroke="${rgbToCSS(SHEET_OUTLINE.rgb)}" stroke-width="${strokeWidth}">`,
    );
    for (const s of drawing.sheets) {
      out.push(`<rect x="${fmt(s.x)}" y="${fmt(s.y)}" width="${fmt(s.width)}" height="${fmt(s.height)}"/>`);
    }
    out.push('</g>');
  }

  // Each material gets layers, and so colours, of its own.
  (drawing.stocks ?? [undefined]).forEach((stock, k) => {
    for (const layer of active) {
      const info = LAYER_INFO[layer];
      const parts = stock ? drawing.parts.filter((p) => p.stock === stock.id) : drawing.parts;
      const d = stock
        ? parts.flatMap((p) => p.paths.filter((x) => x.layer === layer).map((x) => x.d)).join(' ')
        : drawing.layers[layer];
      const texts = parts.flatMap((p) => p.texts.filter((t) => t.layer === layer));
      const colour = stockLayerColour(layer, k);
      if (!d && texts.length === 0) continue;

      out.push(
        `<g id="${stock ? `${stock.id}-` : ''}${info.id}" inkscape:label="${esc(stock ? `${stock.name}: ${info.name}` : info.name)}" ` +
          `fill="none" stroke="${colour}" stroke-width="${strokeWidth}" ` +
          `stroke-linecap="round" stroke-linejoin="round">`,
      );
      if (d) out.push(`<path d="${d}"/>`);

      for (const t of texts) {
        const m = t.matrix.toSVGMatrix().map(fmt).join(' ');
        const anchor = t.params.align === 'middle' ? 'middle' : t.params.align === 'end' ? 'end' : 'start';
        const face = fontFace(t.params);
        out.push(
          `<text transform="matrix(${m})" font-size="${fmt(t.params.fs)}" ` +
            `font-family="${esc(face.css)}" ` +
            (face.bold ? 'font-weight="bold" ' : '') +
            (face.italic ? 'font-style="italic" ' : '') +
            `text-anchor="${anchor}" dominant-baseline="hanging" ` +
            `fill="${colour}" stroke="none">${esc(t.text)}</text>`,
        );
      }
      out.push('</g>');
    }
  });

  out.push('</svg>');
  return out.join('\n');
}
