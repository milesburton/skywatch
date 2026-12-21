import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { firstDetections, vehiclePosition } from '../src/sim/engine.ts';
import { distanceKm } from '../src/sim/geo.ts';
import { planIntercept, withResponses } from '../src/sim/intercept.ts';
import type { Responder, Scenario } from '../src/sim/model.ts';
import { route } from '../src/sim/route.ts';
import { reactionText } from '../src/view/summary.ts';

// A track flying due west along 60° N at 600 km/h, and a base 300 km south of its path.
const scenario: Scenario = {
  id: 't',
  title: 't',
  brief: '',
  epoch: '2026-12-21T06:00:00Z',
  durationS: 3600,
  vehicles: [
    {
      id: 'x',
      callsign: 'TRK X',
      kind: 'aircraft',
      affiliation: 'unknown',
      motion: {
        type: 'route',
        waypoints: route(
          [
            [10, 60, 10000],
            [-10, 60, 10000],
          ],
          600,
        ),
      },
    },
  ],
  sensors: [],
};
const track = scenario.vehicles[0];
if (!track) throw new Error('no track');
const qra: Responder = {
  id: 'q',
  callsign: 'QRA 9',
  target: 'x',
  from: { type: 'base', name: 'Base', lon: 0, lat: 57.3 },
  delayS: 300,
  speedKmh: 1200,
};

describe('intercept planning', () => {
  it('sets off after the delay and meets the track where it can first reach it', () => {
    const plan = planIntercept(scenario, qra, 120);
    expect(plan.launchT).toBe(420);
    expect(plan.interceptT).not.toBeNull();
    const t = plan.interceptT ?? 0;
    const flownKm = (1200 * (t - 420)) / 3600;
    expect(distanceKm([0, 57.3], plan.point ?? [0, 0])).toBeLessThanOrEqual(flownKm + 1e-6);
    // Five seconds earlier it could not have made it.
    const before = vehiclePosition(track, t - 5, 0);
    expect(distanceKm([0, 57.3], [before?.lon ?? 0, before?.lat ?? 0])).toBeGreaterThan(
      (1200 * (t - 5 - 420)) / 3600,
    );
  });

  it('does nothing until the track is seen, and a later sighting means a later intercept', () => {
    expect(planIntercept(scenario, qra, null).launchT).toBeNull();
    const early = planIntercept(scenario, qra, 0).interceptT ?? 0;
    const late = planIntercept(scenario, qra, 600).interceptT ?? 0;
    expect(late).toBeGreaterThan(early);
  });
});

describe('scenario 05', () => {
  const s = SCENARIOS.find((x) => x.id === '05');
  if (!s) throw new Error('no scenario 05');

  it('teaches its lesson: the fighter on patrol arrives well before the one scrambled from base', () => {
    const { plans } = withResponses(s);
    const cap = plans.find((p) => p.responder.id === 'cap1');
    const qra1 = plans.find((p) => p.responder.id === 'qra1');
    expect(cap?.interceptT).not.toBeNull();
    expect(qra1?.interceptT).not.toBeNull();
    expect((qra1?.interceptT ?? 0) - (cap?.interceptT ?? 0)).toBeGreaterThan(8 * 60);
  });

  it('and reaction starts with detection: losing the northern radar delays everything', () => {
    const without = { ...s, sensors: s.sensors.filter((x) => x.id !== 'saxa-vord') };
    const seen = firstDetections(s).get('trk4401')?.t ?? 0;
    const seenLater = firstDetections(without).get('trk4401')?.t ?? 0;
    expect(seenLater - seen).toBeGreaterThan(20 * 60);
    const cap = withResponses(without).plans.find((p) => p.responder.id === 'cap1');
    const capWith = withResponses(s).plans.find((p) => p.responder.id === 'cap1');
    expect(cap?.interceptT ?? Number.POSITIVE_INFINITY).toBeGreaterThan(capWith?.interceptT ?? 0);
  });

  it('flies the fighters: QRA appears only once launched, CAP leaves its patrol', () => {
    const { scenario: flown, plans } = withResponses(s);
    const qra1 = flown.vehicles.find((v) => v.id === 'qra1');
    const launch = plans.find((p) => p.responder.id === 'qra1')?.launchT ?? 0;
    const epoch = Date.parse(flown.epoch);
    expect(qra1 && vehiclePosition(qra1, launch - 1, epoch)).toBeNull();
    expect(qra1 && vehiclePosition(qra1, launch, epoch)).not.toBeNull();
    expect(reactionText(flown, 'trk4401', plans)).toMatch(
      /^First reached by CAP 1 T\+\d\d:\d\d, \d+ min after first seen$/,
    );
    expect(reactionText(flown, 'qra1', plans)).toMatch(/^Scrambled from RAF Lossiemouth T\+/);
  });
});

describe('after the intercept', () => {
  it('keeps the fighter with the track to the end of the scenario', () => {
    const s = SCENARIOS.find((x) => x.id === '05');
    if (!s) throw new Error('no scenario 05');
    const { scenario: flown } = withResponses(s);
    const epoch = Date.parse(flown.epoch);
    for (const id of ['cap1', 'qra1']) {
      const v = flown.vehicles.find((x) => x.id === id);
      expect(v && vehiclePosition(v, s.durationS, epoch)).not.toBeNull();
    }
  });
});
