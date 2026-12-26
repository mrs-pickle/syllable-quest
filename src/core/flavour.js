export function flavourOf(global = globalThis) {
  return global?.SYLLABLE_QUEST_APP?.app === true ? 'app' : 'family';
}

export const FLAVOUR = flavourOf();
