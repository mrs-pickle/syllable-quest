import { h } from '../../core/dom.js';
import { createLock } from '../../core/lock.js';
import { nativePlatform } from '../../core/platform.js';
import { deviceWords } from '../../core/wording.js';
import { checkBackup, exportBackup, importBackup } from '../../profile/backup.js';
import { SAFETY_COPY_KEY, STUDENTS_KEY, ensureUids, normalizeStudents } from '../../profile/students.js';
import { readForPlay, saveOrHold } from '../../profile/switch-student.js';
import { askGrownUp, redirectOld } from './gate.js';

export { SAFETY_COPY_KEY };

const MS_PER_DAY = 86400000;

const isoDate = (day) => new Date(day * MS_PER_DAY).toISOString().slice(0, 10);

export const restoreQuestion = (name) => `Restore "${name}"? It replaces every student on this device, with their progress and settings, by the ones in the file.`;

export const SAFETY_FIRST = 'Replaces everything on this device. We keep a copy first.';

export const SAFETY_KEPT = 'What was here before is kept on this device: "Put back what was here", on Backup, brings it back.';

export const PUT_BACK = 'What was here before the last restore is back. What the restore brought is kept in its place, so you can switch again.';

export const RESTORED_MESSAGE = 'Backup restored. The students, their progress and their settings are the ones from the file. The grown-up PIN is now the one from the backup, so use that PIN from now on.';

export const DEVICE_RESTORED = RESTORED_MESSAGE;

export const RESTORED_KEPT_PIN = 'Backup restored. The students, their progress and their settings are the ones from the file. The grown-up PIN stays the one you use now.';

export const NO_PIN_MESSAGE = "That backup was saved without the grown-up PIN, so it can't be used to start here. Answer the setup questions instead.";

export function studentLine(student, index) {
  const name = student.label.trim() !== '' ? student.label.trim() : `Student ${index + 1}`;
  const sessions = student.sessions === 0 ? 'no sessions yet'
    : `${student.sessions} ${student.sessions === 1 ? 'session' : 'sessions'}, the last on ${student.lastSessionDay === null ? 'a day not recorded' : isoDate(student.lastSessionDay)}`;
  return `${name}: stage ${student.stage}, ${sessions}`;
}

export function recordingsLine(summary) {
  const count = summary.students.reduce((n, s) => n + (Number.isInteger(s.recordings) ? s.recordings : 0), 0);
  if (count === 0) return [];
  return [`It holds ${count === 1 ? 'one voice recording' : `${count} voice recordings`}. ${count === 1 ? 'It plays' : 'They play'} in place of the game's own voice.`];
}

export function summaryLines(summary) {
  return [
    summary.exported ? `Made on ${summary.exported}.` : 'The day it was made is not recorded.',
    `${summary.students.length === 1 ? 'One student' : `${summary.students.length} students`} in the file:`,
    ...summary.students.map(studentLine),
    ...recordingsLine(summary),
    summary.hasPin ? 'It holds the grown-up PIN.' : 'It holds no grown-up PIN: the PIN you use now stays.',
  ];
}

export async function keepSafetyCopy(ctx) {
  const where = ctx.store.base ?? ctx.store;
  const day = Number.isFinite(ctx.day) ? ctx.day : Math.floor(Date.now() / MS_PER_DAY);
  if (normalizeStudents(await where.get(STUDENTS_KEY)).length === 0) {
    await where.del(SAFETY_COPY_KEY);
    return false;
  }
  await ensureUids(where);
  const text = await exportBackup(where, { includePin: true, now: new Date(day * MS_PER_DAY) });
  await where.set(SAFETY_COPY_KEY, { saved: isoDate(day), text });
  return true;
}

export async function readSafetyCopy(ctx) {
  const value = await (ctx.store.base ?? ctx.store).get(SAFETY_COPY_KEY);
  const text = value !== null && typeof value === 'object' ? value.text : undefined;
  if (typeof text !== 'string') return null;
  const checked = checkBackup(text);
  return checked.ok ? { text, lines: summaryLines(checked.summary) } : null;
}

export async function applyRestore(ctx, text, options = {}) {
  const result = await new Promise((resolve, reject) => {
    const task = async () => {
      let landed = false;
      try {
        resolve(await replaceAll(ctx, text, { ...options, onLanded: () => { landed = true; } }));
      } catch (err) {
        reject(err);
        if (landed) await new Promise(() => {});
      }
    };
    if (typeof ctx.hold === 'function') ctx.hold(task).catch(reject); else void task();
  });
  if (!result.ok) return result;
  await ctx.audio?.reloadOverrides?.();
  await saveOrHold(ctx);
  return result;
}

async function replaceAll(ctx, text, { safety = true, replaceRecordings = false, onLanded }) {
  const where = ctx.store.base ?? ctx.store;
  let kept = false;
  let before;
  if (safety) {
    try {
      before = await where.get(SAFETY_COPY_KEY);
      kept = await keepSafetyCopy(ctx);
    } catch (err) {
      console.error('The safety copy could not be made', err);
      return { ok: false, error: "A safety copy of what is here couldn't be made, so nothing was changed." };
    }
  }
  const result = await importBackup(ctx.store, text, { replaceRecordings });
  if (!result.ok) {
    if (safety) {
      try {
        if (before === undefined) await where.del(SAFETY_COPY_KEY);
        else await where.set(SAFETY_COPY_KEY, before);
      } catch (err) {
        console.error('The safety copy from before could not be put back', err);
      }
    }
    return result;
  }
  onLanded();
  await ctx.store.reload?.();
  const saved = await readForPlay(ctx.store);
  ctx.settings = saved.settings;
  ctx.profile = saved.profile;
  ctx.states = saved.states;
  ctx.today = saved.today;
  ctx.coat = saved.coat;
  return { ok: true, kept };
}

export async function undoRestore(ctx) {
  const copy = await readSafetyCopy(ctx);
  if (!copy) return { ok: false, error: 'The copy is no longer here, so nothing was changed.' };
  return applyRestore(ctx, copy.text, { replaceRecordings: true });
}

export function restoreControls(ctx, { needsPin = false, onRestored, safety = !needsPin } = {}) {
  const lock = createLock();
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const confirmBox = h('div', { class: 'gu-confirm gu-restore-confirm', hidden: true });
  let picked = null;

  const input = (h('input', { type: 'file', class: 'gu-file', hidden: true,
    accept: nativePlatform() === 'ios' ? 'application/json,.json' : null,
    onChange: () => { pick(input.files?.[0] ?? null).catch((err) => console.error('The backup file could not be checked', err)); } }));

  const pick = (file) => lock.run(async () => {
    input.value = '';
    picked = null;
    confirmBox.hidden = true;
    message.textContent = '';
    if (!file) return;
    let text;
    try {
      text = await file.text();
    } catch (err) {
      console.error('The backup file could not be read', err);
      message.textContent = "That file couldn't be read, so nothing was changed.";
      return;
    }
    const checked = checkBackup(text);
    if (!checked.ok) { message.textContent = checked.error; return; }
    if (needsPin && !checked.summary.hasPin) { message.textContent = NO_PIN_MESSAGE; return; }
    picked = { name: file.name, text, hasPin: checked.summary.hasPin };
    confirmBox.replaceChildren(
      h('ul', { class: 'gu-summary' }, summaryLines(checked.summary).map((line) => h('li', {}, line))),
      h('p', {}, h('strong', {}, restoreQuestion(file.name))),
      safety ? h('p', { class: 'gu-hint' }, SAFETY_FIRST) : null,
      h('div', { class: 'gu-row' },
        h('button', { type: 'button', class: 'gu-button gu-primary', 'data-restore': 'confirm', onClick: () => { restore(); } }, 'Restore and replace'),
        h('button', { type: 'button', class: 'gu-button', 'data-restore': 'cancel', 'data-back': 'close', onClick: () => { picked = null; confirmBox.hidden = true; } }, 'Cancel')));
    confirmBox.hidden = false;
    confirmBox.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  });

  const restore = () => lock.run(async () => {
    const file = picked;
    if (!file) return;
    if (safety && !(await askGrownUp(ctx, { lead: 'Restore this backup over everything on this device?' }))) {
      message.textContent = 'Nothing was restored.';
      return;
    }
    picked = null;
    confirmBox.hidden = true;
    const result = await applyRestore(ctx, file.text, { safety });
    if (!result.ok) { message.textContent = result.error; return; }
    const done = file.hasPin ? RESTORED_MESSAGE : RESTORED_KEPT_PIN;
    message.textContent = result.kept ? `${done} ${SAFETY_KEPT}` : done;
    onRestored?.();
  }).catch((err) => {
    console.error('The backup could not be restored', err);
    message.textContent = deviceWords(ctx.flavour)("The backup couldn't be restored in this browser window.");
  });

  const choose = h('button', { type: 'button', class: 'gu-button', onClick: () => input.click() }, 'Choose a backup file');
  return { nodes: [choose, input, confirmBox, message], message };
}

export function putBackSection(ctx, { onPutBack } = {}) {
  const lock = createLock();
  const undo = h('section', { class: 'gu-setting', 'data-setting': 'put-back', hidden: true });
  const undoMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const draw = () => {
    readSafetyCopy(ctx).then((copy) => {
      if (!copy) { undo.hidden = true; return; }
      undo.replaceChildren(
        h('h2', { class: 'gu-setting-label' }, 'Put back what was here'),
        h('p', { class: 'gu-help' }, 'Before the last restore, a copy of what was on this device was kept. It holds:'),
        h('ul', { class: 'gu-summary' }, copy.lines.map((line) => h('li', {}, line))),
        h('button', { type: 'button', class: 'gu-button', 'data-restore': 'put-back', onClick: () => {
          lock.run(async () => {
            if (!(await askGrownUp(ctx, { lead: 'Put back what was here before the last restore?' }))) { undoMessage.textContent = 'Nothing was changed.'; return; }
            const result = await undoRestore(ctx);
            undoMessage.textContent = result.ok ? PUT_BACK : result.error;
            if (result.ok) { draw(); onPutBack?.(); }
          }).catch((err) => {
            console.error('The safety copy could not be put back', err);
            undoMessage.textContent = deviceWords(ctx.flavour)("The copy couldn't be put back in this browser window.");
          });
        } }, 'Put back what was here'),
        undoMessage);
      undo.hidden = false;
    }).catch(( err) => console.error('The safety copy could not be read', err));
  };
  return { node: undo, draw };
}

export function mount(el, ctx, params = {}) {
  return redirectOld('restore', ctx, params);
}
