---
title: Roadmap
description: What is done and what comes next.
---

## Milestone 1: the map and the horizon (done)

- Mercator map of the UK and western Europe in the reference picture's style.
- Ground, naval and airborne radars with coverage drawn for a chosen target height.
- Scripted aircraft and ships; real satellites from public orbital data.
- First-seen and warning times; sensors can be switched off.
- Scenarios 01 (quiet skies) and 02 (low-level incursion).

## Milestone 2: ballistic missiles and space warning (done)

- Ballistic trajectories: boost, an arc through space, re-entry
  ([Ballistic missiles](/concepts/ballistic/)).
- A notional infrared early-warning satellite that sees launches.
- An altitude-against-time panel, since a flat map cannot show height.
- Predicted ground track and impact point once a missile has been seen.
- Scenario 03 (ballistic warning), with a test that the satellite adds minutes of warning.

## Milestone 3: satellites as eyes (done)

- Civil imaging satellites with their published swaths, drawn as strips on the map.
- Pass prediction over a site: when it is covered, by which satellite, and the gaps between.
- Scenario 04 (eyes overhead), with a test that the passes are found and that Fylingdales tracks
  each satellite before it reaches the site.

## Milestone 4: fighter reaction time (done)

- Responders: fighters on quick reaction alert at a base, or on patrol, sent to an unknown track
  once it is first seen ([Fighter reaction time](/concepts/reaction/)).
- Earliest-meeting-point intercepts, drawn on the map, with a reaction-time panel.
- Scenario 05 (quick reaction), with tests that the patrol arrives well before the scrambled fighter
  and that losing the northern radar delays everything.

## Milestone 5: your own sensors (done)

- Place coastal, hilltop and space-watching radars by clicking the map; up to eight.
- Everything recalculates: coverage, detections, warning times and fighter reactions.
- Kept in the address, so a set-up can be shared.
- Tests that placed sensors join the scenario and that position and height change when a low track
  is seen.

## Milestone 6: writing your own scenarios (done)

- Draw tracks on the map (aircraft, fast jets, low fliers, ships, ballistic missiles) with a type,
  side, height and speed; give the scenario a title and brief.
- Shared through the address, checked field by field when read back in.
- Public: the repository and a hosted copy at milesburton.com/skywatch/.
- Ships with a class and AIS that is on, off, or goes off on the way.

## Milestone 7: ships, AIS and all of Europe (done)

- Ships carry an AIS identity (invented MMSI, name, class) with course and speed; a ship can have its
  AIS off ([Ships, AIS and ADS-B](/concepts/ships-ais/)).
- Airliners broadcast ADS-B. ADS-B receivers and AIS shore stations hear only broadcasts, by line
  of sight.
- A Europe-wide notional catalogue, the Atlantic to the Urals: radars (air, early warning, coastal
  surface), ADS-B receivers and AIS stations, as three layers that switch on and off.
- Scenario 06 (Baltic shipping), with a test that a tanker with its AIS off is seen far later and
  only by radar; scenario 07 (Europe at a glance), with a test that only radar sees the aircraft that
  does not broadcast.

## Next: live mode (designed, not built)

Show real aircraft and ships from ADS-B and AIS receivers alongside the simulated sensors. Not built
yet because no receiver feed is available to test against; the app is unchanged until one is.

**What it would do.** A **Scenario / Live** switch. Live replaces the scripted vehicles with
whatever the feeds report now, keeps the sensor layers, and still works out which radars could see
each track. Time is wall-clock: no scrubbing, no first-seen log beyond the session.

**Where the data comes from.** A receiver running readsb, dump1090 or tar1090 already serves
`/data/aircraft.json` (every aircraft heard: ICAO hex, flight, position, barometric height, ground
speed, track, seconds since last message). An AIS decoder such as AIS-catcher can serve a similar
JSON list of ships (MMSI, name, type, position, course, speed). Both are on the receiver's own
network, plain HTTP, with no CORS headers.

**Why through the Skywatch server.** The browser cannot fetch those feeds directly: the page's
security policy allows `connect-src 'self'` only, the feeds have no CORS headers, and a public page
must not reach into anyone's network. So `deploy/serve.ts` gains two routes:

- `GET /live/aircraft.json` and `GET /live/ships.json` fetch the configured upstream URLs
  (`SKYWATCH_ADSB_URL`, `SKYWATCH_AIS_URL`, server-side environment only), with a 2-second timeout,
  and return a trimmed, normalised list. No upstream configured gives `404`, and the switch stays
  hidden.
- Responses are cached for 1 second, so many browser tabs make one upstream request.
- Only GET, only those two paths, only the configured hosts: the server is not a general proxy.
- Records are dropped when stale (no position for 60 s) or outside `EUROPE_BOUNDS`.

**In the app.** `src/live/feed.ts` turns the normalised records into `Vehicle`s with a one-point
route (position now, plus dead reckoning from course and speed between polls) and `adsb` or `ship.ais`
set, so the existing engine, layers and panels work unchanged. Polling every 2 seconds while Live is
on. Unit tests for the normaliser use recorded sample JSON, not a live feed.

**What stays the same.** GitHub Pages has no server, so the public copy keeps scenarios only. Live
mode is for self-hosted copies, and never shows the receiver's own position or address.

**To build it:** a receiver whose JSON endpoint the Skywatch host can reach, the two environment
variables, then the server routes, the normaliser and the switch, each with tests.

## Later

- Your scenarios and placed sensors against the Europe-wide catalogue (they use the UK set now).
- Ideas welcome as GitHub issues.
