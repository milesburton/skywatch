import type { AlertBase } from '../sim/model.ts';

// Positions and aircraft types are public; speed and radius are round notional figures.
const NOTIONAL = { speedKmh: 1100, radiusKm: 900 } as const;

export const ALERT_BASES: readonly AlertBase[] = [
  {
    id: 'lossiemouth',
    callsign: 'UK NORTH',
    name: 'RAF Lossiemouth',
    nation: 'UK',
    role: 'sourced',
    lon: -3.339,
    lat: 57.705,
    source: 'https://en.wikipedia.org/wiki/RAF_Lossiemouth',
    ...NOTIONAL,
  },
  {
    id: 'coningsby',
    callsign: 'UK SOUTH',
    name: 'RAF Coningsby',
    nation: 'UK',
    role: 'sourced',
    lon: -0.166,
    lat: 53.093,
    source: 'https://en.wikipedia.org/wiki/Quick_Reaction_Alert',
    ...NOTIONAL,
  },
  {
    id: 'saint-dizier',
    callsign: 'FR EAST',
    name: 'BA 113 Saint-Dizier',
    nation: 'FR',
    role: 'assumed',
    lon: 4.908,
    lat: 48.634,
    source: 'https://fr.wikipedia.org/wiki/Base_a%C3%A9rienne_113',
    ...NOTIONAL,
  },
  {
    id: 'mont-de-marsan',
    callsign: 'FR SOUTH',
    name: 'BA 118 Mont-de-Marsan',
    nation: 'FR',
    role: 'assumed',
    lon: -0.509,
    lat: 43.912,
    source: 'https://fr.wikipedia.org/wiki/Base_a%C3%A9rienne_118',
    ...NOTIONAL,
  },
];
