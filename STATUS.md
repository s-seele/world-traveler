# Status

_Last updated: 2026-12-06_

Live: https://s-seele.github.io/world-traveler/

## Done

**Milestone 1: globe** ✅
- Live day/night globe: NASA Blue Marble (day) and Black Marble (night), blended at the current terminator and updated every minute. Soft twilight, city lights at dusk, atmosphere glow (toned down after feedback), sun marker, stars.
- Opens on Europe; drag to spin, scroll to zoom. Speed adapts to altitude.
- Sharp zoom: 8K base textures plus full-resolution 22.5° tiles that load near the ground. The closest zoom (distance 1.33) is limited to where the tiles stay crisp, about 1.5 km per screen pixel.
- GitHub Pages deploy on every push to `main`.
- Tooling: `tools/prepare_imagery.py` (imagery pipeline), `tools/screenshot.sh` (visual checks).

## Next

**Milestone 2: trips and pins (data and UI)**
- IndexedDB store for trips and pins, as modelled in `README.md` → Design, including a per-trip color (default red).
- "Meine Reisen" side panel: grouped by year, newest first, with search; clicking flies to the trip.
- Trip form (title, loose dates, journal text, color) and pin form (place, optional date, note, trip picker with "Neue Reise" as default).
- Click on the globe to place a pin, with the place name looked up via Nominatim. Place search flies the globe to the result. Follow Nominatim's usage policy (at most 1 request/s, identifying referer, `accept-language=de`).

**Milestone 3: pins and yarn on the globe**
- Pushpin sprites facing the camera, highlighted on the night side, merged into count badges when crowded.
- Yarn between a trip's stops in date order: a slightly sagging, twisted thread in the trip color.
- Dragging pins to correct their position; edit and delete with confirmation.

**Milestone 4: data safety and installing**
- "Sichern"/"Wiederherstellen" as one file, with a reminder after every 10 changes.
- `navigator.storage.persist()`.
- Web app manifest, icons and a service worker. Precache the app shell and base textures; cache detail tiles when used, not up front (they're about 20 MB).
- Install guide for the parents (Safari "Ablage → Zum Dock hinzufügen").

## Open questions

- Is the closest zoom close enough? Going closer needs NASA's 500 m imagery: several hundred MB of tiles, which would need hosting outside GitHub Pages.
- It hasn't been tested on a real Mac or in Safari yet. All checks so far used Chrome with software WebGL. Test before handing it to the parents.
- The parents' macOS version is unknown. "Add to Dock" needs macOS 14 or newer; otherwise use Chrome's install.
