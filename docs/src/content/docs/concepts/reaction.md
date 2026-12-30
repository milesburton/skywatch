---
title: Fighter reaction time
description: How long it takes from first seeing an unknown aircraft to having a fighter alongside it.
---

Seeing an unknown aircraft is only the start. Air policing means sending a fighter to identify it,
and how long that takes is the sum of three parts:

1. **Detection**: when a radar first sees the track. Everything waits for this.
2. **Getting going**: a fighter on the ground at a **Quick Reaction Alert** (QRA) base must be
   scrambled, started and launched; a fighter already on **patrol** (a combat air patrol, CAP) only
   has to turn.
3. **Flying out**: the transit from where the fighter starts to where it can meet the track.

The RAF publicly describes keeping fighters on QRA at RAF Lossiemouth in Scotland and RAF Coningsby
in Lincolnshire. Scenario 05 uses Lossiemouth. The delays and speeds below are round,
notional figures for teaching, not anyone's real readiness or performance.

## The model

`src/sim/intercept.ts` works it out for each **responder** in a scenario:

- The responder waits for the track's first detection (from the same detection log as the rest of
  Skywatch, so switching a sensor off changes it).
- It sets off after its delay: 10 minutes for QRA, 1 minute for a fighter on patrol (notional).
- It flies straight at a notional 1,100 km/h to the **earliest point where it can meet the track**:
  the first moment the track is within the distance the fighter could have flown since setting
  off, checked every 5 seconds.
- From there it stays with the track to the end of the scenario.

It ignores climb, fuel, tankers, weather and the time to identify the aircraft once alongside.

## Scenario 05: Quick reaction

An unknown aircraft (TRK 4401) comes south-west from the Norwegian Sea at 10,000 m, passing north of
Shetland and west of the Hebrides. A fighter (CAP 1) is on patrol north of Scotland; another (QRA 1)
is on alert at RAF Lossiemouth.

| | First seen | Sets off | Reaches the track | After first seen |
|---|---|---|---|---|
| CAP 1, on patrol | T+07:40 (RRH Saxa Vord) | T+08:40 | T+28:00 | 20 min |
| QRA 1, from base | T+07:40 | T+17:40 | T+40:05 | 32 min |

The patrol saves twelve minutes. Detection matters even more: switch off RRH Saxa Vord under
**Sensors** and the track is first seen at T+45:30, and neither fighter reaches it within the hour.
Tests check both lessons.

On the map, the QRA base is a blue square; once a fighter sets off, a dashed blue line runs to the
point where it will meet the track, marked with a blue cross and time. The **reaction time** panel
at the top left shows each fighter's three parts as coloured bars.

## The alert chain

A scenario can also give a list of alert bases instead of naming who goes.
After the first detection come three notional delays: **identify** (4 minutes),
**decide** (3 minutes) and **scramble** (5 minutes). Each base is then tried: its
fighter must meet the track within a notional 900 km of home. The base that
meets it soonest is **sent**; the others are **standing by**, **out of range**
(they could only meet it beyond that distance) or **cannot reach** it.

The panel's verdict compares the meeting with the moment the track gets within
25 km of the site.

| Base | In the scenario because |
|---|---|
| [RAF Lossiemouth](https://en.wikipedia.org/wiki/RAF_Lossiemouth) | Described as a Quick Reaction Alert station |
| [RAF Coningsby](https://en.wikipedia.org/wiki/Quick_Reaction_Alert) | Described as a Quick Reaction Alert station |
| [BA 113 Saint-Dizier](https://fr.wikipedia.org/wiki/Base_a%C3%A9rienne_113) | Rafale base; its alert role is **assumed** |
| [BA 118 Mont-de-Marsan](https://fr.wikipedia.org/wiki/Base_a%C3%A9rienne_118) | Rafale base; its alert role is **assumed** |

## Scenario 09: Northern probe

Two unknown aircraft come down from the Norwegian Sea towards a notional site
off north-east Scotland. With every radar on, Lossiemouth's fighter meets the
leader 17 minutes before it gets there. Switch off RRH Saxa Vord and it arrives
about two minutes too late.

## Scenario 10: Silent airliner

A civil flight stops answering over France and keeps north towards London. Its
ADS-B stops with its radio, so only radar still holds it, and it shows as
unknown. The alert chain starts then, not when it was first seen.

Each air force answers for its own airspace. Both start their chain at once:
one fighter meets the track on the near side of the boundary, and the other
meets it as it crosses. The first then breaks off. Here Saint-Dizier's fighter
reaches it 27 minutes before the site, and Coningsby's takes it over at the
Channel. If the first air force cannot reach the track before it leaves, only
the second sends one.

The boundary is drawn by hand down the middle of the Channel. It is **not** the
real boundary between flight information regions, and real hand-overs follow
agreed procedures that are not modelled here.

## Several tracks at once

A scenario can ask for more than one track to be answered. Here each base sends
one fighter only, and tracks are answered in the order they are first seen (the
one reaching the site sooner, if seen together). A base already sent shows as
**busy**. Real air forces can send more than this and choose by threat; the rule
is kept simple so the cost of the first decision is easy to see.

## Scenarios 11 to 13

| # | Lesson |
|---|---|
| 11 Under the radar | A missile at 30 m is seen by the airborne radar long before the ground radars. With it, a fighter meets the missile 7 minutes before the site; without it, no fighter can meet it |
| 12 Two at once | Either raid alone is met in time. Together, the nearer base has gone to the first, and the second is met about a minute late |
| 13 Saturation | Two slow drones are seen first and take both fighters, leaving none for the fast track behind them |

Scenarios 12 and 13 use the UK bases only.

## What if

Scenarios with an alert chain have switches in the panel:

- **As written, +10 min, +30 min** add to the time fighters take to get airborne.
- **No airborne radar** and **Lose** a named radar switch those sensors off, the
  same as unticking them in the sensor list.

The added time is kept in the page address (`delay`, in minutes), so a shared
link shows the same case.

## Which radars are on

Scenarios 01, 02 and 04 carry all of wider Europe's radars, drawn faintly. 03, 05
and 08 to 13 add the sites between 14° and 40° east (Finland, Sweden, the
Baltics and further south). They are too far from those tracks to see them, so
the lessons are unchanged. Nearer neighbours are left out where they would see a
track earlier and change the result.
