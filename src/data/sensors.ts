import type { Sensor } from '../sim/model.ts';

/**
 * Fixed sensors. Positions are approximate and taken from public sources (Wikipedia and the RAF's own
 * pages); ranges are round public figures, not performance data. Continental sites are notional:
 * placed where such radars plausibly sit, to show layered cover, not where they actually are.
 */

const AIR_RANGE_KM = 400;

const ukRadar = (id: string, name: string, lon: number, lat: number, altM: number): Sensor => ({
  id,
  name,
  kind: 'air-surveillance',
  spec: { rangeKm: AIR_RANGE_KM, domains: ['air', 'surface'] },
  mount: { type: 'fixed', lon, lat, altM },
  source: 'Remote Radar Head, position from Wikipedia (approximate)',
});

const notional = (id: string, name: string, lon: number, lat: number, altM: number): Sensor => ({
  id,
  name,
  kind: 'air-surveillance',
  spec: { rangeKm: AIR_RANGE_KM, domains: ['air', 'surface'] },
  mount: { type: 'fixed', lon, lat, altM },
  source: 'Notional site, placed for illustration',
});

export const FIXED_SENSORS: readonly Sensor[] = [
  {
    id: 'fylingdales',
    name: 'RAF Fylingdales',
    kind: 'early-warning',
    spec: { rangeKm: 4800, domains: ['space'] },
    mount: { type: 'fixed', lon: -0.67, lat: 54.36, altM: 260 },
    source: 'Ballistic Missile Early Warning System; about 3,000 miles (Wikipedia)',
  },
  ukRadar('saxa-vord', 'RRH Saxa Vord', -0.84, 60.83, 280),
  ukRadar('benbecula', 'RRH Benbecula', -7.37, 57.43, 50),
  ukRadar('buchan', 'RRH Buchan', -1.8, 57.47, 70),
  ukRadar('brizlee-wood', 'RRH Brizlee Wood', -1.76, 55.42, 245),
  ukRadar('staxton-wold', 'RRH Staxton Wold', -0.43, 54.19, 160),
  ukRadar('trimingham', 'RRH Trimingham', 1.36, 52.9, 70),
  ukRadar('portreath', 'RRH Portreath', -5.28, 50.27, 100),
  notional('nl', 'Netherlands (notional)', 5.8, 52.3, 60),
  notional('be', 'Belgium (notional)', 5.5, 50.75, 200),
  notional('fr-north', 'Northern France (notional)', 1.9, 50.4, 150),
  notional('fr-west', 'Brittany (notional)', -4.2, 48.3, 150),
  notional('dk', 'Jutland (notional)', 8.6, 56.4, 80),
  notional('no', 'South-west Norway (notional)', 5.6, 58.9, 300),
];

/** Radars carried by vehicles; a scenario adds them along with the vehicle. */
export const shipRadar = (vehicleId: string, name: string): Sensor => ({
  id: `${vehicleId}-radar`,
  name,
  kind: 'naval',
  spec: { rangeKm: 400, domains: ['air', 'surface'] },
  mount: { type: 'vehicle', vehicleId, mastM: 30 },
  source: 'Air-defence destroyer; masthead radar about 30 m up, range about 400 km (public figures)',
});

export const airborneRadar = (vehicleId: string, name: string): Sensor => ({
  id: `${vehicleId}-radar`,
  name,
  kind: 'airborne',
  spec: { rangeKm: 600, domains: ['air', 'surface'] },
  mount: { type: 'vehicle', vehicleId, mastM: 0 },
  source: 'Airborne early warning aircraft; "over 600 km" (public figures)',
});

/**
 * A notional infrared early-warning satellite in geostationary orbit over Africa. It sees the hot
 * plume of a rocket under power, nothing else, and is placed for illustration only.
 */
export const EARLY_WARNING_SATELLITE: Sensor = {
  id: 'ir-sat',
  name: 'Early-warning satellite (infrared, notional)',
  kind: 'infrared',
  spec: { rangeKm: 45_000, domains: ['boost'] },
  mount: { type: 'fixed', lon: 20, lat: 0, altM: 35_786_000 },
  source: 'Notional geostationary infrared satellite, placed for illustration',
};
