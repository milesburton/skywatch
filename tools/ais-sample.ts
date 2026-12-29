import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { distanceKm } from '../src/sim/geo.ts';
import type { TrafficPoint, TrafficTrack } from '../src/sim/traffic.ts';

/**
 * Cuts one hour of ships from a Danish Maritime Authority day file, thinned and anonymised.
 * Usage: unzip -p aisdk-DATE.zip | node tools/ais-sample.ts DATE HOUR public/samples/ais.json
 */

export type Report = {
  /** Used only to join reports into tracks; never written out. */
  readonly mmsi: string;
  readonly minute: number;
  readonly lon: number;
  readonly lat: number;
  readonly withheld: boolean;
};

const splitCsv = (line: string): readonly string[] => {
  const out = [''];
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) out.push('');
    else out[out.length - 1] += ch;
  }
  return out;
};

/** A row of the day file as a ship's report within the hour; null for anything else. */
export const readReport = (line: string, hour: number): Report | null => {
  // "15/12/2026 10:07:03,...": skip the other 23 hours before splitting.
  if (Number(line.slice(11, 13)) !== hour) return null;
  const f = splitCsv(line);
  const [mobile, mmsi = '', lat = Number.NaN, lon = Number.NaN] = [f[1], f[2], Number(f[3]), Number(f[4])];
  if (mobile !== 'Class A' && mobile !== 'Class B') return null;
  // Ship stations have 9-digit numbers starting 2 to 7.
  if (!/^[2-7]\d{8}$/.test(mmsi) || !(Math.abs(lat) <= 85) || !(Math.abs(lon) <= 180)) return null;
  return {
    mmsi,
    minute: Number(line.slice(14, 16)),
    lon,
    lat,
    withheld: f[13] === 'Military' || f[13] === 'Law enforcement',
  };
};

const MAX_GAP_MIN = 5;
const MAX_KM_PER_MIN = 2;
const MIN_MOVE_KM = 0.5;
const round = (x: number): number => Math.round(x * 1000) / 1000;

/** Splits one ship's minutes at long gaps and impossible jumps, filling short gaps in a straight line. */
const segments = (minutes: ReadonlyMap<number, Report>): { from: number; points: TrafficPoint[] }[] => {
  const out: { from: number; points: TrafficPoint[] }[] = [];
  let last: Report | null = null;
  for (const r of [...minutes.values()].sort((a, b) => a.minute - b.minute)) {
    const gap: number = last ? r.minute - last.minute : Number.POSITIVE_INFINITY;
    const joined =
      last !== null &&
      gap <= MAX_GAP_MIN &&
      distanceKm([last.lon, last.lat], [r.lon, r.lat]) <= MAX_KM_PER_MIN * gap;
    const current = out.at(-1);
    if (joined && current && last) {
      for (let i = 1; i <= gap; i++) {
        const f = i / gap;
        current.points.push([
          round(last.lon + (r.lon - last.lon) * f),
          round(last.lat + (r.lat - last.lat) * f),
          0,
        ]);
      }
    } else out.push({ from: r.minute, points: [[round(r.lon), round(r.lat), 0]] });
    last = r;
  }
  return out;
};

const moves = (points: readonly TrafficPoint[]): boolean => {
  const [first] = points;
  return !!first && points.some((p) => distanceKm([first[0], first[1]], [p[0], p[1]]) >= MIN_MOVE_KM);
};

/** Tracks of ships under way, with made-up ids. Military and law-enforcement ships are left out. */
export const buildTracks = (reports: Iterable<Report>): readonly TrafficTrack[] => {
  const ships = new Map<string, Map<number, Report>>();
  const withheld = new Set<string>();
  for (const r of reports) {
    if (r.withheld) withheld.add(r.mmsi);
    const minutes = ships.get(r.mmsi) ?? new Map<number, Report>();
    if (!minutes.has(r.minute)) minutes.set(r.minute, r);
    ships.set(r.mmsi, minutes);
  }
  return [...ships]
    .filter(([mmsi]) => !withheld.has(mmsi))
    .flatMap(([, minutes]) => segments(minutes))
    .filter((s) => moves(s.points))
    .sort((a, b) => a.from - b.from || (a.points[0]?.[0] ?? 0) - (b.points[0]?.[0] ?? 0))
    .map((s, i) => ({ id: `ship-${i + 1}`, kind: 'ship', from: s.from, points: s.points }));
};

const main = async (date: string, hour: number, file: string): Promise<void> => {
  const reports: Report[] = [];
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Number.POSITIVE_INFINITY })) {
    const r = readReport(line, hour);
    if (r) reports.push(r);
  }
  const tracks = buildTracks(reports);
  const sample = {
    title: `Ships under way in Danish waters, ${date}, ${hour}:00 to ${hour}:59 UTC`,
    attribution:
      'Contains data from the Danish Maritime Authority, used under the conditions for Danish public data; thinned, anonymised and filtered.',
    stepS: 60,
    tracks,
  };
  writeFileSync(file, `${JSON.stringify(sample)}\n`);
  console.log(`${reports.length} reports, ${tracks.length} tracks -> ${file}`);
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const [date, hour, file] = process.argv.slice(2);
  if (!date || !hour || !file) throw new Error('usage: ais-sample.ts DATE HOUR FILE');
  await main(date, Number(hour), file);
}
