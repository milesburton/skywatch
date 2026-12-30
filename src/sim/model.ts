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
  /** For ships: the class, and the AIS identity it broadcasts (null when its AIS is off). */
  readonly ship?: ShipInfo;
  /** Whether it broadcasts ADS-B. Airliners do unless told otherwise; nothing else does. */
  readonly adsb?: boolean;
  /** When it stops answering, in seconds from the start: no more ADS-B, and it shows as unknown. */
  readonly silentT?: number;
};

/** Ship classes, after the AIS ship-type groups. See the "Ships and AIS" page of the docs. */
export type ShipClass = 'cargo' | 'tanker' | 'passenger' | 'fishing' | 'tug' | 'law-enforcement' | 'military';

export type ShipInfo = {
  readonly shipClass: ShipClass;
  /** Invented 9-digit MMSI; null when the ship is not transmitting AIS. */
  readonly ais: {
    readonly mmsi: string;
    /** When it switches its AIS off, in seconds from the start; left out if it never does. */
    readonly offT?: number;
  } | null;
};

export type SensorKind =
  'early-warning' | 'infrared' | 'air-surveillance' | 'coastal' | 'naval' | 'airborne' | 'ads-b' | 'ais';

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

/** A base holding fighters at alert. `role` says whether a source supports that it really does. */
export type AlertBase = {
  readonly id: string;
  readonly callsign: string;
  readonly name: string;
  readonly nation: 'UK' | 'FR';
  readonly role: 'sourced' | 'assumed';
  readonly lon: number;
  readonly lat: number;
  readonly speedKmh: number;
  readonly radiusKm: number;
  readonly source: string;
};

/** Notional seconds from first detection to a fighter airborne, one step at a time. */
export type AlertChain = {
  readonly identifyS: number;
  readonly decideS: number;
  readonly scrambleS: number;
};

/** A raid to answer: one of the bases is chosen to meet `target`. */
export type AlertSpec = {
  readonly target: string;
  /** More tracks to answer. Each base only goes once; the first seen is answered first. */
  readonly alsoTargets?: readonly string[];
  readonly chain: AlertChain;
  readonly bases: readonly AlertBase[];
  /** West-to-east line between two air forces (UK north of it); crossing it hands the track over. */
  readonly handOver?: { readonly boundary: readonly (readonly [number, number])[] };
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
  readonly alert?: AlertSpec;
  /** The radar whose loss the what-if switches offer. */
  readonly keyRadar?: string;
  /** Sensors there for wider cover: drawn faintly until zoomed in, so the lesson's own stand out. */
  readonly backdrop?: ReadonlySet<string>;
  /** Far-off cover drawn like any other sensor, without making the map count as crowded. */
  readonly cover?: ReadonlySet<string>;
  /** Opens with the recorded background traffic on, and at this coverage height. */
  readonly traffic?: boolean;
  readonly coverageAltM?: number;
};
