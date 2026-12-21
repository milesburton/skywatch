import { type GeoProjection, geoMercator } from 'd3-geo';

/** The map's framing: the UK and its approaches, plus zoom and pan on top of that. */

export type Viewport = {
  readonly width: number;
  readonly height: number;
  /** Zoom factor over the default framing, and pan in screen pixels. */
  readonly zoom: number;
  readonly panX: number;
  readonly panY: number;
};

/** The default view: Iceland's coast to Denmark, Biscay to the Norwegian Sea. */
const FRAME = {
  type: 'MultiPoint' as const,
  coordinates: [
    [-16, 47],
    [14, 47],
    [-16, 63],
    [14, 63],
  ],
};

export const projectionFor = (v: Viewport): GeoProjection => {
  const base = geoMercator().fitExtent(
    [
      [20, 20],
      [v.width - 20, v.height - 20],
    ],
    FRAME,
  );
  const [tx, ty] = base.translate();
  const cx = v.width / 2;
  const cy = v.height / 2;
  return base
    .scale(base.scale() * v.zoom)
    .translate([cx + (tx - cx) * v.zoom + v.panX, cy + (ty - cy) * v.zoom + v.panY]);
};

export const MIN_ZOOM = 0.6;
export const MAX_ZOOM = 12;

/** Zooms by factor around a screen point, keeping that point still. */
export const zoomAt = (v: Viewport, factor: number, x: number, y: number): Viewport => {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * factor));
  const k = zoom / v.zoom;
  const cx = v.width / 2;
  const cy = v.height / 2;
  // The point under the cursor, relative to the centre, scales by k; shift the pan to undo that.
  return { ...v, zoom, panX: x - cx - (x - cx - v.panX) * k, panY: y - cy - (y - cy - v.panY) * k };
};
