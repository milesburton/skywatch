import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { FIXED_SENSORS } from '../src/data/sensors.ts';
import { detectionLog, firstDetections, frameAt } from '../src/sim/engine.ts';
import { togglePlay } from '../src/view/playback.ts';
import { profileOf, profileVehicle } from '../src/view/profile.ts';
import { altitudeText, clock, trackRows, utc } from '../src/view/summary.ts';
import { projectionFor, resetView, zoomAt } from '../src/view/viewport.ts';

const view = { width: 1200, height: 800, zoom: 1, panX: 0, panY: 0 };

describe('viewport', () => {
  it('frames the UK inside the canvas', () => {
    const p = projectionFor(view);
    const [x, y] = p([-2, 54]) ?? [0, 0];
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(1200);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(800);
  });

  it('zooms about the cursor, keeping the point under it still', () => {
    const before = projectionFor(view).invert?.([300, 200]);
    const after = projectionFor(zoomAt(view, 2, 300, 200)).invert?.([300, 200]);
    expect(after?.[0]).toBeCloseTo(before?.[0] ?? 0, 6);
    expect(after?.[1]).toBeCloseTo(before?.[1] ?? 0, 6);
    expect(zoomAt(view, 1000, 0, 0).zoom).toBe(12);
  });

  it('goes back to the scenario framing, keeping the canvas size', () => {
    const moved = { ...zoomAt(view, 3, 300, 200), panX: 500 };
    expect(resetView(moved)).toEqual(view);
  });
});

describe('play button', () => {
  it('pauses and resumes where it is', () => {
    expect(togglePlay({ playing: true, t: 40 }, 600)).toEqual({ playing: false, t: 40 });
    expect(togglePlay({ playing: false, t: 40 }, 600)).toEqual({ playing: true, t: 40 });
  });

  it('starts again from the beginning at the end', () => {
    expect(togglePlay({ playing: false, t: 600 }, 600)).toEqual({ playing: true, t: 0 });
  });
});

describe('panel text', () => {
  it('formats time and altitude', () => {
    expect(clock(65)).toBe('T+01:05');
    expect(clock(3725)).toBe('T+1:02:05');
    expect(utc('2026-12-21T06:20:00Z', 90)).toBe('06:21:30Z');
    expect(altitudeText(30)).toBe('30 m');
    expect(altitudeText(10000)).toBe('10,000 m');
    expect(altitudeText(415_000)).toBe('415 km');
  });

  it('lists unknown tracks first, with their warning time', () => {
    const s = SCENARIOS[1];
    if (!s) throw new Error('no scenario 02');
    const rows = trackRows(s, frameAt(s, 600), firstDetections(s), new Map());
    expect(rows[0]?.affiliation).toBe('unknown');
    const low = rows.find((r) => r.id === 'trk7701');
    expect(low?.warning).toMatch(/min warning before arrival/);
    expect(low?.firstSeen).toMatch(/AEW 1/);
  });

  it('keeps the moment a track is first seen to itself until it happens', () => {
    const s = SCENARIOS.find((x) => x.id === '06');
    if (!s) throw new Error('no scenario 06');
    const first = firstDetections(s);
    const id = s.vehicles.find((v) => v.callsign === 'BALTIC TERN')?.id ?? '';
    const seenT = first.get(id)?.t ?? Number.NaN;
    const lineAt = (t: number) =>
      trackRows(s, frameAt(s, t), first, new Map()).find((r) => r.id === id)?.firstSeen;
    expect(lineAt(seenT - 60)).toBe('Not yet seen');
    expect(lineAt(seenT)).toMatch(/^First seen T\+36:10 by AIS Ventspils/);
    expect(lineAt(seenT + 3600)).toBe(lineAt(seenT));
  });

  it('never says a track in view is not yet seen, even between checks of the log', () => {
    const s = SCENARIOS.find((x) => x.id === '06');
    if (!s) throw new Error('no scenario 06');
    const first = firstDetections(s);
    for (let t = 2160; t <= 2180; t += 1)
      for (const r of trackRows(s, frameAt(s, t), first, new Map()))
        if (r.seenBy.length > 0) expect(r.firstSeen).not.toBe('Not yet seen');
  });
});

describe('scenarios', () => {
  it('have well-formed routes and sensors on the map', () => {
    for (const s of SCENARIOS) {
      for (const v of s.vehicles) {
        if (v.motion.type !== 'route') continue;
        const ts = v.motion.waypoints.map((w) => w.t);
        expect(ts).toEqual([...ts].sort((a, b) => a - b));
      }
      const ids = new Set(s.vehicles.map((v) => v.id));
      expect(ids.size).toBe(s.vehicles.length);
      for (const sensor of s.sensors) {
        if (sensor.mount.type === 'vehicle') expect(ids.has(sensor.mount.vehicleId)).toBe(true);
      }
    }
    for (const sensor of FIXED_SENSORS) {
      if (sensor.mount.type !== 'fixed') continue;
      expect(sensor.mount.lat).toBeGreaterThan(45);
      expect(sensor.mount.lat).toBeLessThan(62);
    }
  });

  it('teaches the lesson of scenario 02: without the airborne radar, the low track is seen much later', () => {
    const s = SCENARIOS[1];
    if (!s) throw new Error('no scenario 02');
    const withAew = firstDetections(s).get('trk7701');
    const without = firstDetections({ ...s, sensors: s.sensors.filter((x) => x.kind !== 'airborne') }).get(
      'trk7701',
    );
    expect(withAew).not.toBeNull();
    expect((without?.t ?? Number.POSITIVE_INFINITY) - (withAew?.t ?? 0)).toBeGreaterThan(10 * 60);
  });

  it('teaches the lesson of scenario 03: the infrared satellite sees the launch, ground radars only the end', () => {
    const s = SCENARIOS[2];
    if (!s) throw new Error('no scenario 03');
    const seen = detectionLog(s).get('trk9901');
    const ir = seen?.get('ir-sat') ?? Number.POSITIVE_INFINITY;
    const fylingdales = seen?.get('fylingdales') ?? Number.POSITIVE_INFINITY;
    const ground = Math.min(
      ...[...(seen ?? [])].filter(([id]) => id !== 'ir-sat' && id !== 'fylingdales').map(([, t]) => t),
    );
    expect(ir - 60).toBeLessThan(60);
    expect(fylingdales).toBeGreaterThan(ir);
    expect(ground - fylingdales).toBeGreaterThan(8 * 60);
    const without = firstDetections({ ...s, sensors: s.sensors.filter((x) => x.kind !== 'infrared') });
    expect((without.get('trk9901')?.t ?? 0) - ir).toBeGreaterThan(2 * 60);
  });

  it('charts the ballistic flight with its three phases and detections', () => {
    const s = SCENARIOS[2];
    if (!s) throw new Error('no scenario 03');
    const v = profileVehicle(s, null);
    expect(v?.id).toBe('trk9901');
    if (!v) return;
    const p = profileOf(s, v, detectionLog(s));
    expect(p.bands.map((b) => b.phase)).toEqual(['boost', 'midcourse', 'reentry']);
    expect(p.detections[0]?.names).toEqual(['Early-warning satellite (infrared, notional)']);
    expect(profileVehicle(SCENARIOS[0] ?? s, null)).toBeNull();
  });
});

describe('label placement', () => {
  const label = (text: string, x: number, priority: number, optional = false) => ({
    text,
    x,
    y: 100,
    gap: 10,
    w: 80,
    h: 18,
    priority,
    optional,
  });

  it('moves a label that would cover another, best spot to the most important', async () => {
    const { placeLabels, overlaps } = await import('../src/view/labels.ts');
    const placed = placeLabels([label('B', 105, 1), label('A', 100, 0)]);
    expect(placed.map((p) => p.text)).toEqual(['A', 'B']);
    expect(placed[0]?.box.x).toBe(110);
    expect(
      overlaps(placed[0]?.box ?? { x: 0, y: 0, w: 0, h: 0 }, placed[1]?.box ?? { x: 0, y: 0, w: 0, h: 0 }),
    ).toBe(false);
  });

  it('keeps labels on the canvas when there is room', async () => {
    const { placeLabels } = await import('../src/view/labels.ts');
    const [placed] = placeLabels([label('edge', 190, 0)], { x: 0, y: 0, w: 200, h: 200 });
    expect((placed?.box.x ?? 0) + (placed?.box.w ?? 0)).toBeLessThanOrEqual(200);
  });

  it('drops optional labels with nowhere to go', async () => {
    const { placeLabels } = await import('../src/view/labels.ts');
    const crowd = Array.from({ length: 8 }, (_, i) => label(`T${i}`, 100, 0));
    const placed = placeLabels([...crowd, label('site', 100, 5, true)]);
    expect(placed.some((p) => p.text === 'site')).toBe(false);
    expect(placed.filter((p) => p.text.startsWith('T'))).toHaveLength(8);
  });
});
