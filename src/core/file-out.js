import { h } from './dom.js';


export async function downloadText(el, urls, text, name, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  urls.push(url);
  const link = h('a', { href: url, download: name, hidden: true });
  el.append(link);
  link.click();
  link.remove();
  return (link).fileOutcome ?? 'saved';
}

export const isOut = (how) => how === 'saved' || how === 'shared';

export function fileMessage(what, name, how) {
  if (how === 'saved') return `${what} made: ${name}. Your browser puts it in your Downloads.`;
  if (how === 'shared') return `${what} made: ${name}. It went to the place you picked: check that it arrived there.`;
  if (how === 'cancelled') return `The ${what.replace(/^B/, 'b')} was not saved: the Share sheet was closed.`;
  return `The ${what.replace(/^B/, 'b')} couldn't be shared, so it was not saved. Try again.`;
}
