import { interpolate } from '../sim/geo.ts';
import type { Affiliation, Scenario, ShipClass, Vehicle } from '../sim/model.ts';
import { parseTles } from '../sim/orbit.ts';
import { type Leg, racetrack, route } from '../sim/route.ts';
import { CHANNEL_BOUNDARY } from './airspace.ts';
import { ALERT_BASES } from './bases.ts';
import {
  BACKDROP_RADARS,
  EUROPE_BOUNDS,
  EUROPE_RADARS,
  EUROPE_SENSORS,
  sensorsNear,
  withBackdrop,
} from './europe.ts';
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

/** One knot in km/h. */
const KNOT = 1.852;

/**
 * A ship on a steady course. Names and 9-digit MMSIs are invented; the MMSIs use country code 199,
 * which no country has, so none matches a real vessel. mmsi null means its AIS is off.
 */
const vessel = (
  id: string,
  name: string,
  shipClass: ShipClass,
  mmsi: string | null,
  points: readonly (readonly [number, number])[],
  knots: number,
  startT = 0,
  affiliation: Affiliation = 'civil',
): Vehicle => ({
  id,
  callsign: name,
  kind: shipClass === 'military' ? 'warship' : 'ship',
  affiliation,
  motion: {
    type: 'route',
    waypoints: route(
      points.map(([lon, lat]) => [lon, lat, 0] as const),
      knots * KNOT,
      startT,
    ),
  },
  ship: { shipClass, ais: mmsi ? { mmsi } : null },
});

const airliner = (
  id: string,
  callsign: string,
  points: readonly (readonly [number, number])[],
  startT: number,
): Vehicle => ({
  id,
  callsign,
  kind: 'airliner',
  affiliation: 'civil',
  motion: { type: 'route', waypoints: route(climbAndDescend(points), 830, startT) },
});

/** Ground at each end, cruising at 11 km from a tenth of the way along the first leg to the last. */
const climbAndDescend = (points: readonly (readonly [number, number])[]): readonly Leg[] => {
  const first = points[0] as readonly [number, number];
  const last = points.at(-1) as readonly [number, number];
  const top = interpolate(first, points[1] ?? last, 0.1);
  const down = interpolate(last, points.at(-2) ?? first, 0.1);
  return [
    [first[0], first[1], 0],
    [top[0], top[1], 11000],
    ...points.slice(1, -1).map(([lon, lat]) => [lon, lat, 11000] as const),
    [down[0], down[1], 11000],
    [last[0], last[1], 0],
  ];
};

const BALTIC = { west: 9, south: 53.5, east: 31, north: 61.5 };

const balticShipping: readonly Vehicle[] = [
  vessel(
    'baltic-tern',
    'BALTIC TERN',
    'cargo',
    '199000101',
    [
      [19.6, 57.48],
      [21.9, 57.8],
      [23.9, 57.05],
    ],
    13,
    -5400,
  ),
  vessel(
    'trk6101',
    'TRK 6101',
    'tanker',
    null,
    [
      [19.6, 57.4],
      [21.9, 57.74],
      [23.9, 57.0],
    ],
    13,
    -5400,
    'unknown',
  ),
  vessel(
    'sound-star',
    'SOUND STAR',
    'passenger',
    '199000102',
    [
      [24.95, 60.15],
      [24.77, 59.45],
    ],
    25,
    -600,
  ),
  vessel(
    'grey-heron',
    'GREY HERON',
    'cargo',
    '199000103',
    [
      [27.5, 60.05],
      [22.5, 59.6],
    ],
    14,
    -3600,
  ),
  vessel(
    'aland-belle',
    'ALAND BELLE',
    'passenger',
    '199000104',
    [
      [18.9, 59.35],
      [19.9, 60.0],
      [22.2, 60.4],
    ],
    20,
    -1800,
  ),
  vessel(
    'kestrel',
    'KESTREL',
    'fishing',
    '199000105',
    [
      [15.2, 55.4],
      [15.9, 55.7],
      [15.3, 55.9],
    ],
    6,
  ),
  vessel(
    'puffin',
    'PUFFIN',
    'tug',
    '199000106',
    [
      [18.7, 54.5],
      [19.3, 54.8],
    ],
    8,
  ),
  airliner(
    'flt2201',
    'FLT 2201',
    [
      [17.9, 59.65],
      [21.0, 58.3],
      [23.97, 56.92],
    ],
    -1200,
  ),
  airliner(
    'flt2202',
    'FLT 2202',
    [
      [24.96, 60.32],
      [18.0, 57.0],
      [12.65, 55.62],
    ],
    -2400,
  ),
];

const europeTraffic: readonly Vehicle[] = [
  airliner(
    'flt3101',
    'FLT 3101',
    [
      [-9.13, 38.77],
      [0, 47],
      [15, 55],
      [24.96, 60.32],
    ],
    -9000,
  ),
  airliner(
    'flt3102',
    'FLT 3102',
    [
      [-3.56, 40.47],
      [10, 43],
      [28.81, 40.98],
    ],
    -6000,
  ),
  airliner(
    'flt3103',
    'FLT 3103',
    [
      [-0.45, 51.47],
      [12, 45],
      [23.94, 37.94],
    ],
    -4000,
  ),
  airliner(
    'flt3104',
    'FLT 3104',
    [
      [2.55, 49.01],
      [26.08, 44.57],
    ],
    -3000,
  ),
  airliner(
    'flt3105',
    'FLT 3105',
    [
      [11.1, 60.19],
      [12.25, 41.8],
    ],
    -5000,
  ),
  airliner(
    'flt3106',
    'FLT 3106',
    [
      [37.41, 55.97],
      [39.96, 43.45],
    ],
    -2000,
  ),
  airliner(
    'flt3107',
    'FLT 3107',
    [
      [28.81, 40.98],
      [49.28, 55.61],
    ],
    -3500,
  ),
  airliner(
    'flt3108',
    'FLT 3108',
    [
      [20.97, 52.17],
      [-9.13, 38.77],
    ],
    -2500,
  ),
  vessel(
    'atlas-gull',
    'ATLAS GULL',
    'cargo',
    '199000201',
    [
      [-5.9, 36.0],
      [3.0, 37.5],
      [11.0, 37.6],
    ],
    16,
  ),
  vessel(
    'aegean-lark',
    'AEGEAN LARK',
    'tanker',
    '199000202',
    [
      [28.9, 44.0],
      [29.2, 41.4],
    ],
    12,
    -3600,
  ),
  vessel(
    'north-cape',
    'NORTH CAPE',
    'cargo',
    '199000203',
    [
      [2.0, 51.2],
      [-3.0, 50.2],
    ],
    15,
  ),
  {
    id: 'trk7101',
    callsign: 'TRK 7101',
    kind: 'aircraft',
    affiliation: 'unknown',
    motion: {
      type: 'route',
      waypoints: route(
        [
          [6, 70, 10000],
          [2, 64, 10000],
          [-2, 60.5, 10000],
        ],
        800,
        -1800,
      ),
    },
  },
];

const WESTERN_EUROPE = { west: -11, south: 43, east: 22, north: 61 };

/** A lead aircraft and a second one a little behind and to the east. */
function northernProbe(): Vehicle[] {
  return [0, 1].map((i) => ({
    id: `trk900${i + 1}`,
    callsign: `TRK 900${i + 1}`,
    kind: 'aircraft',
    affiliation: 'unknown',
    motion: {
      type: 'route',
      waypoints: route(
        [
          [1 + i, 64.5 + i * 0.3, 10000],
          [-1.5 + i, 61.5 + i * 0.3, 10000],
          [-2.4 + i, 58.5, 10000],
          [-2.4 + i, 55.5, 10000],
        ],
        750,
      ),
    },
  }));
}

/** A flight from the south that stops answering over France and carries on north. */
const silentAirliner: Vehicle = {
  id: 'sim472',
  callsign: 'SIM 472',
  kind: 'airliner',
  affiliation: 'civil',
  silentT: 300,
  motion: {
    type: 'route',
    waypoints: route(
      [
        [1.5, 43.8, 11000],
        [1, 47, 11000],
        [0, 49.5, 11000],
        [-0.3, 51.8, 11000],
      ],
      850,
    ),
  },
};

type Track = Pick<Vehicle, 'kind'> & {
  readonly n: string;
  readonly legs: readonly Leg[];
  readonly speedKmh: number;
  readonly startT?: number;
};

/** An invented track nobody has identified. */
const unknownTrack = ({ n, kind, legs, speedKmh, startT }: Track): Vehicle => ({
  id: `trk${n}`,
  callsign: `TRK ${n}`,
  kind,
  affiliation: 'unknown',
  motion: { type: 'route', waypoints: route(legs, speedKmh, startT) },
});

/** Low and fast from the Atlantic towards a notional site. */
const atlanticRaid = [
  unknownTrack({
    n: '1101',
    kind: 'cruise-missile',
    speedKmh: 850,
    legs: [
      [-12, 49, 30],
      [-6, 50.6, 30],
      [-2.6, 51.4, 30],
    ],
  }),
];

/** An airborne radar flying a racetrack over the south-western approaches. */
const westernPatrol: Vehicle = {
  id: 'aew2',
  callsign: 'AEW 2',
  kind: 'aew',
  affiliation: 'friendly',
  motion: { type: 'route', waypoints: racetrack([-6, 50.5, 9000], [-4, 52, 9000], 650, 4500) },
};

const UK_BASES = ALERT_BASES.filter((b) => b.nation === 'UK');
const CHAIN = { identifyS: 240, decideS: 180, scrambleS: 300 };

/** One from the north and one from the south-west, both for the same site. */
const twoRaids = [
  unknownTrack({
    n: '1201',
    kind: 'aircraft',
    speedKmh: 850,
    legs: [
      [4, 56.5, 10000],
      [-2, 52, 10000],
    ],
  }),
  unknownTrack({
    n: '1202',
    kind: 'aircraft',
    speedKmh: 850,
    legs: [
      [-12, 49, 10000],
      [-2, 52, 10000],
    ],
  }),
];

/** Two slow drones seen first, then the fast track they were there to cover. */
const saturation = [
  unknownTrack({
    n: '1301',
    kind: 'drone',
    speedKmh: 200,
    legs: [
      [3, 54.5, 3000],
      [-1, 53.5, 3000],
    ],
  }),
  unknownTrack({
    n: '1302',
    kind: 'drone',
    speedKmh: 200,
    legs: [
      [3, 53, 3000],
      [-1, 53.5, 3000],
    ],
  }),
  unknownTrack({
    n: '1303',
    kind: 'aircraft',
    speedKmh: 900,
    startT: 900,
    legs: [
      [3.5, 58, 10000],
      [-1, 53.5, 10000],
    ],
  }),
];

const WRITTEN: readonly Scenario[] = [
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
  {
    id: '06',
    title: 'Baltic shipping',
    brief:
      'Ships tell AIS stations who they are, from further away than coastal radar can see them. One tanker has its AIS off: no name, seen later, and only by radar.',
    epoch: '2026-12-21T08:00:00Z',
    durationS: 10_800,
    vehicles: balticShipping,
    sensors: sensorsNear(EUROPE_SENSORS, BALTIC),
    bounds: BALTIC,
  },
  {
    id: '07',
    title: 'Europe at a glance',
    brief:
      'Radar, ADS-B and AIS from the Atlantic to the Urals. Airliners and ships announce themselves; the unknown aircraft in the north does not, so only radar sees it.',
    epoch: '2026-12-21T09:00:00Z',
    durationS: 3600,
    vehicles: europeTraffic,
    sensors: EUROPE_SENSORS,
    bounds: EUROPE_BOUNDS,
  },
  {
    id: '08',
    title: 'Who is seen?',
    brief:
      'An hour of recorded aircraft and ships, against radar only. You start with targets at 30 m: most are outside cover (yellow). Raise the height and watch the share climb. Aircraft are judged as if at that height. Some radar sites are invented.',
    epoch: '2026-12-15T10:00:00Z',
    durationS: 3600,
    vehicles: [],
    sensors: sensorsNear([...FIXED_SENSORS, ...EUROPE_RADARS], WESTERN_EUROPE),
    bounds: WESTERN_EUROPE,
    traffic: true,
    coverageAltM: 30,
  },
  {
    id: '09',
    title: 'Northern probe',
    brief:
      'Two unknown aircraft come down from the Norwegian Sea towards a notional site. Is one of them seen in time for a fighter to meet it first? Switch off RRH Saxa Vord and ask again.',
    epoch: '2026-12-21T05:00:00Z',
    durationS: 5400,
    vehicles: [...civilTraffic.slice(0, 2), ...northernProbe()],
    sensors: FIXED_SENSORS,
    keyRadar: 'saxa-vord',
    bounds: { west: -14, south: 42, east: 14, north: 66 },
    objective: { label: 'OBJ-09 · NOTIONAL SITE', lon: -2.31, lat: 58.8 },
    alert: { target: 'trk9001', chain: { identifyS: 240, decideS: 180, scrambleS: 300 }, bases: ALERT_BASES },
  },
  {
    id: '10',
    title: 'Silent airliner',
    brief:
      'A civil flight stops answering over France and keeps north. Watch which fighter reaches it, and where one air force hands it to the other.',
    epoch: '2026-12-21T09:00:00Z',
    durationS: 4500,
    vehicles: [...civilTraffic.slice(0, 2), silentAirliner],
    sensors: sensorsNear([...FIXED_SENSORS, ...EUROPE_RADARS], WESTERN_EUROPE),
    bounds: { west: -12, south: 43, east: 12, north: 57 },
    objective: { label: 'OBJ-10 · NOTIONAL SITE', lon: -0.3, lat: 51.8 },
    alert: {
      target: 'sim472',
      chain: { identifyS: 240, decideS: 180, scrambleS: 300 },
      bases: ALERT_BASES,
      handOver: { boundary: CHANNEL_BOUNDARY },
    },
  },
  {
    id: '11',
    title: 'Under the radar',
    brief:
      'A low-level missile comes in from the Atlantic. The airborne radar sees it far out. Switch it off and see how late the ground radars are.',
    epoch: '2026-12-21T07:00:00Z',
    durationS: 4500,
    vehicles: [...civilTraffic.slice(0, 2), westernPatrol, ...atlanticRaid],
    sensors: [...FIXED_SENSORS, airborneRadar('aew2', 'AEW 2 (airborne radar)')],
    bounds: { west: -14, south: 47, east: 6, north: 56 },
    objective: { label: 'OBJ-11 · NOTIONAL SITE', lon: -2.6, lat: 51.4 },
    alert: { target: 'trk1101', chain: CHAIN, bases: ALERT_BASES },
  },
  {
    id: '12',
    title: 'Two at once',
    brief:
      'Two unknown aircraft head for the same site from north and south-west, with one fighter at each of two bases. Watch which raid gets the nearer one.',
    epoch: '2026-12-21T08:00:00Z',
    durationS: 5400,
    vehicles: [...civilTraffic.slice(0, 2), ...twoRaids],
    sensors: FIXED_SENSORS,
    bounds: { west: -14, south: 47, east: 8, north: 63 },
    objective: { label: 'OBJ-12 · NOTIONAL SITE', lon: -2, lat: 52 },
    alert: { target: 'trk1201', alsoTargets: ['trk1202'], chain: CHAIN, bases: UK_BASES },
  },
  {
    id: '13',
    title: 'Saturation',
    brief:
      'Two slow drones are seen first and take both fighters. Then a fast track appears. Who is left to send?',
    epoch: '2026-12-21T09:00:00Z',
    durationS: 5400,
    vehicles: [...civilTraffic.slice(0, 2), ...saturation],
    sensors: FIXED_SENSORS,
    bounds: { west: -10, south: 49, east: 9, north: 59 },
    objective: { label: 'OBJ-13 · NOTIONAL SITE', lon: -1, lat: 53.5 },
    alert: { target: 'trk1303', alsoTargets: ['trk1301', 'trk1302'], chain: CHAIN, bases: UK_BASES },
  },
];

/**
 * The UK scenarios with the rest of Europe's radars behind them. 03 and 05 are left as written: their
 * lessons rest on which few radars are there.
 */
const WITH_BACKDROP = new Set(['01', '02', '04']);

/**
 * The others get only the radars in this band of longitude: the Nordic, Baltic and eastern sites, too far from
 * their tracks to change what they teach.
 */
const EAST_DEG = { from: 14, to: 40 };
const EASTERN_RADARS = BACKDROP_RADARS.filter(
  (r) => r.mount.type === 'fixed' && r.mount.lon >= EAST_DEG.from && r.mount.lon <= EAST_DEG.to,
);

const withEast = (s: Scenario): Scenario => {
  const have = new Set(s.sensors.map((x) => x.id));
  const extra = EASTERN_RADARS.filter((r) => !have.has(r.id));
  return { ...s, sensors: [...s.sensors, ...extra], cover: new Set(extra.map((r) => r.id)) };
};
const WITH_EAST = new Set(['03', '05', '08', '09', '10', '11', '12', '13']);
export const SCENARIOS: readonly Scenario[] = WRITTEN.map((s) =>
  WITH_BACKDROP.has(s.id) ? withBackdrop(s) : WITH_EAST.has(s.id) ? withEast(s) : s,
);
