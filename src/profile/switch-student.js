import { COAT_KEY } from './coat.js';
import { readSaved } from './saved.js';
import { clearLeftovers } from './students.js';

export async function readForPlay(store) {
  let failed = null;
  const get = async ( key) => {
    try {
      return await store.get(key);
    } catch (err) {
      if (key !== COAT_KEY) failed ??= { err };
      throw err;
    }
  };
  const saved = await readSaved( ({ get }));
  if (failed) throw (failed).err;
  return saved;
}

export async function saveOrHold(game, extra) {
  try {
    await game.save(extra);
  } catch (err) {
    if (!(game.store?.unsaved?.() > 0)) throw err;
    console.error('The progress could not be saved yet; it is kept while the game is open', err);
  }
}

export async function switchStudent(game, change) {
  if (game.dayEnding) await game.dayEnding;
  const { store } = game;
  if (store.registered()) await saveOrHold(game);
  const hold = game.hold ?? (( task) => task());
  await hold(async () => {
    const before = store.registered() ? store.student : null;
    change();
    try {
      if (!store.registered() && store.base) await clearLeftovers(store.base, store.student);
      Object.assign(game, await readForPlay(store), { setupDraft: null });
    } catch (err) {
      if (before !== null) store.use(before);
      else store.startNew();
      throw err;
    }
  });
  await game.audio.reloadOverrides();
}
