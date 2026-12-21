import { vehiclePosition } from './engine.ts';
import { distanceKm, type LonLat } from './geo.ts';
import type { Scenario, Vehicle } from './model.ts';

/**
 * When an imaging satellite's swath covers a place. A satellite images a strip of ground centred on
 * the point beneath it; a place is covered while it is within half the swath of that point.
 */

export type Pass = {
  readonly vehicleId: string;
  /** Scenario seconds when the place enters and leaves the swath, and when it is closest. */
  readonly start: number;
  readonly end: number;
  readonly closest: number;
  /** Distance from the point beneath the satellite at its closest, km. */
  readonly offsetKm: number;
};

export const covers = (subPoint: LonLat, place: LonLat, swathKm: number): boolean =>
  distanceKm(subPoint, place) <= swathKm / 2;

export const passesOver = (scenario: Scenario, v: Vehicle, place: LonLat, stepS = 2): readonly Pass[] => {
  const swath = v.swathKm;
  if (swath === undefined) return [];
  const epochMs = Date.parse(scenario.epoch);
  const samples = Array.from({ length: Math.floor(scenario.durationS / stepS) + 1 }, (_, i) => {
    const t = i * stepS;
    const p = vehiclePosition(v, t, epochMs);
    return { t, km: p ? distanceKm([p.lon, p.lat], place) : Number.POSITIVE_INFINITY };
  });
  const inside = samples.map((s) => s.km <= swath / 2);
  const starts = samples.flatMap((_, i) => (inside[i] && !inside[i - 1] ? [i] : []));
  return starts.map((i) => {
    const run = samples.slice(i, inside.indexOf(false, i) === -1 ? undefined : inside.indexOf(false, i));
    const best = run.reduce((a, b) => (b.km < a.km ? b : a));
    return {
      vehicleId: v.id,
      start: run[0]?.t ?? 0,
      end: run.at(-1)?.t ?? 0,
      closest: best.t,
      offsetKm: best.km,
    };
  });
};

/** Every imaging pass over a place in the scenario, in time order. */
export const allPassesOver = (scenario: Scenario, place: LonLat, stepS = 2): readonly Pass[] =>
  scenario.vehicles.flatMap((v) => passesOver(scenario, v, place, stepS)).sort((a, b) => a.start - b.start);
