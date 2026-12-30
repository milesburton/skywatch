import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { alertMargin, wasMet, withDelay, withResponses } from '../src/sim/intercept.ts';
import type { AlertSpec, Scenario } from '../src/sim/model.ts';
import { alertText } from '../src/view/summary.ts';

const scenario = (id: string): Scenario & { readonly alert: AlertSpec } => {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s?.alert) throw new Error(`no scenario ${id}`);
  return { ...s, alert: s.alert };
};
const alerts = (s: Scenario) => withResponses(s).alerts;
const only = (s: Scenario & { readonly alert: AlertSpec }, target: string) =>
  alerts({ ...s, alert: { ...s.alert, target, alsoTargets: [] } })[0];
const without = (s: Scenario, id: string): Scenario => ({
  ...s,
  sensors: s.sensors.filter((x) => x.id !== id),
});

describe('scenario 11: under the radar', () => {
  const s = scenario('11');

  it('is met in time only because the airborne radar sees it far out', () => {
    const [early] = alerts(s);
    const [late] = alerts(without(s, 'aew2-radar'));
    expect(early && wasMet(early)).toBe(true);
    expect(late?.detectT).toBeGreaterThan((early?.detectT ?? Infinity) + 600);
    expect(late && wasMet(late)).toBe(false);
  });
});

describe('scenario 12: two at once', () => {
  const s = scenario('12');

  it('meets either raid in time on its own', () => {
    for (const target of ['trk1201', 'trk1202']) {
      const alone = only(s, target);
      expect(alone && wasMet(alone)).toBe(true);
    }
  });

  it('is late for one when both come, because its base has gone', () => {
    const [first, second] = alerts(s);
    expect(first && wasMet(first)).toBe(true);
    expect(second && wasMet(second)).toBe(false);
    expect(second?.options.find((o) => o.status === 'busy')?.base.id).toBe('coningsby');
  });

  it('sends each base once', () => {
    const fighters = withResponses(s).scenario.vehicles.filter((v) => v.kind === 'fighter');
    expect(fighters.map((v) => v.id).sort()).toEqual(['coningsby', 'lossiemouth']);
  });
});

describe('scenario 13: saturation', () => {
  const s = scenario('13');

  it('has nobody left for the fast track after the drones', () => {
    const fast = alerts(s).find((a) => a.spec.target === 'trk1303');
    expect(fast?.options.map((o) => o.status)).toEqual(['busy', 'busy']);
    expect(fast && alertText(fast)).toBe('No free fighter can meet it');
  });

  it('would meet the fast track in time without the drones', () => {
    const alone = only(s, 'trk1303');
    expect(alone && wasMet(alone)).toBe(true);
  });
});

describe('what if fighters take longer', () => {
  it('leaves the scenario as written with no extra time', () => {
    const s = scenario('09');
    expect(withDelay(s, 0)).toBe(s);
  });

  it('launches later by the time added, and can turn met into missed', () => {
    const s = scenario('09');
    const [before] = alerts(s);
    const [after] = alerts(withDelay(s, 600));
    const launch = (a: typeof before) => a?.options.find((o) => o.status === 'sent')?.plan.launchT ?? 0;
    expect(launch(after) - launch(before)).toBe(600);
    expect(alertMargin(after as NonNullable<typeof after>)).toBeLessThan(
      alertMargin(before as NonNullable<typeof before>) ?? 0,
    );
    const [muchLater] = alerts(withDelay(s, 1800));
    expect(muchLater && wasMet(muchLater)).toBe(false);
  });
});
