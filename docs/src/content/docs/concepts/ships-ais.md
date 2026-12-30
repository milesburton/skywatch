---
title: Ships, AIS and ADS-B
description: Cooperative and non-cooperative tracking, and why a ship with its AIS off is seen later.
---

Radar finds things by bouncing radio waves off them. It does not need the target's help, and it
does not learn who the target is. Two other systems work the other way round: the target tells
everyone who and where it is.

- **ADS-B** (Automatic Dependent Surveillance–Broadcast): aircraft broadcast their identity,
  position, height and speed on 1090 MHz about twice a second. Airliners in Europe must carry it.
  Ground receivers are cheap, so thousands of them (many run by hobbyists) cover the continent.
- **AIS** (Automatic Identification System): ships broadcast their MMSI (a nine-digit identity),
  name, type, position, course and speed on two VHF channels near 162 MHz. Merchant ships and
  passenger vessels must carry it; it can be switched off.

These are **cooperative** sources: they only work when the target joins in. Radar is
**non-cooperative**. A full picture needs both, because each covers the other's blind spot.

## How Skywatch models them

- Airliners broadcast ADS-B; other aircraft (and anything with `adsb: false`) do not.
- Ships with an MMSI broadcast AIS; ships whose AIS is off (`ais: null`) do not. A ship can also
  switch its AIS off on the way (`offT`).
- ADS-B receivers and AIS shore stations hear only those broadcasts, never a silent target.
- Reception is line of sight, worked out with the same rule as the
  [radar horizon](/concepts/radar-horizon/): VHF and 1090 MHz bend over the horizon about as much as
  radar does.
- An ADS-B receiver reaches 400 km, so like a radar it hears high aircraft far off and low ones
  only close in.
- An AIS station reaches about **40 nautical miles (74 km)**. Stations sit on headlands and masts
  about 200 m up, so for a ship the curve of the Earth and the 74 km figure come out about even.
- Radar and AIS both see a ship by its mast and superstructure, taken as 20 m high, not by its
  waterline.
- Coastal surface radars watch only ships. At 60 m up they see a 20 m mast about 50 km away.

So an AIS station hears a ship some 20 km further out than a coastal radar sees it, and tells you
who it is. A ship with its AIS off is seen later, and only as an unnamed radar contact.

## The track list

For a ship the track list adds an AIS line with its class and what the stations have learnt so far:

| Situation | Line shows |
| --- | --- |
| AIS on, no station has heard it | **AIS on, but no station has heard it yet** |
| Heard now | MMSI, course and speed over the ground, worked out from its route |
| Heard earlier, now out of range | MMSI, and **out of AIS range now** |
| Went dark after being heard | MMSI, and when its AIS went off |
| AIS off throughout | **AIS off: radar only, not identified** |

Radar alone never gives a number. Switching the AIS layer off hides them all.

Ship classes follow the AIS ship-type groups: cargo (70–79), tanker (80–89), passenger (60–69),
fishing (30), tug (52), law enforcement (55) and military (35).

MMSIs and ship names are invented. The MMSIs use country code 199, which no country has, so none
matches a real vessel.

## The layers

The **Layers** switches turn whole layers on and off: radar (red), ADS-B receivers (green dots,
soft green cover) and AIS stations (teal triangles, teal cover). First-seen times are worked out
again at once. Turning radar off in scenario 06 or 07 shows what the cooperative picture alone
misses.

## A ship that goes dark

[Write your own](/guides/using/#ships-and-ais): draw a ship out from the coast and have its AIS go off at the second
point. The stations hear it until then. Afterwards only radar can find it, so past the radar horizon (about 50 km
for a coastal radar, further for one on high ground) it is lost, and turns up again only when it nears another. The last place and course it broadcast are all
anyone has to go on.

## Scenario 06: Baltic shipping

A cargo ship, BALTIC TERN, and a tanker, TRK 6101, steam east together towards the Gulf of Riga
from the middle of the Baltic, where nothing reaches. BALTIC TERN is heard by the AIS station at
Ventspils at T+36:10. The tanker has its AIS off: it is first seen at T+1:41:05, by the coastal
radar at Courland, more than an hour later, and never identified. The test checks that the same
tanker with its AIS on would be heard more than 30 minutes before radar finds it, and that with
radar off it is never seen at all.

## Scenario 07: Europe at a glance

The whole map, from the Atlantic to the Urals, with all three layers. Eight airliners cross Europe
and every one is heard by ADS-B receivers. An unknown aircraft coming down the Norwegian Sea
broadcasts nothing: only radar sees it (RRH Saxa Vord, at T+20:20). The test checks that switching
radar off leaves the airliners and ships in view and loses the unknown completely.
