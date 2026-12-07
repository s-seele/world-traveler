# Status

_Last updated: 2026-12-07_

Live: https://s-seele.github.io/world-traveler/

## Done

**Milestone 1: globe** ✅
- Live day/night globe: NASA Blue Marble (day) and Black Marble (night), blended at the current terminator and updated every minute. Soft twilight, city lights at dusk, atmosphere glow (toned down after feedback), sun marker, stars.
- Opens on Europe; drag to spin, scroll to zoom. Speed adapts to altitude.
- Sharp zoom: 8K base textures plus full-resolution 22.5° tiles that load near the ground. The closest zoom (distance 1.33) is limited to where the tiles stay crisp, about 1.5 km per screen pixel.
- GitHub Pages deploy on every push to `main`.
- Tooling: `tools/prepare_imagery.py` (imagery pipeline), `tools/screenshot.sh` (visual checks).

**Milestone 2: trips and pins (data and UI)** ✅ (not yet on a real Mac)
- IndexedDB store for trips and pins (`src/db.js`, `src/journal.js`), with per-trip color (default red).
- "Meine Reisen" panel: collapsible, grouped by year, newest first, with search over titles, journal text, places and notes. Clicking a trip flies there and opens its entry; clicking a stop flies to it. The trip form edits title, dates, color and journal text.
- Click on the globe → "Neue Stecknadel" card with the place name from Nominatim; trip picker with "Neue Reise" (titled "<Ort> <Jahr>") as default. Clicking elsewhere moves the pending pin.
- Place search at the top (on Enter), flies to the result and opens the pin card. Nominatim requests are queued to ≥1.1 s apart, `accept-language=de`.
- `?demo` loads example trips in memory only, for screenshots.

**Milestone 3: pins and yarn on the globe** ✅ (not yet on a real Mac)
- Pushpin sprites (`src/pins.js`), constant size on screen, with a soft halo on the night side. When zoomed out (camera distance ≥ 1.6), overlapping pins merge into count badges; clicking one zooms in until they separate.
- Yarn (`src/yarn.js`): fat lines in screen pixels, a dark strand under a dashed light one for the twist, bowing slightly south.
- Click a pin (or a stop in the entry) to edit it; drag a pin to move it. Delete pins and trips with a confirmation dialog.

## Next

**Milestone 4: data safety and installing**
- "Sichern"/"Wiederherstellen" as one file, with a reminder after every 10 changes.
- `navigator.storage.persist()`.
- Web app manifest, icons and a service worker. Precache the app shell and base textures; cache detail tiles when used, not up front (they're about 20 MB).
- Install guide for the parents (Safari "Ablage → Zum Dock hinzufügen").

## Open questions

- Is the closest zoom close enough? Going closer needs NASA's 500 m imagery: several hundred MB of tiles, which would need hosting outside GitHub Pages.
- It hasn't been tested on a real Mac or in Safari yet. All checks so far used Chrome with software WebGL. Test before handing it to the parents.
- The parents' macOS version is unknown. "Add to Dock" needs macOS 14 or newer; otherwise use Chrome's install.
