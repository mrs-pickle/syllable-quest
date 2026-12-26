import { h } from '../../core/dom.js';
import { flavourOf } from '../../core/flavour.js';
import { createLock } from '../../core/lock.js';
import { deviceWords } from '../../core/wording.js';
import { normalizeSettings } from '../../profile/settings.js';

export const TEST_CLIPS = Object.freeze(['v.hub.who', 'v.map.welcome']);

export const fixItLines = (flavour = flavourOf()) => Object.freeze([
  deviceWords(flavour)('Turn the volume up: the buttons on the side of a phone or tablet, or the volume keys or speaker icon on a computer.'),
  flavour === 'app' ? "Press the volume up button while the test line is playing, so it turns up the game's sound."
    : 'iPhone or iPad: if the silent switch on the side shows orange, flip it back, then test again.',
  'Bluetooth: if headphones or a speaker are connected, the sound plays there. Turn them on, or disconnect them.',
  'Do Not Disturb or a Focus mode: on some phones and tablets it quiets apps. Turn it off, then test again.',
  "The game's own sound: Sound, just above, turns it off and on for this device.",
]);

export const FIX_IT = fixItLines('family');

export const testClip = (audio) => TEST_CLIPS.find((id) => audio?.has?.(id) === true) ?? null;

export function testSoundControls(ctx, { onSoundOn = () => {} } = {}) {
  const lock = createLock();
  const question = h('div', { class: 'gu-test-question', hidden: true });
  const answer = h('div', { class: 'gu-test-answer', role: 'status', 'aria-live': 'polite' });
  const soundOff = () => ctx.settings?.muted === true;

  const play = () => {
    answer.replaceChildren();
    if (soundOff()) {
      question.hidden = true;
      answer.replaceChildren(h('p', {}, h('strong', {}, "The game's sound is off,"), ' so nothing plays. Turn it on, then test again.'), onButton());
      return;
    }
    const clip = testClip(ctx.audio);
    let playing;
    try {
      playing = clip !== null ? ctx.audio.play(clip) : typeof ctx.say === 'function' ? ctx.say(TEST_CLIPS[0]) : undefined;
    } catch (err) {
      console.warn('The test sound could not play', err);
    }
    if (playing === undefined) {
      question.hidden = true;
      answer.replaceChildren(h('p', {}, "This copy of the game has no sound to play yet."));
      return;
    }
    Promise.resolve(playing).catch((err) => console.warn('The test sound could not play', err));
    question.hidden = false;
  };

  const turnOn = () => lock.run(async () => {
    ctx.settings = normalizeSettings({ ...ctx.settings, muted: false });
    try {
      await ctx.save();
    } catch (err) {
      console.error('The game sound could not be saved', err);
    }
    onSoundOn();
    play();
  }).catch((err) => console.error('The game sound could not be turned on', err));
  const onButton = () => h('button', { type: 'button', class: 'gu-button gu-sound-on', onClick: () => { turnOn(); } }, "Turn the game's sound on");

  question.append(
    h('p', { class: 'gu-label' }, 'Did you hear it?'),
    h('div', { class: 'gu-row gu-wrap' },
      h('button', { type: 'button', class: 'gu-button gu-heard-yes', onClick: () => {
        question.hidden = true;
        answer.replaceChildren(h('p', {}, 'Good: the sound works.'));
      } }, 'Yes'),
      h('button', { type: 'button', class: 'gu-button gu-heard-no', onClick: () => {
        question.hidden = true;
        answer.replaceChildren(...[
          h('p', {}, 'Try these, one at a time, then test again:'),
          h('ol', { class: 'gu-fix-list' }, fixItLines(ctx.flavour).map((line) => h('li', {}, line))),
          soundOff() ? onButton() : null,
        ].filter((node) => node !== null));
      } }, 'No'),
      h('button', { type: 'button', class: 'gu-button', onClick: () => play() }, 'Play it again')));

  return h('div', { class: 'gu-test-sound' },
    h('button', { type: 'button', class: 'gu-button gu-test-play', onClick: () => play() }, 'Test sound'),
    question,
    answer);
}
