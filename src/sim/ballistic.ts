import { distanceKm, interpolate, type LonLat, type Position } from './geo.ts';

/**
 * A ballistic missile's flight, simplified for teaching: a powered climb (boost), an unpowered arc
 * through space (midcourse) and the fall back through the atmosphere (re-entry). Flight time and
 * peak height follow published rules of thumb for the range; see the "Ballistic missiles" page.
 */

export type BallisticSpec = {
  readonly launch: LonLat;
  readonly target: LonLat;
  /** Scenario time of launch, in seconds. */
  readonly launchT: number;
  /** Override the rule-of-thumb flight time (s) or peak height (km). */
  readonly flightS?: number;
  readonly apogeeKm?: number;
};

export type Phase = 'boost' | 'midcourse' | 'reentry';

export type BallisticPlan = {
  readonly rangeKm: number;
  readonly flightS: number;
  readonly apogeeKm: number;
  readonly boostS: number;
  /** Height at the end of the boost (burnout), km. */
  readonly burnoutKm: number;
};

/** Roughly 15 minutes for 3,500 km and 33 for 10,000 km. */
export const flightTimeS = (rangeKm: number): number => 300 + rangeKm / 6;

/** About a quarter of the range on a minimum-energy path, levelling off for the longest ranges. */
export const apogeeKmFor = (rangeKm: number): number => Math.min(0.25 * rangeKm, 1300);

const BOOST_S = 180;
const BURNOUT_KM = 200;

export const plan = (spec: BallisticSpec): BallisticPlan => {
  const rangeKm = distanceKm(spec.launch, spec.target);
  const flightS = spec.flightS ?? flightTimeS(rangeKm);
  const apogeeKm = spec.apogeeKm ?? apogeeKmFor(rangeKm);
  const boostS = Math.min(BOOST_S, flightS / 4);
  return { rangeKm, flightS, apogeeKm, boostS, burnoutKm: Math.min(BURNOUT_KM, apogeeKm * 0.5) };
};

/**
 * How far along the ground track the missile is, 0 to 1, at a fraction u of the flight time. It
 * speeds up through the boost, then moves along at a steady ground speed.
 */
export const groundFraction = (u: number, boostU: number): number => {
  const k = 1 / (1 - boostU / 2);
  return u < boostU ? (k * u * u) / (2 * boostU) : k * (u - boostU / 2);
};

/**
 * The arc after burnout: a parabola in ground fraction g through the burnout point, peaking at the
 * apogee (at gPeak) and coming down to zero at the target.
 */
const arc = (gBurnout: number, p: BallisticPlan) => {
  const r = Math.sqrt(p.apogeeKm / (p.apogeeKm - p.burnoutKm));
  const gPeak = (1 + r * gBurnout) / (1 + r);
  const c = p.apogeeKm / (1 - gPeak) ** 2;
  // Launch and target on the same spot: no range, so no arc (and no 0/0).
  const heightKm = (g: number): number =>
    p.apogeeKm > 0 ? Math.max(0, p.apogeeKm - c * (g - gPeak) ** 2) : 0;
  return { gPeak, heightKm };
};

export type BallisticState = { readonly position: Position; readonly phase: Phase };

/** Where the missile is at scenario time t, or null before launch and after impact. */
export const ballisticState = (spec: BallisticSpec, t: number): BallisticState | null => {
  const p = plan(spec);
  const elapsed = t - spec.launchT;
  if (elapsed < 0 || elapsed > p.flightS) return null;
  const u = elapsed / p.flightS;
  const boostU = p.boostS / p.flightS;
  const g = groundFraction(u, boostU);
  const gBurnout = groundFraction(boostU, boostU);
  const { gPeak, heightKm } = arc(gBurnout, p);
  const altKm = u < boostU ? p.burnoutKm * (u / boostU) ** 1.5 : heightKm(g);
  const [lon, lat] = interpolate(spec.launch, spec.target, Math.min(1, g));
  const phase: Phase = u < boostU ? 'boost' : g > gPeak && altKm < 100 ? 'reentry' : 'midcourse';
  return { position: { lon, lat, altM: altKm * 1000 }, phase };
};

export const impactTime = (spec: BallisticSpec): number => spec.launchT + plan(spec).flightS;
