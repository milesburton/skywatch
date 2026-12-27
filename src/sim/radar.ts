import { distanceKm, type LonLat, type Position } from './geo.ts';

/**
 * Radar line of sight. Radio waves bend slightly with the atmosphere, which is usually modelled as an
 * Earth 4/3 its real size; that gives the familiar rule d ≈ 4.12 (√h₁ + √h₂) km with heights in
 * metres. See the "Radar horizon" page of the docs.
 */
export const horizonKm = (sensorAltM: number, targetAltM: number): number =>
  4.12 * (Math.sqrt(Math.max(0, sensorAltM)) + Math.sqrt(Math.max(0, targetAltM)));

/**
 * What a sensor can look for: aircraft and cruise missiles, ships, objects in space, or the hot
 * plume of a rocket climbing under power (which infrared satellites see). 'ads-b' and 'ais' are
 * broadcasts: receivers hear only targets that transmit them.
 */
export type Domain = 'air' | 'surface' | 'space' | 'boost' | 'ads-b' | 'ais';

/** What a target broadcasts about itself, if anything. */
export type Broadcast = 'ads-b' | 'ais' | null;

/** Radar and AIS see a ship by its mast and superstructure, taken as this high. */
export const SHIP_MAST_M = 20;

/** VHF reach of an AIS shore station, line of sight permitting: about 40 nautical miles. */
export const AIS_RANGE_KM = 74;

/** Above this a target counts as being in space (the Kármán line). */
export const SPACE_ALT_M = 100_000;

/** A rocket's plume is only clear of cloud and visible from orbit above about this height. */
export const PLUME_VISIBLE_ALT_M = 10_000;

/**
 * What kind of target something is. Ships are surface targets; anything else is in space above the
 * Kármán line, otherwise in the air. A rocket under power is also a boost target once clear of cloud.
 */
export const domainsOf = (
  isShip: boolean,
  altM: number,
  underPower = false,
  broadcast: Broadcast = null,
): readonly Domain[] => {
  const base: Domain = isShip ? 'surface' : altM >= SPACE_ALT_M ? 'space' : 'air';
  const plume: readonly Domain[] = underPower && altM >= PLUME_VISIBLE_ALT_M ? ['boost'] : [];
  return [base, ...plume, ...(broadcast ? [broadcast] : [])];
};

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
  targetDomains: readonly Domain[],
): boolean => {
  if (!spec.domains.some((d) => targetDomains.includes(d))) return false;
  const at: LonLat = [sensor.lon, sensor.lat];
  const groundKm = distanceKm(at, [target.lon, target.lat]);
  const slantKm = Math.hypot(groundKm, (target.altM - sensor.altM) / 1000);
  return groundKm <= horizonKm(sensor.altM, target.altM) && slantKm <= spec.rangeKm;
};
