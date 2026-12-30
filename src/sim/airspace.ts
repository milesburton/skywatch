import type { LonLat } from './geo.ts';
import type { AlertBase } from './model.ts';

/** Which side of a west-to-east boundary a point is on. Beyond its ends the end latitude carries on. */
export const nationAt = (boundary: readonly LonLat[], [lon, lat]: LonLat): AlertBase['nation'] => {
  const i = boundary.findIndex(([x]) => x >= lon);
  const b = boundary[i < 0 ? boundary.length - 1 : i] as LonLat;
  const a = boundary[i < 0 ? boundary.length - 1 : Math.max(0, i - 1)] as LonLat;
  const f = b[0] === a[0] ? 0 : (lon - a[0]) / (b[0] - a[0]);
  return lat >= a[1] + (b[1] - a[1]) * f ? 'UK' : 'FR';
};
