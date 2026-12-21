import { bearingDeg, interpolate, type Position } from './geo.ts';
import type { Scenario, Sensor, Vehicle, Waypoint } from './model.ts';
import { satellitePosition } from './orbit.ts';
import { canDetect, domainOf } from './radar.ts';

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

export const vehiclePosition = (v: Vehicle, t: number, epochMs: number): Position | null =>
  v.motion.type === 'route'
    ? routePosition(v.motion.waypoints, t)
    : satellitePosition(v.motion.tle, new Date(epochMs + t * 1000));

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

const isShip = (v: Vehicle): boolean => v.kind === 'ship' || v.kind === 'warship';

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
    const domain = domainOf(isShip(vehicle), position.altM);
    const seenBy = sensors
      .filter((s) => !carries(s.sensor, vehicle) && canDetect(s.sensor.spec, s.position, position, domain))
      .map((s) => s.sensor.id);
    return [{ vehicle, position, seenBy }];
  });
  return { t, contacts, sensors };
};

export type FirstDetection = { readonly t: number; readonly sensorId: string };

/**
 * When each vehicle was first seen, and by which sensor, checked every stepS seconds. This is the
 * number the scenarios are about: how much warning the defence gets.
 */
export const firstDetections = (
  scenario: Scenario,
  stepS = 5,
): ReadonlyMap<string, FirstDetection | null> => {
  const steps = Array.from({ length: Math.floor(scenario.durationS / stepS) + 1 }, (_, i) => i * stepS);
  const frames = steps.map((t) => frameAt(scenario, t));
  return new Map(
    scenario.vehicles.map((v) => {
      const hit = frames
        .map((f) => ({ t: f.t, contact: f.contacts.find((c) => c.vehicle.id === v.id) }))
        .find((x) => (x.contact?.seenBy.length ?? 0) > 0);
      return [v.id, hit?.contact ? { t: hit.t, sensorId: hit.contact.seenBy[0] as string } : null];
    }),
  );
};

/** Compass heading of a vehicle at t, from its positions a few seconds either side; null when standing. */
export const headingAt = (v: Vehicle, t: number, epochMs: number): number | null => {
  const a = vehiclePosition(v, t - 5, epochMs) ?? vehiclePosition(v, t, epochMs);
  const b = vehiclePosition(v, t + 5, epochMs) ?? vehiclePosition(v, t, epochMs);
  if (!a || !b || (a.lon === b.lon && a.lat === b.lat)) return null;
  return bearingDeg([a.lon, a.lat], [b.lon, b.lat]);
};
