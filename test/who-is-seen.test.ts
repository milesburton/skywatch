import { describe, expect, it } from 'vitest';
import adsb from '../public/samples/adsb.json';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { frameAt } from '../src/sim/engine.ts';
import type { Scenario } from '../src/sim/model.ts';
import { parseSample, type TrafficSample, targetsAt, withCover } from '../src/sim/traffic.ts';

describe('scenario 08: who is seen?', () => {
  const s = SCENARIOS.find((x) => x.id === '08') as Scenario;
  const { sensors } = frameAt(s, 600);
  const aircraft = targetsAt(parseSample(adsb) as TrafficSample, 600);
  const share = (altM: number): number =>
    withCover(aircraft, sensors, altM).filter((t) => t.covered).length / aircraft.length;

  it('opens low, with the recorded traffic on', () => {
    expect(s.traffic).toBe(true);
    expect(s.coverageAltM).toBe(30);
  });

  it('teaches that the higher a target flies, the more likely radar is to see it', () => {
    const [low, hill, mid, high] = [30, 300, 3000, 10_000].map(share) as [number, number, number, number];
    expect(low).toBeLessThan(0.5);
    expect(hill).toBeGreaterThan(low);
    expect(mid).toBeGreaterThan(hill);
    expect(high).toBeGreaterThan(0.8);
  });
});
