import type { GeoProjection } from 'd3-geo';
import type { CoveredTarget } from '../sim/traffic.ts';
import { THEME } from './theme.ts';

/** Background traffic: density shading when crowded, small dots otherwise, never labelled. */

export type Mark = { readonly x: number; readonly y: number; readonly target: CoveredTarget };

/** More than this on screen and dots give way to shading. */
export const DOT_LIMIT = 1500;
export const CELL_PX = 14;

export const marksOnScreen = (
  targets: readonly CoveredTarget[],
  p: GeoProjection,
  width: number,
  height: number,
): readonly Mark[] =>
  targets.flatMap((target) => {
    const xy = p([target.lon, target.lat]);
    return xy && xy[0] >= 0 && xy[0] <= width && xy[1] >= 0 && xy[1] <= height
      ? [{ x: xy[0], y: xy[1], target }]
      : [];
  });

export type Cell = {
  readonly x: number;
  readonly y: number;
  readonly count: number;
  readonly covered: number;
};

export const densityCells = (marks: readonly Mark[]): readonly Cell[] => {
  const cells = new Map<string, { x: number; y: number; count: number; covered: number }>();
  for (const m of marks) {
    const x = Math.floor(m.x / CELL_PX) * CELL_PX;
    const y = Math.floor(m.y / CELL_PX) * CELL_PX;
    const key = `${x},${y}`;
    const c = cells.get(key) ?? { x, y, count: 0, covered: 0 };
    c.count += 1;
    if (m.target.covered) c.covered += 1;
    cells.set(key, c);
  }
  return [...cells.values()];
};

export const drawTraffic = (ctx: CanvasRenderingContext2D, marks: readonly Mark[]): void => {
  ctx.save();
  if (marks.length > DOT_LIMIT) {
    for (const c of densityCells(marks)) {
      ctx.globalAlpha = Math.min(0.4, 0.08 + Math.log2(1 + c.count) * 0.06);
      ctx.fillStyle = c.covered * 2 >= c.count ? THEME.trafficCovered : THEME.trafficUncovered;
      ctx.fillRect(c.x + 1, c.y + 1, CELL_PX - 2, CELL_PX - 2);
    }
  } else {
    ctx.globalAlpha = 0.75;
    for (const covered of [true, false]) {
      ctx.fillStyle = covered ? THEME.trafficCovered : THEME.trafficUncovered;
      for (const m of marks) if (m.target.covered === covered) ctx.fillRect(m.x - 1.5, m.y - 1.5, 3, 3);
    }
  }
  ctx.restore();
};

/** The dot under the pointer. None while shading, which has no single target to name. */
export const markNear = (marks: readonly Mark[], x: number, y: number, withinPx = 7): Mark | null => {
  if (marks.length > DOT_LIMIT) return null;
  let best: Mark | null = null;
  let bestPx = withinPx;
  for (const m of marks) {
    const d = Math.hypot(m.x - x, m.y - y);
    if (d <= bestPx) {
      best = m;
      bestPx = d;
    }
  }
  return best;
};

export const markText = ({ target: t }: Mark): string =>
  [
    t.kind === 'ship' ? 'Ship' : `Aircraft · ${Math.round(t.altM).toLocaleString('en-GB')} m`,
    t.covered ? 'inside radar cover' : 'outside radar cover',
  ].join(' · ');

const share = (targets: readonly CoveredTarget[]): string => {
  const n = targets.filter((t) => t.covered).length;
  return `${Math.round((n / targets.length) * 100)}% of ${targets.length.toLocaleString('en-GB')}`;
};

/** Aircraft and ships are counted apart: they are judged differently. */
export const coverText = (targets: readonly CoveredTarget[], altitude: string): string => {
  if (targets.length === 0) return 'No recorded traffic at this moment.';
  const air = targets.filter((t) => t.kind === 'aircraft');
  const sea = targets.filter((t) => t.kind === 'ship');
  return [
    "Inside this scenario's radar cover:",
    air.length > 0 ? `${share(air)} aircraft, as if at ${altitude}.` : '',
    sea.length > 0 ? `${share(sea)} ships, at mast height.` : '',
  ]
    .filter(Boolean)
    .join(' ');
};
