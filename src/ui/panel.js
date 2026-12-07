import { h, field, colorPicker, DATE_HINT, DATE_ERROR } from './dom.js';
import { confirmDialog } from './confirm.js';
import { TRIP_COLORS } from '../journal.js';
import {
  parseLooseDate, formatLooseDate, formatDateRange, editableLooseDate,
  yearOf, earliestDay, latestDay,
} from '../dates.js';

// The "Meine Reisen" side panel: the trip list (grouped by year, newest
// first, with search), a trip's journal entry, and the trip form.
export function createPanel({ journal, showTrip, showPin }) {
  const body = h('div', { class: 'panel-body' });
  const toggle = h('button', {
    class: 'panel-toggle',
    'aria-expanded': 'true',
    title: 'Ein- und ausklappen',
    onclick: () => setCollapsed(!el.classList.contains('collapsed')),
  }, h('span', { class: 'panel-title' }, 'Meine Reisen'), h('span', { class: 'chevron' }));
  const el = h('aside', { class: 'panel card' }, toggle, body);

  let view = { name: 'list' };
  let query = '';

  function setCollapsed(collapsed) {
    el.classList.toggle('collapsed', collapsed);
    toggle.setAttribute('aria-expanded', String(!collapsed));
  }

  function render() {
    if (view.name !== 'list' && !journal.trip(view.id)) view = { name: 'list' };
    if (view.name === 'list') renderList();
    else if (view.name === 'trip') renderTrip(journal.trip(view.id));
    else renderForm(journal.trip(view.id));
  }

  // --- Trip list ---

  const searchInput = h('input', {
    type: 'search',
    class: 'panel-search',
    placeholder: 'Reisen durchsuchen',
    'aria-label': 'Reisen durchsuchen',
    oninput: () => {
      query = searchInput.value;
      renderList();
      searchInput.focus();
    },
  });

  function renderList() {
    const trips = journal.search(query);
    const groups = new Map();
    for (const trip of trips) {
      const year = yearOf(trip.start);
      if (!groups.has(year)) groups.set(year, []);
      groups.get(year).push(trip);
    }

    let content;
    if (journal.trips().length === 0) {
      content = h('p', { class: 'empty' },
        'Noch keine Reisen. Klicke auf einen Ort auf dem Globus oder suche ihn oben, um die erste Stecknadel zu setzen.');
    } else if (trips.length === 0) {
      content = h('p', { class: 'empty' }, 'Keine Reise gefunden.');
    } else {
      content = [...groups].map(([year, list]) =>
        h('section', { class: 'year' },
          h('h3', {}, String(year)),
          list.map((trip) => {
            const stops = journal.pinsOf(trip.id).length;
            return h('button', { class: 'trip-row', onclick: () => openTrip(trip.id) },
              h('span', { class: 'dot', style: { background: trip.color } }),
              h('span', { class: 'trip-row-text' },
                h('span', { class: 'trip-row-title' }, trip.title),
                h('span', { class: 'muted' },
                  `${formatDateRange(trip.start, trip.end)} · ${stops === 1 ? '1 Ort' : `${stops} Orte`}`)));
          })));
    }
    body.replaceChildren(searchInput, h('div', { class: 'trip-list' }, content));
  }

  // --- Journal entry ---

  function renderTrip(trip) {
    const pins = journal.pinsOf(trip.id);
    body.replaceChildren(
      h('button', { class: 'link back', onclick: () => { view = { name: 'list' }; render(); } }, '‹ Alle Reisen'),
      h('article', { class: 'entry', style: { '--trip-color': trip.color } },
        h('h2', {}, trip.title),
        h('div', { class: 'muted' }, formatDateRange(trip.start, trip.end)),
        trip.text ? h('p', { class: 'entry-text' }, trip.text) : null,
        h('h3', {}, 'Stationen'),
        h('ol', { class: 'stops' },
          pins.map((pin) =>
            h('li', {},
              h('button', { class: 'stop', onclick: () => showPin(pin) },
                h('span', { class: 'stop-name' }, pin.name || 'Unbenannter Ort'),
                pin.date ? h('span', { class: 'muted' }, formatLooseDate(pin.date)) : null,
                pin.note ? h('span', { class: 'stop-note' }, pin.note) : null)))),
        h('div', { class: 'actions' },
          h('button', { class: 'secondary', onclick: () => { view = { name: 'edit', id: trip.id }; render(); } }, 'Bearbeiten'))),
    );
  }

  // --- Trip form ---

  function renderForm(trip) {
    const title = field('Titel', h('input', { type: 'text', value: trip.title, maxLength: 120, required: true }));
    const start = field('Von', h('input', { type: 'text', value: editableLooseDate(trip.start) }), DATE_HINT);
    const end = field('Bis (optional)', h('input', { type: 'text', value: editableLooseDate(trip.end) }));
    const color = colorPicker(TRIP_COLORS, trip.color);
    const text = field('Tagebuch', h('textarea', { rows: 8, placeholder: 'Was habt ihr erlebt?' }));
    text.input.value = trip.text;

    function save(event) {
      event.preventDefault();
      const values = {
        title: title.input.value.trim(),
        start: parseLooseDate(start.input.value),
        end: parseLooseDate(end.input.value),
      };
      title.setError(values.title ? '' : 'Bitte einen Titel eingeben.');
      start.setError(values.start === null ? DATE_ERROR : values.start === '' ? 'Bitte angeben, wann die Reise begann.' : '');
      end.setError(
        values.end === null ? DATE_ERROR
          : values.end && values.start && latestDay(values.end) < earliestDay(values.start) ? 'Das Ende liegt vor dem Beginn.'
            : '');
      if (!values.title || !values.start || values.end === null || form.querySelector('.invalid')) return;
      journal.saveTrip({ id: trip.id, ...values, color: color.value, text: text.input.value.trim() })
        .then(() => { view = { name: 'trip', id: trip.id }; render(); })
        .catch(showSaveError);
    }

    const form = h('form', { class: 'trip-form', onsubmit: save, novalidate: true },
      h('h2', {}, 'Reise bearbeiten'),
      title.el,
      h('div', { class: 'row' }, start.el, end.el),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Farbe'), color.el),
      text.el,
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'danger-link', onclick: () => removeTrip(trip) }, 'Reise löschen'),
        h('button', { type: 'button', class: 'secondary', onclick: () => { view = { name: 'trip', id: trip.id }; render(); } }, 'Abbrechen'),
        h('button', { type: 'submit', class: 'primary' }, 'Speichern')));
    body.replaceChildren(form);
    title.input.focus();
  }

  async function removeTrip(trip) {
    const stops = journal.pinsOf(trip.id).length;
    const ok = await confirmDialog(
      'Reise löschen?',
      `„${trip.title}“ wird ${stops === 0 ? 'mit' : stops === 1 ? 'mit ihrem Ort und' : `mit allen ${stops} Orten und`} dem Tagebuch gelöscht. Das lässt sich nicht rückgängig machen.`,
      'Reise löschen',
    );
    if (!ok) return;
    view = { name: 'list' };
    journal.deleteTrip(trip.id).catch(showSaveError);
  }

  // Opens a trip's entry and, unless `fly` is false, flies to its pins.
  function openTrip(id, { fly = true } = {}) {
    view = { name: 'trip', id };
    setCollapsed(false);
    render();
    if (fly) showTrip(journal.trip(id));
  }

  // Keep an open trip form as it is; it re-renders when it closes.
  journal.onChange(() => view.name !== 'edit' && render());
  render();

  return { el, openTrip, render };
}

export function showSaveError(error) {
  console.error(error);
  alert('Das konnte nicht gespeichert werden. Bitte noch einmal versuchen.');
}
