import { describe, expect, it } from 'vitest';
import { buildTracks, type Report, readReport } from '../tools/ais-sample.ts';

const row = (time: string, mobile: string, mmsi: string, type = 'Cargo', name = 'A, B'): string =>
  `15/12/2026 ${time},${mobile},${mmsi},57.5,11.25,x,0,9,0,0,1,C,"${name}",${type},,,,,,,,AIS,,,,`;

const report = (mmsi: string, minute: number, lon: number, withheld = false): Report => ({
  mmsi,
  minute,
  lon,
  lat: 57,
  withheld,
});

describe('reading the day file', () => {
  it('takes ships in the chosen hour, even with commas in the name', () => {
    expect(readReport(row('10:07:03', 'Class A', '266476000'), 10)).toMatchObject({
      minute: 7,
      lat: 57.5,
      lon: 11.25,
      withheld: false,
    });
  });

  it('skips other hours, shore stations and odd numbers', () => {
    expect(readReport(row('11:00:00', 'Class A', '266476000'), 10)).toBeNull();
    expect(readReport(row('10:00:00', 'Base Station', '2194006'), 10)).toBeNull();
    expect(readReport(row('10:00:00', 'Class B', '111000000'), 10)).toBeNull();
  });

  it('marks military and law-enforcement ships', () => {
    for (const type of ['Military', 'Law enforcement'])
      expect(readReport(row('10:00:00', 'Class A', '266476000', type), 10)?.withheld).toBe(true);
  });
});

describe('building tracks', () => {
  it('fills short gaps and gives made-up ids', () => {
    const [track, ...rest] = buildTracks([report('266476000', 0, 11), report('266476000', 2, 11.02)]);
    expect(rest).toHaveLength(0);
    expect(track?.id).toBe('ship-1');
    expect(track?.points.map((p) => p[0])).toEqual([11, 11.01, 11.02]);
    expect(JSON.stringify(track)).not.toContain('266476000');
  });

  it('splits at long gaps and impossible jumps', () => {
    const tracks = buildTracks([
      report('266476000', 0, 11),
      report('266476000', 1, 11.02),
      report('266476000', 20, 11.1),
      report('266476000', 21, 11.12),
      report('266476000', 22, 13),
      report('266476000', 23, 13.02),
    ]);
    expect(tracks.map((t) => t.from)).toEqual([0, 20, 22]);
  });

  it('leaves out ships that are moored, and any ever marked as withheld', () => {
    expect(buildTracks([report('266476000', 0, 11), report('266476000', 1, 11)])).toEqual([]);
    expect(buildTracks([report('266476000', 0, 11, true), report('266476000', 1, 11.02)])).toEqual([]);
  });
});
