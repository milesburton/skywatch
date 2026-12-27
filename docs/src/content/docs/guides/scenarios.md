---
title: Writing a scenario
description: How to add a scenario with routes, ships, satellites and sensors.
---

This page is about adding a built-in scenario in code. To try an idea without code, use **Write a
scenario** in the app instead (see [Using Skywatch](/guides/using/)).

Scenarios live in `src/data/scenarios.ts`. Each is a plain object:

```ts
{
  id: '03',                       // shown top left, and used in links (?scenario=03)
  title: 'Channel patrol',
  brief: 'One line saying what to watch for.',
  epoch: '2026-12-21T06:20:00Z',  // wall-clock start; places the satellites
  durationS: 1800,
  vehicles: [/* … */],
  sensors: [...FIXED_SENSORS],    // plus any carried by vehicles
  objective: { label: 'OBJ-01 · …', lon: -1.9, lat: 57.3 },  // optional
  bounds: { west: -16, south: 47, east: 66, north: 70 },     // optional map area
}
```

## Vehicles

Write routes as places, not times: `route(points, speedKmh, startT)` turns
`[longitude, latitude, altitude in metres]` points into timed waypoints. A negative `startT` starts
the vehicle already under way. Between waypoints a vehicle follows the great circle and climbs or
descends steadily.

```ts
{
  id: 'baw432',
  callsign: 'BAW 432',
  kind: 'airliner',        // airliner, fighter, aew, cruise-missile, drone, ship, warship, satellite
  affiliation: 'civil',    // civil (white), friendly (blue) or unknown (orange)
  motion: { type: 'route', waypoints: route([[-0.45, 51.47, 0], [4.76, 52.31, 0]], 750, -300) },
}
```

- `racetrack(a, b, speedKmh, endT)` flies back and forth between two points, as airborne radars do.
- A ballistic missile needs only its launch point, target and launch time:
  `motion: { type: 'ballistic', spec: { launch: [55, 65], target: [-1.5, 52.5], launchT: 60 } }`
  with `kind: 'ballistic-missile'`. Flight time and peak height follow the rules on
  [Ballistic missiles](/concepts/ballistic/); `flightS` and `apogeeKm` override them.
- Satellites come from the TLE snapshot: `satellites(['ISS (ZARYA)', 'GPS '])` adds every satellite
  whose name starts with one of those strings. `imagingSatellites(['SENTINEL-2', 'LANDSAT 8'])` does
  the same and gives each its swath (`swathKm`), so its passes over the objective are worked out.

## Ships

`vessel(id, name, shipClass, mmsi, points, knots, startT, affiliation)` adds a ship on a steady
course, with its AIS identity; pass `null` as the MMSI for a ship with its AIS off. Use invented
names and MMSIs starting 199. `airliner(id, callsign, points, startT)` adds an airliner that climbs
to 11 km and broadcasts ADS-B. See [Ships, AIS and ADS-B](/concepts/ships-ais/).

## Sensors

`FIXED_SENSORS` are the UK ground radars and their neighbours. `EUROPE_SENSORS` (in
`src/data/europe.ts`) adds the Europe-wide notional radars, ADS-B receivers and AIS stations;
`sensorsNear(EUROPE_SENSORS, bounds)` keeps only those near a scenario's map, which keeps the
detection log quick. `EUROPE_BOUNDS` frames the whole continent. To give a vehicle a radar, add the vehicle and its sensor:
`shipRadar('d35', 'D35 (destroyer)')` puts a radar 30 m up the ship's mast;
`airborneRadar('aew1', 'AEW 1 (airborne radar)')` puts one on an aircraft.
`EARLY_WARNING_SATELLITE` adds the notional infrared satellite, which sees only missiles under power. A sensor never reports
the vehicle carrying it.

## Responders

`responders` sends fighters to a track once it is first seen. A responder starts from a base
(`from: { type: 'base', name, lon, lat }`) or from a patrol vehicle already in the scenario
(`from: { type: 'patrol', vehicleId }`, with `id` set to that vehicle's id). Give it a `target`
vehicle id, a `delayS` before it sets off and a `speedKmh`. Skywatch adds the fighters' flights
itself; see [Fighter reaction time](/concepts/reaction/).

## Rules

- Keep everything notional: invented callsigns and routes, no depiction of real events.
- Check the scenario teaches something, and add a test for it in `test/view.test.ts` (scenario 02's
  test checks that switching off the airborne radar costs more than ten minutes of warning).
  Shipping scenarios' tests live in `test/ships.test.ts`.
