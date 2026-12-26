import { flavourOf } from '../../core/flavour.js';

export const canPrint = (ctx) => (ctx?.flavour ?? flavourOf()) !== 'app';

let clearLast = () => {};

export function printOnly(part, kind, print) {
  clearLast();
  const frame = part.closest?.('.grownup');
  const opened = [];
  for (let at = (part); at; at = at.parentNode) {
    if (at.tagName === 'DETAILS' && !at.hasAttribute('open')) { at.setAttribute('open', ''); opened.push(at); }
  }
  part.setAttribute('data-print-now', '');
  frame?.setAttribute('data-printing', kind);
  const events = typeof globalThis.addEventListener === 'function' ? globalThis : null;
  const clear = () => {
    clearLast = () => {};
    events?.removeEventListener('afterprint', clear);
    part.removeAttribute('data-print-now');
    frame?.removeAttribute('data-printing');
    for (const fold of opened) fold.removeAttribute('open');
  };
  clearLast = clear;
  events?.addEventListener('afterprint', clear);
  try {
    print();
  } catch (err) {
    clear();
    throw err;
  }
  if (!events) clear();
}
