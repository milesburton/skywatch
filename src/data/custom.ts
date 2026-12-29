import { impactTime } from '../sim/ballistic.ts';
import type { LonLat } from '../sim/geo.ts';
import type { Affiliation, Scenario, Vehicle, VehicleKind } from '../sim/model.ts';
import { route } from '../sim/route.ts';
import { withBackdrop } from './europe.ts';
import { EARLY_WARNING_SATELLITE, FIXED_SENSORS } from './sensors.ts';

/**
 * Scenarios you write in the browser: a title, a brief and some tracks, each a type, a height, a
 * speed and the points you clicked. Kept in the address so they can be shared; nothing is stored.
 */

export type TrackType = 'aircraft' | 'jet' | 'low' | 'ship' | 'ballistic';

export type CustomTrack = {
  readonly type: TrackType;
  readonly affiliation: Affiliation;
  readonly altM: number;
  readonly speedKmh: number;
  readonly points: readonly LonLat[];
};

export type CustomScenario = {
  readonly title: string;
  readonly brief: string;
  readonly tracks: readonly CustomTrack[];
};

type TypeSpec = {
  readonly label: string;
  readonly kind: VehicleKind;
  readonly altM: number;
  readonly speedKmh: number;
};

export const TRACK_TYPES: Readonly<Record<TrackType, TypeSpec>> = {
  aircraft: { label: 'Aircraft', kind: 'aircraft', altM: 10_000, speedKmh: 800 },
  jet: { label: 'Fast jet', kind: 'fighter', altM: 10_000, speedKmh: 900 },
  low: { label: 'Low-flying, fast', kind: 'cruise-missile', altM: 30, speedKmh: 880 },
  ship: { label: 'Ship', kind: 'ship', altM: 0, speedKmh: 30 },
  ballistic: {
    label: 'Ballistic missile (launch, then target)',
    kind: 'ballistic-missile',
    altM: 0,
    speedKmh: 800,
  },
};

export const LIMITS = {
  tracks: 12,
  points: 20,
  title: 60,
  brief: 280,
  altM: [0, 20_000],
  speedKmh: [5, 3_000],
} as const;

export const CUSTOM_ID = 'yours';
export const CUSTOM_EPOCH = '2026-12-21T06:20:00Z';
const BALLISTIC_LAUNCH_T = 60;
const MAX_DURATION_S = 3 * 3600;

const clamp = (x: number, [lo, hi]: readonly [number, number]): number => Math.min(hi, Math.max(lo, x));

/** Every track needs two points; a ballistic one uses only those two: launch and target. */
export const MIN_POINTS = 2;
export const pointsAllowed = (type: TrackType): number => (type === 'ballistic' ? 2 : LIMITS.points);

const vehicleOf = (t: CustomTrack, i: number): Vehicle => {
  const spec = TRACK_TYPES[t.type];
  const base = {
    id: `custom-${i + 1}`,
    callsign: `TRK ${1001 + i}`,
    kind: spec.kind,
    affiliation: t.affiliation,
  };
  const [launch, target] = t.points;
  if (t.type === 'ballistic' && launch && target)
    return { ...base, motion: { type: 'ballistic', spec: { launch, target, launchT: BALLISTIC_LAUNCH_T } } };
  const altM = t.type === 'ship' ? 0 : t.altM;
  return {
    ...base,
    motion: {
      type: 'route',
      waypoints: route(
        t.points.map(([lon, lat]) => [lon, lat, altM] as const),
        t.speedKmh,
      ),
    },
  };
};

const endOf = (v: Vehicle): number =>
  v.motion.type === 'route'
    ? (v.motion.waypoints.at(-1)?.t ?? 0)
    : v.motion.type === 'ballistic'
      ? impactTime(v.motion.spec)
      : 0;

/**
 * The scenario to run: your tracks against the built-in radars and the infrared satellite, long
 * enough for the last to arrive.
 */
export const buildScenario = (c: CustomScenario): Scenario => {
  const vehicles = c.tracks.filter((t) => t.points.length >= 2).map(vehicleOf);
  const last = Math.max(0, ...vehicles.map(endOf));
  return withBackdrop({
    id: CUSTOM_ID,
    title: c.title.trim() || 'Your scenario',
    brief: c.brief.trim() || 'A scenario you wrote. Add tracks under "Write a scenario".',
    epoch: CUSTOM_EPOCH,
    durationS: Math.min(MAX_DURATION_S, Math.max(600, Math.ceil((last + 300) / 60) * 60)),
    vehicles,
    sensors: [...FIXED_SENSORS, EARLY_WARNING_SATELLITE],
  });
};

// The link: base64url of compact JSON. Every field is checked on the way back in.

const toBase64Url = (s: string): string =>
  btoa(String.fromCodePoint(...new TextEncoder().encode(s)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');

const fromBase64Url = (s: string): string =>
  new TextDecoder().decode(
    Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (ch) => ch.codePointAt(0) ?? 0),
  );

const CODES: Readonly<Record<TrackType, string>> = {
  aircraft: 'a',
  jet: 'j',
  low: 'l',
  ship: 's',
  ballistic: 'b',
};
const AFFILIATIONS: Readonly<Record<Affiliation, string>> = { unknown: 'u', friendly: 'f', civil: 'c' };
const round2 = (x: number): number => Math.round(x * 100) / 100;

export const encodeCustom = (c: CustomScenario): string =>
  toBase64Url(
    JSON.stringify({
      t: c.title,
      b: c.brief,
      k: c.tracks.map((t) => [
        CODES[t.type],
        AFFILIATIONS[t.affiliation],
        Math.round(t.altM),
        Math.round(t.speedKmh),
        t.points.map(([lon, lat]) => [round2(lon), round2(lat)]),
      ]),
    }),
  );

const keyOf = <K extends string>(codes: Readonly<Record<K, string>>, code: unknown): K | undefined =>
  (Object.keys(codes) as K[]).find((k) => codes[k] === code);

const isPoint = (p: unknown): p is [number, number] =>
  Array.isArray(p) &&
  p.length === 2 &&
  typeof p[0] === 'number' &&
  typeof p[1] === 'number' &&
  Math.abs(p[0]) <= 180 &&
  Math.abs(p[1]) <= 85;

const trackFrom = (raw: unknown): CustomTrack[] => {
  if (!Array.isArray(raw) || raw.length !== 5) return [];
  const [code, aff, alt, speed, pts] = raw as unknown[];
  const type = keyOf(CODES, code);
  const affiliation = keyOf(AFFILIATIONS, aff);
  if (!type || !affiliation || typeof alt !== 'number' || typeof speed !== 'number' || !Array.isArray(pts))
    return [];
  const points = pts.filter(isPoint).slice(0, pointsAllowed(type));
  return points.length < MIN_POINTS
    ? []
    : [
        {
          type,
          affiliation,
          altM: clamp(alt, LIMITS.altM),
          speedKmh: clamp(speed, LIMITS.speedKmh),
          points: points.map(([lon, lat]) => [lon, lat] as const),
        },
      ];
};

/** Reads a link's scenario; null if there is none or it cannot be read. Never throws. */
export const decodeCustom = (text: string | null): CustomScenario | null => {
  if (!text) return null;
  try {
    const raw: unknown = JSON.parse(fromBase64Url(text));
    if (typeof raw !== 'object' || raw === null) return null;
    const o = raw as Record<string, unknown>;
    return {
      title: typeof o.t === 'string' ? o.t.slice(0, LIMITS.title) : '',
      brief: typeof o.b === 'string' ? o.b.slice(0, LIMITS.brief) : '',
      tracks: (Array.isArray(o.k) ? o.k : []).flatMap(trackFrom).slice(0, LIMITS.tracks),
    };
  } catch {
    return null;
  }
};
