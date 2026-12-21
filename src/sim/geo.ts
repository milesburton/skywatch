/** Positions on a spherical Earth. Physics happens here; the Mercator map only draws the result. */

export const EARTH_RADIUS_KM = 6371;

export type LonLat = readonly [lon: number, lat: number];

/** A point in space: longitude and latitude in degrees, altitude above sea level in metres. */
export type Position = { readonly lon: number; readonly lat: number; readonly altM: number };

const rad = (deg: number): number => (deg * Math.PI) / 180;
const deg = (r: number): number => (r * 180) / Math.PI;

/** Great-circle distance in kilometres. */
export const distanceKm = (a: LonLat, b: LonLat): number => {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** Initial compass bearing from a to b, degrees clockwise from north. */
export const bearingDeg = (a: LonLat, b: LonLat): number => {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x =
    Math.cos(rad(a[1])) * Math.sin(rad(b[1])) -
    Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return (deg(Math.atan2(y, x)) + 360) % 360;
};

/** The point km away from a on the given initial bearing. */
export const destination = (a: LonLat, bearing: number, km: number): LonLat => {
  const d = km / EARTH_RADIUS_KM;
  const b = rad(bearing);
  const lat1 = rad(a[1]);
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b));
  const lon2 =
    rad(a[0]) +
    Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return [((deg(lon2) + 540) % 360) - 180, deg(lat2)];
};

/** The point a fraction f of the way from a to b along the great circle. */
export const interpolate = (a: LonLat, b: LonLat, f: number): LonLat => {
  const d = distanceKm(a, b) / EARTH_RADIUS_KM;
  if (d < 1e-9) return a;
  const sa = Math.sin((1 - f) * d) / Math.sin(d);
  const sb = Math.sin(f * d) / Math.sin(d);
  const [lon1, lat1, lon2, lat2] = [rad(a[0]), rad(a[1]), rad(b[0]), rad(b[1])];
  const x = sa * Math.cos(lat1) * Math.cos(lon1) + sb * Math.cos(lat2) * Math.cos(lon2);
  const y = sa * Math.cos(lat1) * Math.sin(lon1) + sb * Math.cos(lat2) * Math.sin(lon2);
  const z = sa * Math.sin(lat1) + sb * Math.sin(lat2);
  return [deg(Math.atan2(y, x)), deg(Math.atan2(z, Math.hypot(x, y)))];
};

/** Kilometres along the surface as degrees of arc, which is what d3's geoCircle takes as a radius. */
export const kmToArcDeg = (km: number): number => deg(km / EARTH_RADIUS_KM);

/**
 * How much the Mercator projection enlarges distances at a latitude: 1 at the equator, about 1.7 over
 * northern England. See the "Mercator" page of the docs.
 */
export const mercatorScale = (lat: number): number => 1 / Math.cos(rad(lat));
