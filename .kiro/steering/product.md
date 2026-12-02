---
inclusion: always
---

# Product: Flatline

Flatline is an independent, open observatory that detects electrical blackouts from the outside. It never asks a utility. It fuses "silent witnesses": mains-powered devices and signals that were never designed to work together and that go quiet, at the same moment, when the power fails.

## Who it is for

- People away from the affected place who need to know whether it has power, since when, and whether it is coming back.
- People inside an outage who still have a connection (a phone on a battery-backed tower, a satellite link). They get a page of a few kilobytes.
- Journalists, researchers and emergency services who need an independent record.

## What it must do

1. **Detect.** Per zone (world → continent → country → region), give the probability that an electrical outage is under way, with an uncertainty interval, and list the witnesses that support it.
2. **Attribute.** Tell an electrical outage from an internet-only disruption.
3. **Replay.** Let anyone replay a past blackout minute by minute from open archives.
4. **Prove.** Publish a validation scoreboard (hits, false alarms, detection delay) regenerated from data, never typed by hand.
5. **Serve the people affected.** A text-first page under 15 KB that works without JavaScript, and a JSON API.
6. **Recruit witnesses.** A "sentinel" page that reports when the visitor's device switches from mains to battery.
7. **Reach people who have no internet.** The answer for a zone as one line of plain text, small enough for a single message on a low-rate radio link, and a gateway program that answers a query with that line over any radio that carries text.
8. **Keep a witness of its own alive.** A node program for a small computer on a battery and a solar panel. It is a sentinel with no screen: it watches whether mains power is present and reports the change, during the outage and after it.

On most days no large blackout is happening. The replay theatre and the scoreboard are therefore the centre of the product, and the live map is honest about a quiet world.

## What it must never do

- Never state a number of customers without power unless the zone has official ground truth to calibrate against. Without calibration the unit is "share of witnesses dark".
- Never predict the date of a blackout.
- Never estimate when power will return. Nobody outside the grid operator can know. Flatline says whether recovery has started and what share has come back.
- Never say that a radio link, a gateway or a node was tested in the field unless it was. A design is called a design.
- Never show a volunteer's device as a point at a home address.
- Never present a figure without its source, timestamp and certainty label.
- Never use another company's product name or logo in the UI, README or video.

## Context

Kiroween 2026, category Frankenstein. The chimera is the fusion of incompatible sources: internet measurement probes, routing tables, grid operator telemetry, citizen air sensors, amateur radio receivers and browser battery state. The interface is dark and sober: a night map where lights go out. It is not a costume. Everything in the repository is in English.
