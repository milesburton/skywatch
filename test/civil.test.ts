import { describe, expect, it } from 'vitest';
import { CIVIL_RADARS, CIVIL_SITES, hasRealRadarNear } from '../src/data/civil.ts';
import { BACKDROP_RADARS, EUROPE_BOUNDS, EUROPE_RADARS } from '../src/data/europe.ts';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { canDetect } from '../src/sim/radar.ts';

describe('civil radar list', () => {
  it('gives every site a source, a known type and a place on the map', () => {
    expect(CIVIL_SITES.length).toBeGreaterThan(100);
    for (const s of CIVIL_SITES) {
      expect(s.source, s.name).toMatch(/^https:\/\//);
      expect(s.coordSource, s.name).toMatch(/^https:\/\//);
      expect(['en-route', 'airport'], s.name).toContain(s.type);
      expect(s.lon >= EUROPE_BOUNDS.west && s.lon <= EUROPE_BOUNDS.east, s.name).toBe(true);
      expect(s.lat >= 27 && s.lat <= EUROPE_BOUNDS.north, s.name).toBe(true);
    }
    expect(new Set(CIVIL_SITES.map((s) => s.id)).size).toBe(CIVIL_SITES.length);
  });

  it('lists none in Russia, Ukraine or Belarus', () => {
    expect(CIVIL_SITES.filter((s) => /Russia|Ukraine|Belarus/.test(s.country))).toEqual([]);
  });

  it('watches aircraft, not ships', () => {
    const radar = CIVIL_RADARS[0] as (typeof CIVIL_RADARS)[number];
    const { mount } = radar;
    if (mount.type !== 'fixed') throw new Error('fixed site expected');
    const at = { lon: mount.lon, lat: mount.lat, altM: 1000 };
    expect(canDetect(radar.spec, mount, at, ['air'])).toBe(true);
    expect(canDetect(radar.spec, mount, at, ['surface'])).toBe(false);
  });

  it('replaces notional sites near real ones, keeping those elsewhere', () => {
    expect(hasRealRadarNear(9.5, 53.5)).toBe(true);
    const ids = EUROPE_RADARS.map((s) => s.id);
    expect(ids).not.toContain('de-north');
    expect(ids).toContain('ua-north');
  });
});

describe('wider Europe behind the UK scenarios', () => {
  it('stands behind 01, 02 and 04, without early-warning radars', () => {
    for (const s of SCENARIOS) {
      if (['01', '02', '04'].includes(s.id)) expect(s.backdrop?.size, s.id).toBe(BACKDROP_RADARS.length);
      else expect(s.backdrop, s.id).toBeUndefined();
    }
    expect(BACKDROP_RADARS.some((r) => r.kind === 'early-warning')).toBe(false);
    for (const country of ['ru-', 'ua-', 'se-'])
      expect(BACKDROP_RADARS.some((r) => r.id.startsWith(country))).toBe(true);
  });
});
