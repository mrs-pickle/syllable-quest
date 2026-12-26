import { h } from '../../core/dom.js';
import { createLock } from '../../core/lock.js';
import { closeAdultGate } from '../../ui/adult-gate.js';
import { childWords } from '../../ui/child-words.js';
import { cornerFrame, hasScreen } from './gate.js';
import { startOverSection } from './start-over.js';

export const MORE_ROWS = Object.freeze([
  ['backup', 'Backup', "Save a copy of your child's progress, or bring one back."],
  ['settings', 'Settings', 'Session length, sound, breaks, reading comfort and the PIN.'],
  ['tips', 'Help', 'How to help at home, how the game works, privacy and notices.'],
  ['unlock', 'Unlock', 'Unlock the full game, or restore a purchase.'],
  ['privacy', 'Privacy', 'What the game keeps, and where.'],
  ['credits', 'Credits', 'Who made the game, and what it uses.'],
  ['recordings', 'Recordings', 'Clips in your own voice.'],
].map((row) => Object.freeze(row)));

export const START_OVER_HELP = "Erases your child's progress on this device. Save a backup first.";

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'more');
  if (!body) return () => {};
  const cw = childWords(ctx);
  const lock = createLock();
  const rows = MORE_ROWS.filter(([screen]) => hasScreen(ctx, screen));
  const list = h('ul', { class: 'gu-more-list' }, rows.map(([screen, label, line]) => h('li', {},
    h('button', { type: 'button', class: ['gu-more-row', screen === 'recordings' && 'gu-more-small'], 'data-more': screen,
      onClick: () => { lock.run(() => ctx.router.go(`grownup/${screen}`, { unlocked: true })).catch((err) => console.warn(`${label} could not open`, err)); } },
    h('span', { class: 'gu-more-label' }, label),
    h('span', { class: 'gu-more-line' }, cw(line)),
    h('span', { class: 'gu-row-go', 'aria-hidden': 'true' }, '›')))));

  const danger = startOverSection(ctx);
  danger.classList.add('gu-danger-row');
  const help = danger.querySelector('.gu-help');
  if (help) help.textContent = cw(START_OVER_HELP);
  body.append(list, h('hr', { class: 'gu-divider' }), danger);
  return () => { closeAdultGate(); };
}
