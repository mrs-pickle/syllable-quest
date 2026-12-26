export const NAME_LIMIT = 24;

export const SHORT_LINE = 120;

const YOUR_CHILD = /\b([Yy])our child('s)?\b/g;

export function fitName(name) {
  if (typeof name !== 'string') return '';
  const first = name.trim().split(/\s+/)[0] ?? '';
  return first.length > NAME_LIMIT ? '' : first;
}

export function studentName(ctx) {
  const list = typeof ctx?.store?.students === 'function' ? ctx.store.students() : [];
  const me = Array.isArray(list) ? list.find((s) => s?.id === ctx.store.student) : null;
  return fitName(me?.label);
}

export function childText(text, name, { always = false } = {}) {
  const fit = fitName(name);
  if (!fit || typeof text !== 'string') return text;
  if (!always && text.length > SHORT_LINE) return text;
  return text.replace(YOUR_CHILD, (_m, _y, owner) => (owner ? `${fit}'s` : fit));
}

export const childWords = (ctx, options = {}) => (text) => childText(text, studentName(ctx), options);
