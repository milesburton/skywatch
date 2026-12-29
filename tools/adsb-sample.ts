import { writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { TrafficPoint, TrafficTrack } from '../src/sim/traffic.ts';

/**
 * Cuts one hour of aircraft over Europe from an adsb.lol day archive, thinned and anonymised.
 * Usage: cat DAY.tar.aa DAY.tar.ab | node tools/adsb-sample.ts "DATE" HOUR public/samples/adsb.json
 */

/** A readsb trace file: points are [seconds after timestamp, lat, lon, feet or "ground", ...]. */
export type Trace = {
  readonly timestamp: number;
  readonly dbFlags?: number;
  readonly trace: readonly (readonly unknown[])[];
};

/** readsb database flags: 1 military, 4 PIA and 8 LADD (owners who ask not to be tracked). */
const WITHHELD = 1 | 4 | 8;

export const STEP_S = 120;
const MAX_GAP_S = 300;
const FEET_M = 0.3048;
const BOX = { west: -25, south: 34, east: 62, north: 71 };

type Fix = { readonly s: number; readonly lon: number; readonly lat: number; readonly altM: number };

/** The airborne positions near the hour, in seconds from its start. */
const fixes = (t: Trace, startS: number): readonly Fix[] =>
  t.trace.flatMap(([after, lat, lon, feet]) => {
    const s = t.timestamp + Number(after) - startS;
    return s >= -MAX_GAP_S &&
      s <= 3600 + MAX_GAP_S &&
      typeof lat === 'number' &&
      typeof lon === 'number' &&
      typeof feet === 'number'
      ? [{ s, lon, lat, altM: feet * FEET_M }]
      : [];
  });

const inBox = (lon: number, lat: number): boolean =>
  lon >= BOX.west && lon <= BOX.east && lat >= BOX.south && lat <= BOX.north;

/** One aircraft's hour, a point every STEP_S seconds, split where it was not heard or left Europe. */
export const segments = (t: Trace, startS: number): { from: number; points: TrafficPoint[] }[] => {
  if ((t.dbFlags ?? 0) & WITHHELD) return [];
  const heard = fixes(t, startS);
  const out: { from: number; points: TrafficPoint[] }[] = [];
  let next = 0;
  let open = false;
  for (let step = 0; step * STEP_S < 3600; step++) {
    const s = step * STEP_S;
    while (next < heard.length && (heard[next] as Fix).s < s) next++;
    const b = heard[next];
    const a = b?.s === s ? b : heard[next - 1];
    if (!a || !b || b.s - a.s > MAX_GAP_S) {
      open = false;
      continue;
    }
    const f = b.s === a.s ? 0 : (s - a.s) / (b.s - a.s);
    const lon = a.lon + (b.lon - a.lon) * f;
    const lat = a.lat + (b.lat - a.lat) * f;
    if (!inBox(lon, lat)) {
      open = false;
      continue;
    }
    const altM = Math.round((a.altM + (b.altM - a.altM) * f) / 100) * 100;
    if (!open) out.push({ from: step, points: [] });
    open = true;
    out.at(-1)?.points.push([Math.round(lon * 100) / 100, Math.round(lat * 100) / 100, altM]);
  }
  return out;
};

export const withIds = (parts: readonly { from: number; points: TrafficPoint[] }[]): TrafficTrack[] =>
  parts
    .filter((p) => p.points.length > 1)
    .sort((a, b) => a.from - b.from || (a.points[0]?.[0] ?? 0) - (b.points[0]?.[0] ?? 0))
    .map((p, i) => ({ id: `air-${i + 1}`, kind: 'aircraft', from: p.from, points: p.points }));

const BLOCK = 512;

/** The files of a tar stream, one at a time; nothing is unpacked to disk. */
export async function* tarFiles(
  input: AsyncIterable<Buffer>,
): AsyncGenerator<{ readonly name: string; readonly body: Buffer }> {
  let chunks: Buffer[] = [];
  let have = 0;
  let need = BLOCK;
  let header: { name: string; size: number; isFile: boolean } | null = null;
  for await (const chunk of input) {
    chunks.push(chunk);
    have += chunk.length;
    if (have < need) continue;
    let data = Buffer.concat(chunks);
    while (data.length >= need) {
      const piece = data.subarray(0, need);
      data = data.subarray(need);
      if (header) {
        if (header.isFile) yield { name: header.name, body: piece.subarray(0, header.size) };
        header = null;
        need = BLOCK;
      } else {
        const text = (from: number, to: number): string =>
          piece.toString('utf8', from, to).split('\0')[0] ?? '';
        const size = Number.parseInt(text(124, 136).trim() || '0', 8);
        const type = text(156, 157);
        const next = { name: text(0, 100), size, isFile: type === '0' || type === '' };
        if (size > 0) {
          header = next;
          need = Math.ceil(size / BLOCK) * BLOCK;
        }
      }
    }
    chunks = [data];
    have = data.length;
  }
}

const main = async (date: string, hour: number, file: string): Promise<void> => {
  const parts: { from: number; points: TrafficPoint[] }[] = [];
  let read = 0;
  for await (const { name, body } of tarFiles(process.stdin)) {
    if (!name.includes('trace_full_') || name.includes('~')) continue;
    const json = body[0] === 0x1f ? gunzipSync(body) : body;
    const trace = JSON.parse(json.toString('utf8')) as Trace;
    const midnight = Math.floor(trace.timestamp / 86_400) * 86_400;
    parts.push(...segments(trace, midnight + hour * 3600));
    read++;
  }
  const tracks = withIds(parts);
  const sample = {
    title: `Aircraft over Europe, ${date}, ${hour}:00 to ${hour}:59 UTC`,
    attribution: 'Aircraft data from adsb.lol, ODbL 1.0; thinned, anonymised and filtered.',
    stepS: STEP_S,
    tracks,
  };
  writeFileSync(file, `${JSON.stringify(sample)}\n`);
  console.log(`${read} aircraft files, ${tracks.length} tracks -> ${file}`);
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const [date, hour, file] = process.argv.slice(2);
  if (!date || !hour || !file) throw new Error('usage: adsb-sample.ts DATE HOUR FILE');
  await main(date, Number(hour), file);
}
