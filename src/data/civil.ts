import { distanceKm } from '../sim/geo.ts';
import type { Sensor } from '../sim/model.ts';
import sites from './civil-radars.json' with { type: 'json' };

/**
 * Real civil air traffic control radars, from public sources (one link per site in civil-radars.json).
 * They watch aircraft, not ships. Ranges are round figures by type, not performance data.
 */

export type CivilSite = (typeof sites)[number];
export const CIVIL_SITES: readonly CivilSite[] = sites;

const RANGE_KM: Readonly<Record<string, number>> = { 'en-route': 400, airport: 110 };
/** Nominal antenna height; real ground heights are not recorded. */
const ANTENNA_M = 50;

export const CIVIL_RADARS: readonly Sensor[] = CIVIL_SITES.map((s) => ({
  id: s.id,
  name: `${s.name} (civil ATC)`,
  kind: 'air-surveillance',
  spec: { rangeKm: RANGE_KM[s.type] as number, domains: ['air'] },
  mount: { type: 'fixed', lon: s.lon, lat: s.lat, altM: ANTENNA_M },
  source: s.source,
}));

/** A notional site is dropped when a real en-route radar stands this close. */
const REPLACES_KM = 200;

export const hasRealRadarNear = (lon: number, lat: number): boolean =>
  CIVIL_SITES.some((s) => s.type === 'en-route' && distanceKm([lon, lat], [s.lon, s.lat]) <= REPLACES_KM);
