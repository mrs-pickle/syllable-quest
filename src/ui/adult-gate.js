import { h } from '../core/dom.js';
import { FLAVOUR } from '../core/flavour.js';
import { onBack } from './back.js';
import { holdToActivate } from './components.js';

const ONES = Object.freeze(['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']);
const TENS = Object.freeze(['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']);

export const TRIES_BEFORE_WAIT = 3;
export const WAIT_MS = 10000;
export const WAIT_MAX_MS = 5 * 60 * 1000;
export const SUM_GATE_KEY = 'sq.sumGate';

export const waitFor = (rounds) => Math.min(WAIT_MAX_MS, WAIT_MS * 2 ** Math.max(0, Math.min(30, rounds - 1)));

function wordsFor(n) {
  if (!Number.isInteger(n) || n < 0 || n > 199) throw new RangeError(`wordsFor takes 0 to 199, not ${n}`);
  if (n >= 100) return n === 100 ? 'one hundred' : `one hundred ${wordsFor(n - 100)}`;
  if (n < 20) return ONES[n];
  const ones = n % 10;
  return ones === 0 ? TENS[n / 10] : `${TENS[Math.floor(n / 10)]}-${ONES[ones]}`;
}

export function numberWords(n) {
  if (!Number.isInteger(n) || n < 20 || n > 99) throw new RangeError(`numberWords takes 20 to 99, not ${n}`);
  return wordsFor(n);
}


export function makeSum(random = Math.random) {
  const pick = (lo, hi) => lo + Math.min(hi - lo, Math.floor(random() * (hi - lo + 1)));
  const which = pick(0, 13 * 9 - 1);
  const tens = 4 + Math.floor(which / 9);
  const ones = 10 + (which % 9);
  const tensA = pick(Math.max(2, tens - 8), Math.min(8, tens - 2));
  const tensB = tens - tensA;
  const onesA = pick(Math.max(2, ones - 9), Math.min(9, ones - 1));
  const onesB = ones - onesA;
  const a = tensA * 10 + onesA;
  const b = tensB * 10 + onesB;
  const said = `${numberWords(a)} plus ${numberWords(b)}`;
  return { a, b, answer: a + b, words: said[0].toUpperCase() + said.slice(1) };
}

export function checkSum(sum, typed) {
  if (typeof typed !== 'string') return false;
  const text = typed.trim().toLowerCase();
  if (/^\d{1,4}$/.test(text)) return Number(text) === sum.answer;
  if (!/^[a-z\s-]+$/.test(text)) return false;
  const plain = ( s) => s.replace(/[-\s]+/g, ' ').replace(/\band\b/g, ' ').replace(/\s+/g, ' ').trim();
  return plain(text) !== '' && plain(text) === plain(wordsFor(sum.answer));
}

export const usesSumGate = (flavour = FLAVOUR) => flavour === 'app';

let strikes = 0;
let rounds = 0;
let waitUntil = 0;
let loaded = false;

function smallStore() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

function loadKept() {
  if (loaded) return;
  loaded = true;
  try {
    const kept = JSON.parse(smallStore()?.getItem(SUM_GATE_KEY) ?? 'null');
    const whole = ( v) => (Number.isInteger(v) && (v) >= 0 ? (v) : 0);
    if (kept && typeof kept === 'object') {
      strikes = Math.min(TRIES_BEFORE_WAIT - 1, whole(kept.strikes));
      rounds = Math.min(30, whole(kept.rounds));
      waitUntil = Number.isFinite(kept.waitUntil) && kept.waitUntil > 0 ? kept.waitUntil : 0;
    }
  } catch { }
}

function saveKept() {
  try {
    const store = smallStore();
    if (!store) return;
    if (strikes === 0 && rounds === 0 && waitUntil === 0) store.removeItem(SUM_GATE_KEY);
    else store.setItem(SUM_GATE_KEY, JSON.stringify({ strikes, rounds, waitUntil }));
  } catch { }
}

export function resetSumGate() {
  strikes = 0;
  rounds = 0;
  waitUntil = 0;
  loaded = true;
  saveKept();
}

export function reloadSumGate() {
  strikes = 0;
  rounds = 0;
  waitUntil = 0;
  loaded = false;
}

function sumForm({ onPass, random = Math.random, now = Date.now, button = 'Check', id = 'gu-sum-answer', extra = [] }) {
  loadKept();
  let sum = makeSum(random);
  let passed = false;
  let stopped = false;
  let waitTimer;
  const words = h('p', { class: 'gu-sum-words', id: `${id}-sum`, 'aria-live': 'polite' }, `${sum.words}?`);
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const input = (h('input', {
    type: 'text', class: 'gu-input gu-sum-answer', id, inputmode: 'text', autocomplete: 'off', autocapitalize: 'off',
    spellcheck: 'false', maxlength: '30', 'aria-describedby': `${id}-sum`,
  }));
  const check = (h('button', { type: 'submit', class: 'gu-button gu-primary gu-sum-check' }, button));
  const setWaiting = ( on) => { input.disabled = on; check.disabled = on; };
  const wait = (ms) => {
    setWaiting(true);
    waitTimer = setTimeout(() => {
      waitTimer = undefined;
      waitUntil = 0;
      saveKept();
      if (stopped) return;
      setWaiting(false);
      message.textContent = 'Try this new one.';
      input.focus();
    }, Math.max(0, ms));
  };
  const form = h('form', { class: 'gu-gate-form gu-sum', onSubmit: ( event) => {
    event.preventDefault();
    if (passed || stopped || check.disabled) return;
    const typed = String(input.value ?? '');
    if (typed.trim() === '') { message.textContent = 'Type the answer first.'; input.focus(); return; }
    if (checkSum(sum, typed)) { strikes = 0; rounds = 0; waitUntil = 0; saveKept(); passed = true; onPass(); return; }
    strikes += 1;
    sum = makeSum(random);
    words.textContent = `${sum.words}?`;
    input.value = '';
    form.classList.remove('gu-shake');
    void form.offsetWidth;
    form.classList.add('gu-shake');
    if (strikes >= TRIES_BEFORE_WAIT) {
      strikes = 0;
      rounds = Math.min(30, rounds + 1);
      const ms = waitFor(rounds);
      waitUntil = now() + ms;
      saveKept();
      message.textContent = ms <= WAIT_MS
        ? "That isn't it. Please wait a few seconds, then try this new one."
        : "That isn't it. Please wait a little while, then try this new one.";
      wait(ms);
      return;
    }
    saveKept();
    message.textContent = "That isn't it. Here is a new one.";
    input.focus();
  } },
  words,
  h('label', { class: 'gu-label', for: id }, 'Answer (in numbers or words)'),
  h('div', { class: 'gu-row' }, input, check, extra),
  message);
  if (waitUntil > now() + WAIT_MAX_MS) waitUntil = now() + WAIT_MAX_MS;
  if (waitUntil > now()) {
    message.textContent = waitUntil - now() <= WAIT_MS
      ? 'Please wait a few seconds, then try this one.'
      : 'Please wait a little while, then try this one.';
    wait(waitUntil - now());
  } else if (waitUntil !== 0) {
    waitUntil = 0;
    saveKept();
  }
  return {
    el: form,
    focus: () => { if (!input.disabled) input.focus(); },
    sum: () => sum,
    stop: () => { stopped = true; clearTimeout(waitTimer); },
  };
}

export function sumChallenge({ onPass, random, now, prompt = 'Answer this sum to go on.', button = 'Open' }) {
  const form = sumForm({ onPass, random, now, button });
  form.el.prepend(h('p', { class: 'gu-sum-lead' }, prompt));
  return form;
}

let showing = (null);

export function closeAdultGate() {
  showing?.close(false);
}

export function adultGate(ctx, { lead, random, root, now } = {}) {
  void ctx;
  if (showing) return showing.promise;
  const doc = globalThis.document;
  const host = root ?? doc.querySelector('.stage') ?? doc.body;
  let finish = () => {};
  const promise = new Promise((resolve) => { finish = resolve; });
  let closed = false;

  const cancel = h('button', { type: 'button', class: 'gu-button adult-gate-cancel', onClick: () => close(false) }, 'Cancel');
  const form = sumForm({ onPass: () => close(true), random, now, id: 'adult-gate-answer', extra: [cancel] });
  const onKey = ( event) => {
    if (event.key === 'Escape') { event.preventDefault?.(); close(false); }
  };
  const cover = h('div', { class: 'adult-gate-cover', onKeydown: onKey },
    h('div', { class: 'gu-card adult-gate', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'adult-gate-title' },
      h('h2', { class: 'gu-title adult-gate-title', id: 'adult-gate-title' }, 'For grown-ups'),
      lead ? h('p', { class: 'adult-gate-what' }, lead) : null,
      h('p', { class: 'adult-gate-lead' }, 'Please answer this sum to go on.'),
      form.el));

  function close(passed) {
    if (closed) return;
    closed = true;
    form.stop();
    cover.remove();
    if (opener && opener !== doc.body && opener.isConnected !== false && typeof opener.focus === 'function') opener.focus();
    if (showing?.promise === promise) showing = null;
    offBack();
    finish(passed);
  }

  const offBack = onBack(() => close(false));
  showing = { promise, close };
  const opener = (doc.activeElement ?? null);
  host.append(cover);
  form.focus();
  return promise;
}

export function grownUpPress(button, onPassed, { ctx, flavour = FLAVOUR, gate = adultGate } = {}) {
  if (!usesSumGate(flavour)) return holdToActivate(button, onPassed);
  let asking = false;
  let gone = false;
  button.addEventListener('click', () => {
    if (asking || gone) return;
    asking = true;
    gate(ctx).then((passed) => { if (passed && !gone) onPassed(); })
      .catch((err) => console.error('The grown-up check could not open', err))
      .finally(() => { asking = false; });
  });
  return { cancel: () => { gone = true; if (asking) closeAdultGate(); } };
}
