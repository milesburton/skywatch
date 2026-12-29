---
title: Plan - real traffic and civil radars
description: Recorded AIS and ADS-B samples and real civil radar sites, without burying the lesson.
---

Agreed: traffic is a recorded sample, not live, and civil radar sites may be real.

## Rules

- The scenario's own tracks stay in front. Recorded traffic is background.
- Traffic is off by default in scenarios 01 to 07, which do not change.
- No names, callsigns or MMSI numbers in the samples: each target gets a made-up id.
- Military and law-enforcement targets are removed from the samples, as far as the source flags them.
- Military radar sites beyond the officially published ones already used stay notional,
  above all in Ukraine, Russia and Belarus.
- Ranges stay round, public figures.

## What the sources offer (checked 29 December 2026)

| Source | Gives | Licence | Catch |
| --- | --- | --- | --- |
| [Danish Maritime Authority](http://aisdata.ais.dk/) | AIS history, Danish waters | Danish public data conditions, attribution | 550 to 770 MB per day, zipped |
| [Digitraffic](https://www.digitraffic.fi/en/terms-of-service/) | AIS now, Finnish feed | CC BY 4.0 | Live only, so it has to be recorded |
| [adsb.lol history](https://github.com/adsblol/globe_history_2026) | ADS-B, worldwide | ODbL 1.0 | About 3.4 GB per day; a derived sample must stay ODbL |
| [OpenStreetMap](https://wiki.openstreetmap.org/wiki/Tag:tower:type=radar) | 1,928 radar towers in the Europe box | ODbL 1.0 | Only 47 are identifiably civil air traffic control |

The 47 lie between 40 and 60 degrees north and 10 west to 17 east. The other towers are weather,
military or unidentified, and include air defence radars, so they are never imported in bulk.

## Design

- **Traffic is not made of vehicles.** The engine compares every vehicle with every sensor each
  frame. Thousands of targets against hundreds of sensors would stall it. Traffic gets its own
  module (`src/sim/traffic.ts`) with a spatial grid of sensors.
- **Sample format:** one hour, one position a minute, positions rounded, one JSON file per layer in
  `public/samples/`, loaded only when the layer is switched on. Target: under 1 MB compressed each.
- **Level of detail:** density shading when zoomed out; small dim dots when zoomed in; no labels
  except on hover or click.
- **Highlight only what teaches:** targets outside all radar cover. A recording cannot show ships
  with AIS off, since it only holds those that were transmitting.
- **One number in the panel:** the share of traffic inside radar cover at the chosen height.

## Steps, one pull request each

1. **Traffic layer** (built). Format, loader, drawing, toggle and the coverage share, tested on a small
   invented sample. Done when 5,000 targets pan and zoom smoothly and scenarios 01 to 07 are unchanged.
2. **AIS sample** (built). A script (`tools/ais-sample.ts`) cuts one hour from a Danish day, thins,
   anonymises and filters it. Attribution on the page and in the docs.
3. **Scenario 08, "Who is seen?"** (built) Teaches that coverage depends on height, using the sample,
   with a test.
4. **ADS-B sample** (built). The same treatment for one hour of adsb.lol over Europe, with its ODbL notice.
5. **Civil radars** (built, done before steps 3 and 4). A curated list: name, position, type (en-route or airport) and a source link
   per site. Starts from the 47, adds sites published by national air navigation providers.
   Notional sites remain, labelled, where none is found. `CLAUDE.md` and the sources page change here.

## Not included

Live feeds, a server, and AIS beyond Danish waters. Norway publishes open AIS and can be added once
step 2 works.

## Risks

- Civil coverage will be patchy in northern, southern and eastern Europe until step 5's manual
  research fills it, and some countries may publish no sites.
- One recorded hour is not typical traffic; pick an ordinary weekday and say which.
