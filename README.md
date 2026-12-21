# Skywatch

An educational simulation of how radar and other sensors watch the skies, seas and space around the
UK and western Europe. A Mercator map shows radar coverage, aircraft, ships and real satellites, and
when each one is first seen.

**Live (LAN):** https://skywatch.home.arpa

**Status:** milestone 1 done: map, ground, naval and airborne radars, scripted traffic, live-orbit
satellites, two scenarios. Next: ballistic missiles and space-based early warning. Private until
refined.

Everything is notional or approximate: invented routes and callsigns, radar positions from public
sources, round public range figures. No scenario depicts a real event.

## Quick start

```sh
npm install
npm run dev        # the app
npm run check      # lint, type check, tests
npm --prefix docs install && npm --prefix docs run dev   # the docs
```

Links can open a scenario at a moment: `?scenario=02&t=1500&alt=30`.

## Docs

The Starlight site in `docs/` covers the concepts (radar horizon, layered defence, satellites, the
Mercator map), how to use it and write scenarios, the architecture, every sensor's source, and the
roadmap.
