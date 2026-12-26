import { newProfile } from './profile.js';
import { SAFETY_COPY_KEY, preStudentsWithout, sameChild } from './students.js';



export const PROFILE_FATES = Object.freeze({
  version: 'keep',
  createdDay: 'keep',
  placements: 'reset',
  pointerLog: 'keep',
  sessions: 'reset',
  gates: 'reset',
  errors: 'reset',
  passes: 'reset',
  crests: 'reset',
  landmarks: 'reset',
  pages: 'reset',
  passageLog: 'reset',
  divisionMs: 'reset',
  discoverySeen: 'reset',
  storySeen: 'reset',
  sweep: 'reset',
  breaks: 'reset',
});

export function startedOverProfile(profile) {
  const fresh = (newProfile(profile.createdDay));
  const next = ({ ...profile });
  for (const [field, fate] of Object.entries(PROFILE_FATES)) {
    if (fate !== 'reset') continue;
    if (Object.hasOwn(fresh, field)) next[field] = fresh[field];
    else delete next[field];
  }
  return (next);
}

export const startedOverSettings = (settings) => ({ ...settings, tipsSeen: {} });

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export async function copiesStartedOver(base, id) {
  const entries = [];
  const hers = await sameChild(base, id);
  const value = await base.get(SAFETY_COPY_KEY);
  if (value !== undefined) {
    let data;
    try {
      data = JSON.parse(isRecord(value) && typeof value.text === 'string' ? value.text : '');
    } catch {
      data = null;
    }
    if (!isRecord(data) || !Array.isArray(data.students)) entries.push([SAFETY_COPY_KEY, undefined]);
    else if (data.students.some(hers)) {
      const students = data.students.map((s) => (hers(s)
        ? { ...s, profile: startedOverProfile(isRecord(s.profile) ? s.profile : newProfile()), states: {} }
        : s));
      entries.push([SAFETY_COPY_KEY, { ...value, text: JSON.stringify({ ...data, students }) }]);
    }
  }
  entries.push(...(await preStudentsWithout(base, id)));
  return entries;
}


export async function startOver(ctx) {
  const { settings, profile, states, today } = ctx;
  const { base, student } = ctx.store ?? {};
  const copies = base && typeof student === 'string' ? await copiesStartedOver(base, student) : [];
  Object.assign(ctx, { settings: startedOverSettings(settings), profile: startedOverProfile(profile), states: new Map(), today: null });
  let saved = false;
  try {
    saved = (await ctx.save(copies, { lasting: false })) !== false;
  } finally {
    if (!saved) Object.assign(ctx, { settings, profile, states, today });
  }
  return saved;
}
