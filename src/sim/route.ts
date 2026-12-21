import { distanceKm } from './geo.ts';
import type { Waypoint } from './model.ts';

/** [longitude, latitude, altitude in metres] */
export type Leg = readonly [lon: number, lat: number, altM: number];

/**
 * Turns a list of points and a steady speed into timed waypoints, so scenarios are written as
 * places, not as times. startT shifts the route: negative starts it already under way.
 */
export const route = (points: readonly Leg[], speedKmh: number, startT = 0): readonly Waypoint[] => {
  const legS = points.map((pt, i) => {
    const prev = points[i - 1];
    return prev ? (distanceKm([prev[0], prev[1]], [pt[0], pt[1]]) / speedKmh) * 3600 : 0;
  });
  return points.map(([lon, lat, altM], i) => ({
    t: startT + legS.slice(0, i + 1).reduce((a, b) => a + b, 0),
    lon,
    lat,
    altM,
  }));
};

/** A racetrack orbit flown back and forth between two points until endT, as airborne radars do. */
export const racetrack = (a: Leg, b: Leg, speedKmh: number, endT: number): readonly Waypoint[] => {
  const legS = (distanceKm([a[0], a[1]], [b[0], b[1]]) / speedKmh) * 3600;
  const count = Math.ceil(endT / legS) + 1;
  return Array.from({ length: count + 1 }, (_, i) => {
    const [lon, lat, altM] = i % 2 === 0 ? a : b;
    return { t: i * legS, lon, lat, altM };
  });
};
