---
title: Credits and licences
description: Who made the third-party software, data and files Skywatch uses, and on what terms.
---

Skywatch is a **non-commercial educational project**. Its own code and text are
[MIT licensed](https://github.com/milesburton/skywatch/blob/main/LICENSE). MIT allows anyone to reuse
them, including commercially. It does **not** cover the third-party material below, which keeps its
own terms.

## Data in the repository

| File | Author and source | Terms |
| --- | --- | --- |
| `public/samples/ais.json` | [Danish Maritime Authority](http://aisdata.ais.dk/) | Conditions for the use of Danish public data. Modified: see [Sensors and sources](/reference/sources/). |
| `public/samples/adsb.json` | [adsb.lol](https://adsb.lol) and its feeders and [partners](https://www.adsb.lol/docs/acknowledgements/partners/), including [FlyItalyADSB](https://flyitalyadsb.com/) and [TheAirTraffic.com](https://theairtraffic.com) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1.0/). Modified. |
| `src/data/civil-radars.json` | &copy; [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), &copy; Ofcom and the publishers below | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1.0/) for the file; each publisher keeps its rights in its own pages. |
| `src/data/tle-snapshot.txt` | [CelesTrak](https://celestrak.org/) (Dr T.S. Kelso) | Orbital element sets, snapshot of 21 December 2026. |

## Radar site publishers

Every entry in `civil-radars.json` links the page it came from. The publishers are:

- **Ofcom**, *Protected Radar list*, updated 18 September 2023, Ofcom copyright. Only its table of
  civil radars is used.
- **OpenStreetMap contributors**, ODbL.
- **Air navigation service providers and aeronautical publications:** Austro Control; BULATSA;
  Croatia Control; DHMI; ENAIRE; ENAV; Fintraffic ANS (ais.fi); HungaroControl; Isavia; LGS
  (Latvia); Malta Air Traffic Services; Naviair; Air Navigation Services of the Czech Republic;
  SMATSA.
- **Governments and public bodies:** the Italian environment ministry; the Netherlands Enterprise
  Agency (RVO); the Swiss Transportation Safety Investigation Board; the Slovak telecommunications
  authority; the French official tender bulletin (BOAMP); Tenders Electronic Daily.
- **News and press releases:** Teknisk Ukeblad (tu.no), dlapilota.pl, PR.com.
- Some pages were read through the Internet Archive's Wayback Machine.

## Other facts used

- UK military site positions and the Fylingdales range come from Wikipedia contributors:
  [Remote Radar Head](https://en.wikipedia.org/wiki/Remote_Radar_Head),
  [RAF Fylingdales](https://en.wikipedia.org/wiki/RAF_Fylingdales) and
  [RAF Lossiemouth](https://en.wikipedia.org/wiki/RAF_Lossiemouth), licensed
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Coastlines: made with [Natural Earth](https://www.naturalearthdata.com/) (public domain).

## Software shipped with the app

The full licence texts are in
[THIRD-PARTY-NOTICES.txt](https://github.com/milesburton/skywatch/blob/main/public/THIRD-PARTY-NOTICES.txt),
which is also served with the app.

| Library | Author | Licence |
| --- | --- | --- |
| [d3-geo](https://github.com/d3/d3-geo) (includes GeographicLib work by Charles Karney), [d3-array](https://github.com/d3/d3-array), [internmap](https://github.com/mbostock/internmap) | Mike Bostock | ISC (Karney's part MIT) |
| [topojson-client](https://github.com/topojson/topojson-client), [world-atlas](https://github.com/topojson/world-atlas) | Michael Bostock | ISC |
| [satellite.js](https://github.com/shashwatak/satellite-js) | Shashwat Kandadai, UCSC Jack Baskin School of Engineering | MIT |

## Documentation site

Built with [Astro](https://astro.build/) (&copy; Fred K. Schott) and
[Starlight](https://starlight.astro.build/) (&copy; Astro contributors), both MIT. The docs favicon
is the one from Starlight's template.
