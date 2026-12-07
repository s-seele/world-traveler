import { h } from './dom.js';

// Asks before something is deleted. Resolves to true when confirmed.
//
//   if (await confirmDialog('Stecknadel löschen?', 'Rom wird entfernt.', 'Löschen')) …
export function confirmDialog(title, message, action) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: 'confirm card' },
      h('form', { method: 'dialog' },
        h('h2', {}, title),
        h('p', {}, message),
        h('div', { class: 'actions' },
          h('button', { value: 'cancel', class: 'secondary', autofocus: true }, 'Abbrechen'),
          h('button', { value: 'ok', class: 'danger' }, action))));
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'ok');
      dialog.remove();
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
