---
title: Radar horizon
description: Why a low-flying target can approach unseen, and the rule Skywatch uses to work out when it is seen.
---

Radar sees in straight lines; the Earth curves away beneath them. Past a certain distance a target
is hidden below the horizon however powerful the radar is. That distance depends on how high the
radar's antenna is and how high the target flies.

## The rule

Radio waves bend slightly as the air thins with height, which lets them reach a little past the
visible horizon. Engineers model this by pretending the Earth is 4/3 its real size. That gives the
rule Skywatch uses:

> **d ≈ 4.12 × (√h₁ + √h₂)** kilometres, with h₁ the antenna height and h₂ the target height in
> metres.

| Antenna | Target | Line of sight |
|---|---|---|
| Hilltop radar, 100 m | Airliner, 10,000 m | about 450 km |
| Hilltop radar, 100 m | Cruise missile, 30 m | about 64 km |
| Ship's masthead, 30 m | Cruise missile, 30 m | about 45 km |
| Airborne radar, 9,000 m | Cruise missile, 30 m | about 413 km |

A radar then sees a target if it is within **both** its line of sight and its range (how far its
power reaches against a typical target). Line of sight is measured along the ground; range in a
straight line, so a satellite 20,000 km up is out of range even directly overhead. See `canDetect`
in `src/sim/radar.ts`; the coverage rings on the map use `detectionRangeKm`, the smaller of the two.

## What the scenarios show

**08 Who is seen?** puts an hour of recorded aircraft against the radars of western Europe. At 30 m
most are outside cover; raise the height and the share climbs, because each radar's horizon moves
further out. The aircraft are judged as if at the chosen height, not at the height they flew, and
some of the radar sites are invented.

- A low flyer heading for a 100 m radar at 900 km/h is seen with about four minutes to spare. The
  same aircraft at 10,000 m is seen about 20 minutes earlier, as soon as it comes within 400 km.
- Lifting the radar is what helps: an airborne radar at 9,000 m pushes the line of sight to the low
  flyer out past 400 km. That is why scenario 02 includes one, and why its warning time collapses
  when you switch it off.

## What the model leaves out

Terrain masking (hills between radar and target), ducting and weather, target size (radar cross
section), clutter from sea and land, jamming, and minimum elevation angles. Each would shorten real
detection ranges further; none changes the lesson.
