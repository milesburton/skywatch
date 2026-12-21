import { describe, expect, it } from 'vitest';
import { decodePlaced, encodePlaced, MAX_PLACED, placedSensors, scenarioWith } from '../src/data/placed.ts';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { firstDetections } from '../src/sim/engine.ts';

describe('your sensors', () => {
  it('round-trip through the link', () => {
    const placed = [
      { type: 'hilltop' as const, lon: 1.5, lat: 60.3 },
      { type: 'space' as const, lon: -3.25, lat: 51.5 },
    ];
    expect(encodePlaced(placed)).toBe('h:1.50,60.30;s:-3.25,51.50');
    expect(decodePlaced(encodePlaced(placed))).toEqual(placed);
  });

  it('skip anything malformed and keep at most the limit', () => {
    expect(decodePlaced(null)).toEqual([]);
    expect(decodePlaced('x:1,2;m:abc,3;m:200,1;m:1,95;m:1,2')).toEqual([{ type: 'mast', lon: 1, lat: 2 }]);
    expect(decodePlaced(Array(12).fill('m:0,50').join(';'))).toHaveLength(MAX_PLACED);
  });

  it('become sensors with the same round figures as the built-in ones', () => {
    const [mast, space] = placedSensors([
      { type: 'mast', lon: 0, lat: 55 },
      { type: 'space', lon: 0, lat: 52 },
    ]);
    expect(mast?.id).toBe('yours-1');
    expect(mast?.spec).toEqual({ rangeKm: 400, domains: ['air', 'surface'] });
    expect(mast?.mount).toEqual({ type: 'fixed', lon: 0, lat: 55, altM: 30 });
    expect(space?.spec.domains).toEqual(['space']);
  });

  it('join the scenario the page runs, minus any switched off', () => {
    const s = SCENARIOS[0];
    if (!s) throw new Error('no scenario');
    const placed = [
      { type: 'mast' as const, lon: 0, lat: 55 },
      { type: 'mast' as const, lon: 1, lat: 55 },
    ];
    const ids = scenarioWith(s, placed, new Set(['yours-2', 'buchan'])).sensors.map((x) => x.id);
    expect(ids).toContain('yours-1');
    expect(ids).not.toContain('yours-2');
    expect(ids).not.toContain('buchan');
    expect(ids).toHaveLength(s.sensors.length);
  });

  it('show that where and how high a radar sits decides when a low track is seen', () => {
    const s = SCENARIOS.find((x) => x.id === '02');
    if (!s) throw new Error('no scenario 02');
    const noAew = { ...s, sensors: s.sensors.filter((x) => x.kind !== 'airborne') };
    const seen = (type: 'mast' | 'hilltop') =>
      firstDetections({
        ...noAew,
        sensors: [...noAew.sensors, ...placedSensors([{ type, lon: 1.5, lat: 60.3 }])],
      }).get('trk7701')?.t ?? Number.POSITIVE_INFINITY;
    const without = firstDetections(noAew).get('trk7701')?.t ?? Number.POSITIVE_INFINITY;
    expect(without - seen('mast')).toBeGreaterThan(10 * 60);
    expect(seen('mast') - seen('hilltop')).toBeGreaterThan(2 * 60);
  });
});
