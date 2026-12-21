import { eciToGeodetic, gstime, propagate, type SatRec, twoline2satrec } from 'satellite.js';
import type { Position } from './geo.ts';

/** Satellites from two-line element sets (TLEs), propagated with SGP4 by satellite.js. */

export type Tle = { readonly name: string; readonly line1: string; readonly line2: string };

/** Splits CelesTrak's three-line format (name, line 1, line 2) into TLEs. */
export const parseTles = (text: string): readonly Tle[] => {
  const lines = text
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);
  return lines.flatMap((line, i) =>
    line.startsWith('1 ') && lines[i + 1]?.startsWith('2 ')
      ? [{ name: (lines[i - 1] ?? 'UNKNOWN').trim(), line1: line, line2: lines[i + 1] as string }]
      : [],
  );
};

const records = new WeakMap<Tle, SatRec>();

const satrec = (tle: Tle): SatRec => {
  const known = records.get(tle);
  if (known) return known;
  const made = twoline2satrec(tle.line1, tle.line2);
  records.set(tle, made);
  return made;
};

/** Where the satellite is over the Earth at a moment, or null if SGP4 cannot place it. */
export const satellitePosition = (tle: Tle, at: Date): Position | null => {
  const pv = propagate(satrec(tle), at);
  if (!pv || typeof pv.position !== 'object') return null;
  const g = eciToGeodetic(pv.position, gstime(at));
  return { lon: (g.longitude * 180) / Math.PI, lat: (g.latitude * 180) / Math.PI, altM: g.height * 1000 };
};
