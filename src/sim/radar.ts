import { distanceKm, type LonLat, type Position } from './geo.ts';

/**
 * Radar line of sight. Radio waves bend slightly with the atmosphere, which is usually modelled as an
 * Earth 4/3 its real size; that gives the familiar rule d ≈ 4.12 (√h₁ + √h₂) km with heights in
 * metres. See the "Radar horizon" page of the docs.
 */
export const horizonKm = (sensorAltM: number, targetAltM: number): number =>
  4.12 * (Math.sqrt(Math.max(0, sensorAltM)) + Math.sqrt(Math.max(0, targetAltM)));

/** What a sensor can look for: aircraft and cruise missiles, ships, or objects in space. */
export type Domain = 'air' | 'surface' | 'space';

/** Above this a target counts as being in space (the Kármán line). */
export const SPACE_ALT_M = 100_000;

/** Ships are always surface targets; anything else counts as space once above the Kármán line. */
export const domainOf = (isShip: boolean, altM: number): Domain =>
  isShip ? 'surface' : altM >= SPACE_ALT_M ? 'space' : 'air';

export type SensorSpec = {
  /** The furthest the radar reaches against a typical target, line of sight permitting (km). */
  readonly rangeKm: number;
  readonly domains: readonly Domain[];
};

/** The furthest a sensor at sensorAltM sees a target flying at targetAltM. */
export const detectionRangeKm = (spec: SensorSpec, sensorAltM: number, targetAltM: number): number =>
  Math.min(spec.rangeKm, horizonKm(sensorAltM, targetAltM));

/**
 * Seen when the target is above the radar's horizon (measured along the ground) and within its range
 * (measured in a straight line, so height counts: a satellite 20,000 km up is out of range even when
 * it is overhead).
 */
export const canDetect = (
  spec: SensorSpec,
  sensor: Position,
  target: Position,
  targetDomain: Domain,
): boolean => {
  if (!spec.domains.includes(targetDomain)) return false;
  const at: LonLat = [sensor.lon, sensor.lat];
  const groundKm = distanceKm(at, [target.lon, target.lat]);
  const slantKm = Math.hypot(groundKm, (target.altM - sensor.altM) / 1000);
  return groundKm <= horizonKm(sensor.altM, target.altM) && slantKm <= spec.rangeKm;
};
