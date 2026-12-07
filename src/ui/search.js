import { h } from './dom.js';
import { searchPlaces } from '../places.js';

// Place search at the top. Searches on Enter (Nominatim allows no
// search-as-you-type) and lists up to five matches.
export function createPlaceSearch({ onSelect }) {
  const input = h('input', {
    type: 'search',
    placeholder: 'Ort suchen …',
    'aria-label': 'Ort suchen',
    autocomplete: 'off',
  });
  const results = h('div', { class: 'search-results', hidden: true });
  const el = h('form', { class: 'place-search', onsubmit: search, role: 'search' }, input, results);
  let current = 0;

  function show(...children) {
    results.replaceChildren(...children);
    results.hidden = false;
  }

  function hide() {
    results.hidden = true;
  }

  async function search(event) {
    event.preventDefault();
    const query = input.value.trim();
    if (!query) return hide();
    const id = ++current;
    show(h('div', { class: 'search-message' }, 'Suche …'));
    try {
      const places = await searchPlaces(query);
      if (id !== current) return;
      if (places.length === 0) return show(h('div', { class: 'search-message' }, 'Kein Ort gefunden.'));
      show(...places.map((place) =>
        h('button', {
          type: 'button',
          class: 'search-result',
          onclick: () => { hide(); input.value = place.name; onSelect(place); },
        }, place.label)));
    } catch (error) {
      console.warn(error);
      if (id === current) show(h('div', { class: 'search-message' }, 'Die Ortssuche ist gerade nicht erreichbar. Bitte später noch einmal versuchen.'));
    }
  }

  input.addEventListener('input', () => !input.value && hide());
  el.addEventListener('keydown', (event) => event.key === 'Escape' && hide());
  document.addEventListener('pointerdown', (event) => !el.contains(event.target) && hide());

  return { el };
}
