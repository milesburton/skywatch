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

`src/data/tle-snapshot.txt` holds a snapshot taken on 21 December 2026: the space stations and the
GPS constellation. A snapshot keeps the app working offline and the tests repeatable. TLEs go stale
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
like Fylingdales as it rises over the horizon. Simulating that is the next milestone on the
[roadmap](/reference/roadmap/), and the reason space is modelled from the start.
