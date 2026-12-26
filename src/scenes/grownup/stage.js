import { h } from '../../core/dom.js';
import { deviceWords } from '../../core/wording.js';
import { createLock } from '../../core/lock.js';
import { LANDS, STAGES } from '../../curriculum/stages.js';
import { shortDate } from '../../engine/dashboard.js';
import { isStageMastered, STAGE_IDS } from '../../engine/mastery.js';
import { canMoveBack, canMoveUp, moveLines, withGrownupMove } from '../../engine/moves.js';
import { LAST_STAGE } from '../../profile/settings.js';
import { closeAdultGate } from '../../ui/adult-gate.js';
import { childWords } from '../../ui/child-words.js';
import { landName } from '../../ui/terms.js';
import { askGrownUp, cornerFrame, refreshHeader } from './gate.js';
import { SETTING_HELP, stageLabel, updateSetting } from './settings.js';

export const HOW_MOVING_UP = 'Each stage has four checks: sounds, words, writing and a short story. A check counts when it is passed on two different days. Once all four count, the next session moves up a stage, if Move up on its own is on. Moving back hides later words from sessions. Progress and history always stay.';

export const READING_CHECK_HELP = 'About 8 minutes, with you scoring. It finds the right stage, and moves nothing unless you choose to use it.';

export const BACK_NOTE = 'This stage is already mastered, so the next session moves up again. To stay here, turn Move up on its own off.';

export const LIST_MAX = 12;

export const landOfStage = (n, terms) => {
  const land = STAGES[n]?.land;
  return land ? landName(land, terms) : '';
};

export function readingCheckLines(placements) {
  return (Array.isArray(placements) ? placements : [])
    .filter((p) => p && Number.isInteger(p.day))
    .map((p) => {
      const suggested = Number.isInteger(p.suggested) ? `suggested Stage ${p.suggested}` : 'no stage suggested';
      const used = p.applied === false ? 'not used' : Number.isInteger(p.chosen) ? `used Stage ${p.chosen}` : 'used';
      return `${shortDate(p.day)} · ${suggested}, ${used}`;
    })
    .reverse();
}

export function cappedList(lines, className) {
  const items = lines.map((line) => h('li', {}, line));
  const list = h('ul', { class: ['gu-list', className] }, items.slice(0, LIST_MAX));
  if (items.length <= LIST_MAX) return list;
  const all = h('button', { type: 'button', class: 'gu-link gu-show-all', onClick: () => { list.replaceChildren(...items); all.remove(); } }, `Show all (${items.length})`);
  return h('div', {}, list, all);
}

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'stage');
  if (!body) return () => {};
  const cw = childWords(ctx);
  const lock = createLock();
  const day = Number.isFinite(ctx.day) ? ctx.day : 0;

  const status = h('p', { class: 'gu-saved', role: 'status', 'aria-live': 'polite' });
  const save = async (quiet = false) => {
    try {
      await ctx.save();
      if (!quiet) status.textContent = 'Saved.';
    } catch (err) {
      console.error('The stage could not be saved', err);
      status.textContent = deviceWords(ctx.flavour)("Saving didn't work in this browser window.");
    }
  };

  const now = h('p', { class: 'gu-today-big gu-stage-now' });
  const name = h('p', { class: 'gu-stage-title' });
  const land = h('p', { class: 'gu-hint gu-stage-land' });
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const upButton = (h('button', { type: 'button', class: 'gu-button gu-primary gu-stage-up', onClick: () => {
    if (canMoveUp(ctx.settings)) move(ctx.settings.stage + 1, 'up');
  } }, 'Move up one stage'));
  const backButton = (h('button', { type: 'button', class: 'gu-button gu-stage-back', onClick: () => {
    if (canMoveBack(ctx.settings)) move(ctx.settings.stage - 1, 'back');
  } }, 'Move back one stage'));

  const select = (h('select', { class: 'gu-select', id: 'gu-stage-choose', onChange: () => {
    const n = Number(select.value);
    if (n !== ctx.settings.stage) ask(n);
  } },
  LANDS.filter((l) => !l.locked).map((l) => h('optgroup', { label: landName(l.id, ctx.settings?.terms) },
    STAGES.filter((s) => s.land === l.id && s.n <= LAST_STAGE).map((s) => h('option', { value: String(s.n), selected: s.n === ctx.settings.stage }, stageLabel(s.n)))))));
  const confirm = h('div', { class: 'gu-confirm gu-stage-confirm', role: 'group', 'aria-label': 'Confirm the move', hidden: true });

  const draw = () => {
    const n = ctx.settings.stage;
    now.textContent = `Stage ${n} of ${LAST_STAGE}`;
    name.textContent = STAGES[n]?.name ?? '';
    land.textContent = `Land: ${landOfStage(n, ctx.settings?.terms)}`;
    upButton.disabled = !canMoveUp(ctx.settings);
    backButton.disabled = !canMoveBack(ctx.settings);
    select.value = String(n);
  };

  const apply = (n, how) => {
    const from = ctx.settings.stage;
    ({ settings: ctx.settings, profile: ctx.profile } = withGrownupMove(ctx.profile, ctx.settings, n, day));
    confirm.hidden = true;
    draw();
    drawMoves();
    refreshHeader(el, ctx);
    const note = n < from && ctx.settings.autoMoveUp !== false && isStageMastered(ctx.profile.gates, STAGE_IDS[n]) ? ` ${BACK_NOTE}` : '';
    message.textContent = `Moved to ${stageLabel(n)}.${note}`;
    save(true);
  };

  const move = (n, how) => lock.run(async () => {
    message.textContent = '';
    confirm.hidden = true;
    if (!(await askGrownUp(ctx, { lead: cw(`Move your child ${how} to ${stageLabel(n)}?`) }))) { message.textContent = 'The stage was not changed.'; return; }
    apply(n, how);
  }).catch((err) => console.error('The stage could not be moved', err));

  const ask = (n) => {
    message.textContent = '';
    const cancel = h('button', { type: 'button', class: 'gu-button gu-confirm-no', 'data-back': 'close', onClick: () => { confirm.hidden = true; draw(); } }, 'Cancel');
    confirm.replaceChildren(
      h('p', { class: 'gu-confirm-question' }, cw(`Move your child to ${stageLabel(n)}? Progress and history stay.`)),
      h('div', { class: 'gu-row gu-wrap' },
        h('button', { type: 'button', class: 'gu-button gu-primary', 'data-stage-confirm': String(n), onClick: () => {
          lock.run(async () => {
            if (!(await askGrownUp(ctx, { lead: `Move to ${stageLabel(n)}?` }))) { message.textContent = 'The stage was not changed.'; return; }
            apply(n, 'to');
          }).catch((err) => console.error('The stage could not be moved', err));
        } }, `Yes, move to Stage ${n}`),
        cancel));
    confirm.hidden = false;
    cancel.focus();
    confirm.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };

  const autoGroup = h('div', { class: 'gu-segmented', role: 'group', 'aria-label': SETTING_HELP.autoMoveUp.label });
  const drawAuto = () => autoGroup.replaceChildren(...[[true, 'On'], [false, 'Off']].map(([value, label]) => h('button', {
    type: 'button', class: 'gu-choice', 'aria-pressed': String((ctx.settings.autoMoveUp !== false) === value),
    onClick: () => { ctx.settings = updateSetting(ctx.settings, 'autoMoveUp', value); drawAuto(); save(); },
  }, (label))));
  drawAuto();

  const checks = Array.isArray(ctx.profile?.placements) ? ctx.profile.placements.filter((p) => p && Number.isInteger(p.day)) : [];
  const last = checks.at(-1);
  const openCheck = () => {
    lock.run(() => ctx.router.go('placement', { retake: true, back: 'grownup/stage' })).catch((err) => console.error('The Reading check could not open', err));
  };
  const readingCheck = h('section', { class: ['gu-setting', 'gu-check-card', checks.length === 0 && 'gu-not-done'], 'data-setting': 'placement' },
    h('h2', { class: 'gu-setting-label' }, checks.length === 0 ? 'Reading check not done yet' : 'Reading check'),
    last ? h('p', {}, `Last Reading check: ${shortDate(last.day)}${Number.isInteger(last.suggested) ? `. It suggested Stage ${last.suggested}` : ''}.`) : null,
    h('p', { class: 'gu-help' }, READING_CHECK_HELP),
    h('button', { type: 'button', class: 'gu-button', 'data-open': 'placement', onClick: openCheck }, checks.length === 0 ? 'Do the Reading check' : 'Retake the Reading check'));

  const moves = h('details', { class: 'gu-fold', 'data-fold': 'moves' });
  function drawMoves() {
    const lines = moveLines(ctx.profile?.pointerLog);
    moves.hidden = lines.length === 0;
    moves.replaceChildren(h('summary', {}, `Every move (${lines.length})`), cappedList(lines, 'gu-moves'));
  }
  drawMoves();
  const checkLines = readingCheckLines(checks);

  draw();
  body.append(...[
    status,
    h('section', { class: 'gu-setting gu-stage-card', 'data-setting': 'stage' },
      now, name, land,
      h('div', { class: 'gu-row gu-wrap gu-stage-buttons' }, upButton, backButton),
      message),
    readingCheck,
    h('section', { class: 'gu-setting', 'data-setting': 'autoMoveUp' },
      h('h2', { class: 'gu-setting-label' }, SETTING_HELP.autoMoveUp.label),
      h('p', { class: 'gu-help' }, SETTING_HELP.autoMoveUp.help),
      autoGroup),
    h('details', { class: 'gu-fold', 'data-fold': 'choose' },
      h('summary', {}, 'Choose any stage'),
      h('div', { class: 'gu-field' }, h('label', { class: 'gu-label', for: 'gu-stage-choose' }, 'The stage sessions teach from'), select),
      confirm),
    h('details', { class: 'gu-fold', 'data-fold': 'how' },
      h('summary', {}, 'How moving up works'),
      h('p', { class: 'gu-help' }, HOW_MOVING_UP)),
    moves,
    checkLines.length === 0 ? null : h('details', { class: 'gu-fold', 'data-fold': 'checks' },
      h('summary', {}, `Reading checks (${checkLines.length})`),
      cappedList(checkLines, 'gu-checks')),
  ].filter((node) => node !== null));
  return () => { closeAdultGate(); };
}
