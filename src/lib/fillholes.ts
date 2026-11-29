/**
 * boxes.py's `fillHolesSettings`, the parameters of `Boxes.fillHoles`, as
 * form fields. The keys keep boxes.py's argument names (`fillHoles_*`), since
 * the settings are the generator's own and `parseArgs` sets them straight
 * onto the box.
 */
import type { Boxes } from './boxes';
import type { ParamSpec, ParamValues } from './params/schema';
import { n, s } from './generators/types';

export interface FillHoles {
  pattern: string;
  style: string;
  maxRandom: number;
  barLength: number;
  maxRadius: number;
  minRadius: number;
  hspace: number;
  bspace: number;
}

const showsHoles = (v: ParamValues) => v['fillHoles_fill_pattern'] !== 'no fill';
const roundHoles = (v: ParamValues) => showsHoles(v) && v['fillHoles_fill_pattern'] !== 'hbar' && v['fillHoles_fill_pattern'] !== 'vbar';
const bars = (v: ParamValues) => v['fillHoles_fill_pattern'] === 'hbar' || v['fillHoles_fill_pattern'] === 'vbar';

/** The settings block; `section` collapses it where the holes are a side issue. */
export function fillHolesParams(section?: string): ParamSpec[] {
  const specs: ParamSpec[] = [
    {
      key: 'fillHoles_fill_pattern',
      kind: 'enum',
      label: 'Hole pattern',
      default: 'no fill',
      choices: [
        { value: 'no fill', label: 'None' },
        { value: 'hex', label: 'Hex', help: 'Rows offset by half a hole, packed as tightly as the spacing allows.' },
        { value: 'square', label: 'Square', help: 'Holes in a square grid.' },
        {
          value: 'random',
          label: 'Random',
          help: 'Holes of mixed sizes scattered at random. boxes.py draws a new scatter each time; this one is the same for the same settings.',
        },
        { value: 'hbar', label: 'Horizontal bars', help: 'Slots with round ends, staggered row to row.' },
        { value: 'vbar', label: 'Vertical bars', help: 'Slots with round ends, staggered column to column.' },
      ],
      group: 'dimensions',
      help: 'How the area is filled with holes.',
    },
    {
      key: 'fillHoles_hole_style',
      kind: 'enum',
      label: 'Hole shape',
      default: 'round',
      choices: [
        { value: 'round', label: 'Round' },
        { value: 'triangle', label: 'Triangle' },
        { value: 'square', label: 'Square' },
        { value: 'hexagon', label: 'Hexagon' },
        { value: 'octagon', label: 'Octagon' },
      ],
      group: 'dimensions',
      showIf: roundHoles,
      help: 'Bars always have round ends.',
    },
    {
      key: 'fillHoles_hole_max_radius',
      kind: 'length',
      label: 'Largest hole radius',
      unit: 'mm',
      default: 3.0,
      min: 0.5,
      max: 50,
      step: 0.1,
      group: 'dimensions',
      showIf: showsHoles,
      help: 'Shrunk a little where that fits a whole number of holes; for bars, half the bar width.',
    },
    {
      key: 'fillHoles_hole_min_radius',
      kind: 'length',
      label: 'Smallest hole radius',
      unit: 'mm',
      default: 0.5,
      min: 0.1,
      max: 50,
      step: 0.1,
      group: 'dimensions',
      showIf: roundHoles,
      help: 'Holes near the border shrink to stay clear of it, down to this; smaller ones are left out.',
    },
    {
      key: 'fillHoles_space_between_holes',
      kind: 'length',
      label: 'Space between holes',
      unit: 'mm',
      default: 4.0,
      min: 0.5,
      max: 50,
      step: 0.1,
      group: 'dimensions',
      showIf: showsHoles,
    },
    {
      key: 'fillHoles_space_to_border',
      kind: 'length',
      label: 'Space to the border',
      unit: 'mm',
      default: 4.0,
      min: 0,
      max: 50,
      step: 0.1,
      group: 'dimensions',
      showIf: showsHoles,
    },
    {
      key: 'fillHoles_bar_length',
      kind: 'length',
      label: 'Bar length',
      unit: 'mm',
      default: 50,
      min: 5,
      max: 500,
      step: 1,
      group: 'dimensions',
      showIf: bars,
      help: 'The longest a bar gets; every other row starts with a half-length one.',
    },
    {
      key: 'fillHoles_max_random',
      kind: 'number',
      label: 'Most random holes',
      default: 1000,
      min: 1,
      max: 10000,
      step: 1,
      group: 'dimensions',
      showIf: (v) => v['fillHoles_fill_pattern'] === 'random',
      help: 'How many places are tried; it stops sooner once 20 in a row find no room.',
    },
  ];
  return section ? specs.map((spec) => ({ ...spec, section })) : specs;
}

export function readFillHoles(v: ParamValues): FillHoles {
  return {
    pattern: s(v, 'fillHoles_fill_pattern', 'no fill'),
    style: s(v, 'fillHoles_hole_style', 'round'),
    maxRandom: n(v, 'fillHoles_max_random', 1000),
    barLength: n(v, 'fillHoles_bar_length', 50),
    maxRadius: n(v, 'fillHoles_hole_max_radius', 3.0),
    minRadius: n(v, 'fillHoles_hole_min_radius', 0.5),
    hspace: n(v, 'fillHoles_space_between_holes', 4.0),
    bspace: n(v, 'fillHoles_space_to_border', 4.0),
  };
}

/** `fillHoles` with every setting from the form, as FillTest and HolePattern call it. */
export function fillWith(box: Boxes, f: FillHoles, border: readonly (readonly [number, number])[]): void {
  box.fillHoles(f.pattern, border, f.maxRadius, f.hspace, f.bspace, f.minRadius, f.style, f.barLength, f.maxRandom);
}
