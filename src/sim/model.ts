import type { BallisticSpec } from './ballistic.ts';
import type { Tle } from './orbit.ts';
import type { SensorSpec } from './radar.ts';

export type VehicleKind =
  | 'airliner'
  | 'fighter'
  | 'aew'
  | 'cruise-missile'
  | 'drone'
  | 'ship'
  | 'warship'
  | 'satellite'
  | 'ballistic-missile'
  | 'aircraft';

/** Who a track belongs to, which decides its colour: white for civil, orange for the one that matters. */
export type Affiliation = 'civil' | 'friendly' | 'unknown';

/** A point on a scripted route: seconds from the start of the scenario, and where to be then. */
export type Waypoint = {
  readonly t: number;
  readonly lon: number;
  readonly lat: number;
  readonly altM: number;
};

export type Motion =
  | { readonly type: 'route'; readonly waypoints: readonly Waypoint[] }
  | { readonly type: 'orbit'; readonly tle: Tle }
  | { readonly type: 'ballistic'; readonly spec: BallisticSpec };

export type Vehicle = {
  readonly id: string;
  /** Short label for the map tag, e.g. "BAW 432". */
  readonly callsign: string;
  readonly kind: VehicleKind;
  readonly affiliation: Affiliation;
  readonly motion: Motion;
  /** For imaging satellites: the width of the strip of ground they picture, km. */
  readonly swathKm?: number;
};

export type SensorKind = 'early-warning' | 'infrared' | 'air-surveillance' | 'naval' | 'airborne';

export type Sensor = {
  readonly id: string;
  readonly name: string;
  readonly kind: SensorKind;
  readonly spec: SensorSpec;
  /** A fixed site (antenna height above sea level), or carried by a vehicle, mastM above it. */
  readonly mount:
    | { readonly type: 'fixed'; readonly lon: number; readonly lat: number; readonly altM: number }
    | { readonly type: 'vehicle'; readonly vehicleId: string; readonly mastM: number };
  /** Where the figures came from, shown in the docs. */
  readonly source: string;
};

export type Objective = { readonly label: string; readonly lon: number; readonly lat: number };

/**
 * A fighter that responds to a track: from a base on quick reaction alert, or by leaving a patrol.
 * delayS is the time from first detection to setting off; speedKmh its notional transit speed.
 */
export type Responder = {
  readonly id: string;
  readonly callsign: string;
  /** The vehicle id it is sent to. */
  readonly target: string;
  readonly from:
    | { readonly type: 'base'; readonly name: string; readonly lon: number; readonly lat: number }
    | { readonly type: 'patrol'; readonly vehicleId: string };
  readonly delayS: number;
  readonly speedKmh: number;
};

/** A map area to open the scenario on, in degrees. */
export type Bounds = {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
};

export type Scenario = {
  readonly id: string;
  readonly title: string;
  /** One line under the title saying what to watch for. */
  readonly brief: string;
  /** Wall-clock start, which places the satellites. */
  readonly epoch: string;
  readonly durationS: number;
  readonly vehicles: readonly Vehicle[];
  readonly sensors: readonly Sensor[];
  readonly objective?: Objective;
  /** Where the map opens; the UK and its approaches when left out. */
  readonly bounds?: Bounds;
  readonly responders?: readonly Responder[];
};
