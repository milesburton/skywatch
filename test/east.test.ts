import { describe, expect, it } from 'vitest';
import { BACKDROP_RADARS } from '../src/data/europe.ts';
import { SCENARIOS } from '../src/data/scenarios.ts';
import { detectionLog } from '../src/sim/engine.ts';

const backdrop = new Set(BACKDROP_RADARS.map((r) => r.id));
const EASTERN = ['03', '05', '08', '09', '10', '11', '12', '13'];

describe('Finland and the east behind the other scenarios', () => {
  it.each(EASTERN)('scenario %s has them on', (id) => {
    const s = SCENARIOS.find((x) => x.id === id);
    const ids = new Set(s?.sensors.map((x) => x.id));
    for (const site of ['civ-helsinki-vantaa', 'civ-oulu', 'civ-turku', 'civ-martna'])
      expect(ids).toContain(site);
    expect(ids.size).toBe(s?.sensors.length);
  });

  it.each(EASTERN)('scenario %s: the added radars never see one of its tracks', (id) => {
    const s = SCENARIOS.find((x) => x.id === id);
    if (!s) throw new Error(id);
    const added = new Set(
      s.sensors.flatMap((x) =>
        x.mount.type === 'fixed' && x.mount.lon >= 14 && backdrop.has(x.id) ? [x.id] : [],
      ),
    );
    const seeing = [...detectionLog(s)].flatMap(([track, firsts]) => {
      // Satellites pass over everyone.
      if (s.vehicles.find((v) => v.id === track)?.kind === 'satellite') return [];
      return [...firsts.keys()].filter((sensor) => added.has(sensor)).map((sensor) => `${track} ${sensor}`);
    });
    expect(seeing).toEqual([]);
  });
});
