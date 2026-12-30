---
title: Using Skywatch
description: The controls, what the symbols mean, and how to share a view.
---

## Controls

- **Scenario**: picks what to watch. The number and title appear top left of the map.
- **Coverage against a target at**: draws each radar's coverage for a target at that height. The
  tracks are always judged at their own height; this only changes what the rings show.
- **Layers**: switch whole layers off: radar, ADS-B receivers, AIS stations. See
  [Ships, AIS and ADS-B](/concepts/ships-ais/).
- **Sensors**: switch individual sensors off to see what each one contributes. First-seen and
  warning times are worked out again straight away.
- **Your sensors**: place your own radars; see below.
- **Write a scenario**: draw your own tracks; see below.
- **Timeline**: play or pause, choose a speed (1× to 300×), or drag to any moment.
- **Map**: scroll to zoom, drag to pan.
- **Tracks**: click one to bring its label forward on the map and chart its altitude.

## Crowded maps

With the whole of Europe in view, cover is shown as shading and radar sites as dots. Zoom in to see
range rings, site names and ADS-B and AIS receivers.

Scenarios 01, 02, 04 and your own have the radars of the rest of Europe behind them, drawn faintly
with a dot for each site until you zoom in. They count: a target they can see is seen. Scenarios 03
and 05 keep to their few radars, which their lessons depend on.

## Background traffic

**Background traffic** adds many targets behind the scenario. It is off until you tick it or open a
link with `traffic=on`, except in scenario 08, which is built around it (`traffic=off` turns it off there). It is a recording: ships under way in Danish waters from 10:00 to 10:59 UTC on
15 December 2026, and aircraft over Europe in the same hour. It plays from the start of the scenario
whatever its clock says.

- Grey is inside the scenario's radar cover, yellow is outside it.
- Aircraft are judged as if at the chosen coverage height, ships at mast height.
- With more than 1,500 targets on screen the dots become shading. Zoom in for dots, and point at
  one to see what it is.

## Placing your own sensors

Under **Your sensors**, pick a type, then click the map to place it (a drag still pans; Esc stops
placing). You can place up to eight, anywhere, including at sea. Each joins every scenario until you
remove it, and everything is worked out again at once: coverage, who sees what, first-seen and
warning times, and when fighters set off.

| Type | Height | Range | Sees |
|---|---|---|---|
| Coastal radar | 30 m mast | 400 km | Aircraft, missiles and ships |
| Hilltop radar | 300 m | 400 km | Aircraft, missiles and ships |
| Space-watching radar | 100 m | 4,800 km | Objects in space only |

These use the same round figures as the built-in radars. Your radars are drawn as filled diamonds
and appear in the **Sensors** list, where they can be switched off like any other.

Try scenario 02 with the airborne radar switched off: the low track is first seen at T+22:25. A
coastal radar placed at sea east of Shetland (about 60.3° N, 1.5° E) brings that to T+10:30, and a
hilltop-height one at the same spot to T+07:10. Height matters because of the
[radar horizon](/concepts/radar-horizon/).

## Writing your own scenario

Open **Write a scenario**, give it a title and a brief if you like, then for each track:

1. Choose the **track type** (aircraft, fast jet, low-flying and fast, ship, or ballistic missile),
   **who it is** (unknown, friendly or civil), its **height** and its **speed**. Each type fills in a
   usual height and speed. A ship has a **class** and an **AIS** setting instead of a height.
2. Press **Add track** and click the map to lay down its route. Time pauses while you draw.
3. Press **Finish track** (Esc cancels). A ballistic missile needs only two clicks, launch then
   target, and finishes itself.

### Ships and AIS

A ship's AIS can be **on**, **off**, or **off at 2nd point**. For the last one, the first click is
where it sets off, the second is where it goes dark, and the rest are where it goes unannounced. It needs at least three
points. Once dark, only radar can see it, so far from the coast it is lost. See
[Ships, AIS and ADS-B](/concepts/ships-ais/).

Any scenario with a ship also gets the AIS shore stations.

### How it runs

Up to twelve tracks. Your scenario appears in the scenario list as **Yours** and plays from the start
each time you change it. It runs against the built-in radars, the infrared early-warning satellite,
and any sensors you placed, and lasts until the last track arrives: at most three hours, or twelve
if there is a ship. The track list says if a ship has too far to go.

Tracks are numbered TRK 1001 onwards. Nothing is stored anywhere: the scenario lives in the address
(`s=…`), so copy the address to keep or share it. **Clear scenario** starts again.

| Symbol | Meaning |
|---|---|
| Red diamond | A ground radar; the larger one is the space-watching early warning radar, the smaller a coastal surface radar |
| Green dot, soft green cover | An ADS-B receiver and what it hears at the chosen height |
| Teal triangle, teal cover | An AIS shore station and the sea it hears (for a ship's 20 m mast) |
| Filled red diamond | A radar you placed |
| Dashed red ring, faint fill | A radar's coverage for the chosen target height |
| Arrowhead | An aircraft or missile, pointing where it is going |
| Square | A ship; filled centre for a warship |
| Dashed diamond | A satellite, with a dashed ground track |
| Red box round a track | Seen by at least one sensor now |
| Dashed label, "UNSEEN" | Not seen by any sensor now |
| Orange crosshair | The objective in a scenario |
| Orange circle | Launch point of a ballistic missile (notional) |
| Pale blue strip | The ground an imaging satellite pictures; brighter where it has just passed |
| Blue dashed ring on the objective | An imaging satellite is over it now |
| Blue square | A fighter base holding quick reaction alert |
| Dashed blue line, blue cross | A fighter on its way, and where it will meet the track |
| Dashed red line, red cross | Predicted ground track and impact point of a ballistic missile that has been seen |

Colours: white for civil traffic, blue for friendly, orange for unknown.

## The track list

Unknown tracks come first. Each shows who sees it now, when and by which sensor it was first seen (once that
has happened: drag the timeline forward to find out),
for ships an AIS line (class, and its MMSI, course and speed once a station hears it, or "AIS off"), and for unknown aircraft and
missiles the **warning time**: how long between first being seen and reaching the end
of its route.

## The altitude panel

A flat map cannot show height, so a panel at the top left charts the altitude of one track over its
whole flight: the selected track, or the scenario's ballistic missile if none is selected. The solid
line is the flight so far, the dashed line what is to come, and the white line now. For ballistic
missiles the background shows the boost, midcourse and re-entry phases, and the dotted line marks
100 km, where space begins. A red line marks the moment each sensor first saw the track. See
[Ballistic missiles](/concepts/ballistic/).

For ballistic missiles the track list also gives the phase and the predicted impact time.

The same corner shows an imaging-pass timeline in scenario 04, and a reaction-time panel in
scenario 05 (see [Fighter reaction time](/concepts/reaction/)).

## Sharing a view

The address follows the scenario, coverage height, layers and traffic you choose, so copy it to share
what you see. To link to a moment as well, add `t`, in seconds:
`?scenario=02&t=1500&alt=30` opens scenario 02, paused 25 minutes in, with coverage for a 30 m
target. Without `t` the scenario plays from the start. Your sensors are kept in the address as
`add=h:1.50,60.30;m:-6.20,58.60` (`m` coastal, `h` hilltop, `s` space-watching, then
longitude and latitude), so copying the address shares them. A scenario you wrote is kept as `s=`.
`alt` takes 30, 300, 3000 or 10000. `hide=ads-b,ais` opens with those layers off (`radar`,
`ads-b`, `ais`).

On busy maps (scenarios 06 and 07) notional sites are drawn without labels; their names are in the
**Sensors** list and the track list.
