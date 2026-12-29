import { describe, expect, it } from 'vitest';
import { buildLinks } from '../src/view/build-info.ts';

describe('footer build details', () => {
  it('shows the version, short commit and build time', () => {
    const links = buildLinks('0.1.0', 'b9bbb301234567', '2026-12-29T19:55:12.000Z');
    expect(links.map((l) => l.text)).toEqual(['v0.1.0', 'b9bbb30', 'built 2026-12-29 19:55 UTC']);
    expect(links[1]?.href).toBe('https://github.com/milesburton/skywatch/commit/b9bbb301234567');
  });

  it('copes without a commit', () => {
    expect(buildLinks('0.1.0', 'unknown', '2026-12-29T00:00:00Z')[1]?.text).toBe('unknown commit');
  });
});
