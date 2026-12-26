export function watchLifecycle({ doc, app = null }) {
  const listeners = { hidden: new Set(), visible: new Set() };
  let state = doc.visibilityState === 'hidden' ? 'hidden' : 'visible';
  let stopped = false;

  const emit = (next) => {
    if (stopped || next === state) return;
    state = next;
    for (const fn of [...listeners[next]]) {
      try {
        fn();
      } catch (err) {
        console.error(`A "${next}" listener failed`, err);
      }
    }
  };

  const onVisibility = () => emit(doc.visibilityState === 'hidden' ? 'hidden' : 'visible');
  doc.addEventListener('visibilitychange', onVisibility);

  const handles = [];
  const removeQuietly = (handle) => {
    try {
      Promise.resolve(handle.remove()).catch(() => {});
    } catch { }
  };
  const keep = (given) => {
    Promise.resolve(given).then((handle) => {
      if (!handle || typeof handle.remove !== 'function') return;
      if (stopped) removeQuietly(handle);
      else handles.push(handle);
    }, (err) => console.error('The app\'s lifecycle events cannot be heard', err));
  };
  if (app && typeof app.addListener === 'function') {
    try {
      keep(app.addListener('appStateChange', (change) => {
        if (typeof change?.isActive === 'boolean') emit(change.isActive ? 'visible' : 'hidden');
      }));
      keep(app.addListener('pause', () => emit('hidden')));
      keep(app.addListener('resume', () => emit('visible')));
    } catch (err) {
      console.error('The app\'s lifecycle events cannot be heard', err);
    }
  }

  return {
    on(event, fn) {
      listeners[event].add(fn);
      return () => { listeners[event].delete(fn); };
    },
    state: () => state,
    stop() {
      if (stopped) return;
      stopped = true;
      doc.removeEventListener('visibilitychange', onVisibility);
      for (const handle of handles.splice(0)) removeQuietly(handle);
    },
  };
}
