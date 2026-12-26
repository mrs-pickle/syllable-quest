import { STAGES } from '../../curriculum/stages.js';
import { GATE_LABELS, shortDate, weekOf } from '../../engine/dashboard.js';
import { GATE_KINDS, PASS_DAYS_NEEDED, STALL_FAILS, gatePassed, stageStatus } from '../../engine/mastery.js';
import { waitingPasses } from '../../engine/passes.js';
import { weeklySummary } from '../../engine/weekly.js';
import { LAST_STAGE } from '../../profile/settings.js';
import { BACKUP_KEY_PREFIX } from '../../profile/students.js';
import { landName } from '../../ui/terms.js';

export const STATUS_WORDS = Object.freeze({ new: 'New', growing: 'Growing', strong: 'Strong' });

export const SKILL_MEANING = Object.freeze({
  drill: "The sounds of this stage's letters and letter groups, said quickly.",
  words: "Words with this stage's pattern, read and split into syllables.",
  write: 'Words written from dictation, one syllable at a time.',
  story: "A short story page with this stage's words, read aloud.",
});

export const HELP_MAX = 3;
export const TRIES_MAX = 6;
export const BACKUP_NUDGE_DAYS = 14;
export const LAST_BACKUP_KEY = `${BACKUP_KEY_PREFIX}last-saved`;

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;


function skillSummary(kind, status, records, tricky) {
  const days = status.passDays.length;
  const strong = days >= PASS_DAYS_NEEDED && status.lastPassed;
  const triesSince = status.failsSincePass;
  const stuck = triesSince >= STALL_FAILS;
  let line;
  if (strong) line = `Passed on ${count(days, 'day')}`;
  else if (stuck) line = `${triesSince} tries since the last pass`;
  else if (records.length === 0) line = 'Not tried yet';
  else line = `Passed on ${Math.min(days, PASS_DAYS_NEEDED)} of ${PASS_DAYS_NEEDED} days`;
  return {
    kind,
    name: (GATE_LABELS)[kind] ?? kind,
    status: strong ? 'strong' : records.length === 0 ? 'new' : 'growing',
    line,
    passDays: status.passDays,
    stuck,
    triesSincePass: status.failsSincePass,
    tries: records.map((r) => ({ day: r.day, passed: gatePassed(r) })).reverse().slice(0, TRIES_MAX),
    tricky,
  };
}

export function summary(ctx) {
  const day = Number.isFinite(ctx?.day) ? ctx.day : 0;
  const n = Number.isInteger(ctx?.settings?.stage) ? ctx.settings.stage : 0;
  const stage = STAGES[n];
  const gates = Array.isArray(ctx?.profile?.gates) ? ctx.profile.gates : [];
  const status = (stageStatus(gates, stage?.id ?? ''));

  let week = null;
  try {
    week = weeklySummary({ profile: ctx?.profile ?? {}, states: ctx?.states ?? new Map(), content: ctx?.content ?? {}, settings: ctx?.settings ?? {}, day });
  } catch (err) {
    console.warn('The week could not be summed up', err);
  }
  const trickyBy = {
    drill: (week?.weakGraphemes ?? []).map((g) => String(g.id).split(':')[0]).slice(0, 5),
    words: (week?.wordsMissed ?? []).map((w) => w.word).slice(0, 5),
    write: [],
    story: [],
  };
  const skills = GATE_KINDS.map((kind) => skillSummary(kind, status[kind],
    gates.filter(( r) => r && r.stage === stage?.id && r.kind === kind).sort(( a, b) => a.day - b.day),
    trickyBy[kind]));

  const from = weekOf(day);
  const sessions = (Array.isArray(ctx?.profile?.sessions) ? ctx.profile.sessions : []).filter(( s) => Number.isFinite(s?.day) && s.day >= from && s.day <= day);
  const scored = sessions.map(( s) => s.accuracy).filter(Number.isFinite);
  const thisWeek = {
    days: new Set(sessions.map(( s) => s.day)).size,
    minutes: Math.round(sessions.reduce(( sum, s) => sum + (Number.isFinite(s.minutes) ? s.minutes : 0), 0)),
    accuracy: scored.length === 0 ? null : scored.reduce(( a, b) => a + b, 0) / scored.length,
  };

  const help = [];
  for (const p of week?.pairs ?? []) help.push(`${p.pair} mix-ups`);
  for (const w of week?.wordsMissed ?? []) help.push(`reading "${w.word}"`);
  for (const s of skills) if (s.stuck) help.push(`${s.name.toLowerCase()} in this stage`);
  const done = skills.filter((s) => s.status === 'strong').length;
  const placements = Array.isArray(ctx?.profile?.placements) ? ctx.profile.placements.filter(( p) => p && Number.isInteger(p.day)) : [];

  return {
    stage: {
      n, of: LAST_STAGE, name: stage?.name ?? '', land: stage ? landName(stage.land, ctx?.settings?.terms) : '',
      done, checks: GATE_KINDS.length, mastered: status.mastered === true,
    },
    week: thisWeek,
    help: [...new Set(help)].slice(0, HELP_MAX),
    skills,
    readingCheckDone: placements.length > 0,
    lastReadingCheck: placements.at(-1)?.day ?? null,
    passesWaiting: waitingPasses(ctx?.profile ?? {}, day).length,
    anySessions: (Array.isArray(ctx?.profile?.sessions) ? ctx.profile.sessions : []).length > 0,
  };
}

export function weekLine({ days, minutes, accuracy }) {
  if (days === 0) return 'This week: no lessons yet.';
  return ['This week:', [count(days, 'day'), count(minutes, 'minute'), accuracy === null ? null : `${Math.round(accuracy * 100)}% right`].filter(Boolean).join(' · ')].join(' ');
}

export async function readLastBackup(ctx) {
  try {
    const day = await (ctx?.store?.base ?? ctx?.store)?.get?.(LAST_BACKUP_KEY);
    return Number.isFinite(day) ? day : null;
  } catch {
    return null;
  }
}

export async function noteBackup(ctx) {
  try {
    await (ctx?.store?.base ?? ctx?.store)?.set?.(LAST_BACKUP_KEY, Number.isFinite(ctx?.day) ? ctx.day : 0);
  } catch (err) {
    console.warn('The backup day could not be noted', err);
  }
}

export function backupNudge(last, day) {
  if (last === null) return 'No backup noted on this device yet. Save one under More, then Backup.';
  if (day - last >= BACKUP_NUDGE_DAYS) return `The last backup was ${shortDate(last)}. Save a new one under More, then Backup.`;
  return '';
}
