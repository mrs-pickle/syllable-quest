import { h } from '../../core/dom.js';
import { downloadText, fileMessage, isOut } from '../../core/file-out.js';
import { createLock } from '../../core/lock.js';
import { deviceWords } from '../../core/wording.js';
import { exportBackup } from '../../profile/backup.js';
import { PRE_STUDENTS_BACKUP_KEY } from '../../profile/migrate.js';
import { ensureUids } from '../../profile/students.js';
import { closeAdultGate } from '../../ui/adult-gate.js';
import { childWords } from '../../ui/child-words.js';
import { noteBackup } from './summary.js';
import { cornerFrame, refreshHeader } from './gate.js';
import { removeStudentSection } from './remove-student.js';
import { putBackSection, restoreControls } from './restore.js';

export const BACKUP_INTRO = "Your child's progress lives only in this browser on this device. Save a backup now and then, and before moving to another device.";

export const SAVE_HELP = 'One file with every student on this device and your recordings. It is saved by your browser; nothing is sent anywhere.';

export const RESTORE_HELP = 'The file is checked first, and you see who is in it before anything changes. A restore replaces every student here, and keeps a copy of what was here first.';

const MS_PER_DAY = 86400000;

const isoDate = (day) => new Date(day * MS_PER_DAY).toISOString().slice(0, 10);

export const backupFileName = (day) => `syllable-quest-backup-${isoDate(day)}.json`;

export const PRE_STUDENTS_FILE_NAME = 'syllable-quest-backup-before-students.json';

export async function saveBackupFile(el, ctx, urls, { includePin = false } = {}) {
  try {
    await ctx.save();
    if (ctx.store.base) await ensureUids(ctx.store.base);
  } catch (err) {
    console.error('The progress could not be saved before the backup', err);
  }
  const text = await exportBackup(ctx.store, { includePin, now: new Date(ctx.day * MS_PER_DAY) });
  const file = backupFileName(ctx.day);
  const how = await downloadText(el, urls, text, file);
  if (isOut(how)) await noteBackup(ctx);
  return { file, how };
}

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'backup');
  if (!body) return () => {};
  const dx = deviceWords(ctx.flavour);
  const lock = createLock();
  const urls = [];
  const base = ctx.store.base ?? null;
  const count = () => (typeof ctx.store.students === 'function' ? ctx.store.students().length : 0);

  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const includePin = (h('input', { type: 'checkbox', id: 'gu-backup-pin', class: 'gu-check' }));
  const save = () => lock.run(async () => {
    let made;
    try {
      made = await saveBackupFile(el, ctx, urls, { includePin: includePin.checked === true });
    } catch (err) {
      console.error('The backup could not be made', err);
      message.textContent = `The backup couldn't be made: ${err instanceof Error ? err.message : err}`;
      return;
    }
    message.textContent = fileMessage('Backup file', made.file, made.how)
      + (isOut(made.how) ? ` Keep it somewhere safe; it holds ${count() > 1 ? 'every student on this device' : 'the progress'}.` : '');
  });

  const removingPlace = h('div', {});
  let removing = null;
  const drawRemoving = () => {
    if (removing) { removing.redraw(); return; }
    if (!base || count() < 2) return;
    removing = removeStudentSection(ctx, { backup: async () => saveBackupFile(el, ctx, urls, { includePin: false }), onRemoved: () => redraw() });
    removingPlace.append(removing);
  };

  const older = h('section', { class: 'gu-setting', 'data-setting': 'pre-students', hidden: true });
  const drawOlder = () => {
    if (!base) return;
    base.get(PRE_STUDENTS_BACKUP_KEY).then(( text) => {
      older.hidden = typeof text !== 'string';
      if (typeof text !== 'string') return;
      const olderMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
      older.replaceChildren(
        h('h2', { class: 'gu-setting-label' }, 'The backup made before students'),
        h('p', { class: 'gu-help' }, 'When this version first opened, it kept a copy of the progress as it was, before a second student could be added. Nothing was lost; this copy is only in case. Save it as a file to keep it.'),
        h('button', { type: 'button', class: 'gu-button', onClick: () => {
          lock.run(async () => {
            olderMessage.textContent = fileMessage('Backup file', PRE_STUDENTS_FILE_NAME, await downloadText(el, urls, text, PRE_STUDENTS_FILE_NAME));
          }).catch((err) => console.error(err));
        } }, 'Save the backup made before students'),
        olderMessage);
    }).catch(( err) => console.error('The backup made before students could not be read', err));
  };

  const intro = h('p', {});
  const redraw = () => {
    intro.textContent = childWords(ctx)(dx(BACKUP_INTRO));
    drawOlder();
    drawRemoving();
    putBack.draw();
    refreshHeader(el, ctx);
  };
  const putBack = putBackSection(ctx, { onPutBack: () => redraw() });
  const restoring = restoreControls(ctx, { onRestored: () => redraw() });
  const choices = [
    h('section', { class: 'gu-setting', 'data-setting': 'backup-pin' },
      h('div', { class: 'gu-row' }, includePin, h('label', { for: 'gu-backup-pin' }, 'Include the grown-up PIN in the file')),
      h('p', { class: 'gu-hint' }, dx('Leave this off if the file will be shared. Without it, a restore keeps the PIN of the computer it is restored on.'))),
    older,
    removingPlace,
  ];

  body.append(
    intro,
    h('section', { class: 'gu-setting', 'data-setting': 'backup' },
      h('h2', { class: 'gu-setting-label' }, 'Save a backup'),
      h('p', { class: 'gu-help' }, dx(SAVE_HELP)),
      h('button', { type: 'button', class: 'gu-button gu-primary', 'data-backup': 'save', onClick: () => { save().catch((err) => console.error(err)); } }, 'Save a backup'),
      message),
    h('section', { class: 'gu-setting', 'data-setting': 'restore' },
      h('h2', { class: 'gu-setting-label' }, 'Restore from a backup file'),
      h('p', { class: 'gu-help' }, RESTORE_HELP),
      ...restoring.nodes),
    putBack.node,
    h('details', { class: 'gu-fold', 'data-fold': 'more-backup' },
      h('summary', {}, 'More backup choices'),
      ...choices));
  redraw();
  return () => { closeAdultGate(); for (const url of urls) URL.revokeObjectURL(url); };
}
