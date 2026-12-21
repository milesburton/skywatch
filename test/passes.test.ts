import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { detectionLog } from '../src/sim/engine.ts';
import { destination, distanceKm } from '../src/sim/geo.ts';
import type { Scenario, Vehicle } from '../src/sim/model.ts';
import { allPassesOver, covers, passesOver } from '../src/sim/passes.ts';
import { route } from '../src/sim/route.ts';
import { passText } from '../src/view/summary.ts';

describe('destination', () => {
  it('goes the given distance on the given bearing', () => {
    const p = destination([0, 50], 90, 200);
    expect(distanceKm([0, 50], p)).toBeCloseTo(200, 6);
    expect(p[0]).toBeGreaterThan(0);
    expect(destination([0, 50], 0, 111.19)[1]).toBeCloseTo(51, 2);
  });
});

describe('imaging passes', () => {
  // A stand-in "satellite" flying due south over a place, 7 km/s, swath 200 km.
  const sat: Vehicle = {
    id: 'eo',
    callsign: 'EO 1',
    kind: 'satellite',
    affiliation: 'friendly',
    swathKm: 200,
    motion: {
      type: 'route',
      waypoints: route(
        [
          [0.5, 60, 700_000],
          [0.5, 45, 700_000],
        ],
        7 * 3600,
      ),
    },
  };
  const scenario: Scenario = {
    id: 't',
    title: 't',
    brief: '',
    epoch: '2026-12-21T10:00:00Z',
    durationS: 300,
    vehicles: [sat],
    sensors: [],
    objective: { label: 'OBJ-09 · TEST', lon: 0, lat: 52 },
  };

  it('covers a place within half the swath', () => {
    expect(covers([0, 52], [1.4, 52], 200)).toBe(true);
    expect(covers([0, 52], [1.5, 52], 200)).toBe(false);
  });

  it('finds the pass, its closest moment and offset', () => {
    const [pass, ...rest] = passesOver(scenario, sat, [0, 52], 1);
    expect(rest).toEqual([]);
    expect(pass?.offsetKm).toBeCloseTo(distanceKm([0.5, 52], [0, 52]), 0);
    expect(pass?.closest).toBeGreaterThan(pass?.start ?? 0);
    expect(pass?.end).toBeGreaterThan(pass?.closest ?? 0);
    expect(passesOver(scenario, sat, [5, 52])).toEqual([]);
  });

  it('describes the pass relative to now', () => {
    const passes = allPassesOver(scenario, [0, 52], 1);
    const p = passes[0];
    if (!p) throw new Error('no pass');
    expect(passText(scenario, 'eo', passes, 0)).toMatch(/^Over OBJ-09 at T\+\d\d:\d\d, in \d+ min$/);
    expect(passText(scenario, 'eo', passes, p.closest)).toBe('Over OBJ-09 now');
    expect(passText(scenario, 'eo', passes, p.end + 1)).toMatch(/^Passed over OBJ-09/);
    expect(passText(scenario, 'none', passes, 0)).toBe('Does not pass over OBJ-09 in this scenario');
  });

  it('teaches the lesson of scenario 04: passes are predictable, and Fylingdales sees each satellite first', () => {
    const s = SCENARIOS.find((x) => x.id === '04');
    const o = s?.objective;
    if (!s || !o) throw new Error('no scenario 04');
    const passes = allPassesOver(s, [o.lon, o.lat]);
    expect(passes.length).toBeGreaterThanOrEqual(2);
    const log = detectionLog(s);
    for (const p of passes) {
      const seen = log.get(p.vehicleId)?.get('fylingdales');
      expect(seen).toBeDefined();
      expect(seen ?? Number.POSITIVE_INFINITY).toBeLessThan(p.start);
    }
  });
});
