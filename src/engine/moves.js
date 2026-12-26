import { withPointer } from '../profile/profile.js';
import { LAST_STAGE } from '../profile/settings.js';

export const GROWN_UP_WHY = 'grown-up';

export const WHY_WORDS = Object.freeze({ mastered: 'mastered', 'grown-up': 'you', placement: 'Reading check' });

const MONTHS = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
const MS_PER_DAY = 86400000;

export function dayWords(day) {
  const d = new Date(day * MS_PER_DAY);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function moveLines(pointerLog, { limit = Infinity, words = WHY_WORDS } = {}) {
  const log = (Array.isArray(pointerLog) ? pointerLog : [])
    .filter((e) => e && Number.isInteger(e.day) && Number.isInteger(e.stage));
  const lines = log.map((entry, i) => {
    const before = i > 0 ? log[i - 1].stage : null;
    const how = before === null || before === entry.stage ? 'set to' : entry.stage > before ? 'moved up to' : 'moved back to';
    const who = (words)[entry.why];
    return `${dayWords(entry.day)} · ${how} Stage ${entry.stage}${who ? ` (${who})` : ''}`;
  });
  return lines.reverse().slice(0, limit);
}

export const canMoveUp = (settings) => Number.isInteger(settings?.stage) && (settings.stage) < LAST_STAGE;

export const canMoveBack = (settings) => Number.isInteger(settings?.stage) && (settings.stage) > 0;

export function withGrownupMove(profile, settings, to, day) {
  const stage = Math.min(LAST_STAGE, Math.max(0, Math.round(Number(to) || 0)));
  return { settings: { ...settings, stage }, profile: withPointer(profile, day, stage, GROWN_UP_WHY) };
}
