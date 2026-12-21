---
title: Ballistic missiles and warning time
description: How Skywatch models a ballistic missile's flight, and which sensors see each part of it.
---

A ballistic missile is powered only at the start. A rocket motor lifts it for a few minutes; after
that it coasts on a high arc through space, like a thrown stone, and falls back through the
atmosphere onto its target. Skywatch splits the flight into those three **phases**:

| Phase | What happens | Who can see it |
|---|---|---|
| **Boost** | The motor burns, climbing to about 200 km in three minutes | Infrared satellites see the hot plume once it is above the cloud |
| **Midcourse** | An unpowered arc through space, peaking at a few hundred to over a thousand km | Space-watching radars such as Fylingdales, once it rises above their horizon |
| **Re-entry** | The fall back below 100 km to the target | Ordinary air surveillance radars, for the last few tens of seconds |

## The flight model

The model is deliberately simple and uses public rules of thumb, not the figures for any real
missile (`src/sim/ballistic.ts`):

- **Flight time**: 5 minutes plus 1 minute per 360 km of range, so about 15 minutes for 3,500 km
  and 33 minutes for 10,000 km.
- **Peak height (apogee)**: a quarter of the range, up to 1,300 km. This is roughly where a
  minimum-energy trajectory peaks.
- **Boost**: 180 seconds to burnout at 200 km (shorter for short flights).
- The ground track follows the great circle from launch to target. The missile picks up speed
  along it during the boost, then moves at a steady ground speed.
- After burnout the height follows a parabola that passes through the burnout point, peaks at the
  apogee and reaches the ground at the target.

None of this is accurate enough for anything but teaching: there is no Earth rotation, drag,
manoeuvring or decoys. The point is the shape of the flight and when each sensor gets to see it.

## Why the warning time depends on space

A missile launched thousands of kilometres away is below every ground radar's horizon for most of
its flight (see [Radar horizon](/concepts/radar-horizon/)). Only two things see it early:

1. **Infrared early-warning satellites** in geostationary orbit, 36,000 km up, watch large parts of
   the Earth for the heat of rocket motors. They see a launch within seconds of the plume clearing
   the cloud, but only while the motor burns. Skywatch has one notional satellite (sensor domain
   `boost`).
2. **Space-watching radars** such as RAF Fylingdales see objects in space thousands of kilometres
   away, once they rise above the radar's horizon. They track the missile through midcourse, which
   lets the defence predict where it will land.

A missile counts as a `boost` target while its motor burns and it is above 10 km; as a `space`
target above 100 km; otherwise as an `air` target.

## Scenario 03: Ballistic warning

A notional missile is launched from a notional site far to the north-east at T+01:00, towards a
notional inland target in central England, about 3,300 km away. It lands at about T+15:26.

| Sensor | First sees it | Warning before impact |
|---|---|---|
| Infrared satellite | T+01:25, 25 s after launch | about 14 minutes |
| RAF Fylingdales | T+04:50, early in midcourse | about 11 minutes |
| Ground air surveillance radars | T+15:05, during re-entry | about 20 seconds |

Switch off the infrared satellite under **Sensors** and the first sighting moves to Fylingdales,
costing three and a half minutes. Switch off Fylingdales as well and the defence sees the missile
only seconds before impact. The altitude panel at the top left shows the whole flight, the phases,
and a red line where each sensor first saw it.

Once a sensor has seen the missile, the map draws its predicted ground track as a dashed red line
and marks the predicted impact point with a red cross.
