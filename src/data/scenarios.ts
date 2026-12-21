import type { Scenario, Vehicle } from '../sim/model.ts';
import { parseTles } from '../sim/orbit.ts';
import { racetrack, route } from '../sim/route.ts';
import { airborneRadar, EARLY_WARNING_SATELLITE, FIXED_SENSORS, shipRadar } from './sensors.ts';
import tleText from './tle-snapshot.txt?raw';

/**
 * The scenarios. Everything here is notional: routes, callsigns and timings are invented to show how
 * coverage works, and no scenario depicts a real event.
 */

const TLES = parseTles(tleText);

const satellites = (names: readonly string[]): readonly Vehicle[] =>
  TLES.filter((t) => names.some((n) => t.name.startsWith(n))).map((tle) => ({
    id: `sat-${tle.line1.slice(2, 7)}`,
    callsign: tle.name.replace(/\s*\(.*\)/, '').slice(0, 14),
    kind: 'satellite' as const,
    affiliation: 'civil' as const,
    motion: { type: 'orbit' as const, tle },
  }));

/** Published swath widths of civil Earth-observation satellites, km. */
const SWATH_KM: readonly (readonly [string, number])[] = [
  ['SENTINEL-2', 290],
  ['LANDSAT', 185],
];

/** Imaging satellites: shown in blue as friendly, with the strip of ground they picture. */
const imagingSatellites = (names: readonly string[]): readonly Vehicle[] =>
  satellites(names).map((v) => ({
    ...v,
    affiliation: 'friendly' as const,
    swathKm: SWATH_KM.find(([prefix]) => v.callsign.startsWith(prefix))?.[1] ?? 200,
  }));

const civilTraffic: readonly Vehicle[] = [
  {
    id: 'baw432',
    callsign: 'BAW 432',
    kind: 'airliner',
    affiliation: 'civil',
    motion: {
      type: 'route',
      waypoints: route(
        [
          [-0.45, 51.47, 0],
          [0.6, 51.7, 9000],
          [4.0, 52.2, 6000],
          [4.76, 52.31, 0],
        ],
        750,
        -300,
      ),
    },
  },
  {
    id: 'afr1486',
    callsign: 'AFR 1486',
    kind: 'airliner',
    affiliation: 'civil',
    motion: {
      type: 'route',
      waypoints: route(
        [
          [2.55, 49.01, 0],
          [1.5, 50.5, 11000],
          [-2.5, 55.0, 11000],
          [-3.37, 55.95, 0],
        ],
        820,
        -1200,
      ),
    },
  },
  {
    id: 'ual922',
    callsign: 'UAL 922',
    kind: 'airliner',
    affiliation: 'civil',
    motion: {
      type: 'route',
      waypoints: route(
        [
          [-30, 56, 11000],
          [-10, 54, 11000],
          [-2, 51.8, 6000],
          [-0.45, 51.47, 0],
        ],
        900,
        -4000,
      ),
    },
  },
  {
    id: 'ryr2yk',
    callsign: 'RYR 2YK',
    kind: 'airliner',
    affiliation: 'civil',
    motion: {
      type: 'route',
      waypoints: route(
        [
          [-6.27, 53.42, 0],
          [-4, 53, 10000],
          [6, 50.5, 10000],
          [8.57, 50.03, 0],
        ],
        820,
        -900,
      ),
    },
  },
  {
    id: 'sas4602',
    callsign: 'SAS 4602',
    kind: 'airliner',
    affiliation: 'civil',
    motion: {
      type: 'route',
      waypoints: route(
        [
          [-2.27, 53.35, 0],
          [-1, 54, 10000],
          [9, 59.5, 10000],
          [11.1, 60.19, 0],
        ],
        820,
        -600,
      ),
    },
  },
  {
    id: 'msc-anna',
    callsign: 'MSC ANNA',
    kind: 'ship',
    affiliation: 'civil',
    motion: {
      type: 'route',
      waypoints: route(
        [
          [4.05, 51.98, 0],
          [1.4, 51.93, 0],
        ],
        30,
        -3600,
      ),
    },
  },
  {
    id: 'pride-hull',
    callsign: 'PRIDE OF HULL',
    kind: 'ship',
    affiliation: 'civil',
    motion: {
      type: 'route',
      waypoints: route(
        [
          [-0.3, 53.7, 0],
          [3.9, 52.0, 0],
        ],
        35,
        -10000,
      ),
    },
  },
];

const wedgetail: Vehicle = {
  id: 'aew1',
  callsign: 'AEW 1',
  kind: 'aew',
  affiliation: 'friendly',
  motion: { type: 'route', waypoints: racetrack([0.0, 58.2, 9000], [1.8, 56.9, 9000], 650, 2700) },
};

const destroyer: Vehicle = {
  id: 'd35',
  callsign: 'D35',
  kind: 'warship',
  affiliation: 'friendly',
  motion: {
    type: 'route',
    waypoints: route(
      [
        [0.4, 59.0, 0],
        [1.2, 58.5, 0],
      ],
      30,
    ),
  },
};

export const SCENARIOS: readonly Scenario[] = [
  {
    id: '01',
    title: 'Quiet skies',
    brief:
      'Civil traffic, shipping and satellites. High-flying airliners are seen by several radars at once.',
    epoch: '2026-12-21T06:20:00Z',
    durationS: 1800,
    vehicles: [...civilTraffic, ...satellites(['ISS (ZARYA)', 'GPS '])],
    sensors: FIXED_SENSORS,
  },
  {
    id: '02',
    title: 'Low-level incursion',
    brief:
      'Two unknown tracks from the north. The high one is seen at once; the low one hides below the radar horizon until the airborne radar finds it.',
    epoch: '2026-12-21T06:20:00Z',
    durationS: 2700,
    vehicles: [
      ...civilTraffic.slice(0, 2),
      wedgetail,
      destroyer,
      {
        id: 'trk7701',
        callsign: 'TRK 7701',
        kind: 'cruise-missile',
        affiliation: 'unknown',
        motion: {
          type: 'route',
          waypoints: route(
            [
              [3.5, 61.8, 30],
              [-1.95, 57.3, 30],
            ],
            880,
          ),
        },
      },
      {
        id: 'trk7702',
        callsign: 'TRK 7702',
        kind: 'fighter',
        affiliation: 'unknown',
        motion: {
          type: 'route',
          waypoints: route(
            [
              [4.5, 62.3, 10000],
              [0.8, 59.8, 10000],
              [3.0, 63.5, 10000],
            ],
            900,
          ),
        },
      },
    ],
    sensors: [
      ...FIXED_SENSORS,
      airborneRadar('aew1', 'AEW 1 (airborne radar)'),
      shipRadar('d35', 'D35 (destroyer)'),
    ],
    objective: { label: 'OBJ-01 · NOTIONAL COASTAL TARGET', lon: -1.95, lat: 57.3 },
  },
  {
    id: '03',
    title: 'Ballistic warning',
    brief:
      'A notional ballistic missile launch far to the north-east. The infrared satellite sees the plume within seconds; Fylingdales tracks it through space; ground radars only see the last moments.',
    epoch: '2026-12-21T06:20:00Z',
    durationS: 1080,
    vehicles: [
      ...civilTraffic.slice(0, 3),
      {
        id: 'trk9901',
        callsign: 'TRK 9901',
        kind: 'ballistic-missile',
        affiliation: 'unknown',
        motion: { type: 'ballistic', spec: { launch: [55, 65], target: [-1.5, 52.5], launchT: 60 } },
      },
    ],
    sensors: [...FIXED_SENSORS, EARLY_WARNING_SATELLITE],
    objective: { label: 'OBJ-02 · NOTIONAL INLAND TARGET', lon: -1.5, lat: 52.5 },
    bounds: { west: -16, south: 47, east: 66, north: 70 },
  },
  {
    id: '04',
    title: 'Eyes overhead',
    brief:
      'Imaging satellites on public, predictable orbits. Each pictures a strip of ground as it passes; the panel shows when one will next be over the notional site, and Fylingdales tracks them all.',
    epoch: '2026-12-21T10:35:00Z',
    durationS: 3660,
    vehicles: [...civilTraffic.slice(0, 2), ...imagingSatellites(['SENTINEL-2', 'LANDSAT 8', 'LANDSAT 9'])],
    sensors: FIXED_SENSORS,
    objective: { label: 'OBJ-03 · NOTIONAL SITE', lon: 1.0, lat: 52.2 },
  },
  {
    id: '05',
    title: 'Quick reaction',
    brief:
      'An unknown aircraft comes down from the north. A fighter already on patrol reaches it long before one scrambled from base: reaction time is detection, plus getting airborne, plus the flight out.',
    epoch: '2026-12-21T06:20:00Z',
    durationS: 3600,
    vehicles: [
      ...civilTraffic.slice(0, 2),
      {
        id: 'trk4401',
        callsign: 'TRK 4401',
        kind: 'aircraft',
        affiliation: 'unknown',
        motion: {
          type: 'route',
          waypoints: route(
            [
              [4, 66, 10000],
              [-2, 62.5, 10000],
              [-8, 59.5, 10000],
              [-12, 56, 10000],
            ],
            800,
            -600,
          ),
        },
      },
      {
        id: 'cap1',
        callsign: 'CAP 1',
        kind: 'fighter',
        affiliation: 'friendly',
        motion: { type: 'route', waypoints: racetrack([-3.5, 59.2, 9000], [-0.5, 59.2, 9000], 800, 3600) },
      },
    ],
    sensors: FIXED_SENSORS,
    bounds: { west: -16, south: 52, east: 12, north: 67 },
    responders: [
      {
        id: 'cap1',
        callsign: 'CAP 1',
        target: 'trk4401',
        from: { type: 'patrol', vehicleId: 'cap1' },
        delayS: 60,
        speedKmh: 1100,
      },
      {
        id: 'qra1',
        callsign: 'QRA 1',
        target: 'trk4401',
        from: { type: 'base', name: 'RAF Lossiemouth', lon: -3.34, lat: 57.71 },
        delayS: 600,
        speedKmh: 1100,
      },
    ],
  },
];
