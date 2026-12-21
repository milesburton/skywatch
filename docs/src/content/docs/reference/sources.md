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

## Sensors you place

Coastal and hilltop radars use the same 400 km round figure as the Remote Radar Heads; the
space-watching type uses Fylingdales' 4,800 km. They are yours, not anyone's real sites.

## Map and orbits

- Coastlines: [Natural Earth](https://www.naturalearthdata.com/) 1:50m (public domain), via the
  `world-atlas` package.
- Satellites: [CelesTrak](https://celestrak.org/) element sets, snapshot of 21 December 2026.
- Imaging swaths: Sentinel-2 290 km (ESA), Landsat 8 and 9 185 km (USGS), published figures.
