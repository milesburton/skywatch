import { describe, expect, it } from 'vitest';
import { ALERT_BASES } from '../src/data/bases.ts';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { distanceKm } from '../src/sim/geo.ts';
import { alertMargin, planAlert, withResponses } from '../src/sim/intercept.ts';
import type { AlertSpec, Scenario } from '../src/sim/model.ts';
import { alertText } from '../src/view/summary.ts';

const found = SCENARIOS.find((s) => s.id === '09');
if (!found?.alert) throw new Error('no scenario 09');
const s: Scenario = found;
const spec: AlertSpec = found.alert;
const run = (scenario: Scenario) => {
  const { alerts, plans, scenario: flown } = withResponses(scenario);
  const alert = alerts[0];
  if (!alert) throw new Error('no alert plan');
  return { alert, plans, flown };
};
const statusOf = (scenario: Scenario, id: string) =>
  run(scenario).alert.options.find((o) => o.base.id === id)?.status;

describe('alert chain', () => {
  it('sets off only after identifying, deciding and scrambling', () => {
    const { alert } = run(s);
    const sent = alert.options.find((o) => o.status === 'sent');
    expect(sent?.plan.launchT).toBe((alert.detectT ?? 0) + 240 + 180 + 300);
  });

  it('a slower chain leaves less time to spare', () => {
    const slow = { ...s, alert: { ...spec, chain: { ...spec.chain, decideS: 900 } } };
    expect(alertMargin(run(slow).alert)).toBeLessThan(alertMargin(run(s).alert) ?? 0);
  });

  it('waits while nothing has been seen, and sends nobody', () => {
    const plan = planAlert(s, spec, null);
    expect(plan.options.every((o) => o.status === 'waiting')).toBe(true);
    expect(alertMargin(plan)).toBeNull();
  });
});

describe('choosing who goes', () => {
  it('sends exactly one base, the one that meets the track soonest', () => {
    const { alert, plans, flown } = run(s);
    const sent = alert.options.filter((o) => o.status === 'sent');
    expect(sent.map((o) => o.base.id)).toEqual(['lossiemouth']);
    expect(plans).toHaveLength(1);
    expect(flown.vehicles.filter((v) => v.kind === 'fighter').map((v) => v.id)).toEqual(['lossiemouth']);
    for (const o of alert.options.filter((x) => x.status === 'standing-by'))
      expect(o.plan.interceptT ?? 0).toBeGreaterThanOrEqual(sent[0]?.plan.interceptT ?? 0);
  });

  it('never meets a track beyond a base’s radius, and says so', () => {
    for (const o of run(s).alert.options)
      if (o.plan.point)
        expect(distanceKm([o.base.lon, o.base.lat], o.plan.point)).toBeLessThanOrEqual(o.base.radiusKm);
    expect(statusOf(s, 'saint-dizier')).toBe('out-of-range');
    expect(statusOf(s, 'mont-de-marsan')).toBe('no-intercept');
    const short = { ...s, alert: { ...spec, bases: ALERT_BASES.map((b) => ({ ...b, radiusKm: 10 })) } };
    expect(run(short).alert.options.some((o) => o.status === 'sent')).toBe(false);
  });
});

describe('scenario 09', () => {
  it('teaches its lesson: seen early it is met in time, without the northern radar too late', () => {
    const margin = alertMargin(run(s).alert);
    expect(margin).toBeGreaterThan(0);
    const without = { ...s, sensors: s.sensors.filter((x) => x.id !== 'saxa-vord') };
    expect(run(without).alert.detectT ?? Infinity).toBeGreaterThan(run(s).alert.detectT ?? 0);
    expect(alertMargin(run(without).alert) ?? -Infinity).toBeLessThan(0);
  });

  it('cites a source for every base', () => {
    for (const b of ALERT_BASES) expect(b.source).toMatch(/^https:\/\//);
  });
});

describe('the track list', () => {
  it('says whether the raid was met before the site', () => {
    expect(alertText(run(s).alert)).toMatch(/^RAF Lossiemouth meets it .*, 17 min before the site$/);
    const without = { ...s, sensors: s.sensors.filter((x) => x.id !== 'saxa-vord') };
    expect(alertText(run(without).alert)).toMatch(/after it reaches the site$/);
    expect(alertText(planAlert(s, spec, null))).toBe('Not seen, so no fighter is sent');
  });
});
