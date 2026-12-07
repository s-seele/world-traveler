# World Traveler

A personal travel journal on a 3D globe. The globe shows the daytime Earth where the sun is currently up and the night side (city lights) everywhere else, updated live. Pushpins mark places you have visited, and yarn connects the stops of a trip.

It's a web rebuild of an old C++/Direct2D prototype, made so it can be shared with family on Mac and Windows with a single click.

**App:** https://s-seele.github.io/world-traveler/

## Install (Mac)

1. Open the link above in **Safari**.
2. Menu **Ablage → Zum Dock hinzufügen** (macOS 14 Sonoma or newer).
   On older macOS: open the link in **Chrome** and choose **Installieren** in the address bar.
3. From now on, open World Traveler from the Dock. **Always use the Dock app, not a Safari tab.** Safari deletes data of websites that haven't been opened for 7 days, but installed apps are exempt.

On Windows: open the link in Edge or Chrome and choose **App installieren** in the address bar.

## Design

### Product

- **Personal map.** Each person has their own map. Nothing is shared or uploaded; all data stays on the device.
- **Trips are journal entries** (for example "Italien 2026"):
  - Trip: title, start date, optional end date (precise to the day, month or year), journal text, color.
  - Pin (stop): place name, coordinates, optional date, one-line note. Every pin belongs to exactly one trip.
  - A city break is a trip with one pin; a road trip is one trip with several pins.
- **Adding a pin:** click the globe (the place name is filled in automatically) or search by name (the globe flies there). Then choose "Neue Reise" (default, named "<Ort> <Jahr>") or an existing trip.
  - A new trip starts on the pin's date, or in the current year if the pin has none. Its title and color can be set in the same form; the journal text is written afterwards in the trip's entry.
  - Place search runs when Enter is pressed, not while typing (Nominatim's usage policy forbids search-as-you-type).
- **Dates are typed, not picked:** "12.5.2026", "5.2026", "Mai 2026" or "2026". Loose dates are easier to type than to choose from a calendar widget.
- **Yarn:** the stops of a trip are joined in date order (undated stops last) by a slightly sagging, twisted thread. It's always visible. It bows a little to the south, like a thread hanging on a wall map.
- **Color per trip:** a trip's pins and yarn share one color, red by default and changeable in the trip's settings.
- **Pins** are classic pushpin sprites that face the camera, slightly highlighted on the night side. Nearby pins merge into a count badge when zoomed out; clicking a badge zooms in until they separate. Close up they never merge, so every pin stays reachable.
- **"Meine Reisen" panel:** collapsible, grouped by year, newest first, with a search box. Clicking a trip flies the globe there and opens the entry.
- **Editing:** trips and pins can be edited and deleted (with confirmation); pins can be dragged to correct their position. Clicking a pin opens its card; dragging keeps the place name. Deleting a trip deletes its pins; deleting a trip's last pin keeps the trip and its journal text.
- **Globe:** NASA Blue Marble (day) and Black Marble (night) imagery at 8K, city-level zoom, live sunrise/sunset line with a soft twilight band, city lights fading in at dusk, an atmosphere glow and a sun marker. Opens centered on Europe; drag to spin, scroll to zoom.
- **Backup:** "Sichern" downloads one file and "Wiederherstellen" loads it back. A reminder appears after every 10 changes.
- **Interface language:** German.

### Tech

- **three.js** with a custom day/night shader, bundled with **Vite** into static files.
- **IndexedDB** for storage (pins, trips, settings; photos later). The app requests persistent storage via `navigator.storage.persist()`.
- An installable **web app** with a service worker, so it works offline except for place search and naming.
- **OpenStreetMap Nominatim** for place search and reverse geocoding (`accept-language=de`, within the usage policy limits).
- Hosted on **GitHub Pages**; installed apps update automatically when opened.
- Target: desktop browsers (Safari on macOS, Chrome and Edge on Windows and macOS). No phone or tablet layout.

### Not in version 1

Photos, sync between devices, sharing maps between people, a time slider, and phone or tablet support.
