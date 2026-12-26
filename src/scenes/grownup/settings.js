import { h } from '../../core/dom.js';
import { createLock } from '../../core/lock.js';
import { TINTS } from '../../core/stage.js';
import { deviceWords } from '../../core/wording.js';
import { STAGES } from '../../curriculum/stages.js';
import { BREAK_STYLES, MIX_IT_UP, normalizeSettings } from '../../profile/settings.js';
import { closeAdultGate } from '../../ui/adult-gate.js';
import { testSoundControls } from './sound.js';
import { askGrownUp, checkPin, cornerFrame, hashPin, isValidPin } from './gate.js';


export const SETTING_HELP = Object.freeze({
  stage: { label: 'Current stage',
    help: 'The stage a session teaches from. Everything your reader reads uses only patterns up to this stage. Moving it back hides later words from sessions; the history is kept.' },
  autoMoveUp: { label: 'Move up on its own',
    help: 'On: when every part of a stage is passed on two days, the next session moves up. Off: only you move the stage. The map still lights what is mastered.' },
  placement: { label: 'Reading check',
    help: 'About 8 minutes with you scoring. Take it again at any time: a retake only measures, and moves nothing unless you choose to use the result.' },
  sessionMinutes: { label: 'Session length',
    help: 'About how long a session lasts. A session can end at any time and picks up where it stopped.' },
  copilot: { label: 'Grown-up helper',
    help: 'On: a grown-up plays along and judges the answers said aloud. Off: those moments are not scored, and your child reads and presses Next.' },
  terms: { label: 'Names for the syllable types',
    help: 'Story names (Bossy R, Silent E, Little Tail) or classroom names (r-controlled, vowel-consonant-e, consonant-le).' },
  placeholderVoice: { label: 'Placeholder voice',
    help: "Until recordings exist, the browser's own voice reads the lines it can. Made-up words and single sounds are never read by it: you say those." },
  voiceRate: { label: 'Placeholder voice speed', help: 'How fast the placeholder voice speaks.' },
  tint: { label: 'Background tint', help: 'A comfort option for reading. Letters keep their off-white backing.' },
  spacing: { label: 'Text spacing', help: 'Wide spreads the letters and words a little further apart.' },
  pickSounds: { label: "Say each letter's sound when picked",
    help: 'When your child taps a letter tile, it says the sound it makes in that word (the a of cake says its long sound). Sounds without a recording are never guessed: the letter name is said instead.' },
  paperBackup: { label: 'Paper tile backups', help: 'Shows a printable paper-tile version of on-screen tiles.' },
  writeOnScreen: { label: 'Where your child writes',
    help: 'On the screen: a writing pad on the Word Book, sound and Trickster screens, with an eraser. Writing on the pad is never saved and the game never marks it; you look at it and mark the spelling. Or in the paper Word Book, as before. A small "Use paper today" on those screens switches for the day.' },
  doseOverride: { label: 'Long-word practice per session', help: 'Automatic follows how secure your child is with splitting words. Or choose a fixed number of words.' },
  breakStyle: { label: 'Movement break',
    help: 'Mix it up plays all five in turn, with no repeats until each has played, even across lessons. Or choose one for every time. A break can always be skipped.' },
  muted: { label: 'Sound', help: 'Off silences the game on this device. Test sound checks that the speakers work.' },
  tipsSeen: { label: 'Grown-up tips', help: 'Each tip shows once, the first time it is needed.' },
  pin: { label: 'Grown-up PIN', help: 'Four to eight digits. It keeps the grown-up corner for grown-ups.' },
});

export const SETTING_GROUPS = Object.freeze([
  ['everyday', 'Everyday', ''],
  ['see', 'Easier to see', ''],
  ['teaching', 'Teaching choices', 'Most families leave these as they are.'],
  ['names', 'Tips and PIN', ''],
].map((g) => Object.freeze(g)));

export { GROWN_UP_WHY } from '../../engine/moves.js';

export const stageLabel = (n) => `Stage ${n}: ${STAGES[n]?.name ?? ''}`.replace(/: $/, '');

const capitalized = (id) => id.charAt(0).toUpperCase() + id.slice(1);

const CHOICES = Object.freeze({
  sessionMinutes: [[15, '15 minutes'], [20, '20 minutes'], [25, '25 minutes']],
  copilot: [[true, 'On'], [false, 'Off']],
  autoMoveUp: [[true, 'On'], [false, 'Off']],
  terms: [['story', 'Story names'], ['classroom', 'Classroom names']],
  placeholderVoice: [[true, 'On'], [false, 'Off']],
  voiceRate: [[0.75, 'Slower'], [0.9, 'Normal'], [1.1, 'Faster']],
  tint: TINTS.map((tint) => [tint, capitalized(tint)]),
  spacing: [['normal', 'Normal'], ['wide', 'Wide']],
  pickSounds: [[true, 'On'], [false, 'Off']],
  paperBackup: [[true, 'On'], [false, 'Off']],
  writeOnScreen: [[true, 'Write on screen'], [false, 'Write in the paper Word Book']],
  doseOverride: [[null, 'Automatic'], [3, '3 words'], [6, '6 words']],
  muted: [[false, 'On'], [true, 'Off']],
  breakStyle: [[MIX_IT_UP, 'Mix it up'], ...BREAK_STYLES.map((style) => [style, capitalized(style)])],
});

export function updateSetting(settings, key, value) {
  if (key === 'tint' || key === 'spacing') return normalizeSettings({ ...settings, comfort: { ...settings.comfort, [key]: value } });
  return normalizeSettings({ ...settings, [key]: value });
}

export async function checkPinChange({ current, next, again, hash, viaHold }) {
  if (!viaHold && !(await checkPin(current, hash))) return "The current PIN doesn't match.";
  if (!isValidPin(next)) return 'Choose a new PIN of 4 to 8 digits.';
  if (next !== again) return "The two new PINs don't match.";
  return null;
}

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'settings');
  if (!body) return () => {};

  const dx = deviceWords(ctx.flavour);
  const status = h('p', { class: 'gu-saved', role: 'status', 'aria-live': 'polite' });
  const say = (text) => { status.textContent = text; };
  const save = async () => {
    try {
      await ctx.save();
      say('Saved.');
    } catch (err) {
      console.error('Settings could not be saved', err);
      say(dx("Saving didn't work in this browser window."));
    }
  };
  const change = (key, value) => {
    ctx.settings = updateSetting(ctx.settings, key, value);
    save();
  };
  const current = (key) => (key === 'tint' ? ctx.settings.comfort.tint : key === 'spacing' ? ctx.settings.comfort.spacing : ctx.settings[key]);

  const row = (key, ...control) => h('section', { class: 'gu-setting', 'data-setting': key },
    h('h2', { class: 'gu-setting-label' }, SETTING_HELP[key].label),
    h('p', { class: 'gu-help' }, dx(SETTING_HELP[key].help)),
    ...control);

  const redraw = {};
  const segmented = (key) => {
    const group = h('div', { class: 'gu-segmented', role: 'group', 'aria-label': SETTING_HELP[key].label });
    const draw = () => group.replaceChildren(...CHOICES[key].map(([value, label]) => h('button', {
      type: 'button', class: 'gu-choice', 'aria-pressed': String(current(key) === value),
      onClick: () => { change(key, value); draw(); },
    }, label)));
    redraw[key] = draw;
    draw();
    return group;
  };

  const viaHold = ctx.cornerEntry === 'sum' || ctx.cornerEntry === 'hold';
  const pinMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const pinField = (label, id) => h('div', { class: 'gu-field' }, h('label', { class: 'gu-label', for: id }, label),
    h('input', { class: 'gu-input', id, type: 'password', inputmode: 'numeric', maxlength: '8', autocomplete: 'off' }));
  const pinLock = createLock();
  const changePin = () => pinLock.run(async () => {
    const value = ( id) => (pinForm.querySelector(`[id="${id}"]`))?.value ?? '';
    const next = value('gu-pin-new');
    const problem = await checkPinChange({ current: value('gu-pin-old'), next, again: value('gu-pin-new2'), hash: ctx.settings.pin, viaHold });
    if (problem) { pinMessage.textContent = problem; return; }
    if (!(await askGrownUp(ctx, { lead: 'Change the grown-up PIN?' }))) { pinMessage.textContent = 'The PIN was not changed.'; return; }
    const pin = await hashPin(next);
    ctx.settings = updateSetting(ctx.settings, 'pin', pin);
    for (const input of pinForm.querySelectorAll('input')) (input).value = '';
    pinMessage.textContent = 'The PIN is changed.';
    save();
  });
  const pinForm = h('form', { class: 'gu-pin-form', onSubmit: ( event) => {
    event.preventDefault();
    changePin().catch((err) => { console.error('The PIN could not be changed', err); pinMessage.textContent = 'The PIN was not changed.'; });
  } },
  viaHold && h('p', { class: 'gu-hint' }, "You opened the corner with the grown-up sum, so the current PIN isn't asked for. Choose a new one."),
  h('div', { class: 'gu-row gu-wrap' }, ...(viaHold ? [] : [pinField('Current PIN', 'gu-pin-old')]), pinField('New PIN', 'gu-pin-new'), pinField('New PIN again', 'gu-pin-new2')),
  h('button', { type: 'submit', class: 'gu-button' }, 'Change PIN'),
  pinMessage);

  const tipsMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const tipsAgain = h('button', { type: 'button', class: 'gu-button', onClick: () => {
    change('tipsSeen', {});
    tipsMessage.textContent = 'The grown-up tips will show again, each the next time it is needed.';
  } }, 'Show grown-up tips again');

  const group = (id, open, rows) => {
    const [title, note] = (SETTING_GROUPS.find(([g]) => g === id)).slice(1);
    return h('details', { class: 'gu-fold gu-settings-group', 'data-group': id, open },
      h('summary', {}, title),
      note ? h('p', { class: 'gu-hint' }, note) : null,
      ...rows);
  };
  body.append(
    status,
    group('everyday', true, [
      row('sessionMinutes', segmented('sessionMinutes')),
      row('muted', segmented('muted'), testSoundControls(ctx, { onSoundOn: () => redraw.muted?.() })),
      row('copilot', segmented('copilot')),
      row('breakStyle', segmented('breakStyle')),
    ]),
    group('see', false, [
      row('tint', segmented('tint')),
      row('spacing', segmented('spacing')),
      row('paperBackup', segmented('paperBackup')),
    ]),
    group('teaching', false, [
      row('writeOnScreen', segmented('writeOnScreen')),
      row('pickSounds', segmented('pickSounds')),
      row('doseOverride', segmented('doseOverride')),
      row('terms', segmented('terms')),
      row('placeholderVoice', segmented('placeholderVoice')),
      row('voiceRate', segmented('voiceRate')),
    ]),
    group('names', false, [
      row('tipsSeen', tipsAgain, tipsMessage),
      row('pin', pinForm),
    ]));
  return () => { closeAdultGate(); };
}
