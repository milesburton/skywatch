---
title: The Mercator map
description: Why the map uses Mercator, what it distorts, and how Skywatch keeps the physics honest.
---

Skywatch draws a Mercator map, as the brief asked: the familiar flat map where north is always up
and compass bearings are straight lines.

## What it distorts

Mercator stretches the map more the further you go from the equator, by a factor of
1 / cos(latitude). Over northern England (54° N) a kilometre is drawn about **1.7 times** as long as
at the equator; at Shetland (60° N), twice as long. Scandinavia looks larger than it is.

## How Skywatch stays correct

All the physics happens on a round Earth: distances along great circles, routes that follow great
circles, and coverage rings that are true circles on the globe (`src/sim/geo.ts`). Only the drawing
uses Mercator. So a radar's 400 km ring appears slightly egg-shaped, larger to the north: that is the
map's distortion showing, not an error.

## Zoom and pan

Scroll to zoom about the pointer and drag to pan (`src/view/viewport.ts`). The default view runs
from Biscay to the Norwegian Sea and from west of Ireland to Denmark.
