import { h } from '../../core/dom.js';
import { GATE_KINDS } from '../../engine/mastery.js';
import { shortDate } from '../../engine/dashboard.js';
import { childWords } from '../../ui/child-words.js';
import { cornerFrame, redirectOld } from './gate.js';
import { SKILL_MEANING, STATUS_WORDS, summary } from './summary.js';

export const STUCK_IDEA = 'This is a hard step for many readers. Try a short practice of these words on paper, or move back a stage on the Stage tab for a few days.';

export function mount(el, ctx, params = {}) {
  if (!GATE_KINDS.includes(params.kind)) return redirectOld('today', ctx, params);
  const skill = summary(ctx).skills.find((s) => s.kind === params.kind);
  const body = cornerFrame(el, ctx, params, 'skill', skill?.name);
  if (!body || !skill) return () => {};
  const cw = childWords(ctx);
  body.append(...[
    h('p', { class: 'gu-skill-meaning' }, (SKILL_MEANING)[skill.kind]),
    h('p', { class: 'gu-skill-now', 'data-part': 'status' }, h('span', { class: ['gu-chip', `gu-chip-${skill.status}`] }, STATUS_WORDS[skill.status]), ' ', skill.line),
    skill.passDays.length === 0 ? null : h('p', { 'data-part': 'passed' }, `Passed on: ${skill.passDays.map(shortDate).join(', ')}.`),
    skill.stuck ? h('p', { class: 'gu-note', role: 'note', 'data-part': 'stuck' }, cw(STUCK_IDEA)) : null,
    skill.tries.length === 0 ? null : h('section', { 'data-part': 'tries' },
      h('h2', { class: 'gu-subtitle' }, 'Latest tries'),
      h('ul', { class: 'gu-list' }, skill.tries.map((t) => h('li', {}, `${shortDate(t.day)}: ${t.passed ? 'passed' : 'not yet'}`)))),
    skill.tricky.length === 0 ? null : h('section', { 'data-part': 'tricky' },
      h('h2', { class: 'gu-subtitle' }, 'Tricky lately'),
      h('p', {}, skill.tricky.join(', '))),
  ].filter((node) => node !== null));
  return () => {};
}
