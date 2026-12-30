import type { LonLat } from '../sim/geo.ts';

/**
 * A notional line between UK and French airspace, down the middle of the Channel. It is drawn by hand
 * for the hand-over lesson and is not the real flight information region boundary.
 */
export const CHANNEL_BOUNDARY: readonly LonLat[] = [
  [-12, 48.5],
  [-8, 48.8],
  [-2, 50],
  [0, 50.2],
  [1.5, 51],
  [3, 51.5],
];
