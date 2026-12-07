// Creates an element. User text always goes in as text nodes, never as HTML.
//
//   h('button', { class: 'primary', onclick }, 'Speichern')
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key === 'style') Object.assign(el.style, value);
    else if (key in el && typeof value !== 'string') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

// A labelled form field. `input` is the control; `error` shows below it.
export function field(label, input, hint) {
  const error = h('div', { class: 'field-error' });
  const el = h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input, hint && h('div', { class: 'field-hint' }, hint), error);
  return {
    el,
    input,
    setError(message) {
      error.textContent = message ?? '';
      input.classList.toggle('invalid', Boolean(message));
    },
  };
}

// Round color swatches; returns { el, value, set(color) }.
export function colorPicker(colors, value, onchange) {
  const el = h('div', { class: 'swatches', role: 'radiogroup' });
  const picker = {
    el,
    value,
    set(color) {
      picker.value = color;
      for (const button of el.children) {
        button.setAttribute('aria-checked', String(button.dataset.color === color));
      }
      onchange?.(color);
    },
  };
  for (const color of colors) {
    el.append(
      h('button', {
        type: 'button',
        class: 'swatch',
        role: 'radio',
        'data-color': color,
        style: { background: color },
        'aria-label': 'Farbe',
        onclick: () => picker.set(color),
      }),
    );
  }
  if (!colors.includes(value)) {
    el.append(h('button', { type: 'button', class: 'swatch', role: 'radio', 'data-color': value, style: { background: value }, onclick: () => picker.set(value) }));
  }
  picker.set(value);
  return picker;
}

export const DATE_HINT = 'z. B. 12.5.2026, Mai 2026 oder 2026';
export const DATE_ERROR = 'Bitte ein Datum wie 12.5.2026, Mai 2026 oder 2026 eingeben.';
