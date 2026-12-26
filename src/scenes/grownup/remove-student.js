import { h } from '../../core/dom.js';
import { fileMessage } from '../../core/file-out.js';
import { createArrivalGuard, createLock } from '../../core/lock.js';
import { deviceWords } from '../../core/wording.js';
import { MAX_STUDENTS, removeStudent } from '../../profile/students.js';
import { saveOrHold, switchStudent } from '../../profile/switch-student.js';
import { askGrownUp, redirectOld } from './gate.js';

export const removeWarning = (name) => `This erases ${name}'s progress, the settings made for this student and the recordings of this student's names from this device. It cannot be undone. Save a backup file first: it holds this student's progress too.`;

export function nextAfter(list, id) {
  const at = list.findIndex((s) => s.id === id);
  if (at < 0) return list[0];
  return list[at + 1] ?? list[at - 1];
}

export function removeStudentSection(ctx, { backup, onRemoved }) {
  const lock = createLock();
  let arrival = createArrivalGuard();
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const choices = h('div', { class: 'gu-row gu-wrap gu-remove-choices' });
  const box = h('div', { class: 'gu-confirm gu-remove-student', hidden: true });
  const section = h('section', { class: 'gu-setting', 'data-setting': 'remove-student' },
    h('h2', { class: 'gu-setting-label' }, 'Remove a student'),
    h('p', { class: 'gu-help' }, `Up to ${MAX_STUDENTS} students fit on one device. Remove a student who no longer plays here, or to make room for a new one. Nothing is removed until you say yes twice.`),
    choices, box, message);

  const open = (focus, ...nodes) => {
    box.replaceChildren(...nodes);
    box.hidden = false;
    choices.hidden = true;
    arrival = createArrivalGuard();
    focus.focus();
    box.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };
  const close = () => { box.hidden = true; choices.hidden = false; };

  const warn = (id, name) => {
    const keep = h('button', { type: 'button', class: 'gu-button', 'data-back': 'close', onClick: close }, `Keep ${name}`);
    open(keep,
      h('p', {}, h('strong', {}, removeWarning(name))),
      h('div', { class: 'gu-row' },
        h('button', { type: 'button', class: 'gu-button gu-primary', onClick: () => {
          lock.run(async () => { const { file, how } = await backup(id); message.textContent = fileMessage('Backup file', file, how); })
            .catch((err) => { console.error('The backup could not be made', err); message.textContent = "The backup couldn't be made."; });
        } }, `Save ${name}'s backup file first`),
        keep),
      h('div', { class: 'gu-start-over-yes' },
        h('button', { type: 'button', class: 'gu-button', onClick: ( event) => { if (arrival.allows(event)) ask(id, name); } }, `Remove ${name}…`)));
  };

  const ask = (id, name) => {
    const keep = h('button', { type: 'button', class: 'gu-button', 'data-back': 'close', onClick: close }, `Keep ${name}`);
    open(keep,
      h('p', {}, h('strong', {}, `Are you sure? ${name} will be gone from this device.`)),
      h('div', { class: 'gu-row' }, keep),
      h('div', { class: 'gu-start-over-yes' },
        h('button', { type: 'button', class: 'gu-button gu-danger', onClick: ( event) => {
          if (arrival.allows(event)) remove(id, name);
        } }, `Yes, remove ${name}`)));
  };

  const nameNow = (id) => {
    const list = ctx.store.students();
    const i = list.findIndex(( s) => s.id === id);
    if (i < 0) return null;
    const label = list[i].label;
    return typeof label === 'string' && label.trim() !== '' ? label.trim() : `Student ${i + 1}`;
  };

  const remove = (id, name) => lock.run(async () => {
    if (nameNow(id) !== name) { drawChoices(); message.textContent = 'The students on this device have changed, so nothing was removed. Choose again.'; return; }
    if (!(await askGrownUp(ctx, { lead: `Remove ${name} from this device?` }))) { message.textContent = 'Nothing was removed.'; return; }
    if (nameNow(id) !== name) { drawChoices(); message.textContent = 'The students on this device have changed, so nothing was removed. Choose again.'; return; }
    close();
    const other = nextAfter(ctx.store.students(), id);
    if (!other || other.id === id) return;
    if (ctx.store.student === id) {
      if (typeof ctx.useStudent === 'function') await ctx.useStudent(other.id);
      else {
        await switchStudent(ctx, () => ctx.store.use(other.id));
        if (typeof ctx.save === 'function') await saveOrHold(ctx);
      }
    }
    await removeStudent(ctx.store.base, id);
    await ctx.store.reload();
    drawChoices();
    onRemoved?.();
    message.textContent = `${name} was removed from this device.`;
  }).catch((err) => {
    console.error('The student could not be removed', err);
    drawChoices();
    onRemoved?.();
    message.textContent = deviceWords(ctx.flavour)("Removing didn't work in this browser window.");
  });

  function drawChoices() {
    close();
    const list = ctx.store.students();
    choices.replaceChildren(...(list.length < 2 ? [] : list.map(( { id, label }, i) => {
      const name = typeof label === 'string' && label.trim() !== '' ? label.trim() : `Student ${i + 1}`;
      return h('button', { type: 'button', class: 'gu-button', 'data-student': id, onClick: () => { if (!lock.locked()) warn(id, name); } }, `Remove ${name}…`);
    })));
  }
  drawChoices();
  return Object.assign(section, { redraw: () => { if (!lock.locked()) drawChoices(); } });
}

export function mount(el, ctx, params = {}) {
  return redirectOld('remove-student', ctx, params);
}
