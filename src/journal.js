// The travel journal: trips and their pins, kept in memory and written
// through to the database on every change.
//
//   Trip: { id, title, start, end, text, color, createdAt, updatedAt }
//   Pin:  { id, tripId, name, lat, lon, date, note, createdAt, updatedAt }
//
// `start`, `end` and `date` are loose dates (see dates.js); `end` and `date`
// may be ''.

export const DEFAULT_COLOR = '#d8342c';

// Offered in the trip form. Red first: it's the default.
export const TRIP_COLORS = [
  DEFAULT_COLOR, '#ef7d1a', '#e8c21c', '#3aa655', '#1f9bb5', '#2f62d6', '#8a4fd1', '#d6458f',
];

const byNewest = (a, b) =>
  b.start.localeCompare(a.start) || b.createdAt.localeCompare(a.createdAt);

// Stops in travel order: dated pins by date, then undated ones in the order
// they were added.
const byStopOrder = (a, b) =>
  (!a.date - !b.date) || a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);

export async function createJournal(db) {
  const trips = new Map((await db.getAll('trips')).map((t) => [t.id, t]));
  const pins = new Map((await db.getAll('pins')).map((p) => [p.id, p]));
  const listeners = new Set();

  async function apply(changes) {
    await db.apply(changes);
    for (const c of changes) {
      const map = c.store === 'trips' ? trips : pins;
      if ('delete' in c) map.delete(c.delete);
      else map.set(c.value.id, c.value);
    }
    for (const listener of listeners) listener();
  }

  const stamp = (record, now = new Date().toISOString()) => ({
    ...record,
    id: record.id ?? crypto.randomUUID(),
    createdAt: record.createdAt ?? now,
    updatedAt: now,
  });

  const journal = {
    trips: () => [...trips.values()].sort(byNewest),
    trip: (id) => trips.get(id),
    pins: () => [...pins.values()],
    pin: (id) => pins.get(id),
    pinsOf: (tripId) => [...pins.values()].filter((p) => p.tripId === tripId).sort(byStopOrder),

    // Saves a new or changed pin. With `newTrip`, the trip is created in the
    // same step and the pin is added to it.
    async savePin(pin, newTrip = null) {
      const records = [];
      let tripId = pin.tripId ?? pins.get(pin.id)?.tripId;
      if (newTrip) {
        const trip = stamp({ end: '', text: '', color: DEFAULT_COLOR, ...newTrip });
        records.push({ store: 'trips', value: trip });
        tripId = trip.id;
      }
      const saved = stamp({ date: '', note: '', ...pins.get(pin.id), ...pin, tripId });
      records.push({ store: 'pins', value: saved });
      await apply(records);
      return saved;
    },

    deletePin: (id) => apply([{ store: 'pins', delete: id }]),

    // Deletes a trip together with all its pins.
    deleteTrip: (id) =>
      apply([
        ...journal.pinsOf(id).map((pin) => ({ store: 'pins', delete: pin.id })),
        { store: 'trips', delete: id },
      ]),

    async saveTrip(trip) {
      const saved = stamp({ ...trips.get(trip.id), ...trip });
      await apply([{ store: 'trips', value: saved }]);
      return saved;
    },

    // Trips whose title, journal text, places or notes contain `query`.
    search(query) {
      const q = query.trim().toLocaleLowerCase('de');
      if (!q) return journal.trips();
      const has = (text) => (text ?? '').toLocaleLowerCase('de').includes(q);
      return journal.trips().filter(
        (trip) =>
          has(trip.title) ||
          has(trip.text) ||
          journal.pinsOf(trip.id).some((pin) => has(pin.name) || has(pin.note)),
      );
    },

    onChange(listener) {
      listeners.add(listener);
    },
  };
  return journal;
}

// Example trips for screenshots and trying things out (`?demo`).
export function demoData() {
  const t = (id, title, start, end, color, text) =>
    ({ id, title, start, end, color, text, createdAt: `${start}T00`, updatedAt: `${start}T00` });
  const p = (tripId, name, lat, lon, date, note = '') =>
    ({ id: crypto.randomUUID(), tripId, name, lat, lon, date, note, createdAt: date || '0', updatedAt: '0' });
  return {
    trips: [
      t('italy', 'Italien 2026', '2026-05-12', '2026-05-26', DEFAULT_COLOR,
        'Zwei Wochen mit dem Auto von Venedig bis Rom.\nIn Florenz hat es drei Tage geregnet, aber das Essen hat alles wieder gutgemacht.'),
      t('lisbon', 'Lissabon 2025', '2025-10', '', '#2f62d6', 'Städtereise im Herbst.'),
      t('norway', 'Hurtigruten', '2024-06-03', '2024-06-14', '#3aa655', 'Mit dem Schiff die Küste hinauf bis zum Nordkap.'),
      t('ny', 'New York', '2019', '', '#ef7d1a', ''),
    ],
    pins: [
      p('italy', 'Venedig', 45.44, 12.33, '2026-05-12', 'Ankunft am Abend'),
      p('italy', 'Florenz', 43.77, 11.25, '2026-05-15', 'Uffizien'),
      p('italy', 'Siena', 43.32, 11.33, '2026-05-19'),
      p('italy', 'Rom', 41.9, 12.5, '2026-05-22', 'Trastevere'),
      p('lisbon', 'Lissabon', 38.72, -9.14, ''),
      p('norway', 'Bergen', 60.39, 5.32, '2024-06-03'),
      p('norway', 'Trondheim', 63.43, 10.39, '2024-06-07'),
      p('norway', 'Tromsø', 69.65, 18.96, '2024-06-10'),
      p('norway', 'Nordkap', 71.17, 25.78, '2024-06-12', 'Mitternachtssonne!'),
      p('ny', 'New York', 40.71, -74.0, ''),
    ],
  };
}
