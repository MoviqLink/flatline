#!/usr/bin/env python3
"""Build country label overlays from archived Natural Earth Admin 1 and IANA zone.tab."""

import argparse
from collections import defaultdict
from hashlib import sha256
import json
from math import cos, radians
from pathlib import Path
import re
from statistics import mean

NATURAL_EARTH = "natural-earth-admin1"
IANA = "iana-tzdb-zone-tab"
CITIES = {
    "Athens": "Atenas", "Berlin": "Berlín", "Brussels": "Bruselas", "Bucharest": "Bucarest",
    "Copenhagen": "Copenhague", "Dublin": "Dublín", "Lisbon": "Lisboa", "Ljubljana": "Liubliana",
    "London": "Londres", "Luxembourg": "Luxemburgo", "New York": "Nueva York", "Oslo": "Oslo",
    "Paris": "París", "Prague": "Praga", "Riga": "Riga", "Rome": "Roma", "Stockholm": "Estocolmo",
    "Tallinn": "Tallin", "Vienna": "Viena", "Vilnius": "Vilna", "Warsaw": "Varsovia", "Zurich": "Zúrich",
}
US_MAJOR = {"New York", "Chicago", "Denver", "Los Angeles", "Phoenix", "Detroit", "Honolulu", "Anchorage"}
TZ_TRIM = {"Busingen", "Canary", "Azores", "Madeira"}


def name(value):
    return value.strip() if isinstance(value, str) and value.strip() not in ("", "-99") else None


def position(lon, lat):
    return (round(lon, 4), round(lat, 4)) if isinstance(lon, (float, int)) and isinstance(lat, (float, int)) and -180 <= lon <= 180 and -90 <= lat <= 90 else None


def coordinates(compact):
    match = re.fullmatch(r"([+-]\d{4}(?:\d{2})?)([+-]\d{5}(?:\d{2})?)", compact)
    if match is None:
        return None

    def to_decimal(part, degrees):
        sign = -1 if part[0] == "-" else 1
        whole = int(part[1:degrees+1])
        minute = int(part[degrees+1:degrees+3])
        second = int(part[degrees+3:] or "0")
        if minute >= 60 or second >= 60:
            raise ValueError(f"Invalid IANA coordinate {part}")
        return sign * (whole + minute / 60 + second / 3600)

    return position(to_decimal(match[2], 3), to_decimal(match[1], 2))


def cities(source, zones):
    result = defaultdict(list)
    for row in source.read_text(encoding="utf-8").splitlines():
        if not row or row[0] == "#":
            continue
        scope, where, tz = row.split("\t")[:3]
        if scope not in zones:
            continue
        label = tz.split("/")[-1].replace("_", " ")
        xy = coordinates(where)
        if xy is None or label in TZ_TRIM:
            continue
        main = len(result[scope]) == 0 if scope != "US" else label in US_MAJOR
        result[scope].append({
            "id": tz, "kind": "city", "name": label, "names": {"en": label, "es": CITIES.get(label, label)},
            "lon": xy[0], "lat": xy[1], "rank": 1 if main else 3, "minZoom": 4 if main else 8,
            "source": IANA,
        })
    return result


def administrative(source, zones):
    groups = defaultdict(list)
    result = defaultdict(list)
    for record in json.loads(source.read_text(encoding="utf-8"))["features"]:
        p = record["properties"]
        scope = p.get("iso_a2")
        label = name(p.get("name"))
        xy = position(p.get("longitude"), p.get("latitude"))
        if scope not in zones or xy is None or label is None:
            continue
        extra = {l: value for l in ("en", "es", "fr") if (value := name(p.get(f"name_{l}")))}
        group = name(p.get("region")) if scope == "FR" else None
        item = {
            "id": p["adm1_code"], "kind": "administrative", "name": label, "names": extra,
            "lon": xy[0], "lat": xy[1], "rank": 3 if group else 2,
            "minZoom": max(8 if group else 6, p.get("min_label") or 0), "source": NATURAL_EARTH,
        }
        result[scope].append(item)
        if group and group != label:
            groups[(scope, group)].append(item)
    for (scope, label), places in groups.items():
        cx, cy = mean(x["lon"] for x in places), mean(x["lat"] for x in places)
        anchor = min(places, key=lambda x: ((x["lon"] - cx) * cos(radians(cy))) ** 2 + (x["lat"] - cy) ** 2)
        result[scope].append({
            "id": label, "kind": "region", "name": label, "lon": anchor["lon"], "lat": anchor["lat"],
            "rank": 2, "minZoom": 5, "source": NATURAL_EARTH,
        })
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("admin", type=Path)
    parser.add_argument("tzdb", type=Path)
    parser.add_argument("zones", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--tz-version", default="2026f")
    args = parser.parse_args()
    zones = json.loads(args.zones.read_text(encoding="utf-8"))
    places, divisions = cities(args.tzdb, zones), administrative(args.admin, zones)
    input_files = [(NATURAL_EARTH, args.admin, "Made with Natural Earth, 1:10m Admin 1"),
                   (IANA, args.tzdb, f"IANA Time Zone Database {args.tz_version}, zone.tab")]
    attribution = [{"id": key, "name": label, "license": "Public domain",
                    "sha256": sha256(path.read_bytes()).hexdigest()} for key, path, label in input_files]
    args.output.mkdir(parents=True, exist_ok=True)
    for zone in zones:
        local = {x["name"].casefold() for x in places[zone]}
        public = places[zone] + [x for x in divisions[zone] if x["name"].casefold() not in local]
        public.sort(key=lambda x: (x["rank"], x["name"].casefold(), x["id"]))
        row = dict(schemaVersion=1, countryCode=zone, attribution=attribution, places=public,
                   water={"type": "FeatureCollection", "features": []}, waterCoverage="unavailable-local")
        target = args.output / f"{zone}.json"
        target.write_text(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(zones)} countries, {sum(map(len, places.values()))} TZ city references")


if __name__ == "__main__":
    main()
