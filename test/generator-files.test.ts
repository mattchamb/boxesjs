/**
 * Files a generator page links to are served from public/; a link to one that
 * is missing would only show up as a 404 on the live site.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listGenerators } from '~/lib/generators/registry';

describe('generator files', () => {
  const linked = listGenerators().flatMap((g) => (g.meta.files ?? []).map((f) => [g.meta.id, f.path] as const));

  it.each(linked)('%s links to %s, which is in public/', (_id, path) => {
    expect(path.startsWith('/')).toBe(false);
    expect(existsSync(join(__dirname, '..', 'public', path))).toBe(true);
  });
});
