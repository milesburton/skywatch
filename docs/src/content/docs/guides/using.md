---
title: Using Skywatch
description: The controls, what the symbols mean, and how to share a view.
---

## Controls

- **Scenario**: picks what to watch. The number and title appear top left of the map.
- **Coverage against a target at**: draws each radar's coverage for a target at that height. The
  tracks are always judged at their own height; this only changes what the rings show.
- **Sensors**: switch individual sensors off to see what each one contributes. First-seen and
  warning times are worked out again straight away.
- **Timeline**: play or pause, choose a speed (1× to 60×), or drag to any moment.
- **Map**: scroll to zoom, drag to pan.
- **Tracks**: click one to bring its label forward on the map.

## Symbols

| Symbol | Meaning |
|---|---|
| Red diamond | A ground radar; the larger one is the space-watching early warning radar |
| Dashed red ring, faint fill | A radar's coverage for the chosen target height |
| Arrowhead | An aircraft or missile, pointing where it is going |
| Square | A ship; filled centre for a warship |
| Dashed diamond | A satellite, with a dashed ground track |
| Red box round a track | Seen by at least one sensor now |
| Dashed label, "UNSEEN" | Not seen by any sensor now |
| Orange crosshair | The objective in a scenario |

Colours: white for civil traffic, blue for friendly, orange for unknown.

## The track list

Unknown tracks come first. Each shows who sees it now, when and by which sensor it was first seen,
and for unknown tracks the **warning time**: how long between first being seen and reaching the end
of its route.

## Sharing a view

The address can open a scenario at a moment and coverage height:
`?scenario=02&t=1500&alt=30` opens scenario 02, 25 minutes in, with coverage for a 30 m target.
`alt` takes 30, 300, 3000 or 10000.
