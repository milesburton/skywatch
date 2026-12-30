import { nationAt } from './airspace.ts';
import { firstDetections, frameAt, vehiclePosition } from './engine.ts';
import { distanceKm, type LonLat, type Position } from './geo.ts';
import type { AlertBase, AlertSpec, Responder, Scenario, Vehicle, Waypoint } from './model.ts';

/**
 * Reaction time: how long from a track first being seen to a fighter reaching it. A responder waits
 * for the first detection, takes its delay to get going (a scramble from base, or a turn off its
 * patrol), then flies straight at its speed to the earliest point where it can meet the track, and
 * follows it from there. Figures are notional; see the "Fighter reaction time" page.
 */

export type InterceptPlan = {
  readonly responder: Responder;
  /** When the track was first seen, or null if never. */
  readonly detectT: number | null;
  /** When the fighter sets off, and when and where it reaches the track; null if it cannot. */
  readonly launchT: number | null;
  readonly interceptT: number | null;
  readonly point: LonLat | null;
  /** When the fighter breaks off; it stays with the track to the end when left out. */
  readonly untilT?: number;
};

/** When the meeting may happen: from `fromT`, and before `toT`. */
type Window = { readonly fromT?: number; readonly toT?: number };

const SEARCH_STEP_S = 5;

const startOf = (scenario: Scenario, r: Responder, t: number): Position | null =>
  r.from.type === 'base'
    ? { lon: r.from.lon, lat: r.from.lat, altM: 0 }
    : (() => {
        const from = r.from;
        const patrol = scenario.vehicles.find((v) => v.id === from.vehicleId);
        return patrol ? vehiclePosition(patrol, t, Date.parse(scenario.epoch)) : null;
      })();

export const planIntercept = (
  scenario: Scenario,
  r: Responder,
  detectT: number | null,
  /** The furthest from its start the fighter may meet the track. */
  maxKm: number = Number.POSITIVE_INFINITY,
  { fromT = 0, toT = Number.POSITIVE_INFINITY }: Window = {},
): InterceptPlan => {
  const none = { responder: r, detectT, launchT: null, interceptT: null, point: null };
  if (detectT === null) return none;
  const launchT = detectT + r.delayS;
  const start = startOf(scenario, r, launchT);
  const target = scenario.vehicles.find((v) => v.id === r.target);
  if (!start || !target || launchT > scenario.durationS) return { ...none, launchT };
  const epochMs = Date.parse(scenario.epoch);
  const steps = Math.floor((scenario.durationS - launchT) / SEARCH_STEP_S);
  const hit = Array.from({ length: steps + 1 }, (_, i) => launchT + i * SEARCH_STEP_S).find((t) => {
    const p = t >= fromT && t < toT ? vehiclePosition(target, t, epochMs) : null;
    if (p === null) return false;
    const km = distanceKm([start.lon, start.lat], [p.lon, p.lat]);
    return km <= maxKm && km <= (r.speedKmh * (t - launchT)) / 3600;
  });
  const at = hit === undefined ? null : vehiclePosition(target, hit, epochMs);
  return at && hit !== undefined
    ? { ...none, launchT, interceptT: hit, point: [at.lon, at.lat] }
    : { ...none, launchT };
};

/** How close to the objective counts as having got there. */
export const OBJECTIVE_KM = 25;

export type AlertOption = {
  readonly base: AlertBase;
  readonly plan: InterceptPlan;
  /** `out-of-range` could meet it, but only beyond its radius; `no-intercept` cannot meet it at all. */
  /** `takes-over` is the other air force's fighter, meeting the track once it crosses the boundary. */
  readonly status: 'sent' | 'takes-over' | 'standing-by' | 'out-of-range' | 'no-intercept' | 'waiting';
};

export type AlertPlan = {
  readonly spec: AlertSpec;
  readonly detectT: number | null;
  readonly options: readonly AlertOption[];
  /** When the track reaches the objective; null if it never does. */
  readonly objectiveT: number | null;
  /** When the track crosses into the other air force's airspace; null without a hand-over. */
  readonly crossT: number | null;
};

const timesFrom = (scenario: Scenario, from: number): readonly number[] =>
  Array.from(
    { length: Math.max(0, Math.floor((scenario.durationS - from) / SEARCH_STEP_S) + 1) },
    (_, i) => from + i * SEARCH_STEP_S,
  );

/** Whose airspace the track is in when the alert starts, and when it leaves it. */
const handOverOf = (scenario: Scenario, spec: AlertSpec, detectT: number | null) => {
  const v = scenario.vehicles.find((x) => x.id === spec.target);
  if (!spec.handOver || !v || detectT === null) return null;
  const { boundary } = spec.handOver;
  const epochMs = Date.parse(scenario.epoch);
  const sideAt = (t: number) => {
    const p = vehiclePosition(v, t, epochMs);
    return p ? nationAt(boundary, [p.lon, p.lat]) : null;
  };
  const first = sideAt(detectT);
  const crossT = timesFrom(scenario, detectT).find((t) => {
    const side = sideAt(t);
    return side !== null && side !== first;
  });
  return first && crossT !== undefined ? { first, crossT } : null;
};

/**
 * When the alert starts: the first detection, or for a flight that stops answering, the first time it
 * is seen after that.
 */
const alertTime = (scenario: Scenario, target: string, firstSeen: number | null): number | null => {
  const silentT = scenario.vehicles.find((v) => v.id === target)?.silentT;
  if (silentT === undefined || firstSeen === null) return firstSeen;
  return (
    timesFrom(scenario, silentT).find((t) =>
      frameAt(scenario, t).contacts.some((c) => c.vehicle.id === target && c.seenBy.length > 0),
    ) ?? null
  );
};

const objectiveTime = (scenario: Scenario, target: string): number | null => {
  const v = scenario.vehicles.find((x) => x.id === target);
  const o = scenario.objective;
  if (!v || !o) return null;
  const epochMs = Date.parse(scenario.epoch);
  const steps = Math.floor(scenario.durationS / SEARCH_STEP_S);
  return (
    Array.from({ length: steps + 1 }, (_, i) => i * SEARCH_STEP_S).find((t) => {
      const p = vehiclePosition(v, t, epochMs);
      return p !== null && distanceKm([o.lon, o.lat], [p.lon, p.lat]) <= OBJECTIVE_KM;
    }) ?? null
  );
};

/**
 * Works out what each alert base could do, and sends the one that meets the track soonest. With a
 * hand-over, each air force sends one: the first before the boundary, the other from it onwards.
 */
export const planAlert = (scenario: Scenario, spec: AlertSpec, detectT: number | null): AlertPlan => {
  const { identifyS, decideS, scrambleS } = spec.chain;
  const hand = handOverOf(scenario, spec, detectT);
  const takesOver = (base: AlertBase): boolean => hand !== null && base.nation !== hand.first;
  const tried = spec.bases.map((base) => {
    const r: Responder = {
      id: base.id,
      callsign: base.callsign,
      target: spec.target,
      from: { type: 'base', name: base.name, lon: base.lon, lat: base.lat },
      delayS: identifyS + decideS + scrambleS,
      speedKmh: base.speedKmh,
    };
    const window = hand === null ? {} : takesOver(base) ? { fromT: hand.crossT } : { toT: hand.crossT };
    return {
      base,
      plan: planIntercept(scenario, r, detectT, base.radiusKm, window),
      unlimited: planIntercept(scenario, r, detectT, Number.POSITIVE_INFINITY, window),
    };
  });
  // Soonest to meet; when several would be waiting at the boundary, the nearest of them.
  const soonest = (side: readonly (typeof tried)[number][]) => {
    const km = ({ base, plan }: (typeof tried)[number]): number =>
      plan.point ? distanceKm([base.lon, base.lat], plan.point) : Number.POSITIVE_INFINITY;
    return side
      .filter((t) => t.plan.interceptT !== null)
      .sort((a, b) => (a.plan.interceptT ?? 0) - (b.plan.interceptT ?? 0) || km(a) - km(b))[0];
  };
  const sent = soonest(tried.filter((t) => !takesOver(t.base)));
  const relief = soonest(tried.filter((t) => takesOver(t.base)));
  const status = (t: (typeof tried)[number]): AlertOption['status'] => {
    if (detectT === null) return 'waiting';
    if (t === sent) return 'sent';
    if (t === relief) return 'takes-over';
    if (t.plan.interceptT !== null) return 'standing-by';
    return t.unlimited.interceptT !== null ? 'out-of-range' : 'no-intercept';
  };
  return {
    spec,
    detectT,
    options: tried.map((t) => ({
      base: t.base,
      plan: t === sent && hand ? { ...t.plan, untilT: hand.crossT } : t.plan,
      status: status(t),
    })),
    objectiveT: objectiveTime(scenario, spec.target),
    crossT: hand?.crossT ?? null,
  };
};

/** The fighters that fly: the one sent, then the one taking over. */
export const alertFliers = (alert: AlertPlan): readonly AlertOption[] =>
  (['sent', 'takes-over'] as const).flatMap((s) => alert.options.filter((o) => o.status === s));

/** Seconds to spare: positive when the fighter meets the track before the objective; null if never. */
export const alertMargin = (alert: AlertPlan): number | null => {
  const met = alertFliers(alert)[0]?.plan.interceptT ?? null;
  return met === null || alert.objectiveT === null ? null : alert.objectiveT - met;
};

/** The fighter's path: start, straight to the meeting point, then along with the track. */
const responsePath = (scenario: Scenario, plan: InterceptPlan): readonly Waypoint[] => {
  const { responder: r, launchT, interceptT } = plan;
  const target = scenario.vehicles.find((v) => v.id === r.target);
  if (launchT === null || interceptT === null || !target) return [];
  const epochMs = Date.parse(scenario.epoch);
  const start = startOf(scenario, r, launchT);
  if (!start) return [];
  // Once it reaches the track it stays with it until it breaks off, or the scenario ends.
  const shadowEnd = plan.untilT ?? scenario.durationS;
  const times = Array.from(
    { length: Math.floor((shadowEnd - interceptT) / 30) + 1 },
    (_, i) => interceptT + i * 30,
  );
  const follow = [...times, ...(times.at(-1) === shadowEnd ? [] : [shadowEnd])].flatMap((t) => {
    const p = vehiclePosition(target, t, epochMs);
    return p ? [{ t, lon: p.lon, lat: p.lat, altM: p.altM }] : [];
  });
  return [{ t: launchT, lon: start.lon, lat: start.lat, altM: start.altM }, ...follow];
};

const asFighter = (r: Responder, waypoints: readonly Waypoint[]): Vehicle => ({
  id: r.id,
  callsign: r.callsign,
  kind: 'fighter',
  affiliation: 'friendly',
  motion: { type: 'route', waypoints },
});

/**
 * The scenario with its responders flying: QRA fighters added once they launch, patrol fighters
 * leaving their patrol for the intercept. Depends on the sensors, so switching one off changes it.
 */
export const withResponses = (
  scenario: Scenario,
): {
  readonly scenario: Scenario;
  readonly plans: readonly InterceptPlan[];
  readonly alert?: AlertPlan;
} => {
  const written = scenario.responders ?? [];
  if (written.length === 0 && !scenario.alert) return { scenario, plans: [] };
  const first = firstDetections(scenario);
  const alert = scenario.alert
    ? planAlert(
        scenario,
        scenario.alert,
        alertTime(scenario, scenario.alert.target, first.get(scenario.alert.target)?.t ?? null),
      )
    : undefined;
  const plans = [
    ...written.map((r) => planIntercept(scenario, r, first.get(r.target)?.t ?? null)),
    ...(alert ? alertFliers(alert).map((o) => o.plan) : []),
  ];
  const withPaths = plans.map((plan) => ({ plan, path: responsePath(scenario, plan) }));
  const diverted = scenario.vehicles.map((v) => {
    const own = withPaths.find(
      ({ plan }) => plan.responder.from.type === 'patrol' && plan.responder.id === v.id,
    );
    if (!own || own.path.length === 0 || v.motion.type !== 'route' || own.plan.launchT === null) return v;
    const launchT = own.plan.launchT;
    return {
      ...v,
      motion: {
        type: 'route' as const,
        waypoints: [...v.motion.waypoints.filter((w) => w.t < launchT), ...own.path],
      },
    };
  });
  const scrambled = withPaths
    .filter(({ plan, path }) => plan.responder.from.type === 'base' && path.length > 0)
    .map(({ plan, path }) => asFighter(plan.responder, path));
  const vehicles = [...diverted, ...scrambled];
  return { scenario: { ...scenario, vehicles }, plans, ...(alert ? { alert } : {}) };
};
