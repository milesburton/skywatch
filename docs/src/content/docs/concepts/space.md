---
title: Satellites and space
description: How Skywatch places real satellites, and why space matters for missile warning.
---

Skywatch's satellites are real. Their orbits come from **two-line element sets** (TLEs): the
public orbital data that tracking agencies publish for each object, here from
[CelesTrak](https://celestrak.org/). A TLE is turned into a position at any moment with the
**SGP4** model, which is what the elements are made for; Skywatch uses
[satellite.js](https://github.com/shashwatak/satellite-js) for this (`src/sim/orbit.ts`).

## What is included

`src/data/tle-snapshot.txt` holds a snapshot taken on 21 December 2026: the space stations, the
GPS constellation, and the civil imaging satellites Sentinel-2A, 2B and 2C and Landsat 8 and 9. A snapshot keeps the app working offline and the tests repeatable. TLEs go stale
over weeks, so the scenarios use times close to the snapshot (scenario 01 is timed for an ISS pass
over southern England at 06:29 UTC). To refresh it, download the groups again from CelesTrak in
three-line format and replace the file.

## How space is treated

- Anything above 100 km (the Kármán line) counts as a space object. Only sensors that watch space,
  such as RAF Fylingdales, can detect it.
- The radar horizon rule still applies, which is why Fylingdales sees the ISS at about 400 km up
  but not the GPS satellites at 20,000 km, beyond its range.
- Satellites draw as dashed diamonds with a dashed ground track.

## Why it matters

Intercontinental ballistic missiles spend most of their flight in space, on an arc that peaks above
1,000 km. Warning of one comes first from infrared satellites that see the launch, then from radars
like Fylingdales as it rises over the horizon. See [Ballistic missiles](/concepts/ballistic/) and scenario 03.

## Imaging passes

Satellites are also used to watch the ground. An imaging satellite pictures a strip of ground (its
**swath**) centred on the point beneath it, as it moves along its orbit. Because orbits are
predictable, anyone with the public orbital data can work out, days ahead, when a given place will
be inside a satellite's swath. Defenders do the same calculation, and radars like Fylingdales track
the satellites themselves.

Skywatch uses civil Earth-observation satellites as its examples, with their published swath
widths: Sentinel-2 (290 km) and Landsat 8 and 9 (185 km). They follow sun-synchronous orbits, which
cross the UK in daylight in the late morning.

- A place counts as imaged while it is within half the swath of the point beneath the satellite
  (`src/sim/passes.ts`). This ignores cloud, daylight, how far the instrument can be pointed
  sideways, and whether the satellite is actually taking pictures.
- On the map, an imaging satellite's swath is drawn as a pale blue strip along its ground track: the
  brighter part has just been flown over, the fainter part is still to come.
- When a swath covers the scenario's objective, the objective is ringed in blue and labelled
  "IMAGED NOW".
- The track list gives each imaging satellite's pass over the objective, and a timeline panel at the
  top left shows every pass, with the gaps between them.

### Scenario 04: Eyes overhead

21 December 2026 from 10:35 UTC, an hour. Landsat 8 clips the notional site in Suffolk at
T+11:16 (about 80 km off its track, near the edge of the swath), and Sentinel-2C passes over it at
T+41:38. Landsat 9 crosses western Scotland near the end. Fylingdales first sees each one minutes
before it reaches the site; a test checks that, and that the site has at least two passes.
