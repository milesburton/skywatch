import { describe, expect, it } from 'vitest';
import {
  apogeeKmFor,
  type BallisticSpec,
  ballisticState,
  flightTimeS,
  groundFraction,
  impactTime,
  plan,
} from '../src/sim/ballistic.ts';
import { distanceKm } from '../src/sim/geo.ts';

const spec: BallisticSpec = { launch: [55, 65], target: [-1.5, 52.5], launchT: 60 };

describe('ballistic flight plan', () => {
  it('follows the rules of thumb for flight time and peak height', () => {
    expect(flightTimeS(3500)).toBeCloseTo(883, 0);
    expect(apogeeKmFor(3000)).toBe(750);
    expect(apogeeKmFor(10_000)).toBe(1300);
    const p = plan(spec);
    expect(p.rangeKm).toBeGreaterThan(3000);
    expect(p.rangeKm).toBeLessThan(3600);
    expect(p.boostS).toBe(180);
    expect(p.burnoutKm).toBe(200);
  });

  it('moves steadily along the ground once the boost ends', () => {
    expect(groundFraction(0, 0.2)).toBe(0);
    expect(groundFraction(1, 0.2)).toBeCloseTo(1, 9);
    const atBurnout = groundFraction(0.2, 0.2);
    expect(groundFraction(0.2 - 1e-9, 0.2)).toBeCloseTo(atBurnout, 6);
  });
});

describe('ballistic state', () => {
  const p = plan(spec);
  const at = (dt: number) => ballisticState(spec, spec.launchT + dt);

  it('exists only between launch and impact', () => {
    expect(ballisticState(spec, spec.launchT - 1)).toBeNull();
    expect(ballisticState(spec, impactTime(spec) + 1)).toBeNull();
    expect(at(0)?.position.altM).toBe(0);
    const end = ballisticState(spec, impactTime(spec));
    expect(end?.position.altM).toBeCloseTo(0, 3);
    expect(distanceKm([end?.position.lon ?? 0, end?.position.lat ?? 0], spec.target)).toBeLessThan(1);
  });

  it('is continuous at burnout and reaches the planned peak', () => {
    const before = at(p.boostS - 0.01)?.position.altM ?? 0;
    const after = at(p.boostS + 0.01)?.position.altM ?? 0;
    expect(Math.abs(after - before)).toBeLessThan(100);
    const heights = Array.from({ length: 1001 }, (_, i) => at((i / 1000) * p.flightS)?.position.altM ?? 0);
    expect(Math.max(...heights) / 1000).toBeCloseTo(p.apogeeKm, 0);
  });

  it('goes through boost, midcourse and re-entry in order', () => {
    const phases = Array.from({ length: 200 }, (_, i) => at((i / 199) * p.flightS)?.phase);
    const order = phases.filter((ph, i) => ph !== phases[i - 1]);
    expect(order).toEqual(['boost', 'midcourse', 'reentry']);
  });
});

describe('launch and target on the same spot', () => {
  it('stays on the ground rather than losing its height', () => {
    const state = ballisticState({ launch: [1, 52], target: [1, 52], launchT: 0 }, 100);
    expect(state?.position.altM).toBe(0);
  });
});
