# Skywatch

An educational simulation of how radar and other sensors watch the skies, seas and space over Europe,
from the Atlantic to the Urals. A Mercator map shows radar, ADS-B and AIS coverage, aircraft, ships
and real satellites, and when each one is first seen.

**Try it:** https://milesburton.com/skywatch/

Map, ground, naval and airborne radars, scripted traffic, real satellites, ballistic missiles with
infrared early warning and an altitude panel, imaging satellite passes, fighter reaction times, ships
with AIS, Europe-wide radar, ADS-B and AIS layers, thirteen scenarios, and your own sensors and
scenarios written in the browser and shared by link.

Everything is notional or approximate: invented routes and callsigns, radar positions from public
sources, round public range figures. No scenario depicts a real event.

## Quick start

```sh
npm install
npm run dev        # the app
npm run check      # lint, type check, tests
npm --prefix docs install && npm --prefix docs run dev   # the docs
```

Links can open a scenario at a moment: `?scenario=02&t=1500&alt=30`. Sensors you place and scenarios
you write travel in the link too (`add=`, `s=`).

## Docs

The Starlight site in `docs/` covers the concepts (radar horizon, layered defence, satellites, the
Mercator map), how to use it and write scenarios, the architecture, every sensor's source, and the
roadmap. Read it in [`docs/src/content/docs/`](docs/src/content/docs/), or run it locally as above.

## Licence and credits

A non-commercial educational project. The code and text are [MIT](LICENSE).

Third-party data and software keep their own terms: the Danish Maritime Authority, adsb.lol,
OpenStreetMap contributors, Ofcom, CelesTrak, Natural Earth, Mike Bostock's D3 and TopoJSON
libraries, satellite.js and others. See
[Credits and licences](docs/src/content/docs/reference/attribution.md) and
[third-party notices](public/THIRD-PARTY-NOTICES.txt).
