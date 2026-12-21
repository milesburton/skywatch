import type { Scenario, Sensor, SensorKind } from '../sim/model.ts';
import type { Domain } from '../sim/radar.ts';

/**
 * Sensors you place yourself. Each type uses the same round figures as the built-in sensors, so a
 * placed radar behaves like the real ones near it would. They exist only in your browser and link.
 */

export type PlacedType = 'mast' | 'hilltop' | 'space';

export type PlacedSensor = { readonly type: PlacedType; readonly lon: number; readonly lat: number };

type TypeSpec = {
  readonly label: string;
  readonly short: string;
  readonly kind: SensorKind;
  readonly altM: number;
  readonly rangeKm: number;
  readonly domains: readonly Domain[];
};

export const PLACED_TYPES: Readonly<Record<PlacedType, TypeSpec>> = {
  mast: {
    label: 'Coastal radar · 30 m mast',
    short: 'coastal',
    kind: 'air-surveillance',
    altM: 30,
    rangeKm: 400,
    domains: ['air', 'surface'],
  },
  hilltop: {
    label: 'Hilltop radar · 300 m',
    short: 'hilltop',
    kind: 'air-surveillance',
    altM: 300,
    rangeKm: 400,
    domains: ['air', 'surface'],
  },
  space: {
    label: 'Space-watching radar',
    short: 'space',
    kind: 'early-warning',
    altM: 100,
    rangeKm: 4800,
    domains: ['space'],
  },
};

export const MAX_PLACED = 8;

const CODES: Readonly<Record<PlacedType, string>> = { mast: 'm', hilltop: 'h', space: 's' };

export const placedSensors = (placed: readonly PlacedSensor[]): readonly Sensor[] =>
  placed.map((p, i) => {
    const spec = PLACED_TYPES[p.type];
    return {
      id: `yours-${i + 1}`,
      name: `Your radar ${i + 1} (${spec.short})`,
      kind: spec.kind,
      spec: { rangeKm: spec.rangeKm, domains: spec.domains },
      mount: { type: 'fixed', lon: p.lon, lat: p.lat, altM: spec.altM },
      source: 'Placed by you',
    };
  });

/** For the link: "h:-1.50,60.20;m:2.00,58.00". */
export const encodePlaced = (placed: readonly PlacedSensor[]): string =>
  placed.map((p) => `${CODES[p.type]}:${p.lon.toFixed(2)},${p.lat.toFixed(2)}`).join(';');

/** Reads a link's sensors, skipping anything malformed and keeping at most MAX_PLACED. */
export const decodePlaced = (text: string | null): readonly PlacedSensor[] =>
  (text ?? '')
    .split(';')
    .flatMap((part) => {
      const m = /^([mhs]):(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(part.trim());
      const type = (Object.keys(CODES) as PlacedType[]).find((k) => CODES[k] === m?.[1]);
      const lon = Number(m?.[2]);
      const lat = Number(m?.[3]);
      return type && Math.abs(lon) <= 180 && Math.abs(lat) <= 85 ? [{ type, lon, lat }] : [];
    })
    .slice(0, MAX_PLACED);

/** The scenario as you have set it up: your sensors added, any you switched off removed. */
export const scenarioWith = (
  scenario: Scenario,
  placed: readonly PlacedSensor[],
  disabled: ReadonlySet<string>,
): Scenario => ({
  ...scenario,
  sensors: [...scenario.sensors, ...placedSensors(placed)].filter((x) => !disabled.has(x.id)),
});
