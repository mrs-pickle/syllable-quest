export const BACK_KINDS = Object.freeze(['close', 'up', 'leave']);

const stack = [];

export function onBack(fn) {
  stack.push(fn);
  return () => {
    const at = stack.lastIndexOf(fn);
    if (at >= 0) stack.splice(at, 1);
  };
}

export function backMark(el, kind) {
  el.setAttribute('data-back', kind);
  return el;
}

const showing = (el) => {
  if (!el || el.isConnected === false || el.disabled) return false;
  for (let at = el; at; at = at.parentNode ?? null) if (at.hidden === true || at.inert === true) return false;
  return typeof el.getClientRects === 'function' ? el.getClientRects().length > 0 : true;
};

export function screenBack(doc) {
  for (const kind of BACK_KINDS) {
    const found = [...doc.querySelectorAll(`[data-back="${kind}"]`)].filter(showing);
    if (found.length) return (found[found.length - 1]);
  }
  return null;
}

export function pressBack(doc, { minimize } = {}) {
  const top = stack[stack.length - 1];
  if (top) {
    top();
    return 'dialog';
  }
  const back = screenBack(doc);
  if (back) {
    back.click();
    return 'screen';
  }
  const home = doc.querySelector('.home-button');
  if (showing(home)) {
    (home).click();
    return 'home';
  }
  try {
    minimize?.();
  } catch (err) {
    console.error('The app could not go to the background', err);
  }
  return 'background';
}

export function watchBack(app, doc) {
  if (typeof app?.addListener !== 'function') return Promise.resolve(null);
  const minimize = () => { Promise.resolve(app.minimizeApp?.()).catch((err) => console.error('The app could not go to the background', err)); };
  return Promise.resolve(app.addListener('backButton', () => pressBack(doc, { minimize })))
    .catch((err) => { console.error('The back button cannot be heard', err); return null; });
}
