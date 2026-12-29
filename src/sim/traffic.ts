import type { Frame } from './engine.ts';
import { canDetect, type Domain, horizonKm, SHIP_MAST_M } from './radar.ts';

/** Background traffic: recorded positions, kept apart from vehicles so thousands stay cheap. */

export type TrafficKind = 'aircraft' | 'ship';

/** [longitude, latitude, altitude in metres], one every stepS seconds. */
export type TrafficPoint = readonly [lon: number, lat: number, altM: number];

export type TrafficTrack = {
  readonly id: string;
  readonly kind: TrafficKind;
  /** Index of the first point's time step. */
  readonly from: number;
  readonly points: readonly TrafficPoint[];
};

export type TrafficSample = {
  readonly title: string;
  readonly attribution: string;
  readonly stepS: number;
  readonly tracks: readonly TrafficTrack[];
};

const isPoint = (p: unknown): p is TrafficPoint =>
  Array.isArray(p) &&
  p.length === 3 &&
  p.every((x) => Number.isFinite(x)) &&
  Math.abs(p[0] as number) <= 180 &&
  Math.abs(p[1] as number) <= 85;

const isTrack = (x: unknown): x is TrafficTrack => {
  const t = x as Partial<TrafficTrack> | null;
  return (
    typeof t?.id === 'string' &&
    (t.kind === 'aircraft' || t.kind === 'ship') &&
    Number.isInteger(t.from) &&
    Array.isArray(t.points) &&
    t.points.every(isPoint)
  );
};

/** Reads a sample file; null when it is not one. Bad tracks are dropped. */
export const parseSample = (raw: unknown): TrafficSample | null => {
  const s = raw as Partial<TrafficSample> | null;
  if (typeof s?.title !== 'string' || typeof s.attribution !== 'string') return null;
  if (!Array.isArray(s.tracks) || !(Number(s.stepS) > 0)) return null;
  return {
    title: s.title,
    attribution: s.attribution,
    stepS: Number(s.stepS),
    tracks: s.tracks.filter(isTrack),
  };
};

export type TrafficTarget = {
  readonly id: string;
  readonly kind: TrafficKind;
  readonly lon: number;
  readonly lat: number;
  readonly altM: number;
};

/** Where everything recorded is, t seconds into the sample. */
export const targetsAt = (sample: TrafficSample, t: number): readonly TrafficTarget[] => {
  const out: TrafficTarget[] = [];
  const step = t / sample.stepS;
  for (const track of sample.tracks) {
    const i = step - track.from;
    if (i < 0 || i > track.points.length - 1) continue;
    const a = track.points[Math.floor(i)] as TrafficPoint;
    const b = track.points[Math.ceil(i)] as TrafficPoint;
    const f = i - Math.floor(i);
    out.push({
      id: track.id,
      kind: track.kind,
      lon: a[0] + (b[0] - a[0]) * f,
      lat: a[1] + (b[1] - a[1]) * f,
      altM: a[2] + (b[2] - a[2]) * f,
    });
  }
  return out;
};

const CELL_DEG = 5;
const KM_PER_DEG = 111;

const cellKey = (x: number, y: number): number => x * 1000 + y;

type Radar = Frame['sensors'][number];

/**
 * Whether a place is inside radar cover, for a target at altM. Each radar is filed under the grid
 * cells its reach touches, so a target is only compared with radars nearby.
 */
export const radarCover = (
  sensors: Frame['sensors'],
  altM: number,
  domain: Extract<Domain, 'air' | 'surface'>,
): ((lon: number, lat: number) => boolean) => {
  const cells = new Map<number, Radar[]>();
  for (const s of sensors) {
    if (!s.sensor.spec.domains.includes(domain)) continue;
    const { lon, lat, altM: from } = s.position;
    const reach = Math.min(s.sensor.spec.rangeKm, horizonKm(from, altM));
    const dLat = reach / KM_PER_DEG;
    const widest = Math.cos((Math.min(85, Math.abs(lat) + dLat) * Math.PI) / 180);
    const dLon = Math.min(180, reach / (KM_PER_DEG * widest));
    for (let x = Math.floor((lon - dLon) / CELL_DEG); x <= Math.floor((lon + dLon) / CELL_DEG); x++)
      for (let y = Math.floor((lat - dLat) / CELL_DEG); y <= Math.floor((lat + dLat) / CELL_DEG); y++) {
        const key = cellKey(x, y);
        const list = cells.get(key);
        if (list) list.push(s);
        else cells.set(key, [s]);
      }
  }
  const domains: readonly Domain[] = [domain];
  return (lon, lat) =>
    cells
      .get(cellKey(Math.floor(lon / CELL_DEG), Math.floor(lat / CELL_DEG)))
      ?.some((s) => canDetect(s.sensor.spec, s.position, { lon, lat, altM }, domains)) ?? false;
};

export type CoveredTarget = TrafficTarget & { readonly covered: boolean };

/** Marks each target: aircraft as if at the chosen height, ships at mast height. */
export const withCover = (
  targets: readonly TrafficTarget[],
  sensors: Frame['sensors'],
  coverageAltM: number,
): readonly CoveredTarget[] => {
  const air = radarCover(sensors, coverageAltM, 'air');
  const sea = radarCover(sensors, SHIP_MAST_M, 'surface');
  return targets.map((t) => ({ ...t, covered: (t.kind === 'ship' ? sea : air)(t.lon, t.lat) }));
};
