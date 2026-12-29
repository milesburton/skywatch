---
title: Architecture
description: How the code is laid out and how a frame is produced.
---

A static web app: Vite, TypeScript, a 2D canvas, and no server.

```
src/
  sim/         the simulation: pure functions, no DOM
    geo.ts       great-circle distance, bearing, interpolation
    radar.ts     radar horizon, detection range, which domains a sensor sees
    orbit.ts     TLE parsing and satellite positions (SGP4 via satellite.js)
    route.ts     timed routes and racetracks from places and speeds
    ballistic.ts ballistic missile flight: phases, height and ground track
    passes.ts    when an imaging satellite's swath covers a place
    intercept.ts fighter responses: when they set off and where they meet a track
    engine.ts    where everything is at time t, who sees whom, the detection log
    model.ts     the types: vehicles, sensors, scenarios
  data/        sensors, scenarios and the TLE snapshot
    placed.ts    sensors you place: types, the link format, adding them to a scenario
    custom.ts    scenarios you write: track types, building the scenario, the link format
    europe.ts    Europe-wide notional radars, ADS-B receivers, AIS stations; the layers
  view/        drawing and panel text
    viewport.ts  Mercator framing, zoom and pan (d3-geo)
    draw.ts      draws one frame onto the canvas
    labels.ts    places labels so they do not overlap, on the canvas
    profile.ts   the altitude panel, imaging-pass timeline and reaction-time panel
    summary.ts   the track list's wording
    theme.ts     colours and fonts
  writer.ts    the "Write a scenario" controls
  main.ts      the page shell: state, controls, animation loop
```

## A frame

1. `main.ts` advances time by the elapsed real time times the speed.
2. `frameAt(scenario, t)` places every vehicle and sensor, and works out which sensors see each
   vehicle (`canDetect`: domain, then distance within the detection range). ADS-B and AIS are
   domains too: a target adds one when it broadcasts, and receivers look for nothing else.
3. `drawScene` draws sea and grid, land (Natural Earth 1:50m via `world-atlas`), coverage (ADS-B and
   AIS first, then radar, each layer filled as one shape so overlaps do not stack; circle outlines
   are cached because Europe has a few hundred sensors), sensors, the objective, trails, tracks and placed labels.
4. The track list is rebuilt only when its text changes.

`firstDetections` samples the whole scenario every 5 seconds once, when the scenario or the set of
active sensors changes, to give first-seen and warning times.

## Background traffic

Recorded or invented traffic is not made of vehicles: `sim/traffic.ts` reads a sample, finds where
everything is, and files each radar under the 5 degree grid cells it can reach, so a target is only
compared with radars nearby. `view/traffic.ts` draws dots or shading. Samples live in
`public/samples/`; `tools/ais-sample.ts` and `tools/adsb-sample.ts` cut the ship and aircraft samples from day files.

## Coordinates

Everything in `sim/` uses longitude and latitude in degrees and altitude in metres on a spherical
Earth (radius 6,371 km). Only `view/` projects to the screen. See [The Mercator map](/concepts/mercator/).
