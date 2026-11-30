import { describe, expect, it } from 'vitest';
import { defaultsFor } from '~/lib/generators/registry';
import { BUILTIN_MATERIALS, upgradeMaterial } from '~/lib/materials';
import { renderPreview } from '~/lib/preview';

describe('the yellow layer', () => {
  it('takes the bee queen icon outlines, not the outer cut', () => {
    const v = { ...defaultsFor('beequeentransportbox'), lid_cover: 'queenicon' };
    const d = renderPreview('beequeentransportbox', v);
    expect(d.layers.yellow.length).toBeGreaterThan(0);
    const plain = renderPreview('beequeentransportbox', { ...v, lid_cover: 'none' });
    expect(plain.layers.yellow.length).toBe(0);
    expect(d.layers.cut).toBe(plain.layers.cut);
  });

  it('is filled in on a preset saved before it existed', () => {
    const { yellow: _gone, ...older } = BUILTIN_MATERIALS[0]!.layers;
    const upgraded = upgradeMaterial({ ...BUILTIN_MATERIALS[0]!, layers: older }) as typeof BUILTIN_MATERIALS[0];
    expect(upgraded!.layers.yellow).toEqual(older.score);
  });
});
