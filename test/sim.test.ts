import { describe, expect, it } from 'vitest';
import tleText from '../src/data/tle-snapshot.txt?raw';
import { firstDetections, frameAt, headingAt, vehiclePosition } from '../src/sim/engine.ts';
import { bearingDeg, distanceKm, interpolate, kmToArcDeg, mercatorScale } from '../src/sim/geo.ts';
import type { Scenario, Vehicle } from '../src/sim/model.ts';
import { parseTles, satellitePosition } from '../src/sim/orbit.ts';
import { canDetect, detectionRangeKm, domainsOf, horizonKm } from '../src/sim/radar.ts';
import { racetrack, route } from '../src/sim/route.ts';

const LONDON = [-0.13, 51.51] as const;
const PARIS = [2.35, 48.86] as const;

describe('geo', () => {
  it('measures great-circle distances', () => {
    expect(distanceKm(LONDON, PARIS)).toBeCloseTo(343, -1);
    expect(distanceKm(LONDON, LONDON)).toBe(0);
  });

  it('gives compass bearings', () => {
    expect(bearingDeg([0, 50], [0, 51])).toBeCloseTo(0, 5);
    expect(bearingDeg([0, 0], [1, 0])).toBeCloseTo(90, 5);
    expect(bearingDeg(LONDON, PARIS)).toBeGreaterThan(140);
  });

  it('interpolates along the great circle', () => {
    const mid = interpolate(LONDON, PARIS, 0.5);
    expect(distanceKm(LONDON, mid)).toBeCloseTo(distanceKm(mid, PARIS), 3);
    expect(interpolate(LONDON, PARIS, 0)[1]).toBeCloseTo(LONDON[1], 9);
    expect(interpolate(LONDON, LONDON, 0.5)).toEqual(LONDON);
  });

  it('converts kilometres to degrees of arc, and knows how Mercator stretches the north', () => {
    expect(kmToArcDeg(111.19)).toBeCloseTo(1, 3);
    expect(mercatorScale(0)).toBe(1);
    expect(mercatorScale(54)).toBeCloseTo(1.7, 1);
  });
});

describe('radar horizon', () => {
  it('follows d = 4.12 (√h1 + √h2)', () => {
    expect(horizonKm(10, 10)).toBeCloseTo(26.06, 1);
    expect(horizonKm(0, 10000)).toBeCloseTo(412, 0);
    expect(horizonKm(-5, 0)).toBe(0);
  });

  it('is limited by whichever is shorter: power or the curve of the Earth', () => {
    const spec = { rangeKm: 400, domains: ['air'] as const };
    expect(detectionRangeKm(spec, 100, 10000)).toBe(400);
    expect(detectionRangeKm(spec, 100, 30)).toBeCloseTo(4.12 * (10 + Math.sqrt(30)), 6);
  });

  it('only sees targets in its domains', () => {
    const site = { lon: 0, lat: 55, altM: 100 };
    const near = { lon: 0.1, lat: 55, altM: 5000 };
    expect(canDetect({ rangeKm: 400, domains: ['air'] }, site, near, ['air'])).toBe(true);
    expect(canDetect({ rangeKm: 400, domains: ['space'] }, site, near, ['air'])).toBe(false);
    const overheadGps = { lon: 0, lat: 55, altM: 20_200_000 };
    expect(canDetect({ rangeKm: 4800, domains: ['space'] }, site, overheadGps, ['space'])).toBe(false);
    const iss = { lon: 5, lat: 55, altM: 415_000 };
    expect(canDetect({ rangeKm: 4800, domains: ['space'] }, site, iss, ['space'])).toBe(true);
    expect(domainsOf(true, 0)).toEqual(['surface']);
    expect(domainsOf(false, 30)).toEqual(['air']);
    expect(domainsOf(false, 400_000)).toEqual(['space']);
    expect(domainsOf(false, 5000, true)).toEqual(['air']);
    expect(domainsOf(false, 50_000, true)).toEqual(['air', 'boost']);
    expect(domainsOf(false, 150_000, true)).toEqual(['space', 'boost']);
  });
});

describe('routes', () => {
  it('times waypoints from distance and speed', () => {
    const w = route(
      [
        [0, 50, 0],
        [0, 51, 0],
      ],
      111.19,
      -100,
    );
    expect(w[0]?.t).toBe(-100);
    expect(w[1]?.t).toBeCloseTo(-100 + 3600, 0);
  });

  it('flies a racetrack back and forth for the whole scenario', () => {
    const w = racetrack([0, 50, 9000], [0, 51, 9000], 111.19, 10000);
    expect(w.at(-1)?.t).toBeGreaterThanOrEqual(10000);
    expect(w[1]?.lat).toBe(51);
    expect(w[2]?.lat).toBe(50);
  });
});

describe('satellites', () => {
  const tles = parseTles(tleText);

  it('reads the three-line format', () => {
    expect(tles[0]?.name).toBe('ISS (ZARYA)');
    expect(tles.length).toBeGreaterThan(20);
    expect(parseTles('junk\n')).toEqual([]);
  });

  it('places the ISS about 400 km up and GPS about 20,000 km up', () => {
    const at = new Date('2026-12-21T06:29:00Z');
    const iss = satellitePosition(tles[0] as never, at);
    expect(iss?.altM).toBeGreaterThan(380_000);
    expect(iss?.altM).toBeLessThan(440_000);
    // The pass the first scenario is timed for: over southern England.
    expect(distanceKm([iss?.lon ?? 0, iss?.lat ?? 0], [-1, 51.8])).toBeLessThan(150);
    const gps = tles.find((t) => t.name.startsWith('GPS'));
    expect(satellitePosition(gps as never, at)?.altM).toBeGreaterThan(19_000_000);
  });
});

const plane = (id: string, altM: number, extra: Partial<Vehicle> = {}): Vehicle => ({
  id,
  callsign: id,
  kind: 'fighter',
  affiliation: 'unknown',
  motion: {
    type: 'route',
    waypoints: route(
      [
        [0, 60, altM],
        [0, 55, altM],
      ],
      900,
    ),
  },
  ...extra,
});

const radarAt = (id: string, lat: number) => ({
  id,
  name: id,
  kind: 'air-surveillance' as const,
  spec: { rangeKm: 400, domains: ['air' as const, 'surface' as const] },
  mount: { type: 'fixed' as const, lon: 0, lat, altM: 100 },
  source: 'test',
});

const scenario = (vehicles: readonly Vehicle[], sensors: Scenario['sensors']): Scenario => ({
  id: 't',
  title: 't',
  brief: '',
  epoch: '2026-12-21T06:20:00Z',
  durationS: 2400,
  vehicles,
  sensors,
});

describe('engine', () => {
  it('moves vehicles along their routes and hides them outside it', () => {
    const v = plane('a', 10000);
    expect(vehiclePosition(v, -1, 0)).toBeNull();
    expect(vehiclePosition(v, 0, 0)?.lat).toBeCloseTo(60, 6);
    expect(headingAt(v, 100, 0)).toBeCloseTo(180, 0);
  });

  it('sees a high flyer long before a low one: the radar horizon', () => {
    const s = scenario([plane('high', 10000), plane('low', 30)], [radarAt('coast', 55)]);
    const first = firstDetections(s);
    const high = first.get('high');
    const low = first.get('low');
    expect(high).not.toBeNull();
    expect(low).not.toBeNull();
    // About 400 km out versus about 63 km out, at 900 km/h: roughly 22 minutes' difference.
    expect((low?.t ?? 0) - (high?.t ?? 0)).toBeGreaterThan(20 * 60);
  });

  it('lets an airborne radar see over the horizon, but never report its own aircraft', () => {
    const aew: Vehicle = {
      id: 'aew',
      callsign: 'AEW',
      kind: 'aew',
      affiliation: 'friendly',
      motion: { type: 'route', waypoints: racetrack([0, 56, 9000], [0.5, 56, 9000], 650, 2400) },
    };
    const sensors = [
      radarAt('coast', 55),
      {
        id: 'aew-radar',
        name: 'AEW radar',
        kind: 'airborne' as const,
        spec: { rangeKm: 600, domains: ['air' as const] },
        mount: { type: 'vehicle' as const, vehicleId: 'aew', mastM: 0 },
        source: 'test',
      },
    ];
    const s = scenario([plane('low', 30), aew], sensors);
    expect(firstDetections(s).get('low')?.sensorId).toBe('aew-radar');
    expect(frameAt(s, 0).contacts.find((c) => c.vehicle.id === 'aew')?.seenBy).toEqual(['coast']);
    const ground = scenario([plane('low', 30)], [radarAt('coast', 55)]);
    expect(
      (firstDetections(ground).get('low')?.t ?? 0) - (firstDetections(s).get('low')?.t ?? 0),
    ).toBeGreaterThan(15 * 60);
  });

  it('reports never seen as null', () => {
    const s = scenario([plane('far', 30)], [radarAt('south', 40)]);
    expect(firstDetections(s).get('far')).toBeNull();
  });
});
