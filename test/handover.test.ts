import { describe, expect, it } from 'vitest';
import { CHANNEL_BOUNDARY } from '../src/data/airspace.ts';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { nationAt } from '../src/sim/airspace.ts';
import { broadcastOf, frameAt, vehiclePosition } from '../src/sim/engine.ts';
import { alertMargin, withResponses } from '../src/sim/intercept.ts';
import type { AlertSpec, Scenario } from '../src/sim/model.ts';
import { alertText, trackRows } from '../src/view/summary.ts';

const found = SCENARIOS.find((s) => s.id === '10');
if (!found?.alert) throw new Error('no scenario 10');
const s: Scenario = found;
const spec: AlertSpec = found.alert;
const flight = s.vehicles.find((v) => v.id === spec.target);
if (!flight) throw new Error('no flight');
const run = (scenario: Scenario) => {
  const { alerts, plans, scenario: flown } = withResponses(scenario);
  const alert = alerts[0];
  if (!alert) throw new Error('no alert plan');
  return { alert, plans, flown };
};

describe('the boundary', () => {
  it('puts London north of it and Paris south', () => {
    expect(nationAt(CHANNEL_BOUNDARY, [-0.1, 51.5])).toBe('UK');
    expect(nationAt(CHANNEL_BOUNDARY, [2.35, 48.85])).toBe('FR');
    expect(nationAt(CHANNEL_BOUNDARY, [-20, 49])).toBe('UK');
    expect(nationAt(CHANNEL_BOUNDARY, [10, 49])).toBe('FR');
  });
});

describe('a flight that stops answering', () => {
  const contactAt = (t: number) => frameAt(s, t).contacts.find((c) => c.vehicle.id === flight.id);

  it('drops ADS-B, shows as unknown and stays on radar', () => {
    expect(broadcastOf(flight, 299)).toBe('ads-b');
    expect(broadcastOf(flight, 300)).toBeNull();
    expect(contactAt(299)?.vehicle.affiliation).toBe('civil');
    expect(contactAt(300)?.vehicle.affiliation).toBe('unknown');
    expect(contactAt(300)?.seenBy.length).toBeGreaterThan(0);
  });

  it('starts the alert chain when it goes silent, not when first seen', () => {
    expect(run(s).alert.detectT).toBe(300);
  });

  it('is listed as a civil flight until then', () => {
    const { alert } = run(s);
    const warning = (t: number) =>
      trackRows(s, frameAt(s, t), new Map(), new Map(), [], [], [alert]).find((r) => r.id === flight.id)
        ?.warning;
    expect(warning(0)).toBe('Answering as a civil flight');
    expect(warning(600)).toBe(alertText(alert));
  });
});

describe('the hand-over', () => {
  const { alert, plans, flown } = run(s);
  const crossT = alert.crossT ?? 0;

  it('sends one fighter from each air force', () => {
    expect(plans.map((p) => p.responder.id)).toEqual(['saint-dizier', 'coningsby']);
    expect(flown.vehicles.filter((v) => v.kind === 'fighter')).toHaveLength(2);
  });

  it('changes hands where the track crosses the boundary', () => {
    const at = (t: number) => {
      const p = vehiclePosition(flight, t, Date.parse(s.epoch));
      return p ? nationAt(CHANNEL_BOUNDARY, [p.lon, p.lat]) : null;
    };
    expect(at(crossT - 5)).toBe('FR');
    expect(at(crossT)).toBe('UK');
    expect(plans[0]?.interceptT).toBeLessThan(crossT);
    expect(plans[0]?.untilT).toBe(crossT);
    expect(plans[1]?.interceptT).toBeGreaterThanOrEqual(crossT);
    const french = flown.vehicles.find((v) => v.id === 'saint-dizier');
    expect(french && vehiclePosition(french, crossT + 60, Date.parse(s.epoch))).toBeNull();
  });

  it('says who meets it, how long before the site, and who takes over', () => {
    expect(alertText(alert)).toMatch(
      /^BA 113 Saint-Dizier meets it .*, 27 min before the site, RAF Coningsby takes over /,
    );
  });

  it('leaves it all to the RAF when the French chain is too slow to reach it', () => {
    const slow = { ...s, alert: { ...spec, chain: { ...spec.chain, decideS: 1800 } } };
    const late = run(slow);
    expect(late.plans.map((p) => p.responder.id)).toEqual(['coningsby']);
    expect(alertMargin(late.alert)).toBeGreaterThan(0);
    expect(alertText(late.alert)).toMatch(/^RAF Coningsby meets it/);
  });
});
