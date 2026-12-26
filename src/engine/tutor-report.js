import { STAGES } from '../curriculum/stages.js';
import { LAST_STAGE } from '../profile/settings.js';
import { fitName } from '../ui/child-words.js';
import { landName } from '../ui/terms.js';
import { accuracyBySession, chipOf, minutesByWeek, placedUpTo, shortDate, stageName } from './dashboard.js';
import { GATE_KINDS, LANDS, STAGE_IDS, isStageMastered, stageStatus } from './mastery.js';
import { moveLines } from './moves.js';
import { passLabel } from './passes.js';
import { trickyPairs } from './tricky-pairs.js';

export const REPORT_DAYS = 28;
export const TOP_PAIRS = 6;
export const PASSES_SHOWN = 12;
export const PLACEMENTS_SHOWN = 4;
export const MOVES_SHOWN = 5;

export const REPORT_TITLE = 'Reading practice report';

export const REPORT_WHY = Object.freeze({ mastered: 'the game: every check passed', 'grown-up': 'a grown-up', placement: 'Reading check' });

export const REPORT_FOOTER = Object.freeze([
  'Home practice, not a standardized test.',
  'Made on this device. Nothing in it is sent anywhere.',
]);

const CELL = Object.freeze({ placed: 'placed', none: 'not yet' });


const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const listOf = (v) => (Array.isArray(v) ? v : []);
const stageAt = (n) => (Number.isInteger(n) && STAGES[ (n)] ? STAGES[ (n)].name : `stage ${n}`);

export function tutorReport({ profile, settings, day }) {
  const from = day - REPORT_DAYS + 1;
  const inWindow = ( d) => isNumber(d) && d >= from && d <= day;
  const sessions = listOf(profile?.sessions).filter((s) => inWindow(s?.day));
  const gates = listOf(profile?.gates);
  const crests = listOf(profile?.crests);
  const placedTo = placedUpTo(profile);
  const stage = Number.isInteger(settings?.stage) ? (settings.stage) : 0;

  const hasCrest = ( land) => crests.some((c) => c && c.land === land);
  const lit = ( id) => hasCrest(id.split('.')[0])
    || listOf(profile?.landmarks).some((l) => l && l.stage === id) || isStageMastered(gates, id);

  const lands = LANDS.map((land) => {
    const ids = STAGE_IDS.filter((id) => id.startsWith(`${land}.`));
    const crest = crests.find((c) => c && c.land === land) ?? null;
    return {
      land,
      name: landName(land, settings?.terms),
      crest: crest ? { day: isNumber(crest.day) ? crest.day : null, how: crest.how === 'placement' ? 'placement' : 'earned' } : null,
      landmarks: { lit: ids.filter(lit).length, total: ids.length },
      stages: ids.map((id) => {
        const status = (stageStatus(gates, id));
        const placed = STAGE_IDS.indexOf(id) < placedTo;
        return { id, name: stageName(id), mastered: status.mastered === true, chips: GATE_KINDS.map((kind) => ({ kind, ...chipOf(kind, status[kind], placed), days: [...status[kind].passDays] })) };
      }),
    };
  });

  const stageRow = STAGES[stage];
  const rights = sessions.map((s) => s.accuracy).filter(isNumber);

  const placements = listOf(profile?.placements).filter((p) => p && isNumber(p.day)).slice(-PLACEMENTS_SHOWN)
    .map((p) => ({ day: p.day, suggested: Number.isInteger(p.suggested) ? p.suggested : null, chosen: Number.isInteger(p.chosen) ? p.chosen : null, used: p.applied !== false }));

  const open = listOf(profile?.passes).filter((r) => r && r.closed === null && typeof r.id === 'string')
    .sort((a, b) => b.day - a.day);

  return {
    from, to: day,
    glance: {
      stage,
      stageName: stageAt(stage),
      lastStage: LAST_STAGE,
      land: stageRow ? landName(stageRow.land, settings?.terms) : '',
      right: rights.length === 0 ? null : rights.reduce((a, b) => a + b, 0) / rights.length,
      sessions: sessions.length,
      minutes: Math.round(sessions.reduce((n, s) => n + (isNumber(s.minutes) ? s.minutes : 0), 0)),
      withGrownUp: sessions.filter((s) => s.copilot === true).length,
      partPlayed: sessions.filter((s) => s.complete === false).length,
    },
    lands,
    weeks: minutesByWeek(profile ?? {}, day),
    accuracy: accuracyBySession(profile ?? {}),
    placements,
    moves: moveLines(profile?.pointerLog, { limit: MOVES_SHOWN, words: REPORT_WHY }),
    passes: { open: open.length, shown: open.slice(0, PASSES_SHOWN).map((r) => ({ label: passLabel(r), day: r.day })) },
    pairs: trickyPairs(listOf(profile?.errors), from, day).slice(0, TOP_PAIRS),
  };
}


const percent = (share) => `${Math.round(share * 100)}%`;

const stageWords = (r) => `Lessons are on Stage ${r.glance.stage} of ${r.glance.lastStage}: ${r.glance.stageName}${r.glance.land ? `, in ${r.glance.land}` : ''}.`;

export function readingCheckLine(r) {
  const p = r.placements.at(-1);
  if (!p) return 'Reading check: not done yet.';
  const suggested = p.suggested === null ? '' : `, suggested Stage ${p.suggested}`;
  const used = p.used ? (p.chosen === null ? '' : `; started at Stage ${p.chosen}`) : '; measured only, nothing moved';
  return `Latest Reading check: ${dateOf(p.day)}${suggested}${used}.`;
}

export const firstName = (typed) => fitName(typed);

export function shortSummary(r, name = '') {
  const who = firstName(name);
  const g = r.glance;
  const pair = r.pairs[0];
  return [
    `Reading practice note, ${dateOf(r.to)}`,
    `${who || 'The student'} is on Stage ${g.stage} of ${g.lastStage}: ${g.stageName}${g.land ? `, in ${g.land}` : ''}.`,
    `Last 4 weeks: ${g.sessions} ${g.sessions === 1 ? 'lesson' : 'lessons'}, ${g.minutes} active minutes${g.right === null ? '' : `, ${percent(g.right)} right`}.`,
    readingCheckLine(r),
    ...(pair ? [`Tricky pair seen most: ${pair.pair} (${pair.count} ${pair.count === 1 ? 'time' : 'times'}).`] : []),
    ...(r.passes.open > 0 ? [`Words passed, waiting to come back: ${r.passes.open}.`] : []),
    REPORT_FOOTER[0],
  ].join('\n');
}

const dateOf = (day) => new Date(day * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function cellOf(chip) {
  if (chip.state === 'done') return `✓ ${shortDate( (chip.days.at(-1)))}`;
  if (chip.state === 'some') return `${chip.days.length} of 2 days`;
  return (CELL)[chip.state] ?? CELL.none;
}

export function reportSections(r) {
  const g = r.glance;
  const sections = [{ title: 'At a glance', lines: [
    stageWords(r),
    `Last 4 weeks: ${g.sessions} ${g.sessions === 1 ? 'lesson' : 'lessons'}, ${g.minutes} active minutes, ${g.withGrownUp} with a grown-up beside the student, ${g.partPlayed} part-played.`,
    ...(g.right === null ? [] : [`Right answers: ${percent(g.right)} on average over those lessons.`]),
    readingCheckLine(r),
  ] }];
  for (const land of r.lands) {
    sections.push({
      title: land.name,
      half: true,
      table: { head: ['Stage', 'Sounds', 'Words', 'Writing', 'Story'], rows: land.stages.map((s) => [s.name, ...s.chips.map(cellOf)]) },
      lines: [
        land.crest === null ? 'Crest: not yet.' : land.crest.how === 'placement' ? `Crest: placed${land.crest.day === null ? '' : ` (${shortDate(land.crest.day)})`}.` : `✓ Crest: earned${land.crest.day === null ? '' : ` ${shortDate(land.crest.day)}`}.`,
        `Landmarks lit: ${land.landmarks.lit} of ${land.landmarks.total}.`,
      ],
    });
  }
  sections.push({
    title: 'Minutes each week',
    half: true,
    table: { head: ['Week of', 'Minutes', 'Part-played'], rows: r.weeks.map((w) => [shortDate(w.week), String(w.full + w.part), String(w.part)]) },
  });
  sections.push(r.accuracy.length === 0 ? { title: 'Right answers in each lesson', half: true, lines: ['No lessons yet.'] } : {
    title: 'Right answers in each lesson',
    half: true,
    table: { head: ['Lesson', 'Right'], rows: r.accuracy.map((p) => [shortDate(p.day), p.accuracy === null ? 'no answers' : percent(p.accuracy)]) },
    lines: ['A lesson with no answers is left out of the count, not counted as zero.'],
  });
  sections.push({ title: 'Stage moves', half: true, lines: r.moves.length === 0 ? ['No moves yet.'] : r.moves });
  sections.push(r.placements.length === 0 ? { title: 'Reading checks', half: true, lines: ['No Reading check yet.'] } : {
    title: 'Reading checks',
    half: true,
    table: { head: ['Day', 'Suggested', 'Chosen', 'Used'], rows: r.placements.map((p) => [shortDate(p.day),
      p.suggested === null ? '—' : `${p.suggested}: ${stageAt(p.suggested)}`, p.chosen === null ? '—' : `${p.chosen}: ${stageAt(p.chosen)}`, p.used ? 'yes' : 'measured only']) },
  });
  sections.push({ title: 'Passes still open', half: true, lines: r.passes.open === 0 ? ['None. Every pass has come back.'] : [
    ...r.passes.shown.map((p) => `${p.label} (passed ${shortDate(p.day)})`),
    ...(r.passes.open > r.passes.shown.length ? [`and ${r.passes.open - r.passes.shown.length} more.`] : []),
    'A pass counts as a miss in the stage checks. Each one comes back in a later lesson.',
  ] });
  sections.push({ title: 'Tricky pairs, last 4 weeks', half: true, lines: r.pairs.length === 0 ? ['No mix-ups seen.'] : r.pairs.map((p) => `${p.pair}: ${p.count} ${p.count === 1 ? 'time' : 'times'}${p.examples.length > 0 ? ` (${p.examples.join(', ')})` : ''}`) });
  sections.push({ title: 'For the tutor', blank: ['Notes: ____', '____', '____'] });
  return sections;
}

export function reportCsv(r) {
  const rows = [['section', 'item', 'value'], ['Report', 'From', dateOf(r.from)], ['Report', 'To', dateOf(r.to)]];
  for (const s of reportSections(r)) {
    const t = s.table;
    if (t) for (const row of t.rows) row.slice(1).forEach((value, i) => rows.push([s.title, `${row[0]}, ${t.head[i + 1]}`, value]));
    (s.lines ?? []).forEach((line, i) => rows.push([s.title, String(i + 1), line]));
  }
  return `${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

export const csvCell = (v) => {
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export const reportDates = (r) => `${dateOf(r.from)} to ${dateOf(r.to)}`;
