import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import pkg from '../package.json';

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

describe('credits', () => {
  it('carries a licence notice for every library the app ships', () => {
    const notices = read('public/THIRD-PARTY-NOTICES.txt');
    for (const name of Object.keys(pkg.dependencies)) expect(notices).toContain(`${name} `);
  });

  it('credits each data file', () => {
    const credits = read('docs/src/content/docs/reference/attribution.md');
    for (const file of ['ais.json', 'adsb.json', 'civil-radars.json', 'tle-snapshot.txt'])
      expect(credits).toContain(file);
  });
});
