import { describe, expect, it } from 'vitest';
import {
  type AisUse,
  buildScenario,
  type CustomScenario,
  type CustomTrack,
  decodeCustom,
  encodeCustom,
  LIMITS,
  pointsNeeded,
  voyageOf,
} from '../src/data/custom.ts';
import { BACKDROP_RADARS } from '../src/data/europe.ts';
import { EARLY_WARNING_SATELLITE, FIXED_SENSORS } from '../src/data/sensors.ts';
import { firstDetections, frameAt } from '../src/sim/engine.ts';
import { shipText } from '../src/view/summary.ts';
import { drawingHint, trackText } from '../src/writer.ts';

const written: CustomScenario = {
  title: 'North Sea test',
  brief: 'A low track and a high one — which is seen first?',
  tracks: [
    {
      type: 'low',
      affiliation: 'unknown',
      altM: 30,
      speedKmh: 880,
      points: [
        [3.5, 61.8],
        [-1.95, 57.3],
      ],
    },
    {
      type: 'aircraft',
      affiliation: 'unknown',
      altM: 10_000,
      speedKmh: 800,
      points: [
        [4, 62],
        [0, 60],
        [-2, 58],
      ],
    },
    {
      type: 'ballistic',
      affiliation: 'unknown',
      altM: 0,
      speedKmh: 800,
      points: [
        [40, 64],
        [-1.5, 52.5],
      ],
    },
  ],
};

describe('scenarios you write', () => {
  it('round-trip through the link, including non-ASCII text', () => {
    expect(decodeCustom(encodeCustom(written))).toEqual(written);
    expect(encodeCustom(written)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('read nothing from a missing or broken link, and never throw', () => {
    expect(decodeCustom(null)).toBeNull();
    expect(decodeCustom('%%%')).toBeNull();
    expect(decodeCustom(btoa('"just a string"'))).toBeNull();
  });

  it('check every field coming back in', () => {
    const hostile = btoa(
      JSON.stringify({
        t: 'x'.repeat(500),
        b: 42,
        k: [
          ['l', 'u', 99_999, -5, [[1, 2], [3, 4], 'bad', [999, 1]]],
          [
            'z',
            'u',
            10,
            10,
            [
              [1, 2],
              [3, 4],
            ],
          ],
          [
            'b',
            'u',
            0,
            0,
            [
              [1, 2],
              [3, 4],
              [5, 6],
            ],
          ],
          ['a', 'u', 100, 100, [[1, 2]]],
          ...Array(20).fill([
            's',
            'c',
            0,
            30,
            [
              [0, 50],
              [1, 50],
            ],
          ]),
        ],
      }),
    );
    const c = decodeCustom(hostile);
    expect(c?.title).toHaveLength(LIMITS.title);
    expect(c?.brief).toBe('');
    expect(c?.tracks).toHaveLength(LIMITS.tracks);
    expect(c?.tracks[0]).toEqual({
      type: 'low',
      affiliation: 'unknown',
      altM: 20_000,
      speedKmh: 5,
      points: [
        [1, 2],
        [3, 4],
      ],
    });
    expect(c?.tracks[1]?.type).toBe('ballistic');
    expect(c?.tracks[1]?.points).toHaveLength(2);
  });

  it('build a runnable scenario against the built-in radars', () => {
    const s = buildScenario(written);
    expect(s.title).toBe('North Sea test');
    expect(s.sensors).toEqual([...FIXED_SENSORS, EARLY_WARNING_SATELLITE, ...BACKDROP_RADARS]);
    expect(s.vehicles.map((v) => v.callsign)).toEqual(['TRK 1001', 'TRK 1002', 'TRK 1003']);
    expect(s.vehicles[2]?.motion.type).toBe('ballistic');
    const lastRoute = Math.max(
      ...s.vehicles.flatMap((v) => (v.motion.type === 'route' ? [v.motion.waypoints.at(-1)?.t ?? 0] : [])),
    );
    expect(s.durationS).toBeGreaterThan(lastRoute);
    const first = firstDetections(s);
    // The high track is seen long before the low one: the lesson of scenario 02, written by hand.
    expect((first.get('custom-1')?.t ?? Infinity) - (first.get('custom-2')?.t ?? 0)).toBeGreaterThan(5 * 60);
  });

  it('give an empty scenario sensible defaults', () => {
    const s = buildScenario({ title: '  ', brief: '', tracks: [] });
    expect(s.title).toBe('Your scenario');
    expect(s.vehicles).toEqual([]);
    expect(s.durationS).toBe(600);
  });
});

describe('drawing a track', () => {
  it('adds points, and finishes a ballistic track at its target', async () => {
    const { addPoint } = await import('../src/writer.ts');
    const low = {
      type: 'low' as const,
      affiliation: 'unknown' as const,
      altM: 30,
      speedKmh: 880,
      points: [],
    };
    const one = addPoint(low, [1, 60]);
    expect(one).toEqual({ draft: { ...low, points: [[1, 60]] }, finished: false });
    expect(addPoint(one.draft, [0, 58]).finished).toBe(false);
    const missile = { ...low, type: 'ballistic' as const };
    const launch = addPoint(missile, [40, 64]);
    expect(launch.finished).toBe(false);
    const target = addPoint(launch.draft, [-1.5, 52.5]);
    expect(target.finished).toBe(true);
    expect(target.draft.points).toHaveLength(2);
  });
});

describe('ships you write', () => {
  // Out from the Humber into the middle of the North Sea.
  const voyage = (
    ais: AisUse,
    points: CustomTrack['points'] = [
      [0.6, 53.7],
      [0.8, 53.8],
      [3.2, 55.6],
    ],
  ) =>
    ({
      type: 'ship',
      affiliation: 'civil',
      altM: 0,
      speedKmh: 30,
      points,
      ship: { shipClass: 'tanker', ais },
    }) as const satisfies CustomTrack;
  const run = (t: CustomTrack) => buildScenario({ title: '', brief: '', tracks: [t] });
  const link = (k: unknown) => decodeCustom(btoa(JSON.stringify({ t: '', b: '', k: [k] })))?.tracks[0];
  const twoPoints = [
    [0, 55],
    [1, 55],
  ];

  it('keep their class and AIS through the link', () => {
    for (const ais of ['on', 'off', 'dark'] as const) {
      const c = { title: '', brief: '', tracks: [voyage(ais)] };
      expect(decodeCustom(encodeCustom(c))).toEqual(c);
    }
  });

  it('read older links as ships without AIS, and check what they are given', () => {
    const plain = { shipClass: 'cargo', ais: 'off' };
    expect(link(['s', 'c', 0, 30, twoPoints])?.ship).toEqual(plain);
    expect(link(['s', 'c', 0, 30, twoPoints, 'zz'])?.ship).toEqual(plain);
    expect(link(['s', 'c', 0, 30, twoPoints, { a: 1 }])?.ship).toEqual(plain);
    // Two points leave nowhere to go once dark.
    expect(link(['s', 'c', 0, 30, twoPoints, 'td'])?.ship).toEqual({ shipClass: 'tanker', ais: 'on' });
    expect(link(['a', 'c', 0, 30, twoPoints, 't1'])).not.toHaveProperty('ship');
  });

  it('are heard by AIS stations until they go dark, and then only radar can find them', () => {
    const t = voyage('dark');
    const s = run(t);
    const off = voyageOf(t).darkT ?? Number.NaN;
    const heard = (at: number) =>
      frameAt(s, at).contacts[0]?.seenBy.some((id) => id.startsWith('ais-')) ?? false;
    expect(heard(off - 60)).toBe(true);
    expect(heard(off + 60)).toBe(false);
    const always = run(voyage('on'));
    expect(frameAt(always, off + 60).contacts[0]?.seenBy.some((id) => id.startsWith('ais-'))).toBe(true);
    // Far enough out, nothing sees it at all.
    expect(frameAt(s, voyageOf(t).endT - 60).contacts[0]?.seenBy).toEqual([]);

    const v = s.vehicles[0];
    if (!v) throw new Error('no ship');
    expect(shipText(v, off - 60, 0, { firstT: 0, isHeard: true })).toMatch(/^Tanker · MMSI 199\d{6} · /);
    expect(shipText(v, off + 60, 0, { firstT: 0, isHeard: false })).toMatch(
      /^Tanker · MMSI 199\d{6} · AIS off since T\+/,
    );
  });

  it('get up to twelve hours, and AIS stations; other scenarios keep to three without them', () => {
    const long = voyage('on', [
      [0, 54],
      [8, 56],
      [-3, 60],
    ]);
    expect(run(long).durationS).toBe(12 * 3600);
    expect(voyageOf(long).isCut).toBe(true);
    expect(trackText(long)).toContain('too far to finish');
    expect(run(voyage('off')).sensors.some((x) => x.kind === 'ais')).toBe(true);
    const slow = run({
      type: 'aircraft',
      affiliation: 'civil',
      altM: 3000,
      speedKmh: 30,
      points: long.points,
    });
    expect(slow.durationS).toBe(3 * 3600);
    expect(slow.sensors.some((x) => x.kind === 'ais')).toBe(false);
  });

  it('say what to click next', () => {
    const at = (n: number) => drawingHint({ ...voyage('dark'), points: voyage('dark').points.slice(0, n) });
    expect([at(0), at(1), at(2)].map((x) => x.split(' ').slice(0, 5).join(' '))).toEqual([
      'Click where the ship sets',
      'Click where its AIS goes',
      'Click where it goes next,',
    ]);
    expect(at(3)).toContain('Finish track');
    expect(pointsNeeded(voyage('dark'))).toBe(3);
    expect(pointsNeeded(voyage('on'))).toBe(2);
    expect(trackText(voyage('dark'))).toMatch(/^tanker · 30 km\/h · AIS off at T\+/);
  });
});
