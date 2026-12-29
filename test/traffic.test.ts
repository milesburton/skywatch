import { describe, expect, it } from 'vitest';
import adsb from '../public/samples/adsb.json';
import ais from '../public/samples/ais.json';
import { EUROPE_SENSORS } from '../src/data/europe.ts';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { frameAt } from '../src/sim/engine.ts';
import { canDetect } from '../src/sim/radar.ts';
import { parseSample, radarCover, type TrafficSample, targetsAt, withCover } from '../src/sim/traffic.ts';
import { coverText, DOT_LIMIT, densityCells, type Mark, markNear, markText } from '../src/view/traffic.ts';

const sample: TrafficSample = {
  title: 't',
  attribution: 'a',
  stepS: 60,
  tracks: [
    {
      id: 'x',
      kind: 'aircraft',
      from: 1,
      points: [
        [0, 50, 1000],
        [1, 51, 2000],
      ],
    },
  ],
};

const europe = frameAt(SCENARIOS.find((s) => s.id === '07') ?? (SCENARIOS[0] as never), 0).sensors;

describe('traffic sample', () => {
  it('reads the recorded ship sample, which holds no identities', () => {
    const parsed = parseSample(ais);
    expect(parsed?.tracks.length).toBe(ais.tracks.length);
    expect(ais.tracks.length).toBeGreaterThan(100);
    expect(ais.tracks.every((t) => /^ship-\d+$/.test(t.id))).toBe(true);
    expect(Object.keys(ais.tracks[0] ?? {}).sort()).toEqual(['from', 'id', 'kind', 'points']);
  });

  it('reads the recorded aircraft sample, which holds no identities', () => {
    expect(parseSample(adsb)?.tracks.length).toBe(adsb.tracks.length);
    expect(adsb.tracks.length).toBeGreaterThan(1000);
    expect(adsb.tracks.every((t) => /^air-\d+$/.test(t.id))).toBe(true);
    expect(Object.keys(adsb.tracks[0] ?? {}).sort()).toEqual(['from', 'id', 'kind', 'points']);
  });

  it('rejects what is not a sample and drops bad tracks', () => {
    expect(parseSample(null)).toBeNull();
    expect(parseSample({ title: 't', attribution: 'a', stepS: 0, tracks: [] })).toBeNull();
    const bad = {
      ...sample,
      tracks: [...sample.tracks, { id: 'y', kind: 'ship', from: 0, points: [[1, 200, 0]] }],
    };
    expect(parseSample(bad)?.tracks).toHaveLength(1);
  });

  it('interpolates between points and is absent outside them', () => {
    expect(targetsAt(sample, 90)).toEqual([{ id: 'x', kind: 'aircraft', lon: 0.5, lat: 50.5, altM: 1500 }]);
    expect(targetsAt(sample, 0)).toHaveLength(0);
    expect(targetsAt(sample, 121)).toHaveLength(0);
  });
});

describe('radar cover', () => {
  it('agrees with checking every radar', () => {
    expect(EUROPE_SENSORS.length).toBeGreaterThan(300);
    for (const altM of [30, 10_000]) {
      const covered = radarCover(europe, altM, 'air');
      for (let lon = -25; lon <= 60; lon += 1.7)
        for (let lat = 34; lat <= 72; lat += 1.3) {
          const brute = europe.some((s) => canDetect(s.sensor.spec, s.position, { lon, lat, altM }, ['air']));
          expect(covered(lon, lat), `${lon},${lat} at ${altM}`).toBe(brute);
        }
    }
  });

  it('covers more aircraft high up than low down', () => {
    const targets = Array.from({ length: 200 }, (_, i) => ({
      id: `${i}`,
      kind: 'aircraft' as const,
      lon: -15 + (i % 20) * 3,
      lat: 37 + Math.floor(i / 20) * 3,
      altM: 0,
    }));
    const share = (altM: number): number => withCover(targets, europe, altM).filter((t) => t.covered).length;
    expect(share(10_000)).toBeGreaterThan(share(30));
  });
});

const mark = (x: number, covered: boolean): Mark => ({
  x,
  y: 0,
  target: { id: `${x}`, kind: 'ship', lon: 0, lat: 0, altM: 0, covered },
});

describe('traffic drawing', () => {
  it('counts targets into shading cells', () => {
    expect(densityCells([mark(1, true), mark(2, false), mark(100, true)])).toEqual([
      { x: 0, y: 0, count: 2, covered: 1 },
      { x: 98, y: 0, count: 1, covered: 1 },
    ]);
  });

  it('names the nearest dot, and nothing while shading', () => {
    const near = markNear([mark(1, true), mark(5, false)], 4, 0);
    expect(near && markText(near)).toBe('Ship · outside radar cover');
    expect(markNear([mark(1, true)], 50, 0)).toBeNull();
    const crowd = Array.from({ length: DOT_LIMIT + 1 }, () => mark(1, true));
    expect(markNear(crowd, 1, 0)).toBeNull();
  });

  it('states the share inside cover', () => {
    expect(coverText([mark(1, true).target, mark(2, false).target], '30 m')).toBe(
      "Inside this scenario's radar cover: 50% of 2 ships, at mast height.",
    );
    expect(coverText([], '30 m')).toBe('No recorded traffic at this moment.');
  });
});
