import { describe, expect, it } from 'vitest';
import {
  ADSB_RECEIVERS,
  AIS_STATIONS,
  decodeLayers,
  EUROPE_BOUNDS,
  EUROPE_RADARS,
  EUROPE_SENSORS,
  hiddenIds,
  layerOf,
  sensorsNear,
} from '../src/data/europe.ts';
import { SCENARIOS } from '../src/data/scenarios.ts';
import {
  broadcastOf,
  detectionLog,
  firstDetections,
  firstFromLog,
  firstHeard,
  frameAt,
  speedKmhAt,
} from '../src/sim/engine.ts';
import type { Scenario, Sensor, Vehicle } from '../src/sim/model.ts';
import { AIS_RANGE_KM, domainsOf } from '../src/sim/radar.ts';
import { route } from '../src/sim/route.ts';
import { seenText, shipText, trackRows } from '../src/view/summary.ts';

const ship = (id: string, mmsi: string | null, lon0: number): Vehicle => ({
  id,
  callsign: id,
  kind: 'ship',
  affiliation: 'civil',
  // Steaming due west from lon0 along 55° N at 30 km/h.
  motion: {
    type: 'route',
    waypoints: route(
      [
        [lon0, 55, 0],
        [lon0 - 3, 55, 0],
      ],
      30,
    ),
  },
  ship: { shipClass: 'cargo', ais: mmsi ? { mmsi } : null },
});

const fixed = (id: string, kind: Sensor['kind'], spec: Sensor['spec'], altM: number): Sensor => ({
  id,
  name: id,
  kind,
  spec,
  mount: { type: 'fixed', lon: 0, lat: 55, altM },
  source: 'test',
});

const aisStation = fixed('ais', 'ais', { rangeKm: AIS_RANGE_KM, domains: ['ais'] }, 200);
const coastRadar = fixed('radar', 'coastal', { rangeKm: 80, domains: ['surface'] }, 60);

const test = (vehicles: readonly Vehicle[], sensors: readonly Sensor[]): Scenario => ({
  id: 't',
  title: 't',
  brief: '',
  epoch: '2026-12-21T08:00:00Z',
  durationS: 4 * 3600,
  vehicles,
  sensors,
});

const byId = (id: string): Scenario => {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) throw new Error(`no scenario ${id}`);
  return s;
};

describe('broadcasts', () => {
  it('airliners send ADS-B, ships with AIS send AIS, and nothing else sends anything', () => {
    expect(broadcastOf(ship('a', '199000001', 2), 0)).toBe('ais');
    expect(broadcastOf(ship('b', null, 2), 0)).toBeNull();
    const liner = { ...ship('c', null, 2), kind: 'airliner' as const, ship: undefined };
    expect(broadcastOf(liner, 0)).toBe('ads-b');
    expect(broadcastOf({ ...liner, adsb: false }, 0)).toBeNull();
    expect(broadcastOf({ ...liner, kind: 'fighter' as const }, 0)).toBeNull();
    expect(domainsOf(true, 0, false, 'ais')).toEqual(['surface', 'ais']);
    expect(domainsOf(false, 11000, false, 'ads-b')).toEqual(['air', 'ads-b']);
  });

  it('an AIS station hears a ship about 40 nautical miles out, further than a coastal radar sees it', () => {
    const s = test([ship('on', '199000001', 2.5)], [aisStation, coastRadar]);
    const log = detectionLog(s).get('on');
    const heard = log?.get('ais') ?? Number.POSITIVE_INFINITY;
    const seen = log?.get('radar') ?? Number.POSITIVE_INFINITY;
    // 2.5° of longitude at 55° N is about 160 km; heard at about 74 km, seen at about 50 km.
    const kmAt = (t: number) => 160 - (30 * t) / 3600;
    expect(kmAt(heard)).toBeCloseTo(AIS_RANGE_KM, -1);
    expect(kmAt(seen)).toBeGreaterThan(40);
    expect(kmAt(seen)).toBeLessThan(60);
    expect(seen - heard).toBeGreaterThan(30 * 60);
  });

  it('a ship with AIS off is never heard, only seen by radar', () => {
    const s = test([ship('dark', null, 2.5)], [aisStation, coastRadar]);
    const log = detectionLog(s).get('dark');
    expect(log?.has('ais')).toBe(false);
    expect(log?.has('radar')).toBe(true);
  });

  it('gives a ship its course and speed, and says when its AIS is off', () => {
    const v = ship('on', '199000001', 2.5);
    expect(speedKmhAt(v, 600, 0)).toBeCloseTo(30, 0);
    // A great circle heading west from 55° N starts just north of west.
    const now = { firstT: 300, isHeard: true };
    expect(shipText(v, 600, 0, now)).toMatch(/^Cargo · MMSI 199000001 · 27[01]° · 16.2 kn$/);
    expect(shipText(ship('dark', null, 2.5), 600, 0, { firstT: undefined, isHeard: false })).toMatch(
      /AIS off/,
    );
    expect(seenText(['A', 'B'])).toBe('Seen by A, B');
    expect(seenText(['A', 'B', 'C', 'D', 'E'])).toBe('Seen by A, B, C and 2 more');
  });
});

describe('what AIS has told anyone', () => {
  const identities = (s: Scenario, id: string) => {
    const log = detectionLog(s);
    const heard = firstHeard(s, log);
    const at = (t: number) =>
      trackRows(s, frameAt(s, t), firstFromLog(log), heard).find((r) => r.id === id)?.identity;
    return { at, heardT: heard.get(id) };
  };

  it('is nothing until a station hears a ship, then its number, then its course while in range', () => {
    // Past the station from 160 km out on one side to 160 km on the other.
    const passing = ship('on', '199000001', 2.5);
    const through: Vehicle = {
      ...passing,
      motion: {
        type: 'route',
        waypoints: route(
          [
            [2.5, 55, 0],
            [-2.5, 55, 0],
          ],
          120,
        ),
      },
    };
    const { at, heardT = Number.NaN } = identities(test([through], [aisStation, coastRadar]), 'on');
    expect(at(heardT - 60)).toBe('Cargo · AIS on, but no station has heard it yet');
    expect(at(heardT + 60)).toMatch(/^Cargo · MMSI 199000001 · \d{3}° · 64.8 kn$/);
    expect(at(9000)).toBe('Cargo · MMSI 199000001 · out of AIS range now');
  });

  it('is not learnt from radar', () => {
    const { at, heardT } = identities(test([ship('on', '199000001', 0.3)], [coastRadar]), 'on');
    expect(heardT).toBeUndefined();
    expect(at(600)).toMatch(/no station has heard it yet$/);
  });

  it('keeps the number of a ship that goes dark only if it was heard first', () => {
    const v = ship('dark', '199000001', 0.3);
    const dark: Vehicle = {
      ...v,
      ship: { shipClass: 'tanker', ais: { mmsi: '199000001', offT: 1200 } },
    };
    expect(identities(test([dark], [aisStation]), 'dark').at(1800)).toBe(
      'Tanker · MMSI 199000001 · AIS off since T+20:00: radar only from then on',
    );
    expect(identities(test([dark], [coastRadar]), 'dark').at(1800)).toBe(
      'Tanker · AIS off since T+20:00: radar only, not identified',
    );
  });

  it('in scenario 06, names BALTIC TERN only once Ventspils hears it', () => {
    const s = byId('06');
    const tern = s.vehicles.find((x) => x.callsign === 'BALTIC TERN');
    const { at, heardT = Number.NaN } = identities(s, tern?.id ?? '');
    expect(heardT).toBeGreaterThan(30 * 60);
    expect(at(heardT - 60)).not.toMatch(/MMSI/);
    expect(at(heardT + 60)).toMatch(/MMSI 199/);
  });
});

describe('Europe-wide sensors', () => {
  it('are notional apart from civil radars, labelled so, inside the map and uniquely named', () => {
    // Civil radars are real and checked in civil.test.ts.
    const continental = [...EUROPE_RADARS, ...ADSB_RECEIVERS, ...AIS_STATIONS].filter(
      (s) => !s.id.startsWith('civ-'),
    );
    expect(continental.length).toBeGreaterThan(250);
    for (const s of continental) {
      expect(s.name).toMatch(/\(notional\)$/);
      expect(s.source).toMatch(/^Notional/);
      if (s.mount.type !== 'fixed') throw new Error('fixed only');
      expect(s.mount.lon).toBeGreaterThanOrEqual(EUROPE_BOUNDS.west);
      expect(s.mount.lon).toBeLessThanOrEqual(EUROPE_BOUNDS.east);
      expect(s.mount.lat).toBeGreaterThanOrEqual(EUROPE_BOUNDS.south);
      expect(s.mount.lat).toBeLessThanOrEqual(EUROPE_BOUNDS.north);
    }
    expect(new Set(EUROPE_SENSORS.map((s) => s.id)).size).toBe(EUROPE_SENSORS.length);
  });

  it('reach Russia, Ukraine, Belarus, Turkey and the Black Sea in every layer', () => {
    const has = (sensors: readonly Sensor[], prefix: string) => sensors.some((s) => s.id.includes(prefix));
    for (const prefix of ['ru-', 'ua-', 'by-', 'tr-']) expect(has(EUROPE_RADARS, prefix)).toBe(true);
    for (const id of ['ab-moscow', 'ab-kyiv', 'ab-minsk', 'ab-ankara'])
      expect(has(ADSB_RECEIVERS, id)).toBe(true);
    for (const id of ['ais-odesa', 'ais-novorossiysk', 'ais-varna', 'ais-batumi']) {
      expect(has(AIS_STATIONS, id)).toBe(true);
    }
  });

  it('sorts sensors into layers, hides whole layers, and reads layers from a link', () => {
    expect(layerOf(ADSB_RECEIVERS[0] as Sensor)).toBe('ads-b');
    expect(layerOf(AIS_STATIONS[0] as Sensor)).toBe('ais');
    expect(layerOf(EUROPE_RADARS[0] as Sensor)).toBe('radar');
    const hidden = hiddenIds(EUROPE_SENSORS, new Set(['ais']));
    expect(hidden.size).toBe(AIS_STATIONS.length);
    expect([...decodeLayers('ais, ads-b,junk')].sort()).toEqual(['ads-b', 'ais']);
    expect(decodeLayers(null).size).toBe(0);
    const baltic = sensorsNear(EUROPE_SENSORS, { west: 9, south: 53.5, east: 31, north: 61.5 });
    expect(baltic.some((s) => s.id === 'ais-gotland')).toBe(true);
    expect(baltic.some((s) => s.id === 'ais-lisbon')).toBe(false);
  });
});

describe('scenario 06: Baltic shipping', () => {
  const s = byId('06');

  it('teaches its lesson: with AIS off, the tanker is seen much later, by radar only, and never identified', () => {
    const dark = detectionLog(s).get('trk6101');
    expect([...(dark?.keys() ?? [])].every((id) => !id.startsWith('ais-'))).toBe(true);
    const first = firstDetections(s).get('trk6101');
    expect(first).not.toBeNull();
    // The same tanker with its AIS on is heard well before radar sees it.
    const lit = {
      ...s,
      vehicles: s.vehicles.map((v) =>
        v.id === 'trk6101' ? { ...v, ship: { shipClass: 'tanker' as const, ais: { mmsi: '199000199' } } } : v,
      ),
    };
    const heard = firstDetections(lit).get('trk6101');
    expect(heard?.sensorId).toMatch(/^ais-/);
    expect((first?.t ?? 0) - (heard?.t ?? 0)).toBeGreaterThan(30 * 60);
  });

  it('without radar, the dark tanker is not seen at all, while ships with AIS still are', () => {
    const noRadar = { ...s, sensors: s.sensors.filter((x) => layerOf(x) !== 'radar') };
    const first = firstDetections(noRadar);
    expect(first.get('trk6101')).toBeNull();
    expect(first.get('baltic-tern')).not.toBeNull();
  });
});

describe('scenario 07: Europe at a glance', () => {
  const s = byId('07');

  it('teaches its lesson: ADS-B hears the airliners, but only radar sees the unknown aircraft', () => {
    const log = detectionLog(s);
    const liners = s.vehicles.filter((v) => v.kind === 'airliner');
    expect(liners.length).toBeGreaterThan(5);
    for (const v of liners)
      expect([...(log.get(v.id)?.keys() ?? [])].some((id) => id.startsWith('ab-'))).toBe(true);
    expect([...(log.get('trk7101')?.keys() ?? [])].some((id) => id.startsWith('ab-'))).toBe(false);
    const noRadar = { ...s, sensors: s.sensors.filter((x) => layerOf(x) !== 'radar') };
    expect(firstDetections(noRadar).get('trk7101')).toBeNull();
    expect(frameAt(noRadar, 1800).contacts.filter((c) => c.seenBy.length > 0).length).toBeGreaterThan(5);
  });
});
