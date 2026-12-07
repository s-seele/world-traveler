// Place search and naming with OpenStreetMap Nominatim. Its usage policy
// (https://operations.osmfoundation.org/policies/nominatim/) allows at most
// one request per second and no search-as-you-type, so searches run on
// Enter only and all requests go through one queue. The browser sends the
// site as referer, which identifies the app.

const BASE = 'https://nominatim.openstreetmap.org';
const MIN_INTERVAL = 1100; // ms

let queue = Promise.resolve();
let lastRequest = 0;

function nominatim(path, params) {
  const url = `${BASE}/${path}?${new URLSearchParams({
    format: 'jsonv2',
    'accept-language': 'de',
    ...params,
  })}`;
  const result = queue.then(async () => {
    const wait = lastRequest + MIN_INTERVAL - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastRequest = Date.now();
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Nominatim ${response.status}`);
    return response.json();
  });
  queue = result.catch(() => {});
  return result;
}

// Returns up to 5 places: { name, label, lat, lon, bounds: [south, north, west, east] }.
export async function searchPlaces(query) {
  const results = await nominatim('search', { q: query, limit: 5 });
  return results.map((r) => ({
    name: r.name || r.display_name.split(',')[0],
    label: r.display_name.split(',').slice(0, 3).map((s) => s.trim()).join(', '),
    lat: Number(r.lat),
    lon: Number(r.lon),
    bounds: r.boundingbox.map(Number),
  }));
}

// Names the town (or region, or country) at a point, or returns '' when
// there is none, for example at sea.
export async function placeName(lat, lon) {
  const r = await nominatim('reverse', { lat, lon, zoom: 10 });
  if (r.error) return '';
  const a = r.address ?? {};
  return (
    a.city || a.town || a.village || a.municipality || a.hamlet ||
    a.county || a.state || a.country || r.name || ''
  );
}
