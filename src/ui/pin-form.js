import { h, field, colorPicker, DATE_HINT, DATE_ERROR } from './dom.js';
import { showSaveError } from './panel.js';
import { DEFAULT_COLOR, TRIP_COLORS } from '../journal.js';
import { parseLooseDate, formatDateRange, yearOf } from '../dates.js';
import { placeName } from '../places.js';

const NEW_TRIP = '';

// The card for a new pin: place, date, note and the trip it belongs to,
// "Neue Reise" by default.
export function createPinForm({ journal, onPlaceChange, onSaved }) {
  const el = h('div', { class: 'pin-form card', hidden: true });
  let place = null;
  let lookup = 0; // ignores answers to older lookups
  let nameTouched = false;
  let titleTouched = false;

  const name = field('Ort', h('input', {
    type: 'text', maxLength: 120,
    oninput: () => { nameTouched = true; suggestTitle(); },
  }));
  const date = field('Datum (optional)', h('input', { type: 'text', oninput: suggestTitle }), DATE_HINT);
  const note = field('Notiz (optional)', h('input', { type: 'text', maxLength: 200 }));
  const trip = field('Reise', h('select', { onchange: updateTripFields }));
  const title = field('Titel der neuen Reise', h('input', {
    type: 'text', maxLength: 120,
    oninput: () => (titleTouched = true),
  }));
  const color = colorPicker(TRIP_COLORS, DEFAULT_COLOR);
  const newTripFields = h('div', { class: 'new-trip' },
    title.el,
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Farbe'), color.el));
  const coordinates = h('div', { class: 'muted coordinates' });

  const form = h('form', { onsubmit: save, novalidate: true },
    h('h2', {}, 'Neue Stecknadel'),
    coordinates,
    name.el, date.el, note.el, trip.el, newTripFields,
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'secondary', onclick: close }, 'Abbrechen'),
      h('button', { type: 'submit', class: 'primary' }, 'Speichern')));
  el.append(form);

  el.addEventListener('keydown', (event) => event.key === 'Escape' && close());

  function pinYear() {
    const parsed = parseLooseDate(date.input.value);
    return parsed ? yearOf(parsed) : new Date().getFullYear();
  }

  function suggestTitle() {
    if (titleTouched) return;
    const placeText = name.input.value.trim();
    title.input.value = placeText ? `${placeText} ${pinYear()}` : '';
  }

  function updateTripFields() {
    newTripFields.hidden = trip.input.value !== NEW_TRIP;
  }

  function fillTrips() {
    trip.input.replaceChildren(
      h('option', { value: NEW_TRIP }, 'Neue Reise'),
      ...journal.trips().map((t) => h('option', { value: t.id }, `${t.title} (${formatDateRange(t.start, t.end)})`)),
    );
  }

  // Shows the form for `next` ({ lat, lon, name? }). Without a name, the
  // place is looked up. Called again while open, it moves the pin and
  // keeps what was typed.
  function open(next) {
    const wasOpen = !el.hidden;
    place = { lat: next.lat, lon: next.lon };
    coordinates.textContent = formatCoordinates(place);
    onPlaceChange(place);

    if (!wasOpen) {
      nameTouched = titleTouched = false;
      for (const f of [name, date, note, title, trip]) f.setError('');
      form.reset();
      fillTrips();
      color.set(DEFAULT_COLOR);
      updateTripFields();
      el.hidden = false;
    }

    const id = ++lookup;
    if (next.name !== undefined) {
      nameTouched = false;
      setName(next.name);
    } else if (!nameTouched) {
      setName('');
      name.input.placeholder = 'Ortsname wird gesucht …';
      placeName(place.lat, place.lon)
        .then((found) => id === lookup && !nameTouched && setName(found))
        .catch((error) => {
          console.warn(error);
          if (id === lookup) name.input.placeholder = 'Ortsname eingeben';
        });
    }
    name.input.focus();
  }

  function setName(value) {
    name.input.value = value;
    name.input.placeholder = 'Ortsname eingeben';
    suggestTitle();
  }

  function close() {
    lookup++;
    el.hidden = true;
    place = null;
    onPlaceChange(null);
  }

  function save(event) {
    event.preventDefault();
    const values = {
      name: name.input.value.trim(),
      date: parseLooseDate(date.input.value),
      note: note.input.value.trim(),
    };
    const isNewTrip = trip.input.value === NEW_TRIP;
    const tripTitle = title.input.value.trim();
    name.setError(values.name ? '' : 'Bitte einen Ortsnamen eingeben.');
    date.setError(values.date === null ? DATE_ERROR : '');
    title.setError(isNewTrip && !tripTitle ? 'Bitte einen Titel eingeben.' : '');
    if (!values.name || values.date === null || (isNewTrip && !tripTitle)) return;

    const pin = { ...values, lat: place.lat, lon: place.lon, tripId: trip.input.value || undefined };
    const newTrip = isNewTrip
      ? { title: tripTitle, start: values.date || String(pinYear()), color: color.value }
      : null;
    journal.savePin(pin, newTrip)
      .then((saved) => { close(); onSaved(saved); })
      .catch(showSaveError);
  }

  return { el, open, close, isOpen: () => !el.hidden };
}

function formatCoordinates({ lat, lon }) {
  const f = (value, pos, neg) => `${Math.abs(value).toFixed(2).replace('.', ',')}° ${value >= 0 ? pos : neg}`;
  return `${f(lat, 'N', 'S')}, ${f(lon, 'O', 'W')}`;
}
