---
title: Privacy and public map
description: What sharing readings and location exposes.
---

New and migrated devices start with location private. Two settings control what others see:

| Setting | Effect |
| --- | --- |
| Public device (`is_public`) | Enables the public device page and public reading endpoints |
| Public location (`is_location_public`) | Shows exact latest coordinates on the community map, and counts towards your city's average |

Location can be public only while the device is. Making a device private turns location sharing off. A device appears on the map only when **both** are on and its latest complete sample has coordinates.

Think before you share location. Coordinates are exact, not blurred, so they could reveal a home, workplace or school. Turning sharing off removes the device from future map responses, but I can't recall data others have already cached or copied.

Devices without an owner, from before accounts existed, never show in anyone's
private lists. If one is public, it still shows on the public pages.

If latitude and longitude are unset (`0/0`), telemetry leaves out the `location` object.

## Your city's average

The public page leads with one city's air. It's the average of the live, outdoor monitors there that share their location, and it always says how many that is. Indoor monitors don't count, because a kitchen isn't the city's air. If your location is private, your monitor stays out of it, and nobody learns your city.

With only one monitor in a city, the city's number is that monitor's reading.

The server works out the city from the coordinates itself, weighing size against distance for places within 30 km, so they never go to a geocoding service. City names come from [GeoNames](https://www.geonames.org), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

City photos come from [Wikimedia Commons](https://commons.wikimedia.org), with each author and licence under **Photo credits** on the page. Your browser loads them straight from Wikimedia, so Wikimedia sees your IP address, as the map's tile server does.
