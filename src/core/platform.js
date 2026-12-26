export function isNative(global = globalThis) {
  try {
    return global?.Capacitor?.isNativePlatform?.() === true;
  } catch {
    return false;
  }
}

export function nativePlugins(global = globalThis) {
  return global?.Capacitor?.Plugins ?? null;
}

export function nativePlugin(name, global = globalThis) {
  if (!isNative(global)) return null;
  return nativePlugins(global)?.[name] ?? global.Capacitor.registerPlugin?.(name) ?? null;
}

export function nativePlatform(global = globalThis) {
  if (!isNative(global)) return 'web';
  try {
    const name = global.Capacitor.getPlatform?.();
    return name === 'ios' || name === 'android' ? name : 'web';
  } catch {
    return 'web';
  }
}
