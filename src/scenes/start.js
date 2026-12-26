import { h } from '../core/dom.js';
import { createArrivalGuard, createLock } from '../core/lock.js';
import { COATS, COAT_KEY, DEFAULT_COAT, coatOf, isCoat, normalizeCoat, readCoat } from '../profile/coat.js';
import { MAX_STUDENTS, studentPrefix } from '../profile/students.js';
import { saveOrHold } from '../profile/switch-student.js';
import { onBack } from '../ui/back.js';
import { TERMS } from '../ui/terms.js';
import { artImage, artUrl, bigButton } from '../ui/components.js';

export { COATS, COAT_KEY, DEFAULT_COAT, coatOf, normalizeCoat, readCoat };

export const POSES = Object.freeze(['stand', 'walk', 'cheer', 'think', 'read', 'write', 'point']);

export const apprenticeArt = (coat, pose = 'stand') => `apprentice/${normalizeCoat(coat)}-${pose}`;

export async function studentCoat(ctx, id) {
  try {
    return normalizeCoat(await ctx.store.base.get(`${studentPrefix(id)}${COAT_KEY}`));
  } catch (err) {
    console.warn('A coat colour could not be read', err);
    return DEFAULT_COAT;
  }
}

export async function sayLine(ctx, id) {
  if (typeof ctx?.say !== 'function') return;
  try {
    await ctx.say(id);
  } catch (err) {
    console.warn(`Could not say ${id}`, err);
  }
}

export const START_VOICE = Object.freeze({
  newStudent: 'v.hub.new',
  continue: 'v.hub.continue',
  check: 'v.hub.check',
  grownups: 'v.hub.grownups',
  who: 'v.hub.who',
  coat: 'v.hub.coat',
});

export const BIG_STUDENTS_UP_TO = 3;

export const FULL_NOTE = `This device has ${MAX_STUDENTS} students, the most it can hold. To add a new student, open Grown-ups, then More, then Backup, and remove a student who no longer plays here.`;

export const TROUBLE_NOTE = "Grown-up: the saved progress couldn't be opened just now, so nothing was changed. Try again, or close the game and open it again.";

export const SAY_AT_MOST_MS = 2500;

const COAT_LABELS = Object.freeze({ black: 'Black', calico: 'Calico', gray: 'Gray', orange: 'Orange' });

export const startChoices = (students) => ({
  newStudent: true, full: students >= MAX_STUDENTS, glow: students === 0, continue: students > 0, check: students > 0,
});

export const CHECK_GATE = Object.freeze({ next: 'placement' });

export function mount(el, ctx) {
  const lock = createLock();
  let arrival = createArrivalGuard();
  let cold = typeof ctx.audio?.unlocked === 'function' ? !ctx.audio.unlocked() : false;
  let alive = true;
  const students = typeof ctx.store?.students === 'function' ? ctx.store.students() : [];
  const choices = startChoices(students.length);

  const press = (then, line) => (event) => {
    if (lock.locked() || (!cold && !arrival.allows(event))) return;
    if (cold) {
      cold = false;
      ctx.audio.unlock?.();
    }
    lock.run(async () => { await say(line); if (alive) await then(); }).catch(trouble);
  };

  const say = async (line) => {
    if (!line || typeof ctx.say !== 'function') return;
    let timer;
    const most = new Promise((resolve) => { timer = setTimeout(resolve, SAY_AT_MOST_MS); });
    try { await Promise.race([sayLine(ctx, line), most]); } finally { clearTimeout(timer); }
  };

  const settled = async () => {
    if (typeof ctx.store?.registered === 'function' && !ctx.store.registered() && students.length > 0) await ctx.useStudent(students[0].id);
  };

  const screen = h('div', { class: 'start' });
  let offBack = () => {};
  const show = (...kids) => {
    offBack();
    arrival = createArrivalGuard();
    screen.replaceChildren(h('img', { class: 'scene-bg', src: artUrl('bg/map'), alt: '' }), ...kids);
  };
  const backTo = (step) => { if (alive) offBack = onBack(() => { if (!lock.locked()) step(); }); };
  const toMap = () => ctx.router.go('map');
  const trouble = (err) => {
    console.warn('The student could not be opened', err);
    if (!alive) return;
    menu();
    screen.append(h('p', { class: 'start-trouble grown-note', role: 'alert' }, TROUBLE_NOTE));
  };


  const menuCoat = () => (students.length > 0 && isCoat(ctx.coat) ? ctx.coat : DEFAULT_COAT);

  function menu() {
    const column = h('div', { class: 'start-menu' },
      choices.newStudent ? h('div', { class: ['start-new', choices.glow && 'glow'] }, bigButton({ label: 'New Student', onClick: press(async () => {
        if (choices.full) { fullNote(); return; }
        if ((typeof ctx.store?.registered === 'function' && ctx.store.registered()) || students.length > 0) await ctx.newStudent();
        coatScreen();
      }, START_VOICE.newStudent) })) : null,
      choices.continue ? bigButton({ label: 'Continue', onClick: press(async () => {
        if (students.length === 1) await play(students[0].id);
        else await picker(play);
      }, START_VOICE.continue) }) : null,
      choices.check ? bigButton({ label: 'Reading check', onClick: press(async () => {
        if (students.length === 1) await check(students[0].id);
        else await picker(check);
      }, START_VOICE.check) }) : null,
      bigButton({ label: 'Grown-ups', onClick: press(async () => {
        await settled();
        await ctx.router.go('grownup/gate');
      }, START_VOICE.grownups) }));
    show(
      h('h1', { class: 'start-title' }, "Meadowlark's World", h('span', { class: 'start-subtitle' }, 'Syllable Quest')),
      h('div', { class: 'start-apprentice' }, artImage(apprenticeArt(menuCoat(), 'walk'))),
      column);
  }

  function fullNote() {
    show(
      h('h1', { class: 'start-title' }, "Meadowlark's World", h('span', { class: 'start-subtitle' }, 'Syllable Quest')),
      h('div', { class: 'start-full', role: 'status' },
        h('p', {}, FULL_NOTE),
        h('button', { type: 'button', class: 'start-back', 'data-back': 'up', onClick: () => { if (!lock.locked()) menu(); } }, 'Back')));
  }

  async function play(id) {
    await ctx.useStudent(id);
    if (ctx.settings?.termsAsked !== true) termsScreen({ firstRun: false });
    else await toMap();
  }

  async function check(id) {
    await ctx.useStudent(id);
    await ctx.router.go('grownup/gate', { ...CHECK_GATE });
  }

  async function picker(then) {
    const coats = await Promise.all(students.map((s) => studentCoat(ctx, s.id)));
    if (!alive) return;
    show(
      h('h1', { class: 'start-title' }, "Meadowlark's World", h('span', { class: 'start-subtitle' }, 'Syllable Quest')),
      h('div', { class: ['start-picker', students.length > BIG_STUDENTS_UP_TO && 'many'], role: 'group', 'aria-label': 'Who is playing?' },
        h('div', { class: 'start-picker-grid' }, students.map((s, i) => h('button', { type: 'button', class: 'start-student', 'data-student': s.id,
          onClick: ( event) => {
            if (lock.locked() || !arrival.allows(event)) return;
            lock.run(() => then(s.id)).catch(trouble);
          } },
        h('span', { class: 'start-student-art' }, artImage(apprenticeArt(coats[i]))),
        h('span', { class: 'start-student-name' }, s.label ?? `Student ${i + 1}`)))),
        h('button', { type: 'button', class: 'start-back', 'data-back': 'up', onClick: () => { if (!lock.locked()) menu(); } }, 'Back')));
    void say(START_VOICE.who);
  }


  const draft = { coat: DEFAULT_COAT };

  function coatScreen() {
    const grid = h('div', { class: 'coat-grid', role: 'group', 'aria-label': 'Pick the coat' });
    const refresh = () => {
      for (const b of grid.querySelectorAll('button')) b.setAttribute('aria-pressed', b.getAttribute('data-coat') === draft.coat ? 'true' : 'false');
    };
    for (const coat of COATS) {
      grid.append(h('button', { type: 'button', class: 'coat-choice', 'data-coat': coat, 'aria-pressed': coat === draft.coat ? 'true' : 'false',
        onClick: () => { draft.coat = coat; refresh(); } },
      h('span', { class: 'coat-art' }, artImage(apprenticeArt(coat))),
      h('span', { class: 'coat-name' }, COAT_LABELS[ (coat)])));
    }
    show(
      h('h1', { class: 'start-heading' }, 'Pick your apprentice'),
      grid,
      h('div', { class: 'start-actions' }, bigButton({ label: 'Next', onClick: (event) => {
        if (lock.locked() || !arrival.allows(event)) return;
        termsScreen({ firstRun: true });
      } })));
    backTo(menu);
    void say(START_VOICE.coat);
  }

  function termsScreen({ firstRun }) {
    const choose = (terms) => (event) => {
      if (lock.locked() || !arrival.allows(event)) return;
      lock.run(async () => {
        ctx.settings = { ...ctx.settings, terms, termsAsked: true };
        if (firstRun) await saveNew();
        else await saveOrHold(ctx);
        if (!alive) return;
        if (firstRun) placementScreen();
        else await toMap();
      }).catch((err) => console.error('The names could not be saved', err));
    };
    const option = (set, title) => h('button', { type: 'button', class: 'terms-choice', 'data-terms': set, onClick: choose(set) },
      h('span', { class: 'terms-title' }, title),
      h('span', { class: 'terms-names' }, Object.values(TERMS[set]).join(', ')));
    show(
      h('div', { class: 'start-panel grown-note' },
        h('h1', {}, 'Grown-up: how should we name the six kinds of syllable?'),
        h('p', {}, 'The game and its screens will use these names. You can change this later in Settings.'),
        h('div', { class: 'terms-options' }, option('story', 'Story names'), option('classroom', 'Classroom names'))));
    backTo(firstRun ? coatScreen : menu);
  }

  async function saveNew() {
    if (typeof ctx.store?.registered === 'function' && !ctx.store.registered()) ctx.profile = { ...ctx.profile, createdDay: ctx.day };
    await saveOrHold(ctx, [[COAT_KEY, draft.coat]]);
    ctx.coat = draft.coat;
  }

  const toCheck = (event) => {
    if (lock.locked() || !arrival.allows(event)) return;
    lock.run(() => ctx.router.go('placement', { from: 'start' })).catch((err) => console.warn('The placement check could not open', err));
  };

  function placementScreen() {
    show(
      h('div', { class: 'start-panel grown-note' },
        h('h1', {}, 'Grown-up: where should your reader start?'),
        h('p', {}, 'The Reading check takes about 8 minutes. You score it on the screen, and your reader is not told how each answer went. Or start at the beginning of Closed Canyon.'),
        h('div', { class: 'start-actions' },
          bigButton({ label: 'Check where to start', onClick: toCheck }),
          bigButton({ label: 'Start at the beginning', onClick: (event) => {
            if (lock.locked() || !arrival.allows(event)) return;
            sureScreen();
          } }))));
    backTo(() => lock.run(() => ctx.router.go('start')).catch((err) => console.warn('The start menu could not open', err)));
  }

  function sureScreen() {
    const check = bigButton({ label: 'Do the Reading check', onClick: toCheck });
    check.classList.add('is-primary');
    const begin = bigButton({ label: 'Start at the beginning', onClick: (event) => {
      if (lock.locked() || !arrival.allows(event)) return;
      lock.run(toMap).catch((err) => console.warn('The map could not open', err));
    } });
    begin.classList.add('is-outline');
    show(
      h('div', { class: 'start-panel grown-note start-sure' },
        h('h1', {}, 'Are you sure?'),
        h('p', {}, 'Readers start in different places. The Reading check takes about 8 minutes and finds the right stage.'),
        h('div', { class: 'start-actions' }, check, begin)));
    backTo(placementScreen);
  }

  menu();
  el.append(screen);
  return () => { alive = false; offBack(); };
}
