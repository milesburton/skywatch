import {
  aisStations,
  arrivalTime,
  type FirstDetection,
  type Frame,
  headingAt,
  isTransmitting,
  phaseAt,
  speedKmhAt,
} from '../sim/engine.ts';
import { type AlertPlan, alertFliers, alertMargin, type InterceptPlan } from '../sim/intercept.ts';
import type { Affiliation, Scenario, ShipClass, Vehicle, VehicleKind } from '../sim/model.ts';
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
  aircraft: 'Aircraft',
};

export const SHIP_CLASS_LABELS: Readonly<Record<ShipClass, string>> = {
  cargo: 'Cargo',
  tanker: 'Tanker',
  passenger: 'Passenger',
  fishing: 'Fishing',
  tug: 'Tug',
  'law-enforcement': 'Law enforcement',
  military: 'Military',
};

/** What AIS stations have heard of a ship: when they first did, and whether they hear it now. */
export type Reception = { readonly firstT: number | undefined; readonly isHeard: boolean };

/** A ship's AIS line. Its number is known once a station has heard it, its course only while one does. */
export const shipText = (
  v: Vehicle,
  t: number,
  epochMs: number,
  { firstT, isHeard }: Reception,
): string | null => {
  if (!v.ship) return null;
  const { shipClass, ais } = v.ship;
  const cls = SHIP_CLASS_LABELS[shipClass];
  if (!ais) return `${cls} · AIS off: radar only, not identified`;
  const isKnown = isHeard || (firstT !== undefined && firstT <= t);
  const who = isKnown ? `${cls} · MMSI ${ais.mmsi}` : cls;
  if (!isTransmitting(v, t))
    return `${who} · AIS off since ${clock(ais.offT ?? 0)}: radar only${isKnown ? ' from then on' : ', not identified'}`;
  if (!isHeard)
    return isKnown ? `${who} · out of AIS range now` : `${who} · AIS on, but no station has heard it yet`;
  const heading = headingAt(v, t, epochMs);
  const speed = speedKmhAt(v, t, epochMs);
  const course = heading === null ? '---' : `${String(Math.round(heading) % 360).padStart(3, '0')}°`;
  const knots = speed === null ? '0.0' : (speed / 1.852).toFixed(1);
  return `${who} · ${course} · ${knots} kn`;
};

/** "Seen by A, B, C and 4 more": a busy sky can have dozens of receivers on one track. */
export const seenText = (names: readonly string[], max = 3): string =>
  names.length <= max
    ? `Seen by ${names.join(', ')}`
    : `Seen by ${names.slice(0, max).join(', ')} and ${names.length - max} more`;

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
  /** For ships: class, and what AIS has told anyone about it so far. */
  readonly identity: string | null;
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

/** For a track fighters are sent to, or for one of those fighters: the reaction, in words. */
export const reactionText = (
  scenario: Scenario,
  vehicleId: string,
  plans: readonly InterceptPlan[],
): string | null => {
  const callsign = (id: string): string => scenario.vehicles.find((v) => v.id === id)?.callsign ?? id;
  const own = plans.find((p) => p.responder.id === vehicleId);
  if (own) {
    const r = own.responder;
    const off =
      own.launchT === null
        ? null
        : r.from.type === 'base'
          ? `Scrambled from ${r.from.name} ${clock(own.launchT)}`
          : `Left patrol ${clock(own.launchT)}`;
    if (!off) return `Waiting for ${callsign(r.target)} to be seen`;
    return own.interceptT === null
      ? `${off} · does not reach ${callsign(r.target)} in this scenario`
      : `${off} · reaches ${callsign(r.target)} ${clock(own.interceptT)}`;
  }
  const chasing = plans.filter((p) => p.responder.target === vehicleId);
  if (chasing.length === 0) return null;
  const reached = chasing
    .filter((p) => p.interceptT !== null)
    .sort((a, b) => (a.interceptT ?? 0) - (b.interceptT ?? 0))[0];
  if (!reached || reached.interceptT === null) return 'No fighter reaches it in this scenario';
  const after =
    reached.detectT === null
      ? ''
      : `, ${Math.round((reached.interceptT - reached.detectT) / 60)} min after first seen`;
  return `First reached by ${reached.responder.callsign} ${clock(reached.interceptT)}${after}`;
};

/** For the raid an alert answers: whether it was met before reaching the objective, in words. */
export const alertText = (alert: AlertPlan): string => {
  const [first, relief] = alertFliers(alert);
  const met = first?.plan.interceptT ?? null;
  if (alert.detectT === null) return 'Not seen, so no fighter is sent';
  if (!first || met === null)
    return alert.options.some((o) => o.status === 'busy')
      ? 'No free fighter can meet it'
      : 'No alert base can meet it';
  const handed =
    relief && first.status === 'sent' && alert.crossT !== null
      ? `, ${relief.base.name} takes over ${clock(relief.plan.interceptT ?? alert.crossT)}`
      : '';
  const margin = alertMargin(alert);
  const meets = `${first.base.name} meets it ${clock(met)}`;
  if (margin === null) return `${meets}${handed}`;
  const minutes = Math.round(Math.abs(margin) / 60);
  return `${meets}, ${minutes} min ${margin >= 0 ? 'before the site' : 'after it reaches the site'}${handed}`;
};

export const trackRows = (
  scenario: Scenario,
  frame: Frame,
  firstSeen: ReadonlyMap<string, FirstDetection | null>,
  /** When an AIS station first heard each ship. */
  heard: ReadonlyMap<string, number>,
  passes: readonly Pass[] = [],
  plans: readonly InterceptPlan[] = [],
  alerts: readonly AlertPlan[] = [],
): readonly TrackRow[] => {
  const name = (id: string): string => scenario.sensors.find((s) => s.id === id)?.name ?? id;
  const stations = aisStations(scenario);
  return [...frame.contacts]
    .filter((c) => c.vehicle.kind !== 'satellite' || c.seenBy.length > 0 || c.position.altM < 2_000_000)
    .sort((a, b) => ORDER[a.vehicle.affiliation] - ORDER[b.vehicle.affiliation])
    .map((c) => {
      const v = c.vehicle;
      const first = firstSeen.get(v.id) ?? null;
      const arrival = arrivalTime(v);
      const phase = phaseAt(v, frame.t);
      const lead = v.motion.type === 'ballistic' && arrival !== null ? `Impact ${clock(arrival)} · ` : '';
      const answering = v.silentT !== undefined && frame.t < v.silentT;
      const alert = alerts.find((a) => a.spec.target === v.id);
      const reaction = alert
        ? answering
          ? 'Answering as a civil flight'
          : alertText(alert)
        : reactionText(scenario, v.id, plans);
      const warning =
        reaction !== null
          ? reaction
          : v.swathKm !== undefined
            ? passText(scenario, v.id, passes, frame.t)
            : v.affiliation !== 'unknown' || arrival === null || v.ship !== undefined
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
        // The log is checked every few seconds, so a track can be in view just before its entry.
        firstSeen:
          first === null || (first.t > frame.t && c.seenBy.length === 0)
            ? 'Not yet seen'
            : `First seen ${clock(first.t)} by ${name(first.sensorId)}`,
        warning,
        identity: shipText(v, frame.t, Date.parse(scenario.epoch), {
          firstT: heard.get(v.id),
          isHeard: c.seenBy.some((id) => stations.has(id)),
        }),
      };
    });
};
