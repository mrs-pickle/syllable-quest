import { h } from '../../core/dom.js';
import { createLock } from '../../core/lock.js';
import { childWords } from '../../ui/child-words.js';
import { cornerFrame } from './gate.js';
import { STATUS_WORDS, backupNudge, readLastBackup, summary, weekLine } from './summary.js';

export const CHECK_NOT_DONE = 'About 8 minutes, with you scoring. It finds where your child should start.';

function stageBar(done, of) {
  const percent = of === 0 ? 0 : Math.round((done / of) * 100);
  return h('div', { class: 'gu-stage-bar', role: 'progressbar', 'aria-label': 'Checks done in this stage', 'aria-valuemin': '0', 'aria-valuemax': String(of), 'aria-valuenow': String(done), 'aria-valuetext': `${done} of ${of} checks done` },
    h('div', { class: 'gu-stage-bar-fill', style: `width: ${percent}%` }));
}

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'today');
  if (!body) return () => {};
  const cw = childWords(ctx);
  const lock = createLock();
  const s = summary(ctx);
  const go = (scene, p = { unlocked: true }) => {
    lock.run(() => ctx.router.go(scene, p)).catch((err) => console.error(`"${scene}" could not open`, err));
  };
  let alive = true;

  const nudge = h('p', { class: 'gu-nudge', role: 'status', hidden: true });
  if (s.anySessions) {
    readLastBackup(ctx).then((last) => {
      const line = backupNudge(last, Number.isFinite(ctx.day) ? ctx.day : 0);
      if (!alive || line === '') return;
      nudge.textContent = line;
      nudge.hidden = false;
    }).catch(() => {});
  }

  const card = h('section', { class: 'gu-setting gu-status-card', 'data-part': 'status' },
    h('h2', { class: 'gu-today-big' }, `Stage ${s.stage.n} of ${s.stage.of}: ${s.stage.name}`),
    h('p', { class: 'gu-hint' }, s.stage.land),
    stageBar(s.stage.done, s.stage.checks),
    h('p', { class: 'gu-week', 'data-part': 'week' }, weekLine(s.week)),
    s.help.length === 0 ? null : h('p', { class: 'gu-needs-help', 'data-part': 'help' }, h('strong', {}, 'Needs a little help: '), s.help.join(', '), '.'));

  const check = s.readingCheckDone ? null : h('section', { class: 'gu-setting gu-check-card gu-not-done', 'data-part': 'reading-check' },
    h('h2', { class: 'gu-setting-label' }, 'Reading check not done yet'),
    h('p', { class: 'gu-help' }, cw(CHECK_NOT_DONE)),
    h('button', { type: 'button', class: 'gu-button', 'data-open': 'placement', onClick: () => go('placement', { retake: true, back: 'grownup/today' }) }, 'Do the Reading check'));

  const skills = h('section', { class: 'gu-skills', 'data-part': 'skills' },
    h('h2', { class: 'gu-subtitle' }, 'Skills in this stage'),
    h('ul', { class: 'gu-skill-list' }, s.skills.map((skill) => h('li', {},
      h('button', { type: 'button', class: ['gu-skill-row', skill.stuck && 'gu-skill-stuck'], 'data-skill': skill.kind, onClick: () => go('grownup/skill', { unlocked: true, kind: skill.kind }) },
        h('span', { class: 'gu-skill-name' }, skill.name),
        h('span', { class: ['gu-chip', `gu-chip-${skill.status}`] }, STATUS_WORDS[skill.status]),
        h('span', { class: 'gu-skill-line' }, skill.line),
        h('span', { class: 'gu-row-go', 'aria-hidden': 'true' }, '›'))))));

  const links = [['plan', "Today's lesson plan and coach questions"]];
  if (s.passesWaiting > 0) links.push(['passes', `Words to try again (${s.passesWaiting})`]);
  links.push(['progress', 'Stages and lands'], ['tricky', 'Tricky pairs']);
  const more = h('ul', { class: 'gu-detail-rows' }, links.map(([name, label]) => h('li', {},
    h('button', { type: 'button', class: 'gu-link', 'data-open': name, onClick: () => go(`grownup/${name}`) }, `${label} ›`))));

  body.append(...[nudge, card, check, skills, more].filter((node) => node !== null));
  return () => { alive = false; };
}
