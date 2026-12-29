import { writeFileSync } from 'node:fs';

/** Writes the invented placeholder traffic. Usage: node tools/demo-traffic.ts [count] [file] */

const count = Number(process.argv[2] ?? 400);
const file = process.argv[3] ?? 'public/samples/demo.json';

let seed = 1;
const random = (): number => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
const between = (lo: number, hi: number): number => lo + random() * (hi - lo);
const round = (x: number): number => Math.round(x * 1000) / 1000;

/** Open water: west, south, east, north. */
const SEAS = [
  [1.5, 54, 6.5, 58],
  [-14, 47, -8, 56],
  [18, 55.5, 20, 58.5],
  [4, 37.5, 8, 41],
  [30, 43, 37, 44],
] as const;

const STEPS = 61;
const tracks = Array.from({ length: count }, (_, i) => {
  const ship = i % 2 === 0;
  const sea = SEAS[i % SEAS.length] ?? SEAS[0];
  const lon = ship ? between(sea[0], sea[2]) : between(-15, 40);
  const lat = ship ? between(sea[1], sea[3]) : between(37, 65);
  // Degrees a minute: about 25 km/h for a ship, 800 km/h for an aircraft.
  const speed = ship ? 0.004 : 0.12;
  const heading = between(0, 2 * Math.PI);
  const altM = ship ? 0 : Math.round(between(3000, 11000));
  return {
    id: `demo-${i + 1}`,
    kind: ship ? 'ship' : 'aircraft',
    from: 0,
    points: Array.from({ length: STEPS }, (_, k) => [
      round(lon + Math.sin(heading) * speed * k),
      round(lat + Math.cos(heading) * speed * 0.6 * k),
      altM,
    ]),
  };
});

writeFileSync(
  file,
  `${JSON.stringify({ title: 'Invented traffic', attribution: 'Invented placeholder until recorded samples are added.', stepS: 60, tracks })}\n`,
);
