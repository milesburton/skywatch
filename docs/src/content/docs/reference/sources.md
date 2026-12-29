---
title: Sensors and sources
description: Every sensor in Skywatch, where its figures come from, and how approximate they are.
---

All positions are approximate (to roughly a kilometre or two), and all ranges are round public
figures. None of this is performance data. Defined in `src/data/sensors.ts`.

## UK

| Sensor | Kind | Position | Antenna height | Range | Source |
|---|---|---|---|---|---|
| RAF Fylingdales | Early warning (space) | 54.36° N, 0.67° W | 260 m | 4,800 km | Wikipedia: "about 3,000 miles" |
| RRH Saxa Vord | Air surveillance | 60.83° N, 0.84° W | 280 m | 400 km | Wikipedia, Remote Radar Head |
| RRH Benbecula | Air surveillance | 57.43° N, 7.37° W | 50 m | 400 km | Wikipedia, Remote Radar Head |
| RRH Buchan | Air surveillance | 57.47° N, 1.80° W | 70 m | 400 km | Wikipedia, Remote Radar Head |
| RRH Brizlee Wood | Air surveillance | 55.42° N, 1.76° W | 245 m | 400 km | Wikipedia, Remote Radar Head |
| RRH Staxton Wold | Air surveillance | 54.19° N, 0.43° W | 160 m | 400 km | Wikipedia, Remote Radar Head |
| RRH Trimingham | Air surveillance | 52.90° N, 1.36° E | 70 m | 400 km | Wikipedia, Remote Radar Head |
| RRH Portreath | Air surveillance | 50.27° N, 5.28° W | 100 m | 400 km | Wikipedia, Remote Radar Head |

The 400 km range is a round figure for long-range air surveillance radars of this class, not the
published figure for any one site. Antenna heights are rough site elevations.

## Notional continental sites

Netherlands, Belgium, northern France, Brittany, Jutland and south-west Norway each have one
notional air surveillance radar (400 km), placed for illustration. They show that neighbouring
countries' cover overlaps the UK's; they are not where real radars are.

## Europe-wide sensors (notional)

Scenarios 06 and 07 use a catalogue that covers all of Europe, from Iceland and Portugal to the
Urals, including Russia west of the Urals, Ukraine, Belarus, the Baltic states, the Nordic countries,
the Balkans, Turkey, the Black Sea and the Caspian coast. Defined in `src/data/europe.ts`.

**Every site in it is notional.** Sites are placed roughly, usually to half a degree, where a sensor
of that kind plausibly sits: a radar somewhere in a region, a receiver in a city, an AIS station on
a stretch of coast. None is the position of a real installation, and no military site is given with
any precision. Each is named after its area and marked "(notional)".

| Layer | Kind | Count | Height | Range | Sees |
|---|---|---|---|---|---|
| Radar | Air surveillance | about 100 | site height, 0 to 1,500 m | 400 km | Aircraft and ships |
| Radar | Early warning (space) | 4 | 100 to 1,500 m | 4,800 km | Objects in space |
| Radar | Coastal surface radar | 23, at straits and busy coasts | 40 to 300 m | 80 km | Ships only |
| ADS-B | Ground receiver | about 95, in cities | 40 to 1,900 m | 400 km | Aircraft broadcasting ADS-B |
| AIS | Shore station | about 110, on headlands and masts | 200 m | 74 km (40 nmi) | Ships broadcasting AIS |

The ranges are round public figures: 400 km for long-range air surveillance, as for the UK sites;
4,800 km for early warning, as for Fylingdales; 400 km for an ADS-B receiver with a clear horizon
(enthusiasts report 300 to 450 km); about 40 nautical miles for an AIS shore station, the figure
usually quoted for VHF. Real networks differ: who feeds a receiver network decides where it is
dense, and some airspace (Ukraine's, for example) has had almost no civil traffic for years.

The UK sites and their notional neighbours above are included unchanged, so the UK looks the same in
every scenario. Scenarios 01 to 05 keep to that smaller set, so their lessons and timings are as
before.

## In space

| Sensor | Position | Sees | Source |
|---|---|---|---|
| Early-warning satellite (infrared) | Notional geostationary orbit over 20° E, 35,786 km up | Rocket plumes above 10 km while the motor burns | Notional, placed for illustration; such satellites are publicly described but their details are not |

## Carried by vehicles

| Sensor | Height | Range | Source |
|---|---|---|---|
| Destroyer radar | 30 m above the ship | 400 km | Public figures for air-defence destroyers |
| Airborne radar | The aircraft's altitude (9,000 m in scenario 02) | 600 km | Public "over 600 km" figures for airborne early warning aircraft |

## Fighters

| Item | Value | Source |
|---|---|---|
| QRA base | RAF Lossiemouth, 57.71° N, 3.34° W | RAF public pages on Quick Reaction Alert; position from Wikipedia |
| Delay to set off | 10 min from base, 1 min from patrol | Notional |
| Transit speed | 1,100 km/h | Notional round figure |

## Ships

Ship names and MMSIs are invented; the MMSIs use the unassigned country code 199. Classes follow the
AIS ship-type groups. A ship is seen by its mast, taken as 20 m. See
[Ships, AIS and ADS-B](/concepts/ships-ais/).

## Sensors you place

Coastal and hilltop radars use the same 400 km round figure as the Remote Radar Heads; the
space-watching type uses Fylingdales' 4,800 km. They are yours, not anyone's real sites.

## Map and orbits

- Coastlines: [Natural Earth](https://www.naturalearthdata.com/) 1:50m (public domain), via the
  `world-atlas` package.
- Satellites: [CelesTrak](https://celestrak.org/) element sets, snapshot of 21 December 2026.
- Imaging swaths: Sentinel-2 290 km (ESA), Landsat 8 and 9 185 km (USGS), published figures.

## Recorded ships

`public/samples/ais.json` contains data from the [Danish Maritime Authority](http://aisdata.ais.dk/),
used under the conditions for the use of Danish public data. It is one hour (10:00 to 10:59 UTC,
15 December 2026) and was modified:

- one position a minute, rounded to 3 decimals, with gaps of up to 5 minutes filled in;
- MMSI numbers, names, callsigns, destinations and ship types removed;
- military and law-enforcement ships left out, where the ship reports itself as one;
- ships that moved less than 500 m in the hour left out.

The data is not to be used to identify people. To rebuild it:

```sh
unzip -p aisdk-2026-12-15.zip | node tools/ais-sample.ts "15 December 2026" 10 public/samples/ais.json
```

## Civil air traffic radars

`src/data/civil-radars.json` lists civil air traffic control radar sites used by scenarios 06 and 07.
Each entry links the page that names the site (`source`) and the one its position came from
(`coordSource`). It is not complete.

- Sources are air navigation service providers, regulators, aeronautical publications, public tender
  documents, the UK's Ofcom radar list and towers tagged with a civil operator in OpenStreetMap.
- Positions taken from [OpenStreetMap](https://www.openstreetmap.org/copyright) are
  &copy; OpenStreetMap contributors, and that file is made available under the ODbL.
- En-route radars are drawn to 400 km and airport radars to 110 km. These are round figures, and
  where a source did not say which type a site is, the choice is a judgement.
- Every antenna is taken to be 50 m above sea level, so mountain sites see less far at low level
  than they really would.
- They watch aircraft only. Ships are still seen by the invented coastal and naval radars.
- A notional air radar within 200 km of a real en-route one is left out.
- Nothing is listed for Russia, Ukraine or Belarus. Nothing could be verified for Sweden, Greece,
  Slovenia, the Faroe Islands or northern and central France, so notional sites stand in there.

## Recorded aircraft

`public/samples/adsb.json` is derived from [adsb.lol's history](https://github.com/adsblol/globe_history_2026)
and, unlike the rest of the repository, is made available under the
[Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1.0/). It is one hour (10:00 to
10:59 UTC, 15 December 2026, the production release) and was modified:

- one position every two minutes, rounded to 2 decimals and the nearest 100 m;
- only airborne positions inside the map of Europe;
- addresses, callsigns, registrations and types removed;
- aircraft flagged as military, or whose owners ask not to be tracked (PIA, LADD), left out.

It holds what adsb.lol's receivers heard, which is not every aircraft. To rebuild it:

```sh
cat v2026.12.15-planes-readsb-prod-0.tar.a* | node tools/adsb-sample.ts "15 December 2026" 10 public/samples/adsb.json
```
