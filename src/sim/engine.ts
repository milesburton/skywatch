import { ballisticState, impactTime, type Phase } from './ballistic.ts';
import { bearingDeg, distanceKm, interpolate, type Position } from './geo.ts';
import type { Scenario, Sensor, Vehicle, Waypoint } from './model.ts';
import { satellitePosition } from './orbit.ts';
import { type Broadcast, canDetect, domainsOf, SHIP_MAST_M } from './radar.ts';

/** Where everything is at a moment of a scenario, and who can see whom. All pure functions of time. */

const routePosition = (waypoints: readonly Waypoint[], t: number): Position | null => {
  const first = waypoints[0];
  const last = waypoints[waypoints.length - 1];
  if (!first || !last || t < first.t || t > last.t) return null;
  const i = waypoints.findIndex((w) => w.t >= t);
  const b = waypoints[i] as Waypoint;
  const a = waypoints[Math.max(0, i - 1)] as Waypoint;
  const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
  const [lon, lat] = interpolate([a.lon, a.lat], [b.lon, b.lat], f);
  return { lon, lat, altM: a.altM + (b.altM - a.altM) * f };
};

export const vehiclePosition = (v: Vehicle, t: number, epochMs: number): Position | null => {
  switch (v.motion.type) {
    case 'route':
      return routePosition(v.motion.waypoints, t);
    case 'orbit':
      return satellitePosition(v.motion.tle, new Date(epochMs + t * 1000));
    case 'ballistic':
      return ballisticState(v.motion.spec, t)?.position ?? null;
  }
};

/** A ballistic missile's flight phase at t; null for anything else, or when not in flight. */
export const phaseAt = (v: Vehicle, t: number): Phase | null =>
  v.motion.type === 'ballistic' ? (ballisticState(v.motion.spec, t)?.phase ?? null) : null;

/** When a vehicle reaches the end of its route or impacts; null for satellites. */
export const arrivalTime = (v: Vehicle): number | null =>
  v.motion.type === 'route'
    ? (v.motion.waypoints.at(-1)?.t ?? null)
    : v.motion.type === 'ballistic'
      ? impactTime(v.motion.spec)
      : null;

export const sensorPosition = (
  s: Sensor,
  vehicles: readonly Vehicle[],
  t: number,
  epochMs: number,
): Position | null => {
  if (s.mount.type === 'fixed') return { lon: s.mount.lon, lat: s.mount.lat, altM: s.mount.altM };
  const { vehicleId, mastM } = s.mount;
  const carrier = vehicles.find((v) => v.id === vehicleId);
  const at = carrier ? vehiclePosition(carrier, t, epochMs) : null;
  return at ? { ...at, altM: at.altM + mastM } : null;
};

export const isShip = (v: Vehicle): boolean => v.kind === 'ship' || v.kind === 'warship';

/** Whether a ship is transmitting AIS at t. */
export const isTransmitting = (v: Vehicle, t: number): boolean =>
  Boolean(v.ship?.ais) && t < (v.ship?.ais?.offT ?? Number.POSITIVE_INFINITY);

export const isSilent = (v: Vehicle, t: number): boolean => v.silentT !== undefined && t >= v.silentT;

/** AIS for ships while they transmit it, ADS-B for airliners (unless switched off) or anything set to. */
export const broadcastOf = (v: Vehicle, t: number): Broadcast =>
  isTransmitting(v, t) ? 'ais' : !isSilent(v, t) && (v.adsb ?? v.kind === 'airliner') ? 'ads-b' : null;

/** A vehicle never detects itself, so an airborne radar does not report its own aircraft. */
const carries = (s: Sensor, v: Vehicle): boolean => s.mount.type === 'vehicle' && s.mount.vehicleId === v.id;

export type Contact = {
  readonly vehicle: Vehicle;
  readonly position: Position;
  /** Ids of the sensors that see it now. */
  readonly seenBy: readonly string[];
};

export type Frame = {
  readonly t: number;
  readonly contacts: readonly Contact[];
  readonly sensors: readonly { readonly sensor: Sensor; readonly position: Position }[];
};

export const frameAt = (scenario: Scenario, t: number): Frame => {
  const epochMs = Date.parse(scenario.epoch);
  const sensors = scenario.sensors.flatMap((sensor) => {
    const position = sensorPosition(sensor, scenario.vehicles, t, epochMs);
    return position ? [{ sensor, position }] : [];
  });
  const contacts = scenario.vehicles.flatMap((vehicle) => {
    const position = vehiclePosition(vehicle, t, epochMs);
    if (!position) return [];
    const ship = isShip(vehicle);
    const domains = domainsOf(ship, position.altM, phaseAt(vehicle, t) === 'boost', broadcastOf(vehicle, t));
    // A ship is seen (and its AIS aerial heard) by its mast, not its waterline.
    const target = ship ? { ...position, altM: position.altM + SHIP_MAST_M } : position;
    const seenBy = sensors
      .filter((s) => !carries(s.sensor, vehicle) && canDetect(s.sensor.spec, s.position, target, domains))
      .map((s) => s.sensor.id);
    const shown = isSilent(vehicle, t) ? { ...vehicle, affiliation: 'unknown' as const } : vehicle;
    return [{ vehicle: shown, position, seenBy }];
  });
  return { t, contacts, sensors };
};

export type FirstDetection = { readonly t: number; readonly sensorId: string };

/** Longer scenarios are about ships, which are slow enough to check less often. */
const LONG_S = 3 * 3600;
const stepFor = (s: Scenario): number => (s.durationS > LONG_S ? 20 : 5);

/** For each vehicle, when each sensor first saw it (seconds), checked every stepS seconds. */
export type DetectionLog = ReadonlyMap<string, ReadonlyMap<string, number>>;

export const detectionLog = (scenario: Scenario, stepS = stepFor(scenario)): DetectionLog => {
  const steps = Array.from({ length: Math.floor(scenario.durationS / stepS) + 1 }, (_, i) => i * stepS);
  const frames = steps.map((t) => frameAt(scenario, t));
  return new Map(
    scenario.vehicles.map((v) => {
      const firsts = new Map<string, number>();
      for (const f of frames) {
        const c = f.contacts.find((x) => x.vehicle.id === v.id);
        for (const id of c?.seenBy ?? []) if (!firsts.has(id)) firsts.set(id, f.t);
      }
      return [v.id, firsts];
    }),
  );
};

/** The earliest entry for each vehicle: how much warning the defence gets, and from which sensor. */
export const firstFromLog = (log: DetectionLog): ReadonlyMap<string, FirstDetection | null> =>
  new Map(
    [...log].map(([id, firsts]) => {
      const best = [...firsts].reduce<FirstDetection | null>(
        (acc, [sensorId, t]) => (acc === null || t < acc.t ? { t, sensorId } : acc),
        null,
      );
      return [id, best];
    }),
  );

export const firstDetections = (scenario: Scenario): ReadonlyMap<string, FirstDetection | null> =>
  firstFromLog(detectionLog(scenario));

/** When an AIS station first heard each ship; ships never heard are left out. */
export const firstHeard = (scenario: Scenario, log: DetectionLog): ReadonlyMap<string, number> => {
  const stations = aisStations(scenario);
  return new Map(
    [...log].flatMap(([id, firsts]) => {
      const times = [...firsts].flatMap(([sensorId, t]) => (stations.has(sensorId) ? [t] : []));
      return times.length > 0 ? [[id, Math.min(...times)] as const] : [];
    }),
  );
};

export const aisStations = (scenario: Scenario): ReadonlySet<string> =>
  new Set(scenario.sensors.filter((s) => s.spec.domains.includes('ais')).map((s) => s.id));

/** Speed over the ground at t in km/h, from positions a few seconds either side; null when not moving. */
export const speedKmhAt = (v: Vehicle, t: number, epochMs: number): number | null => {
  const a = vehiclePosition(v, t - 5, epochMs);
  const b = vehiclePosition(v, t + 5, epochMs);
  if (!a || !b) return null;
  return (distanceKm([a.lon, a.lat], [b.lon, b.lat]) / 10) * 3600;
};

/** Compass heading of a vehicle at t, from its positions a few seconds either side; null when standing. */
export const headingAt = (v: Vehicle, t: number, epochMs: number): number | null => {
  const a = vehiclePosition(v, t - 5, epochMs) ?? vehiclePosition(v, t, epochMs);
  const b = vehiclePosition(v, t + 5, epochMs) ?? vehiclePosition(v, t, epochMs);
  if (!a || !b || (a.lon === b.lon && a.lat === b.lat)) return null;
  return bearingDeg([a.lon, a.lat], [b.lon, b.lat]);
};
