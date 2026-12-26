import { h } from '../../core/dom.js';
import { createLock } from '../../core/lock.js';
import { flavourOf } from '../../core/flavour.js';
import { deviceWords } from '../../core/wording.js';
import { LAST_STAGE } from '../../profile/settings.js';
import { switchStudent } from '../../profile/switch-student.js';
import { adultGate, closeAdultGate, sumChallenge } from '../../ui/adult-gate.js';
import { backMark } from '../../ui/back.js';
import { artUrl, bigButton } from '../../ui/components.js';

export const SCREENS = Object.freeze([
  ['today', 'Today'],
  ['plan', "Today's lesson"],
  ['skill', 'Skill'],
  ['progress', 'Stages and lands'],
  ['tricky', 'Tricky pairs'],
  ['passes', 'Words to try again'],
  ['stage', 'Stage'],
  ['report', 'Report & print'],
  ['more', 'More'],
  ['backup', 'Backup'],
  ['settings', 'Settings'],
  ['tips', 'Help'],
  ['recordings', 'Recordings'],
].map((entry) => Object.freeze(entry)));

export const APP_SCREENS = Object.freeze([
  ['credits', 'Credits'],
  ['privacy', 'Privacy'],
  ['unlock', 'Unlock'],
].map((entry) => Object.freeze(entry)));

export const SECTIONS = Object.freeze([
  ['today', 'Today', 'today', ['plan', 'skill', 'progress', 'tricky', 'passes']],
  ['stage', 'Stage', 'stage', []],
  ['print', 'Report & print', 'report', []],
  ['more', 'More', 'more', ['backup', 'settings', 'tips', 'recordings', 'credits', 'privacy', 'unlock']],
].map(([id, label, first, details]) => Object.freeze([id, label, first, Object.freeze(details)])));

export const APP_TAB_LABELS = Object.freeze({ print: 'Report' });

export const OLD_SCREENS = Object.freeze({
  about: 'tips', 'start-over': 'more', 'remove-student': 'backup', restore: 'backup', printables: 'report',
});

export const currentName = (name) => (typeof name === 'string' && Object.hasOwn(OLD_SCREENS, name) ? OLD_SCREENS[ (name)] : name);

export function redirectOld(old, ctx, params = {}, extra = {}) {
  const to = (currentName(old));
  const [scene, p] = isUnlocked(params) ? [`grownup/${to}`, { ...params, ...extra }] : ['grownup/gate', { next: to, ...extra }];
  ctx.router.go(scene, p).catch(( err) => console.error(`The corner could not open "${to}"`, err));
  return () => {};
}

export const cornerScreens = (flavour = flavourOf()) => (flavour === 'app'
  ? [...SCREENS, ...APP_SCREENS]
  : SCREENS);

export const copyScreens = (ctx) => (Array.isArray(ctx?.screens) ? ctx.screens : cornerScreens(ctx?.flavour ?? flavourOf()));

export const hasScreen = (ctx, name) => copyScreens(ctx).some(([screen]) => screen === name);

export const sectionOf = (screen) => SECTIONS.find(([, , first, details]) => first === screen || details.includes(screen))?.[0] ?? null;

const PIN = /^\d{4,8}$/;

export const PLACEMENT_RETAKE = Object.freeze({ retake: true });

export const PRIVACY_URL = 'privacy.html';

export function privacyLink() {
  return h('p', { class: 'gu-privacy-link' },
    h('a', { href: PRIVACY_URL, target: '_blank', rel: 'noopener' }, 'Privacy policy'));
}

export function routeFor(name) {
  return name === 'placement' ? ['placement', { ...PLACEMENT_RETAKE }] : [`grownup/${name}`, { unlocked: true }];
}

export const PIN_HASH_PREFIX = 'pbkdf2-sha256';
export const PIN_HASH_ROUNDS = 310000;
const PIN_HASH_ROUNDS_MAX = 5000000;

const hexOf = (bytes) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

async function derive(pin, salt, rounds) {
  const subtle = globalThis.crypto.subtle;
  const key = await subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  return hexOf(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, key, 256));
}

async function oldHash(pin) {
  return hexOf(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(pin))));
}

export async function hashPin(pin) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return `${PIN_HASH_PREFIX}$${PIN_HASH_ROUNDS}$${hexOf(salt)}$${await derive(pin, salt, PIN_HASH_ROUNDS)}`;
}

export const isOldPinHash = (hash) => typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash);

export async function checkPin(pin, hash) {
  if (typeof hash !== 'string' || hash === '') return false;
  if (isOldPinHash(hash)) return (await oldHash(pin)) === hash;
  const parts = hash.split('$');
  if (parts.length !== 4 || parts[0] !== PIN_HASH_PREFIX) return false;
  const rounds = Number(parts[1]);
  if (!/^\d+$/.test(parts[1]) || rounds < 1 || rounds > PIN_HASH_ROUNDS_MAX) return false;
  if (!/^(?:[0-9a-f]{2}){8,64}$/.test(parts[2]) || !/^[0-9a-f]{64}$/.test(parts[3])) return false;
  const salt = new Uint8Array(parts[2].match(/../g)?.map((pair) => parseInt(pair, 16)) ?? []);
  return (await derive(pin, salt, rounds)) === parts[3];
}

export const isValidPin = (pin) => typeof pin === 'string' && PIN.test(pin);

export const isUnlocked = (params) => params?.unlocked === true;

export const nextScreen = (next) => {
  const name = currentName(next);
  if (name === 'placement') return name;
  return SCREENS.some(([screen]) => screen === name) || APP_SCREENS.some(([screen]) => screen === name) ? (name) : 'today';
};

export function unsavedBanner(ctx) {
  const dx = deviceWords(ctx.flavour);
  if (ctx.store?.persistent === false) {
    return h('p', { class: 'gu-warning', role: 'status' },
      h('strong', {}, dx("Progress can't be saved in this browser window.")),
      dx(' Use Backup to keep a copy before you close it.'));
  }
  if (ctx.saveFailed !== true) return null;
  return h('p', { class: 'gu-warning', role: 'status' },
    h('strong', {}, "The last save didn't work."),
    dx(' Use Backup to keep a copy of the progress, then reload the page.'));
}

export const stageLine = (ctx) => (Number.isInteger(ctx?.settings?.stage) ? `Stage ${ctx.settings.stage} of ${LAST_STAGE}` : '');

export function studentLine(ctx) {
  const list = typeof ctx?.store?.students === 'function' ? ctx.store.students() : [];
  const me = Array.isArray(list) ? list.find((s) => s?.id === ctx.store.student) : null;
  const name = typeof me?.label === 'string' ? me.label.trim() : '';
  return [name, stageLine(ctx)].filter((part) => part !== '').join(' · ');
}

export function refreshHeader(el, ctx) {
  const who = el.querySelector('.gu-who');
  if (!who) return;
  const students = typeof ctx.store?.students === 'function' ? ctx.store.students() : [];
  const switching = Array.isArray(students) && students.length > 1 && typeof ctx.store?.use === 'function';
  const lock = createLock();
  const switcher = switching ? studentSwitcher(ctx, students, (run) => { lock.run(run).catch((err) => console.warn('The other student could not be opened', err)); }) : null;
  const old = who.querySelector('.gu-switch');
  if (old && switcher) old.replaceWith(switcher);
  else if (old) old.remove();
  else if (switcher) {
    const after = who.querySelector('.gu-student');
    if (after) after.before(switcher);
    else who.append(switcher);
  }
  const line = switching ? stageLine(ctx) : studentLine(ctx);
  let shown = who.querySelector('.gu-student');
  if (line === '') { shown?.remove(); return; }
  if (!shown) { shown = h('p', { class: 'gu-student' }); who.append(shown); }
  shown.textContent = line;
  if (switching) shown.setAttribute('data-stage-only', '');
  else shown.removeAttribute('data-stage-only');
}

function studentSwitcher(ctx, students, run) {
  const select = (h('select', { class: 'gu-select gu-switch', id: 'gu-switch-student', 'aria-label': 'Switch student',
    onChange: () => {
      const id = select.value;
      if (id === ctx.store.student) return;
      run(async () => {
        if (typeof ctx.useStudent === 'function') await ctx.useStudent(id);
        else await switchStudent(ctx, () => ctx.store.use(id));
        await ctx.router.go('grownup/today', { unlocked: true });
      });
    } },
  students.map(({ id, label }, i) => h('option', { value: id, 'data-student': id, selected: id === ctx.store.student },
    typeof label === 'string' && label.trim() !== '' ? label.trim() : `Student ${i + 1}`))));
  return select;
}

export function cornerFrame(el, ctx, params, screen, heading) {
  if (!isUnlocked(params)) {
    ctx.router.go('grownup/gate', { next: screen }).catch(( err) => console.error('The grown-up gate could not open', err));
    return null;
  }
  const lock = createLock();
  const go = (name, p) => {
    lock.run(() => ctx.router.go(name, p)).catch((err) => console.warn(`The grown-up corner could not open "${name}"`, err));
  };
  const screens = copyScreens(ctx);
  const app = (ctx?.flavour ?? flavourOf()) === 'app';
  const here = sectionOf(screen);
  const section = SECTIONS.find(([id]) => id === here);
  const detail = section !== undefined && section[2] !== screen;
  const students = typeof ctx.store?.students === 'function' ? ctx.store.students() : [];
  const switching = Array.isArray(students) && students.length > 1 && typeof ctx.store?.use === 'function';
  const line = switching ? stageLine(ctx) : studentLine(ctx);
  const tabLabel = (id, label) => (app ? (APP_TAB_LABELS)[id] ?? label : label);
  const own = screens.find(([name]) => name === screen)?.[1] ?? SCREENS.find(([name]) => name === screen)?.[1] ?? '';
  const title = heading ?? (section !== undefined && !detail ? tabLabel(section[0], own) : own);
  const body = h('div', { class: 'gu-body' });
  el.append(h('div', { class: 'grownup gu-corner', 'data-screen': screen },
    h('img', { class: 'scene-bg', src: artUrl('bg/grownup'), alt: '' }),
    h('header', { class: 'gu-header' },
      h('div', { class: 'gu-who' },
        h('p', { class: 'gu-corner-title' }, 'Grown-up corner'),
        switching ? studentSwitcher(ctx, students, (run) => { lock.run(run).catch((err) => console.warn('The other student could not be opened', err)); }) : null,
        line === '' ? null : h('p', { class: 'gu-student', ...(switching ? { 'data-stage-only': '' } : {}) }, line)),
      h('button', { type: 'button', class: 'gu-button gu-leave', 'data-back': 'leave', onClick: () => go('map') }, 'Back to the map')),
    h('nav', { class: 'gu-nav', 'aria-label': 'Grown-up corner' },
      SECTIONS.map(([id, label, first]) => h('button', {
        type: 'button', class: 'gu-tab', 'data-corner-section': id,
        'aria-current': id === here ? (first === screen ? 'page' : 'true') : null,
        onClick: () => { if (first !== screen) go(...routeFor(first)); },
      }, tabLabel(id, label)))),
    h('main', { class: 'gu-main' },
      unsavedBanner(ctx),
      detail ? h('button', { type: 'button', class: 'gu-link gu-back-link', 'data-back': 'up', onClick: () => go(...routeFor(section[2])) }, `‹ ${tabLabel(section[0], section[1])}`) : null,
      h('h1', { class: 'gu-title' }, title),
      body)));
  return body;
}

export const askGrownUp = (ctx, { lead } = {}) => (typeof ctx?.adultGate === 'function' ? ctx.adultGate(ctx, { lead }) : adultGate(ctx, { lead }));

export function mount(el, ctx, params = {}) {
  const lock = createLock();
  const app = flavourOf() === 'app';
  const [scene, sceneParams] = routeFor(nextScreen(params.next));
  const enter = (how) => {
    ctx.cornerEntry = how;
    lock.run(() => ctx.router.go(scene, sceneParams)).catch((err) => console.warn('The grown-up corner could not open', err));
  };
  const leave = () => {
    lock.run(() => ctx.router.go('map')).catch((err) => console.warn('The map could not open', err));
  };
  const back = h('div', { class: 'gu-back' }, backMark(bigButton({ label: 'Back to the map', icon: 'ui/door-button', onClick: leave }), 'leave'));
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
  const hasPin = typeof ctx.settings.pin === 'string' && ctx.settings.pin !== '';
  const challenge = sumChallenge({ onPass: () => enter('sum') });
  const stop = () => { challenge.stop(); closeAdultGate(); };
  const draw = (card) => el.append(h('div', { class: 'grownup' }, h('img', { class: 'scene-bg', src: artUrl('bg/grownup'), alt: '' }), card));

  if (!hasPin && app) {
    draw(h('div', { class: 'gu-card gu-gate' },
      unsavedBanner(ctx),
      h('h1', { class: 'gu-title' }, 'Grown-ups only'),
      challenge.el,
      h('p', { class: 'gu-hint' }, 'You can choose a grown-up PIN in Settings.'),
      back));
    challenge.focus();
    return stop;
  }

  if (!hasPin) {
    const open = async () => { ctx.cornerEntry = 'pin'; await ctx.router.go(scene, sceneParams); };
    return mountChoosePin(el, ctx, { lock, message, back, open });
  }

  const input = (h('input', {
    type: 'password', class: 'gu-input gu-pin', inputmode: 'numeric', autocomplete: 'off', maxlength: '8', id: 'gu-gate-pin',
  }));
  const form = h('form', { class: 'gu-gate-form', onSubmit: ( event) => {
    event.preventDefault();
    lock.run(async () => {
      if (input.value === '') {
        message.textContent = 'Type the PIN first.';
        input.focus();
        return;
      }
      if (await checkPin(input.value, ctx.settings.pin)) {
        if (isOldPinHash(ctx.settings.pin)) await upgradePin(ctx, input.value);
        ctx.cornerEntry = 'pin';
        await ctx.router.go(scene, sceneParams);
        return;
      }
      input.value = '';
      message.textContent = "That PIN doesn't match. Try again, or press Forgot your PIN.";
      input.focus();
    }).catch((err) => console.error('The grown-up corner could not open', err));
  } },
  h('label', { class: 'gu-label', for: 'gu-gate-pin' }, 'PIN'),
  h('div', { class: 'gu-row' }, input, h('button', { type: 'submit', class: 'gu-button gu-primary' }, 'Open')));

  const forgot = h('button', { type: 'button', class: 'gu-button gu-forgot', onClick: () => {
    forgot.replaceWith(challenge.el);
    challenge.focus();
  } }, 'Forgot your PIN?');

  draw(h('div', { class: 'gu-card gu-gate' },
    unsavedBanner(ctx),
    h('h1', { class: 'gu-title' }, 'Grown-ups only'),
    h('p', {}, 'Type your PIN to open the grown-up corner.'),
    form,
    message,
    h('p', { class: 'gu-or' }, 'or'),
    forgot,
    back,
    app ? null : privacyLink()));
  input.focus();
  return stop;
}

async function upgradePin(ctx, pin) {
  try {
    ctx.settings = { ...ctx.settings, pin: await hashPin(pin) };
    if (typeof ctx.save === 'function') await ctx.save();
  } catch (err) {
    console.warn('The PIN could not be saved in its new form', err);
  }
}

function mountChoosePin(el, ctx, { lock, message, back, open }) {
  const field = (id) => (h('input', {
    type: 'password', class: 'gu-input gu-pin', inputmode: 'numeric', autocomplete: 'off', maxlength: '8', id,
  }));
  const first = field('gu-new-pin');
  const again = field('gu-new-pin2');
  const form = h('form', { class: 'gu-gate-form', onSubmit: ( event) => {
    event.preventDefault();
    lock.run(async () => {
      if (!isValidPin(first.value)) { message.textContent = 'Choose a PIN of 4 to 8 digits.'; first.focus(); return; }
      if (first.value !== again.value) { message.textContent = "The two PINs don't match."; again.focus(); return; }
      ctx.settings = { ...ctx.settings, pin: await hashPin(first.value) };
      try {
        await ctx.save();
      } catch (err) {
        console.error('The PIN could not be saved', err);
      }
      first.value = '';
      again.value = '';
      await open();
    }).catch((err) => console.error('The PIN could not be set', err));
  } },
  h('label', { class: 'gu-label', for: 'gu-new-pin' }, 'New PIN'),
  first,
  h('label', { class: 'gu-label', for: 'gu-new-pin2' }, 'New PIN again'),
  h('div', { class: 'gu-row' }, again, h('button', { type: 'submit', class: 'gu-button gu-primary' }, 'Set the PIN')));
  el.append(h('div', { class: 'grownup' },
    h('img', { class: 'scene-bg', src: artUrl('bg/grownup'), alt: '' }),
    h('div', { class: 'gu-card gu-gate' },
      unsavedBanner(ctx),
      h('h1', { class: 'gu-title' }, 'Choose a grown-up PIN'),
      h('p', {}, 'Four to eight digits. It keeps the grown-up corner for grown-ups. You can change it in Settings.'),
      form,
      message,
      back,
      privacyLink())));
  first.focus();
  return () => {};
}
