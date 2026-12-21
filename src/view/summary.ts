import { arrivalTime, type FirstDetection, type Frame, phaseAt } from '../sim/engine.ts';
import type { Affiliation, Scenario, VehicleKind } from '../sim/model.ts';
import type { Pass } from '../sim/passes.ts';

/** The words in the side panel, worked out from a frame. No DOM here, so it can be tested. */

export const KIND_LABELS: Readonly<Record<VehicleKind, string>> = {
  airliner: 'Airliner',
  fighter: 'Fast jet',
  aew: 'Airborne radar',
  'cruise-missile': 'Low-flying, fast',
  drone: 'Drone',
  ship: 'Ship',
  warship: 'Warship',
  satellite: 'Satellite',
  'ballistic-missile': 'Ballistic missile',
};

const PHASE_LABELS = { boost: 'boost', midcourse: 'midcourse', reentry: 're-entry' } as const;

/** "T+04:05", or "T+1:02:03" past an hour. */
export const clock = (t: number): string => {
  const s = Math.max(0, Math.floor(t));
  const hh = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return hh > 0 ? `T+${hh}:${mm}:${ss}` : `T+${mm}:${ss}`;
};

export const utc = (epoch: string, t: number): string =>
  `${new Date(Date.parse(epoch) + t * 1000).toISOString().slice(11, 19)}Z`;

export const altitudeText = (altM: number): string =>
  altM >= 100_000
    ? `${Math.round(altM / 1000).toLocaleString('en-GB')} km`
    : `${Math.round(altM).toLocaleString('en-GB')} m`;

export type TrackRow = {
  readonly id: string;
  readonly callsign: string;
  readonly kind: string;
  readonly affiliation: Affiliation;
  readonly altitude: string;
  /** Names of the sensors that see it now. */
  readonly seenBy: readonly string[];
  readonly firstSeen: string;
  /**
   * For unknown tracks: how long the defence had between first seeing it and it arriving. For
   * imaging satellites: when they pass over the objective.
   */
  readonly warning: string | null;
};

const ORDER: Readonly<Record<Affiliation, number>> = { unknown: 0, friendly: 1, civil: 2 };

/** For an imaging satellite: when it is, was or will be over the scenario's objective. */
export const passText = (
  scenario: Scenario,
  vehicleId: string,
  passes: readonly Pass[],
  t: number,
): string | null => {
  const site = scenario.objective?.label.split(' · ')[0];
  if (!site) return null;
  const own = passes.filter((p) => p.vehicleId === vehicleId);
  const now = own.find((p) => p.start <= t && t <= p.end);
  const next = own.find((p) => p.start > t);
  const last = own.filter((p) => p.end < t).at(-1);
  if (now) return `Over ${site} now`;
  if (next)
    return `Over ${site} at ${clock(next.closest)}, in ${Math.max(1, Math.round((next.start - t) / 60))} min`;
  if (last) return `Passed over ${site} at ${clock(last.closest)}`;
  return `Does not pass over ${site} in this scenario`;
};

export const trackRows = (
  scenario: Scenario,
  frame: Frame,
  firstSeen: ReadonlyMap<string, FirstDetection | null>,
  passes: readonly Pass[] = [],
): readonly TrackRow[] => {
  const name = (id: string): string => scenario.sensors.find((s) => s.id === id)?.name ?? id;
  return [...frame.contacts]
    .filter((c) => c.vehicle.kind !== 'satellite' || c.seenBy.length > 0 || c.position.altM < 2_000_000)
    .sort((a, b) => ORDER[a.vehicle.affiliation] - ORDER[b.vehicle.affiliation])
    .map((c) => {
      const v = c.vehicle;
      const first = firstSeen.get(v.id) ?? null;
      const arrival = arrivalTime(v);
      const phase = phaseAt(v, frame.t);
      const lead = v.motion.type === 'ballistic' && arrival !== null ? `Impact ${clock(arrival)} · ` : '';
      const warning =
        v.swathKm !== undefined
          ? passText(scenario, v.id, passes, frame.t)
          : v.affiliation !== 'unknown' || arrival === null
            ? null
            : first === null
              ? `${lead}Not seen before arrival`
              : `${lead}${Math.round((arrival - first.t) / 60)} min warning before arrival`;
      return {
        id: v.id,
        callsign: v.callsign,
        kind:
          v.swathKm !== undefined
            ? `Imaging satellite · ${v.swathKm} km swath`
            : phase === null
              ? KIND_LABELS[v.kind]
              : `${KIND_LABELS[v.kind]} · ${PHASE_LABELS[phase]}`,
        affiliation: v.affiliation,
        altitude: altitudeText(c.position.altM),
        seenBy: c.seenBy.map(name),
        firstSeen:
          first === null ? 'Not yet seen' : `First seen ${clock(first.t)} by ${name(first.sensorId)}`,
        warning,
      };
    });
};
