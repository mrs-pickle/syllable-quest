import { h } from '../../core/dom.js';
import { privacyLink, redirectOld } from './gate.js';

export const TITLE = "Meadowlark's World: Syllable Quest";

export const METHOD_LINE = 'Syllable Quest is built on Orton-Gillingham principles.';
export const AUDIENCE_LINE = 'Syllable Quest is for readers who need more practice with long words.';

export const WHAT_IT_IS = Object.freeze([
  METHOD_LINE,
  AUDIENCE_LINE,
  'It is a home practice game for reading long words, played with a grown-up beside your child.',
  'It practices only what has been taught, one syllable type at a time, across six lands.',
]);

export const HOW_IT_WORKS = Object.freeze([
  ['You are the judge', 'The game does no speech scoring and no handwriting scoring.\nA grown-up sits beside your child, listens, looks at the paper and presses what happened: right, fixed it, or not yet.'],
  ['What counts as mastering a stage', 'Each stage has four checks: sounds, words, writing and a short story. A check counts only when it is passed on two different days.\nA story passes at 95% right, and only when the words with the new pattern are right too (at least nine in ten of them).'],
  ['Moving on', 'When all four checks are passed, the game moves to the next stage at the start of the next session.\nA check that is not passed after three tries gets extra practice and a note for you on Today. You can move the stage yourself on the Stage tab.'],
  ['Our practice settings', 'A session is about 20 minutes by default (15 or 25 in Settings), with movement breaks between parts.\nOld sounds and words come back on a schedule so they stay secure, and nothing is practiced that has not been taught.\nLong-word splitting practice follows how secure your child is, unless you set a number.'],
  ['No speed', 'There are no timers, no speed scores and no words-per-minute anywhere. Praise and rewards come from accuracy only.'],
]);

export const PRIVACY_LINES = Object.freeze([
  'Names, progress and settings stay in this browser on this computer. Nothing is sent anywhere: there are no accounts, ads or tracking.',
  'The game works without a connection once it has loaded. Use Backup to keep a copy, and to bring it back.',
]);
export const PRIVACY = PRIVACY_LINES.join(' ');

export const NOTICES = Object.freeze([
  "Created to align with UFLI Foundations' scope and sequence. The game's stories, sentences, art and audio are original and were not created or endorsed by UFLI.",
  'Andika (SIL Open Font License 1.1): the typeface used for all text.',
  'Kokoro-82M (Apache-2.0): the speech model used to make many of the single-word clips, on the build computer.',
  "The narrator's voice was made by Mom, with ElevenLabs text to speech (story lines, passages, sentences and word meanings).",
  'The letter sounds are real recordings, made for the game by a family member.',
  'CMUdict (BSD-2-Clause): the pronunciation dictionary used to check word pronunciations.',
]);

export function aboutSections() {
  return [
    h('section', { class: 'gu-about', 'data-about': 'what' },
      h('h2', { class: 'gu-subtitle gu-about-title' }, TITLE),
      WHAT_IT_IS.map((line) => h('p', {}, line))),
    h('section', { class: 'gu-about', 'data-about': 'how' },
      h('h2', { class: 'gu-subtitle' }, 'How it works'),
      HOW_IT_WORKS.map(([heading, text]) => h('div', { class: 'gu-how' }, h('h3', { class: 'gu-setting-label' }, heading), text.split('\n').map((line) => h('p', {}, line))))),
    h('section', { class: 'gu-about', 'data-about': 'privacy' },
      h('h2', { class: 'gu-subtitle' }, 'Privacy'),
      PRIVACY_LINES.map((line) => h('p', {}, line)),
      privacyLink()),
    h('section', { class: 'gu-about', 'data-about': 'notices' },
      h('h2', { class: 'gu-subtitle' }, 'Notices'),
      h('p', {}, NOTICES[0]),
      h('p', {}, 'Third-party material used in this game:'),
      h('ul', { class: 'gu-notices' }, NOTICES.slice(1).map((notice) => h('li', {}, notice))))];
}

export function mount(el, ctx, params = {}) {
  return redirectOld('about', ctx, params);
}
