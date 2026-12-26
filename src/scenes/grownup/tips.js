import { h } from '../../core/dom.js';
import { COPILOT_HELP } from '../../ui/components.js';
import { aboutSections } from './about.js';
import { cornerFrame } from './gate.js';
import { canPrint } from './print.js';

export const STOP_TIP = 'To stop part-way, press the Home button (the house), or close the tab. The steps your child finished are kept, and the next session carries on from the next step.';
export const PRINT_TIP = 'To print the tutor report, the Word Book pages, today\'s Word Book script or the Tricky pairs sheet, open Report & print.';

export const UNDO_TIP = 'Tapped by mistake? Press ↶ Undo. It takes back your last tap, and the word comes up again.';
export const CONTINUE_TIP = 'At the end of a part, you get one more step: Continue or Undo. Press 1 or Enter to go on.';
export const PASS_TIP = 'Stuck? Press → Pass (key 4). It counts as a miss in stage checks, and comes back at the end of the lesson and early in a later one.';

export const HELP_AT_HOME = 'How to help at home';

export const TIPS = Object.freeze([
  COPILOT_HELP,
  'Say "check each sound" instead of giving your child the word.',
  'Praise effort specifically: name what your child did ("You checked every sound before you said it").',
  'Never compare your child with other children, or with how fast anyone else reads.',
  'This game supplements tutoring; it does not replace it.',
]);

export function mount(el, ctx, params = {}) {
  const body = cornerFrame(el, ctx, params, 'tips');
  if (!body) return () => {};
  body.append(
    h('h2', { class: 'gu-subtitle' }, HELP_AT_HOME),
    h('ul', { class: 'gu-tips' }, TIPS.map((tip) => h('li', {}, (tip)))),
    h('h2', { class: 'gu-subtitle' }, "On the Grown-up's turn"),
    h('p', {}, 'Press 1 for ✓ Right, 2 for ↻ Fixed it, 3 for ✗ Not yet, h for Help, and u for Undo, without reaching for the trackpad.'),
    h('p', {}, 'The "?" on the banner shows the scoring rule.'),
    h('p', {}, UNDO_TIP),
    h('p', {}, CONTINUE_TIP),
    h('p', {}, PASS_TIP),
    h('p', {}, 'Before each session, "Grown-up playing today?" has Yes or No. Settings has the usual answer.'),
    h('p', {}, 'On days with no grown-up, choose No: those moments are not scored, and your child reads and presses Next.'),
    h('h2', { class: 'gu-subtitle' }, canPrint(ctx) ? 'Stopping and printing' : 'Stopping part-way'),
    h('p', {}, (STOP_TIP)),
    ...(canPrint(ctx) ? [h('p', {}, (PRINT_TIP))] : []),
    ...aboutSections());
  return () => {};
}
