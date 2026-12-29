import { describe, expect, it } from 'vitest';
import { segments, type Trace, tarFiles, withIds } from '../tools/adsb-sample.ts';

const trace = (points: readonly unknown[][], dbFlags = 0): Trace => ({
  timestamp: 1000,
  dbFlags,
  trace: points,
});

describe('cutting an aircraft trace', () => {
  it('takes a point every two minutes, in metres', () => {
    const [part] = segments(
      trace([
        [0, 50, 10, 30_000],
        [240, 50.4, 10, 30_000],
      ]),
      1000,
    );
    expect(part).toEqual({
      from: 0,
      points: [
        [10, 50, 9100],
        [10, 50.2, 9100],
        [10, 50.4, 9100],
      ],
    });
  });

  it('splits where it was not heard, and leaves out the ground and places outside Europe', () => {
    const parts = segments(
      trace([
        [0, 50, 10, 30_000],
        [120, 50.1, 10, 30_000],
        [1200, 51, 10, 30_000],
        [1320, 51.1, 10, 30_000],
      ]),
      1000,
    );
    expect(parts.map((p) => p.from)).toEqual([0, 10]);
    expect(segments(trace([[0, 50, 10, 'ground']]), 1000)).toEqual([]);
    expect(segments(trace([[0, 20, 10, 30_000]]), 1000)).toEqual([]);
  });

  it('leaves out military aircraft and owners who ask not to be tracked', () => {
    const points = [
      [0, 50, 10, 30_000],
      [120, 50.1, 10, 30_000],
    ];
    for (const flag of [1, 4, 8]) expect(segments(trace(points, flag), 1000)).toEqual([]);
    expect(withIds(segments(trace(points, 2), 1000))[0]?.id).toBe('air-1');
  });
});

describe('reading a tar stream', () => {
  const entry = (name: string, content: string): Buffer => {
    const header = Buffer.alloc(512);
    header.write(name, 0);
    header.write(content.length.toString(8).padStart(11, '0'), 124);
    header.write('0', 156);
    const body = Buffer.alloc(Math.ceil(content.length / 512) * 512);
    body.write(content);
    return Buffer.concat([header, body]);
  };

  it('yields each file, however the stream is cut up', async () => {
    const tar = Buffer.concat([entry('a', 'one'), entry('b', 'x'.repeat(700)), Buffer.alloc(1024)]);
    async function* pieces(): AsyncGenerator<Buffer> {
      for (let i = 0; i < tar.length; i += 100) yield tar.subarray(i, i + 100);
    }
    const out: [string, number][] = [];
    for await (const f of tarFiles(pieces())) out.push([f.name, f.body.length]);
    expect(out).toEqual([
      ['a', 3],
      ['b', 700],
    ]);
  });
});
